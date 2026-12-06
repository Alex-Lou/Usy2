package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.memocat.domain.MojilabSent;
import com.memocat.domain.User;
import com.memocat.repository.MessageReactionRepository;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.MojilabSentRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.web.TooSoonException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** (⚗) A sticker sent: frozen, named by a short code, read by its maker, and by the other once its maker put it in the conversation. */
@ExtendWith(MockitoExtension.class)
class MojilabSentServiceTest {

    @Mock private MojilabSentRepository sent;
    @Mock private MessageRepository messages;
    @Mock private MessageReactionRepository reactions;
    @Mock private UserRepository users;

    private final ObjectMapper json = new ObjectMapper();
    private final User lou = user(1, "lou", "Ilya");
    private final User sam = user(2, "sam", "Anya");
    private final User guest = user(3, "guest", "Quelqu'un");
    private MojilabSentService service;

    private static User user(long id, String username, String name) {
        User u = new User(username, "hash", name);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    private JsonNode sticker() {
        return json.readTree("{\"v\":1,\"kind\":\"sticker\",\"mat\":\"gummy\",\"hue\":345,\"glow\":false,\"neon\":false,\"shadow\":true,\"anim\":\"beat\","
                + "\"items\":[{\"k\":\"fill\",\"l\":\"mat\",\"p\":[2048,1000,2200,1200,1900,1200],\"w\":0}]}");
    }

    @BeforeEach
    void setUp() {
        service = new MojilabSentService(sent, messages, reactions, users, json, Clock.fixed(Instant.parse("2026-12-06T14:00:00Z"), ZoneOffset.UTC));
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(users.findByUsername("sam")).thenReturn(Optional.of(sam));
        lenient().when(users.findByUsername("guest")).thenReturn(Optional.of(guest));
        lenient().when(sent.save(any())).thenAnswer(i -> {
            MojilabSent s = i.getArgument(0);
            ReflectionTestUtils.setField(s, "id", 1_000_000L);
            return s;
        });
    }

    private MojilabSent stored() {
        MojilabSent s = new MojilabSent(sam, "{\"v\":1}", 1, Instant.parse("2026-12-06T13:00:00Z"));
        ReflectionTestUtils.setField(s, "id", 1_000_000L);
        return s;
    }

    @Test
    void aStickerSentGetsAShortCodeThatFitsAReaction() {
        String code = service.send("sam", sticker()).code();
        assertThat(code).isEqualTo("⚗lfls");
        assertThat(MojilabCode.isCode(code)).isTrue();
        assertThat(code.codePointCount(0, code.length())).isLessThanOrEqualTo(16);
        assertThat(MojilabCode.idOf(code)).isEqualTo(1_000_000L);
    }

    @Test
    void aKaomojiIsSentAsItsTextNotHere() {
        JsonNode kao = json.readTree("{\"v\":1,\"kind\":\"kao\",\"text\":\"(◕ᴗ◕)\",\"hue\":155,\"life\":\"blink\",\"exit\":null,\"look\":\"neon\"}");
        assertThatThrownBy(() -> service.send("sam", kao)).isInstanceOf(ContentValidationException.class);
    }

    @Test
    void theOneWhoSentItReadsIt() {
        when(sent.findById(1_000_000L)).thenReturn(Optional.of(stored()));
        assertThat(service.read("sam", "⚗lfls").recipe().get("v").intValue()).isEqualTo(1);
    }

    @Test
    void theOtherReadsItOnceItsMakerSaidItInTheConversation() {
        when(sent.findById(1_000_000L)).thenReturn(Optional.of(stored()));
        when(messages.existsBySenderIdAndContentAndDeletedAtIsNull(2L, "⚗lfls")).thenReturn(true);
        assertThat(service.read("lou", "⚗lfls").code()).isEqualTo("⚗lfls");
    }

    @Test
    void theOtherReadsItOnceItsMakerReactedWithIt() {
        when(sent.findById(1_000_000L)).thenReturn(Optional.of(stored()));
        when(reactions.existsByUserIdAndEmoji(2L, "⚗lfls")).thenReturn(true);
        assertThat(service.read("lou", "⚗lfls").code()).isEqualTo("⚗lfls");
    }

    /** Regression: its code said or reacted by someone else than its maker opens nothing to a third one. */
    @Test
    void aThirdOneCannotReadItThroughSomeoneElsesMessageOrReaction() {
        when(sent.findById(1_000_000L)).thenReturn(Optional.of(stored()));
        assertThatThrownBy(() -> service.read("guest", "⚗lfls")).isInstanceOf(ResourceNotFoundException.class);
        verify(messages).existsBySenderIdAndContentAndDeletedAtIsNull(2L, "⚗lfls"); // only its maker's
        verify(reactions).existsByUserIdAndEmoji(2L, "⚗lfls");
    }

    @Test
    void onlyItsMakerMaySayItsCode() {
        when(sent.findById(1_000_000L)).thenReturn(Optional.of(stored()));
        assertThatThrownBy(() -> service.requireOwn(lou, " ⚗lfls ")).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.requireOwn(lou, "⚗zzzz")).isInstanceOf(ResourceNotFoundException.class);
        service.requireOwn(lou, "Coucou ⚗lfls"); // words, not a sticker: nothing to check
        service.requireOwn(sam, "⚗lfls");
    }

    @Test
    void tooManyCopiesInADayIsStopped() {
        when(sent.countBySenderIdAndCreatedAtAfter(2L, Instant.parse("2026-12-05T14:00:00Z")))
                .thenReturn((long) MojilabSentService.MAX_PER_DAY);
        assertThatThrownBy(() -> service.send("sam", sticker())).isInstanceOf(ConflictException.class);
    }

    @Test
    void copiesNeverSentGoAfterAWeek() {
        MojilabSent never = stored();
        MojilabSent shown = new MojilabSent(sam, "{\"v\":1}", 1, Instant.parse("2026-11-29T10:00:00Z"));
        ReflectionTestUtils.setField(shown, "id", 2L);
        when(sent.findByCreatedAtBetween(Instant.parse("2026-11-28T14:00:00Z"), Instant.parse("2026-11-29T14:00:00Z")))
                .thenReturn(List.of(never, shown));
        lenient().when(reactions.existsByUserIdAndEmoji(2L, "⚗2")).thenReturn(true);

        service.purgeWaiting();

        verify(sent).deleteAll(List.of(never));
    }

    @Test
    void notInTheConversationItIsNotFound() {
        when(sent.findById(1_000_000L)).thenReturn(Optional.of(stored()));
        assertThatThrownBy(() -> service.read("guest", "⚗lfls")).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.read("lou", "pas un code")).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void sendingInALoopIsStopped() {
        for (int i = 0; i < MojilabSentService.SENDS_PER_MINUTE; i++) {
            service.send("sam", sticker());
        }
        assertThatThrownBy(() -> service.send("sam", sticker())).isInstanceOf(TooSoonException.class);
    }
}
