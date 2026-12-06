package com.memocat.chat;

import com.memocat.chat.MessageService.MessageDeleted;
import com.memocat.chat.dto.MessageDto;
import com.memocat.chat.dto.ReplyPreviewDto;
import com.memocat.domain.Asset;
import com.memocat.domain.Message;
import com.memocat.domain.MessageExtraAttachment;
import com.memocat.domain.MessageReaction;
import com.memocat.domain.User;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.MessageExtraAttachmentRepository;
import com.memocat.repository.MessageReactionRepository;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 🗑️ Deleting one's own message: « Message supprimé » at once, 30 s to take it back, then wiped. */
@ExtendWith(MockitoExtension.class)
class MessageDeleteTest {

    @Mock private MessageRepository messages;
    @Mock private UserRepository users;
    @Mock private AssetRepository assets;
    @Mock private MessageReactionRepository reactions;
    @Mock private MessageExtraAttachmentRepository extras;
    @Mock private ApplicationEventPublisher events;
    @Mock private CalmService calm;
    @Mock private ChatMediaQueries media;
    @Mock private com.memocat.mojilab.MojilabSentService mojilab;
    private MessageService service;

    private final User lou = user(1, "lou");
    private final User sam = user(2, "sam");

    private static User user(long id, String username) {
        User u = new User(username, "h", username);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    private static Message message(long id, User sender, String text) {
        Message m = new Message(sender, text, null);
        ReflectionTestUtils.setField(m, "id", id);
        ReflectionTestUtils.setField(m, "createdAt", Instant.parse("2026-01-01T10:00:00Z"));
        return m;
    }

    @BeforeEach
    void setUp() {
        service = new MessageService(messages, users, assets, reactions, extras, events, calm, mojilab);
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(users.findByUsername("sam")).thenReturn(Optional.of(sam));
    }

    @Test
    void myMessageIsDeletedForBothAtOnceAndItsWordsShowNowhere() {
        Message m = message(40, lou, "Je regrette ce message");
        when(messages.findById(40L)).thenReturn(Optional.of(m));

        MessageDto dto = service.delete("lou", 40L);

        assertThat(dto.deletedAt()).isNotNull();
        assertThat(dto.content()).isEmpty();
        assertThat(dto.attachment()).isNull();
        assertThat(dto.attachments()).isEmpty();
        verify(events).publishEvent(new MessageDeleted(40L, 1L, true)); // its notification goes too
        assertThat(m.getContent()).isEqualTo("Je regrette ce message"); // still whole for the undo
    }

    @Test
    void onlyItsSenderDeletesAndNeitherACallNorACloud() {
        when(messages.findById(40L)).thenReturn(Optional.of(message(40, lou, "à moi")));
        assertThatThrownBy(() -> service.delete("sam", 40L)).isInstanceOf(ForbiddenException.class);

        Message cloud = Message.thought(lou);
        ReflectionTestUtils.setField(cloud, "id", 41L);
        when(messages.findById(41L)).thenReturn(Optional.of(cloud));
        assertThatThrownBy(() -> service.delete("lou", 41L)).isInstanceOf(ContentValidationException.class);
        verify(events, never()).publishEvent(any());
    }

    @Test
    void takenBackWithinThirtySecondsItIsAsItWas() {
        Message m = message(40, lou, "Oups");
        m.delete(Instant.now().minusSeconds(10));
        when(messages.findById(40L)).thenReturn(Optional.of(m));

        MessageDto dto = service.restore("lou", 40L);

        assertThat(dto.deletedAt()).isNull();
        assertThat(dto.content()).isEqualTo("Oups");
    }

    @Test
    void afterThirtySecondsItIsTooLate() {
        Message m = message(40, lou, "Oups");
        m.delete(Instant.now().minusSeconds(31));
        when(messages.findById(40L)).thenReturn(Optional.of(m));

        assertThatThrownBy(() -> service.restore("lou", 40L)).isInstanceOf(ConflictException.class);
        assertThat(m.getDeletedAt()).isNotNull();
    }

    @Test
    void neitherEditedNorReactedToOnceDeleted() {
        Message m = message(40, lou, "Oups");
        m.delete(Instant.now());
        when(messages.findById(40L)).thenReturn(Optional.of(m));

        assertThatThrownBy(() -> service.edit("lou", 40L, "autre chose")).isInstanceOf(ContentValidationException.class);
        MessageReactionService reacting = new MessageReactionService(reactions, messages, users, events, calm, mojilab);
        assertThatThrownBy(() -> reacting.react("sam", 40L, "❤️")).isInstanceOf(ContentValidationException.class);
    }

    @Test
    void calmingThingsDownDeletingWaitsToo() {
        org.mockito.Mockito.doThrow(new ForbiddenException(ChatError.CALM_NOT_NOW)).when(calm).requireOpen();
        assertThatThrownBy(() -> service.delete("lou", 40L)).isInstanceOf(ForbiddenException.class);
        verify(messages, never()).findById(anyLong());
    }

    @Test
    void aReplyToADeletedMessageQuotesNothingOfIt() {
        Message m = message(40, lou, "secret");
        m.delete(Instant.now());

        ReplyPreviewDto quote = ReplyPreviewDto.from(m);

        assertThat(quote.deleted()).isTrue();
        assertThat(quote.excerpt()).isEmpty();
        assertThat(quote.attachmentId()).isNull();
    }

    @Test
    void thirtySecondsLaterItsWordsFilesAndReactionsGoForGood() {
        Asset photo = new Asset("k1", "p.jpg", "image/jpeg", 10, lou);
        ReflectionTestUtils.setField(photo, "id", 7L);
        Asset extra = new Asset("k2", "q.jpg", "image/jpeg", 10, lou);
        ReflectionTestUtils.setField(extra, "id", 8L);
        Message m = new Message(lou, "Regarde", photo);
        ReflectionTestUtils.setField(m, "id", 40L);
        Instant now = Instant.parse("2026-12-05T20:00:00Z");
        m.delete(now.minusSeconds(31));
        when(messages.findByDeletedAtBeforeAndWipedFalse(now.minus(MessageService.UNDO))).thenReturn(List.of(m));
        MessageExtraAttachment withIt = new MessageExtraAttachment(40L, extra, 1);
        when(extras.findByMessageIdInOrderByMessageIdAscPositionAsc(List.of(40L))).thenReturn(List.of(withIt));
        MessageReaction heart = new MessageReaction(40L, 2L, "❤️");
        when(reactions.findByMessageIdInOrderByCreatedAtAsc(List.of(40L))).thenReturn(List.of(heart));
        when(media.usedAnywhere(7L)).thenReturn(false);
        when(media.usedAnywhere(8L)).thenReturn(true); // also in an album

        new MessageWiper(messages, extras, reactions, assets, media, Clock.fixed(now, ZoneOffset.UTC)).wipeDue();

        assertThat(m.isWiped()).isTrue();
        assertThat(m.getContent()).isEmpty();
        assertThat(m.getAttachment()).isNull();
        verify(extras).deleteAll(List.of(withIt));
        verify(reactions).deleteAll(List.of(heart));
        verify(assets).deleteById(7L);
        verify(assets, never()).deleteById(8L);
    }
}
