package com.memocat.notification;

import com.memocat.domain.Notification;
import com.memocat.domain.User;
import com.memocat.repository.NotificationRepository;
import com.memocat.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Pageable;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock private NotificationRepository repo;
    @Mock private UserRepository users;
    @Mock private SimpMessagingTemplate messaging;
    @Mock private ApplicationEventPublisher events;

    private NotificationService service;
    private final User sam = new User("sam", "h", "Sam");

    @BeforeEach
    void setUp() {
        service = new NotificationService(repo, users, messaging, events);
        ReflectionTestUtils.setField(sam, "id", 2L);
        lenient().when(users.findByUsername("sam")).thenReturn(Optional.of(sam));
        lenient().when(repo.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void theSameNewsStillUnreadIsReplacedNotPiledUp() {
        Notification older = new Notification(2L, "Lou a commenté ton post 💬", "joli", "/posts/1", "post-1");
        when(repo.findByRecipientIdAndTagAndReadFalse(2L, "post-1")).thenReturn(List.of(older));

        var dto = service.record(2L, "Lou a commenté ton post 💬", "trop beau", "/posts/1", "post-1");

        verify(repo).deleteAll(List.of(older));
        assertThat(dto.excerpt()).isEqualTo("trop beau");
        assertThat(dto.recipientId()).isEqualTo(2L);
        assertThat(dto.read()).isFalse();
    }

    @Test
    void theConversationKeepsOneEntryReadOrNot() {
        Notification read = new Notification(2L, "Lou t'a envoyé un message 💬", "coucou", "/chat?m=1", "chat");
        read.markRead();
        when(repo.findByRecipientIdAndTag(2L, "chat")).thenReturn(List.of(read));

        var dto = service.record(2L, "Lou t'a envoyé un message 💬", "ça va ?", "/chat?m=2", "chat");

        verify(repo).deleteAll(List.of(read)); // even read: the chat itself is the history
        verify(repo, never()).findByRecipientIdAndTagAndReadFalse(any(), any());
        assertThat(dto.excerpt()).isEqualTo("ça va ?");
    }

    @Test
    void reactionsToMessagesShareOneEntry() {
        Notification other = new Notification(2L, "Lou a réagi ❤️ à ton message", "coucou", "/chat?m=1", "message-reaction-1");
        when(repo.findByRecipientIdAndTagStartingWith(2L, "message-reaction-")).thenReturn(List.of(other));

        service.record(2L, "Lou a réagi 😂 à ton message", "ça va ?", "/chat?m=2", "message-reaction-2");

        verify(repo).deleteAll(List.of(other));
    }

    @Test
    void readingTheConversationReadsItsEntries() {
        service.onConversationRead(new com.memocat.chat.ConversationRead(2L));

        verify(repo).markConversationRead(2L);
    }

    @Test
    void onlyTheLatestHundredAreKept() {
        when(repo.idsNewestFirst(any(), any(Pageable.class))).thenReturn(List.of(500L));

        service.record(2L, "x", null, "/", "t");

        ArgumentCaptor<Pageable> page = ArgumentCaptor.forClass(Pageable.class);
        verify(repo).idsNewestFirst(any(), page.capture());
        assertThat(page.getValue().getOffset()).isEqualTo(NotificationService.KEEP - 1); // the 100th newest
        verify(repo).deleteOlderThan(2L, 500L);
    }

    @Test
    void nothingIsDroppedBelowAHundred() {
        when(repo.idsNewestFirst(any(), any(Pageable.class))).thenReturn(List.of());

        service.record(2L, "x", null, "/", "t");

        verify(repo, never()).deleteOlderThan(any(), any());
    }

    @Test
    void aNewEntryGoesLiveToItsRecipientOnly() {
        var dto = service.record(2L, "Lou pense à toi 💭", null, "/chat", "thinking");

        service.publish("sam", dto);

        verify(messaging).convertAndSendToUser("sam", "/queue/notifications", dto);
    }

    @Test
    void aVeryLongTextIsCut() {
        var dto = service.record(2L, "a".repeat(400), null, "/", "t");
        assertThat(dto.text()).hasSize(300).endsWith("…");
    }

    @Test
    void someoneElsesEntryIsNeverMarked() {
        Notification lous = new Notification(1L, "x", null, "/", "t");
        when(repo.findById(9L)).thenReturn(Optional.of(lous));

        service.markRead("sam", 9L);

        assertThat(lous.isRead()).isFalse();
        verify(events, never()).publishEvent(any(Object.class));
    }

    @Test
    void anEntryReadIsToldToMyOtherApps() {
        Notification mine = new Notification(2L, "Lou pense à toi 💭", null, "/messages?m=4", "thinking");
        when(repo.findById(9L)).thenReturn(Optional.of(mine));

        service.markRead("sam", 9L);

        assertThat(mine.isRead()).isTrue();
        verify(events).publishEvent(new NotificationService.BellRead("sam", false, false));
    }

    @Test
    void anEntryAlreadyReadTellsNothing() {
        Notification mine = new Notification(2L, "x", null, "/", "t");
        mine.markRead();
        when(repo.findById(9L)).thenReturn(Optional.of(mine));

        service.markRead("sam", 9L);

        verify(events, never()).publishEvent(any(Object.class));
    }

    @Test
    void theBellOpenedIsToldOnlyWhenSomethingWasUnread() {
        when(repo.markAllRead(2L)).thenReturn(0, 2);

        service.markAllRead("sam");
        verify(events, never()).publishEvent(any(Object.class));

        service.markAllRead("sam");
        verify(events).publishEvent(new NotificationService.BellRead("sam", false, false));
    }

    @Test
    void theBellClearedIsTold() {
        when(repo.deleteAllFor(2L)).thenReturn(3);

        service.clear("sam");

        verify(events).publishEvent(new NotificationService.BellRead("sam", false, false));
    }

    @Test
    void theConversationReadIsToldAsSuch() {
        when(users.findById(2L)).thenReturn(Optional.of(sam));

        service.onConversationRead(new com.memocat.chat.ConversationRead(2L));

        verify(events).publishEvent(new NotificationService.BellRead("sam", true, false));
    }

    @Test
    void whatWasReadGoesLiveToItsReaderOnly() {
        service.tellMyApps(new NotificationService.BellRead("sam", true, false));

        verify(messaging).convertAndSendToUser("sam", "/queue/notifications-read", Map.of("conversation", true, "call", false));
    }

    @Test
    void aCallPickedUpLeavesTheBellAndItsBannersEverywhere() {
        when(repo.deleteEntry(2L, "call", "/messages?call=7")).thenReturn(1);

        service.withdraw(sam, "call", "/messages?call=7", true);

        verify(events).publishEvent(new NotificationService.BellRead("sam", false, true));
    }

    @Test
    void aCallMissedLeavesTheBellButKeepsItsBanner() {
        when(repo.deleteEntry(2L, "call", "/messages?call=7")).thenReturn(1, 0);

        service.withdraw(sam, "call", "/messages?call=7", false);
        verify(events).publishEvent(new NotificationService.BellRead("sam", false, false)); // « Appel manqué » is the banner now

        service.withdraw(sam, "call", "/messages?call=7", false);
        verify(events).publishEvent(any(Object.class)); // nothing left to tell: still just the one
    }

    @Test
    void listingReadsOnlyMyOwnEntriesOutsideTheConversation() {
        when(repo.bellNewestFirst(any(), any(Pageable.class))).thenReturn(List.of());
        when(repo.countBellUnread(2L)).thenReturn(3L);

        var list = service.list("sam");

        verify(repo).bellNewestFirst(org.mockito.ArgumentMatchers.eq(2L), any(Pageable.class));
        verify(repo).countBellUnread(2L);
        assertThat(list.unread()).isEqualTo(3L);
    }
}
