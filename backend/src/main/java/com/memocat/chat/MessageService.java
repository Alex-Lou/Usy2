package com.memocat.chat;

import com.memocat.chat.dto.ChatReadDto;
import com.memocat.chat.dto.MessageDto;
import com.memocat.chat.dto.MessageReactionDto;
import com.memocat.domain.Asset;
import com.memocat.domain.Message;
import com.memocat.domain.MessageExtraAttachment;
import com.memocat.domain.MessageReaction;
import com.memocat.domain.User;
import com.memocat.mojilab.MojilabSentService;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.MessageExtraAttachmentRepository;
import com.memocat.repository.MessageReactionRepository;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.PageResponse;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
public class MessageService {

    private static final int MAX_CONTENT = 2000;
    /** 🗑️ How long its sender may take a deleted message back (then it is wiped, see MessageWiper). */
    public static final java.time.Duration UNDO = java.time.Duration.ofSeconds(30);
    private static final int MAX_PAGE_SIZE = 100;
    /** Photos or files sent together in one message, shown as a grid. */
    public static final int MAX_FILES = 10;

    private final MessageRepository messageRepository;
    private final UserRepository userRepository;
    private final AssetRepository assetRepository;
    private final MessageReactionRepository reactionRepository;
    private final MessageExtraAttachmentRepository extraRepository;
    private final ApplicationEventPublisher events;
    /** 🕊️ « Calmer le jeu »: while on, nobody writes in the conversation. */
    private final CalmService calm;
    /** (⚗) A Mojilab sticker's code is said only by the one who made it. */
    private final MojilabSentService mojilab;

    public MessageService(MessageRepository messageRepository, UserRepository userRepository,
                          AssetRepository assetRepository, MessageReactionRepository reactionRepository,
                          MessageExtraAttachmentRepository extraRepository, ApplicationEventPublisher events,
                          CalmService calm, MojilabSentService mojilab) {
        this.messageRepository = messageRepository;
        this.userRepository = userRepository;
        this.assetRepository = assetRepository;
        this.reactionRepository = reactionRepository;
        this.extraRepository = extraRepository;
        this.events = events;
        this.calm = calm;
        this.mojilab = mojilab;
    }

    @Transactional
    public MessageDto send(String username, String content, Long attachmentAssetId) {
        return send(username, content, attachmentAssetId, null);
    }

    @Transactional
    public MessageDto send(String username, String content, Long attachmentAssetId, Long replyToId) {
        return send(username, content, attachmentAssetId, replyToId, null, null);
    }

    /**
     * {@code replyToId}: the earlier message this one answers (optional, must
     * exist); {@code style} / {@code effect}: how it is sent (optional, closed lists).
     */
    @Transactional
    public MessageDto send(String username, String content, Long attachmentAssetId, Long replyToId,
                           String style, String effect) {
        return sendWithFiles(username, content, attachmentAssetId == null ? List.of() : List.of(attachmentAssetId),
                replyToId, style, effect);
    }

    /**
     * {@code assetIds}: up to {@link #MAX_FILES} files the sender uploaded, in the
     * order they were picked (each one theirs). The first is the message's
     * attachment, the others follow it (see MessageExtraAttachment).
     */
    @Transactional
    public MessageDto sendWithFiles(String username, String content, List<Long> assetIds, Long replyToId,
                                    String style, String effect) {
        calm.requireOpen();
        String bubble = MessageLooks.style(style);
        String screen = MessageLooks.effect(effect);
        User sender = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        mojilab.requireOwn(sender, content);
        List<Long> ids = assetIds == null ? List.of() : assetIds.stream().filter(Objects::nonNull).distinct().toList();
        if (ids.size() > MAX_FILES) {
            throw new ContentValidationException(ChatError.MESSAGE_TOO_MANY_FILES, MAX_FILES);
        }
        List<Asset> files = ids.stream().map(id -> resolveAttachment(sender, id)).toList();
        Asset first = files.isEmpty() ? null : files.get(0);
        Message replyTo = replyToId == null ? null : messageRepository.findById(replyToId)
                .orElseThrow(() -> new ContentValidationException(ChatError.QUOTE_GONE));
        Message message = messageRepository.save(
                new Message(sender, validateContent(content, first != null), first, replyTo, bubble, screen));
        List<Asset> extras = files.size() > 1 ? files.subList(1, files.size()) : List.of();
        for (int i = 0; i < extras.size(); i++) {
            extraRepository.save(new MessageExtraAttachment(message.getId(), extras.get(i), i + 1));
        }
        events.publishEvent(new ChatMessageSent(sender.getId(), sender.getDisplayName(), message.getId()));
        return MessageDto.from(message, List.of(), extras);
    }

