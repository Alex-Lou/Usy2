package com.memocat.call;

import com.memocat.call.dto.CallSignal;
import com.memocat.chat.MessageService;
import com.memocat.domain.Message;
import com.memocat.domain.User;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ConflictException;
import com.memocat.web.ForbiddenException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class CallServiceTest {

    @Mock private MessageRepository messages;
    @Mock private UserRepository users;
    @Mock private MessageService messageService;
    @Mock private com.memocat.chat.CalmService calm; // 🕊️ off unless a test turns it on
    @Mock private ApplicationEventPublisher events;

    private final MutableClock clock = new MutableClock(Instant.parse("2026-12-01T20:00:00Z"));
    private CallService calls;
    private User lou;
    private User anya;

    @BeforeEach
    void setUp() {
        calls = new CallService(messages, users, messageService, events, calm, clock);
        lou = user(1, "lou");
        anya = user(2, "anya");
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        when(users.findByUsername("anya")).thenReturn(Optional.of(anya));
        when(messages.save(any(Message.class))).thenAnswer(inv -> {
            Message m = inv.getArgument(0);
            ReflectionTestUtils.setField(m, "id", 50L);
            ReflectionTestUtils.setField(m, "createdAt", clock.now);
            return m;
        });
    }

    @Test
    void aCallRingsOnTheOtherPhone() {
        when(messages.findByCallStateIn(anyCollection())).thenReturn(List.of());

        calls.start("lou", true);

        ArgumentCaptor<Message> saved = ArgumentCaptor.forClass(Message.class);
        verify(messages).save(saved.capture());
        assertThat(saved.getValue().getKind()).isEqualTo(Message.CALL);
        assertThat(saved.getValue().getCallState()).isEqualTo(Message.RINGING);
        assertThat(saved.getValue().getCallVideo()).isTrue();
        verify(events).publishEvent(new CallRinging(1L, "lou", 50L, true));
        verify(events).publishEvent(any(CallChanged.class)); // shown on both screens
    }

    @Test
    void oneCallAtATime() {
        Message ringing = call(anya, Message.RINGING);
        when(messages.findByCallStateIn(anyCollection())).thenReturn(List.of(ringing));

        assertThatThrownBy(() -> calls.start("lou", false)).isInstanceOf(ConflictException.class);
        verify(messages, never()).save(any());
    }

    @Test
    void onlyTheOneCalledPicksUpOrDeclines() {
        Message call = call(lou, Message.RINGING);

        assertThatThrownBy(() -> calls.answer("lou", 50L)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> calls.decline("lou", 50L)).isInstanceOf(ForbiddenException.class);

        calls.answer("anya", 50L);
        assertThat(call.getCallState()).isEqualTo(Message.ONGOING);
        assertThat(call.getAnsweredAt()).isEqualTo(clock.now);
        assertThatThrownBy(() -> calls.answer("anya", 50L)).isInstanceOf(ConflictException.class); // not twice
    }

    @Test
    void declinedThenHangingUpChangesNothing() {
        Message call = call(lou, Message.RINGING);

        calls.decline("anya", 50L);
        calls.end("lou", 50L);

        assertThat(call.getCallState()).isEqualTo(Message.DECLINED);
        verify(events, never()).publishEvent(any(CallMissed.class));
    }

    @Test
    void hangingUpBeforeAnAnswerIsAMissedCall() {
        Message call = call(lou, Message.RINGING);

        calls.end("lou", 50L);

        assertThat(call.getCallState()).isEqualTo(Message.MISSED);
        verify(events).publishEvent(new CallMissed(1L, "lou", 50L, false));
    }

    @Test
    void aCallKeepsItsLength() {
        Message call = call(lou, Message.RINGING);
        calls.answer("anya", 50L);
        clock.now = clock.now.plusSeconds(4 * 60 + 12);

        calls.end("anya", 50L);

        assertThat(call.getCallState()).isEqualTo(Message.ENDED);
        assertThat(call.getCallEndedAt()).isEqualTo(call.getAnsweredAt().plusSeconds(252));
    }

    @Test
    void nobodyPicksUpWithin45Seconds() {
        Message call = call(lou, Message.RINGING);
        when(messages.findByCallStateIn(anyCollection())).thenReturn(List.of(call));

        clock.now = clock.now.plus(CallService.RING).minusSeconds(1);
        calls.sweep();
        assertThat(call.getCallState()).isEqualTo(Message.RINGING);

        clock.now = clock.now.plusSeconds(2);
        calls.sweep();
        assertThat(call.getCallState()).isEqualTo(Message.MISSED);
        verify(events, atLeastOnce()).publishEvent(any(CallMissed.class));
    }

    @Test
    void aCallWhosePhonesAreGoneEndsAtTheirLastSign() {
        Message call = call(lou, Message.RINGING);
        calls.answer("anya", 50L);
        when(messages.findByCallStateIn(anyCollection())).thenReturn(List.of(call));
        clock.now = clock.now.plusSeconds(60);
        calls.alive("lou", 50L);
        Instant lastSign = clock.now;

        clock.now = clock.now.plus(CallService.SILENT).minusSeconds(1);
        calls.sweep();
        assertThat(call.getCallState()).isEqualTo(Message.ONGOING); // still within the grace

        clock.now = clock.now.plusSeconds(2);
        calls.sweep();
        assertThat(call.getCallState()).isEqualTo(Message.ENDED);
        assertThat(call.getCallEndedAt()).isEqualTo(lastSign);
    }

    @Test
    void signalsPassOnlyDuringACallStampedWithTheirSender() {
        Message call = call(lou, Message.RINGING);

        CallSignal passed = calls.relay("anya", new CallSignal(50L, "offer", "{\"sdp\":\"x\"}", 99L));
        assertThat(passed.from()).isEqualTo(2L); // never what the phone claimed

        call.closeCall(Message.ENDED, clock.now);
        assertThatThrownBy(() -> calls.relay("anya", new CallSignal(50L, "ice", "{}", null))).isInstanceOf(ConflictException.class);
    }

    @Test
    void whatTheCallerSaysWhileItRingsIsKeptForTheOneCalled() {
        Message call = call(lou, Message.RINGING);
        calls.relay("lou", new CallSignal(50L, "offer", "{\"sdp\":\"o\"}", null));
        calls.relay("lou", new CallSignal(50L, "ice", "{\"candidate\":\"c1\"}", null));
        calls.relay("lou", new CallSignal(50L, "camera", "on", null)); // not a way to connect: not kept
        calls.relay("anya", new CallSignal(50L, "ice", "{\"candidate\":\"mine\"}", null)); // the one called: not kept

        assertThat(calls.early("anya", 50L)).extracting(CallSignal::type).containsExactly("offer", "ice");
        assertThat(calls.early("anya", 50L).get(0).from()).isEqualTo(1L);
        assertThatThrownBy(() -> calls.early("lou", 50L)).as("only the one called").isInstanceOf(ForbiddenException.class);

        call.pickUp(clock.now);
        calls.relay("lou", new CallSignal(50L, "ice", "{\"candidate\":\"late\"}", null)); // live now: not kept
        assertThat(calls.early("anya", 50L)).hasSize(2);

        calls.end("anya", 50L);
        assertThat(calls.early("anya", 50L)).as("forgotten once over").isEmpty();
    }

    @Test
    void whatIsKeptIsBounded() {
        call(lou, Message.RINGING);
        for (int i = 0; i < CallService.EARLY_AT_MOST + 20; i++) {
            calls.relay("lou", new CallSignal(50L, "ice", "{\"candidate\":\"c" + i + "\"}", null));
        }
        assertThat(calls.early("anya", 50L)).hasSize(CallService.EARLY_AT_MOST);
    }

    private Message call(User caller, String state) {
        Message call = Message.call(caller, false);
        ReflectionTestUtils.setField(call, "id", 50L);
        ReflectionTestUtils.setField(call, "createdAt", clock.now);
        ReflectionTestUtils.setField(call, "callState", state);
        when(messages.findById(50L)).thenReturn(Optional.of(call));
        return call;
    }

    private static User user(long id, String username) {
        User u = new User(username, "h", username);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    private static final class MutableClock extends Clock {
        Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
