package com.memocat.notification;

import com.memocat.domain.Notification;
import com.memocat.domain.User;
import com.memocat.notification.dto.NotificationDto;
import com.memocat.notification.dto.NotificationsDto;
import com.memocat.repository.NotificationRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.chat.ConversationRead;
import com.memocat.web.CommonError;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.List;
import java.util.Map;

/**
 * Everyone's bell, kept on the server so it is the same on every device and
 * also holds what arrived while the app was closed. Written by PushNotifier,
 * which decides what is worth telling; each new entry also goes out live, to
 * that person only (/user/queue/notifications). The same news still unread (same tag, e.g. several
 * messages in a row) replaces the previous entry instead of piling up. The conversation goes further:
 * one entry for its messages and one for reactions to them, read or not (the chat itself is the
 * history), and reading the conversation marks them read. Those two are not listed in the bell:
 * they still go out live (banner, push, the red dot on the Messages tab), the bell is for the rest.
 * Whatever gets read (or cleared) is told live too, to that person's own apps (/user/queue/notifications-read):
 * read in MemoChat, MemoCat's bell and the phones' shades let it go at once.
 */
@Service
public class NotificationService {

    /** Subscribed as /user/queue/notifications: Spring delivers it to that user's own connections only. */
    static final String QUEUE = "/queue/notifications";
    /** Subscribed as /user/queue/notifications-read: something of mine was read, my open apps catch up. */
    static final String READ_QUEUE = "/queue/notifications-read";
    /** Entries kept per person (older ones are dropped). */
    static final int KEEP = 100;
    /** Entries sent to the app at once. */
    static final int PAGE = 30;
    private static final int MAX_TEXT = 300;
    static final String CHAT = "chat";
    static final String MESSAGE_REACTION = "message-reaction-";

    private final NotificationRepository notifications;
    private final UserRepository users;
    private final SimpMessagingTemplate messaging;
    private final ApplicationEventPublisher events;

    /**
     * Something in {@code username}'s bell was read or cleared; {@code conversation}: the conversation itself
     * was read; {@code call}: a call stopped ringing without being missed (its banners go too).
     */
    public record BellRead(String username, boolean conversation, boolean call) {
    }

    public NotificationService(NotificationRepository notifications, UserRepository users, SimpMessagingTemplate messaging,
                               ApplicationEventPublisher events) {
        this.notifications = notifications;
        this.users = users;
        this.messaging = messaging;
        this.events = events;
    }

    @Transactional
    public NotificationDto record(Long recipientId, String text, String excerpt, String url, String tag) {
        notifications.deleteAll(CHAT.equals(tag) ? notifications.findByRecipientIdAndTag(recipientId, CHAT)
                : tag != null && tag.startsWith(MESSAGE_REACTION)
                ? notifications.findByRecipientIdAndTagStartingWith(recipientId, MESSAGE_REACTION)
                : notifications.findByRecipientIdAndTagAndReadFalse(recipientId, tag));
        Notification saved = notifications.save(new Notification(recipientId, cut(text), cut(excerpt), url, tag));
        List<Long> kept = notifications.idsNewestFirst(recipientId, PageRequest.of(KEEP - 1, 1));
        if (!kept.isEmpty()) {
            notifications.deleteOlderThan(recipientId, kept.get(0));
        }
        return NotificationDto.from(saved);
    }

    /** Sends a recorded entry live to its recipient (call once its transaction has committed). */
    public void publish(String username, NotificationDto dto) {
        messaging.convertAndSendToUser(username, QUEUE, dto);
    }

    @Transactional(readOnly = true)
    public NotificationsDto list(String username) {
        Long me = requireUser(username).getId();
        List<NotificationDto> items = notifications.bellNewestFirst(me, PageRequest.of(0, PAGE)).stream()
                .map(NotificationDto::from)
                .toList();
        return new NotificationsDto(items, notifications.countBellUnread(me));
    }

    @Transactional
    public void markAllRead(String username) {
        if (notifications.markAllRead(requireUser(username).getId()) > 0) {
            events.publishEvent(new BellRead(username, false, false));
        }
    }

    /** One entry, e.g. the page it points to is already on screen. Someone else's entry is left alone. */
    @Transactional
    public void markRead(String username, Long id) {
        Long me = requireUser(username).getId();
        notifications.findById(id).filter(n -> n.getRecipientId().equals(me) && !n.isRead()).ifPresent(n -> {
            n.markRead();
            events.publishEvent(new BellRead(username, false, false));
        });
    }

    /** The conversation was read (here or on another device): its entries in the bell are read too. */
    @EventListener
    public void onConversationRead(ConversationRead event) {
        notifications.markConversationRead(event.readerId());
        users.findById(event.readerId()).ifPresent(reader -> events.publishEvent(new BellRead(reader.getUsername(), true, false)));
    }

    @Transactional
    public void clear(String username) {
        if (notifications.deleteAllFor(requireUser(username).getId()) > 0) {
            events.publishEvent(new BellRead(username, false, false));
        }
    }

    /**
     * News no longer true (a call that stopped ringing): its entry leaves the bell, read or not, on
     * every device. {@code callOver}: a call picked up or declined, whose banners still shown go too.
     */
    @Transactional
    public void withdraw(User recipient, String tag, String url, boolean callOver) {
        if (notifications.deleteEntry(recipient.getId(), tag, url) > 0 || callOver) {
            events.publishEvent(new BellRead(recipient.getUsername(), false, callOver));
        }
    }

    /**
     * 🗑️ A message its sender deleted: its entry leaves the bell; still unread, the conversation's
     * banners leave the phones' shades too (its words shown nowhere any more).
     */
    @Transactional
    public void withdrawMessage(User recipient, Long messageId, boolean unread) {
        if (notifications.deleteEntry(recipient.getId(), CHAT, "/chat?m=" + messageId) > 0 || unread) {
            events.publishEvent(new BellRead(recipient.getUsername(), unread, false));
        }
    }

    /** Once it is saved (a reload then sees it), the reader's open apps hear it: only theirs. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void tellMyApps(BellRead read) {
        messaging.convertAndSendToUser(read.username(), READ_QUEUE, Map.of("conversation", read.conversation(), "call", read.call()));
    }

    private static String cut(String s) {
        return s == null || s.length() <= MAX_TEXT ? s : s.substring(0, MAX_TEXT - 1) + "…";
    }

    private User requireUser(String username) {
        return users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
