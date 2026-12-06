package com.memocat.chat;

import com.memocat.domain.Message;
import com.memocat.domain.MessageReaction;
import com.memocat.feed.ReactionAdded;
import com.memocat.domain.User;
import com.memocat.repository.MessageReactionRepository;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.MojilabSentRepository;
import com.memocat.mojilab.MojilabSentService;
import com.memocat.domain.MojilabSent;
import tools.jackson.databind.ObjectMapper;
import java.time.Instant;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MessageReactionServiceTest {

    @Mock private MessageReactionRepository reactions;
    @Mock private MessageRepository messages;
    @Mock private UserRepository users;
    @Mock private ApplicationEventPublisher events;
    @Mock private CalmService calm; // 🕊️ off unless a test turns it on
    @Mock private MojilabSentRepository sent;
    private MessageReactionService service;
    private User lou;
    private final User sam = new User("sam", "h", "Sam");

    @BeforeEach
    void setUp() {
        MojilabSentService mojilab = new MojilabSentService(sent, messages, reactions, users, new ObjectMapper());
        service = new MessageReactionService(reactions, messages, users, events, calm, mojilab);
        lou = new User("lou", "h", "Lou");
        ReflectionTestUtils.setField(lou, "id", 1L);
        ReflectionTestUtils.setField(sam, "id", 2L);
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(messages.findById(7L)).thenReturn(Optional.of(new Message(sam, "Coucou", null))); // Sam's message
    }

    @Test
    void firstReactionIsSavedAndBroadcast() {
        when(reactions.findByMessageIdAndUserId(7L, 1L)).thenReturn(Optional.empty());
        when(reactions.findByMessageIdOrderByCreatedAtAsc(7L)).thenReturn(List.of(new MessageReaction(7L, 1L, "😂")));

        MessageReactionsChanged change = service.react("lou", 7L, "😂");

        ArgumentCaptor<MessageReaction> saved = ArgumentCaptor.forClass(MessageReaction.class);
        verify(reactions).save(saved.capture());
        assertThat(saved.getValue().getEmoji()).isEqualTo("😂");
        assertThat(change.messageId()).isEqualTo(7L);
        assertThat(change.reactions()).extracting("emoji").containsExactly("😂");
        verify(events).publishEvent(change);
        verify(events).publishEvent(new ReactionAdded(ReactionAdded.MESSAGE, 1L, "Lou", 2L, "😂", 7L, null));
    }

    @Test
    void removingOrReactingToMyOwnMessageTellsNobody() {
        MessageReaction mine = new MessageReaction(7L, 1L, "😂");
        when(reactions.findByMessageIdAndUserId(7L, 1L)).thenReturn(Optional.of(mine));
        service.react("lou", 7L, null);

        when(messages.findById(8L)).thenReturn(Optional.of(new Message(lou, "Moi", null)));
        when(reactions.findByMessageIdAndUserId(8L, 1L)).thenReturn(Optional.empty());
        service.react("lou", 8L, "❤️");

        verify(events, never()).publishEvent(any(ReactionAdded.class));
    }

    @Test
    void anotherEmojiReplacesMine() {
        MessageReaction mine = new MessageReaction(7L, 1L, "😂");
        when(reactions.findByMessageIdAndUserId(7L, 1L)).thenReturn(Optional.of(mine));

        service.react("lou", 7L, "❤️");

        assertThat(mine.getEmoji()).isEqualTo("❤️");
        verify(reactions, never()).save(any());
        verify(reactions, never()).delete(any());
    }

    @Test
    void sameEmojiAgainOrNoneRemovesMine() {
        MessageReaction mine = new MessageReaction(7L, 1L, "😂");
        when(reactions.findByMessageIdAndUserId(7L, 1L)).thenReturn(Optional.of(mine));

        service.react("lou", 7L, "😂");
        service.react("lou", 7L, null);

        verify(reactions, org.mockito.Mockito.times(2)).delete(mine);
    }

    @Test
    void unknownEmojiOrMessageIsRefused() {
        assertThatThrownBy(() -> service.react("lou", 7L, "<b>")).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> service.react("lou", 99L, "😂")).isInstanceOf(ResourceNotFoundException.class);
        verify(events, never()).publishEvent(any());
    }

    /** (⚗) Regression: reacting with another account's sticker code (⚗1, ⚗2…) is refused, nothing saved. */
    @Test
    void reactingWithSomeoneElsesStickerIsRefused() {
        MojilabSent hers = new MojilabSent(sam, "{\"v\":1}", 1, Instant.parse("2026-12-06T13:00:00Z"));
        ReflectionTestUtils.setField(hers, "id", 1L);
        when(sent.findById(1L)).thenReturn(Optional.of(hers));

        assertThatThrownBy(() -> service.react("lou", 7L, "⚗1")).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.react("lou", 7L, "⚗2")).isInstanceOf(ResourceNotFoundException.class);
        verify(reactions, never()).save(any());
    }

    /** (⚗) One's own sticker code is a fine reaction, and its copy is then kept. */
    @Test
    void reactingWithMyOwnStickerIsKept() {
        MojilabSent mine = new MojilabSent(lou, "{\"v\":1}", 1, Instant.parse("2026-12-06T13:00:00Z"));
        ReflectionTestUtils.setField(mine, "id", 1L);
        when(sent.findById(1L)).thenReturn(Optional.of(mine));
        when(reactions.findByMessageIdAndUserId(7L, 1L)).thenReturn(Optional.empty());

        service.react("lou", 7L, "⚗1");

        verify(reactions).save(any());
        assertThat(mine.getUsedAt()).isNotNull();
    }
}