    /** 🕊️ « Calmer le jeu » on: nothing may be said in the conversation (refused, see CalmService). */
    public void requireOpen() {
        calm.requireOpen();
    }

    /**
     * « Je pense à toi », kept in the conversation: shown live to both (once
     * committed), unread for the other one until seen. Its notification is the
     * « pense à toi » one (CoupleActivity), not a message's.
     * @return the new message's id
     */
    @Transactional
    public Long sendThought(User sender) {
        calm.requireOpen();
        Message message = messageRepository.save(Message.thought(sender));
        events.publishEvent(new ThoughtSent(MessageDto.from(message)));
        return message.getId();
    }

    /** « Moi aussi » (as before the answers to choose from: older apps). */
    @Transactional
    public MessageDto answerThought(String username, Long messageId) {
        return answerThought(username, messageId, ThoughtReplies.ME_TOO, null);
    }

    /**
     * An answer on the other one's « je pense à toi » cloud: one of those offered, or a few words
     * of one's own (ThoughtReplies). The cloud says so for both, and they get a notification.
     * Once per cloud; again changes nothing. The new version goes out live on
     * /topic/message-edited (see MessageController).
     */
    @Transactional
    public MessageDto answerThought(String username, Long messageId, String reply, String text) {
        ThoughtReplies.Reply answer = ThoughtReplies.check(reply, text);
        calm.requireOpen();
        User me = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException(ChatError.MESSAGE_NOT_FOUND));
        if (!Message.THINKING.equals(message.getKind())) {
            throw new ContentValidationException(ChatError.THOUGHT_ONLY);
        }
        if (message.getSender().getId().equals(me.getId())) {
            throw new ForbiddenException(ChatError.THOUGHT_NOT_FOR_YOU);
        }
        if (message.getAnsweredAt() == null) {
            message.answer(Instant.now(), answer.key(), answer.text());
            String words = ThoughtReplies.ME_TOO.equals(answer.key()) ? null : answer.words();
            events.publishEvent(new ThoughtAnswered(me.getId(), me.getDisplayName(), message.getId(), words));
        }
        return MessageDto.from(message);
    }

    /**
     * {@code username} has the conversation on screen up to {@code upToId}: the
     * other one's messages until then are seen. Null when nothing new was seen
     * (nothing to tell), else what to broadcast.
     */
    @Transactional
    public ChatReadDto markRead(String username, Long upToId) {
        if (upToId == null) {
            return null;
        }
        User reader = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        if (calm.isStartedBy(reader.getId())) {
            return null; // 🕊️ the one who calmed things down seems away: nothing counts as seen meanwhile
        }
        Instant now = Instant.now();
        if (messageRepository.markReadUpTo(reader.getId(), upToId, now) == 0) {
            return null;
        }
        events.publishEvent(new ConversationRead(reader.getId())); // the bell follows, in this transaction
        return new ChatReadDto(reader.getId(), upToId, now);
    }

    /**
     * Its sender rewrites a message (any time; only its text, attachments stay).
     * The new version goes out live on /topic/message-edited (see MessageController).
     */
    @Transactional
    public MessageDto edit(String username, Long messageId, String content) {
        calm.requireOpen();
        User me = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException(ChatError.MESSAGE_NOT_FOUND));
        if (!message.getSender().getId().equals(me.getId())) {
            throw new ForbiddenException(ChatError.MESSAGE_EDIT_NOT_YOURS);
        }
        if (message.getKind() != null || message.getDeletedAt() != null) {
            throw new ContentValidationException(ChatError.MESSAGE_NOT_EDITABLE);
        }
        mojilab.requireOwn(me, content);
        message.edit(validateContent(content, message.getAttachment() != null), Instant.now());
        List<MessageReactionDto> reactions = reactionRepository.findByMessageIdInOrderByCreatedAtAsc(List.of(messageId))
                .stream().map(MessageReactionDto::from).toList();
        return MessageDto.from(message, reactions, extrasOf(List.of(messageId)).getOrDefault(messageId, List.of()));
    }

    /**
     * 🗑️ Its sender deletes it (any of his, however old; a call or a « pense à toi » cloud stays):
     * « Message supprimé » at once for both, its words and files shown nowhere any more (even its
     * notification goes); he may take it back for {@link #UNDO}, then it is wiped for good.
     * The new version goes out live on /topic/message-edited (see MessageController).
     */
    @Transactional
    public MessageDto delete(String username, Long messageId) {
        calm.requireOpen();
        Message message = ownMessage(username, messageId);
        if (message.getKind() != null) {
            throw new ContentValidationException(ChatError.MESSAGE_NOT_DELETABLE);
        }
        if (message.getDeletedAt() == null) {
            message.delete(Instant.now());
            events.publishEvent(new MessageDeleted(message.getId(), message.getSender().getId(), message.getReadAt() == null));
        }
        return MessageDto.from(message);
    }

    /** 🗑️ Taken back within {@link #UNDO}: as it was, for both; later, it is too late. */
    @Transactional
    public MessageDto restore(String username, Long messageId) {
        calm.requireOpen();
        Message message = ownMessage(username, messageId);
        if (message.getDeletedAt() == null) {
            return view(messageId);
        }
        if (message.isWiped() || !Instant.now().isBefore(message.getDeletedAt().plus(UNDO))) {
            throw new com.memocat.web.ConflictException(ChatError.MESSAGE_RESTORE_TOO_LATE);
        }
        message.restore();
        return view(messageId);
    }

    /** A message deleted by its sender: the other one's notification of it goes (push/PushNotifier). */
    public record MessageDeleted(Long messageId, Long senderId, boolean unread) {
    }

    private Message ownMessage(String username, Long messageId) {
        User me = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException(ChatError.MESSAGE_NOT_FOUND));
        if (!message.getSender().getId().equals(me.getId())) {
            throw new ForbiddenException(ChatError.MESSAGE_DELETE_NOT_YOURS);
        }
        return message;
    }

    /** A message as both screens show it (its reactions and all its files), e.g. to send it again live. */
    @Transactional(readOnly = true)
    public MessageDto view(Long messageId) {
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException(ChatError.MESSAGE_NOT_FOUND));
        List<MessageReactionDto> reactions = reactionRepository.findByMessageIdInOrderByCreatedAtAsc(List.of(messageId))
                .stream().map(MessageReactionDto::from).toList();
        return MessageDto.from(message, reactions, extrasOf(List.of(messageId)).getOrDefault(messageId, List.of()));
    }

    /** How many of the other one's messages {@code username} has not seen yet. */
    @Transactional(readOnly = true)
    public long unreadCount(String username) {
        User me = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        return messageRepository.countUnreadFor(me.getId());
    }

    @Transactional(readOnly = true)
    public PageResponse<MessageDto> history(int page, int size) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), clampSize(size));
        Page<Message> result = messageRepository.findAllByOrderByCreatedAtDesc(pageable);
        List<Long> ids = result.getContent().stream().map(Message::getId).toList();
        Map<Long, List<MessageReactionDto>> reactions = ids.isEmpty() ? Map.of()
                : reactionRepository.findByMessageIdInOrderByCreatedAtAsc(ids).stream().collect(Collectors.groupingBy(
                        MessageReaction::getMessageId, Collectors.mapping(MessageReactionDto::from, Collectors.toList())));
        Map<Long, List<Asset>> extras = extrasOf(ids);
        return PageResponse.of(result, m -> MessageDto.from(m, reactions.getOrDefault(m.getId(), List.of()),
                extras.getOrDefault(m.getId(), List.of())));
    }

    /** The extra files of these messages, in order, in one query. */
    private Map<Long, List<Asset>> extrasOf(List<Long> messageIds) {
        if (messageIds.isEmpty()) {
            return Map.of();
        }
        return extraRepository.findByMessageIdInOrderByMessageIdAscPositionAsc(messageIds).stream()
                .collect(Collectors.groupingBy(MessageExtraAttachment::getMessageId,
                        Collectors.mapping(MessageExtraAttachment::getAsset, Collectors.toList())));
    }

    /** Only a file the sender uploaded themselves can be attached. */
    private Asset resolveAttachment(User sender, Long assetId) {
        if (assetId == null) {
            return null;
        }
        Asset asset = assetRepository.findById(assetId)
                .orElseThrow(() -> new ContentValidationException(ChatError.ATTACHMENT_UNKNOWN));
        if (!asset.getUploader().getId().equals(sender.getId())) {
            throw new ContentValidationException(ChatError.ATTACHMENT_NOT_YOURS);
        }
        return asset;
    }

    private String validateContent(String content, boolean hasAttachment) {
        if (content == null || content.isBlank()) {
            if (hasAttachment) {
                return "";
            }
            throw new ContentValidationException(ChatError.MESSAGE_EMPTY);
        }
        if (content.length() > MAX_CONTENT) {
            throw new ContentValidationException(ChatError.MESSAGE_TOO_LONG, MAX_CONTENT);
        }
        return content;
    }

    private int clampSize(int size) {
        if (size <= 0) {
            return 30;
        }
        return Math.min(size, MAX_PAGE_SIZE);
    }
}
