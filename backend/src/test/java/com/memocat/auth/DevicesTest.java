package com.memocat.auth;

import com.memocat.chat.LiveSockets;
import com.memocat.domain.DeviceRequest;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.TrustedDevice;
import com.memocat.domain.User;
import com.memocat.live.LiveEvents;
import com.memocat.repository.DeviceRequestRepository;
import com.memocat.repository.TrustedDeviceRepository;
import com.memocat.repository.UserRepository;
import com.memocat.security.TokenGate;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.web.TooSoonException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Trusted devices: the number, the yes, the wrong number, « ce n'est pas moi », removing one. */
class DevicesTest {

    private static final Instant NOW = Instant.parse("2026-12-03T22:00:00Z");
    private static final ClientInfo NEWCOMER = new ClientInfo("198.51.100.9", "Mozilla/5.0 (Linux; Android 15; wv)");

    private final TrustedDeviceRepository devices = mock(TrustedDeviceRepository.class);
    private final DeviceRequestRepository requests = mock(DeviceRequestRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final SecurityJournal journal = mock(SecurityJournal.class);
    private final IpBans bans = mock(IpBans.class);
    private final TokenGate tokens = mock(TokenGate.class);
    private final LiveSockets sockets = mock(LiveSockets.class);
    private final SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
    private final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
    private final Devices service = new Devices(devices, requests, users, journal, bans, tokens, sockets, messaging,
            events, Clock.fixed(NOW, ZoneOffset.UTC));

    private User ilya;
    private User anya;

    private static User user(long id, String username, String name) {
        User u = new User(username, "h", name);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    private DeviceRequest request(long id, User account, int code) {
        DeviceRequest r = new DeviceRequest(account, Devices.hash("s" + id), "MemoChat · Android", NEWCOMER.ip(),
                NEWCOMER.userAgent(), code, "12," + code + ",83", NOW.minusSeconds(30), NOW.plus(Devices.WAIT));
        ReflectionTestUtils.setField(r, "id", id);
        when(requests.findById(id)).thenReturn(Optional.of(r));
        return r;
    }

    @BeforeEach
    void accounts() {
        ilya = user(1, "ilya", "Ilya");
        anya = user(2, "anya", "Anya");
        when(users.findByUsername("ilya")).thenReturn(Optional.of(ilya));
        when(users.findByUsername("anya")).thenReturn(Optional.of(anya));
        when(users.findFirstByOrderByIdAsc()).thenReturn(Optional.of(ilya));
        when(users.findAll()).thenReturn(List.of(ilya, anya));
        when(requests.save(any())).thenAnswer(i -> i.getArgument(0));
        when(devices.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void theRightPasswordFromANewDeviceGivesANumberAndTellsTheTrustedOnes() {
        Devices.Asked asked = service.ask(anya, NEWCOMER, "MemoChat", null);

        ArgumentCaptor<DeviceRequest> saved = ArgumentCaptor.forClass(DeviceRequest.class);
        verify(requests).save(saved.capture());
        DeviceRequest r = saved.getValue();
        assertThat(asked.code()).isBetween(10, 99).isEqualTo(r.getCode());
        assertThat(Devices.numbers(r.getChoices())).hasSize(3).doesNotHaveDuplicates().contains(asked.code());
        assertThat(r.getSecretHash()).isEqualTo(Devices.hash(asked.secret())).isNotEqualTo(asked.secret());
        assertThat(r.getLabel()).isEqualTo("MemoChat · Android");
        assertThat(asked.expiresAt()).isEqualTo(NOW.plus(Devices.WAIT));
        verify(journal).record(NOW, Kind.DEVICE_PENDING, "anya", 2L, NEWCOMER, "MemoChat · Android");
        // Anya's devices and the guardian's: refreshed, and notified.
        verify(messaging).convertAndSendToUser(eq("anya"), eq(Devices.QUEUE), any());
        verify(messaging).convertAndSendToUser(eq("ilya"), eq(Devices.QUEUE), any());
        ArgumentCaptor<Object> notices = ArgumentCaptor.forClass(Object.class);
        verify(events, times(2)).publishEvent(notices.capture());
        assertThat(notices.getAllValues()).extracting(n -> ((LiveEvents.Notice) n).recipientId()).containsExactly(2L, 1L);
    }

    @Test
    void aDeviceWithItsOwnKeyKeepsItAndAskingAgainReplacesTheEarlierRequest() {
        String own = "k".repeat(43);

        Devices.Asked asked = service.ask(ilya, NEWCOMER, "WuOS · Pixel 8", own);

        assertThat(asked.secret()).isEqualTo(own);
        var order = org.mockito.Mockito.inOrder(requests);
        order.verify(requests).forgetSecret(Devices.hash(own));
        order.verify(requests).save(any());
        // A key not shaped like one (too short, odd characters) is not used: one is made.
        assertThat(service.ask(ilya, NEWCOMER, null, "short").secret()).hasSize(43).isNotEqualTo("short");
        assertThat(service.ask(ilya, NEWCOMER, null, "k".repeat(42) + "/").secret()).doesNotContain("/");
    }

    @Test
    void atMostThreeRequestsWaitAtOnce() {
        when(requests.countByUserIdAndStatusAndExpiresAtAfter(2L, DeviceRequest.Status.PENDING, NOW)).thenReturn(3L);

        assertThatThrownBy(() -> service.ask(anya, NEWCOMER, null, null)).isInstanceOf(TooSoonException.class);
        verify(requests, never()).save(any());
    }

    @Test
    void theRightNumberTrustsTheNewDeviceWithItsOwnSecret() {
        DeviceRequest r = request(5, anya, 47);
        when(requests.decide(5, DeviceRequest.Status.APPROVED, NOW, 2L)).thenReturn(1);

        assertThat(service.approve("anya", 5, 47)).isEqualTo(Devices.Decision.APPROVED);

        ArgumentCaptor<TrustedDevice> trusted = ArgumentCaptor.forClass(TrustedDevice.class);
        verify(devices).save(trusted.capture());
        assertThat(trusted.getValue().getSecretHash()).isEqualTo(r.getSecretHash());
        assertThat(trusted.getValue().getUser()).isSameAs(anya);
        verify(journal).record(eq(NOW), eq(Kind.DEVICE_APPROVED), eq("anya"), eq(2L), eq(NEWCOMER),
                eq("MemoChat · Android, validé par Anya"));
    }

    @Test
    void aWrongNumberRefusesWithoutBanning() {
        request(5, anya, 47);
        when(requests.decide(5, DeviceRequest.Status.REFUSED, NOW, 2L)).thenReturn(1);

        assertThat(service.approve("anya", 5, 12)).isEqualTo(Devices.Decision.WRONG_NUMBER);

        verify(devices, never()).save(any());
        verify(journal).record(eq(NOW), eq(Kind.DEVICE_REFUSED), eq("anya"), eq(2L), eq(NEWCOMER), any());
        verify(bans, never()).ban(any(), any(), any(), org.mockito.ArgumentMatchers.anyInt());
    }

    @Test
    void notMeRefusesAndBansTheAddressAWeek() {
        request(5, anya, 47);
        when(requests.decide(5, DeviceRequest.Status.REFUSED, NOW, 2L)).thenReturn(1);

        service.refuse("anya", 5);

        verify(bans).ban(NEWCOMER, "appareil refusé", IpBans.TRAP_BAN, 1);
        verify(journal).record(NOW, Kind.DEVICE_REFUSED, "anya", 2L, NEWCOMER, "« ce n'est pas moi » (Anya)");
    }

    @Test
    void theGuardianMayDecideForAnyaButAnyaNotForTheGuardian() {
        request(5, anya, 47);
        when(requests.decide(5, DeviceRequest.Status.APPROVED, NOW, 1L)).thenReturn(1);
        assertThat(service.approve("ilya", 5, 47)).isEqualTo(Devices.Decision.APPROVED);

        request(6, ilya, 33);
        assertThatThrownBy(() -> service.approve("anya", 6, 33)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.refuse("anya", 6)).isInstanceOf(ResourceNotFoundException.class);
        verify(requests, never()).decide(eq(6L), any(), any(), any());
    }

    @Test
    void aRequestDecidedOrRunOutCannotBeDecidedAgain() {
        DeviceRequest old = new DeviceRequest(anya, "x", "l", null, null, 47, "12,47,83", NOW.minusSeconds(900),
                NOW.minusSeconds(300));
        ReflectionTestUtils.setField(old, "id", 8L);
        when(requests.findById(8L)).thenReturn(Optional.of(old));
        assertThatThrownBy(() -> service.approve("anya", 8, 47)).isInstanceOf(ContentValidationException.class);

        request(9, anya, 47);
        when(requests.decide(9, DeviceRequest.Status.APPROVED, NOW, 2L)).thenReturn(0); // decided meanwhile
        assertThatThrownBy(() -> service.approve("anya", 9, 47)).isInstanceOf(ContentValidationException.class);
        verify(devices, never()).save(any());
    }

    @Test
    void theNewDeviceIsLetInOnceThenNeverAgainWithTheSameRequest() {
        DeviceRequest r = request(5, anya, 47);
        ReflectionTestUtils.setField(r, "status", DeviceRequest.Status.APPROVED);
        when(requests.findBySecretHash(Devices.hash("s5"))).thenReturn(Optional.of(r));
        TrustedDevice d = new TrustedDevice(anya, r.getSecretHash(), r.getLabel(), NOW);
        ReflectionTestUtils.setField(d, "id", 11L);
        when(devices.findBySecretHashAndUserId(r.getSecretHash(), 2L)).thenReturn(Optional.of(d));
        when(requests.claim(5)).thenReturn(1, 0);

        Devices.Waited first = service.waitFor("s5");
        Devices.Waited again = service.waitFor("s5");

        assertThat(first.status()).isEqualTo("approved");
        assertThat(first.user()).isSameAs(anya);
        assertThat(first.deviceId()).isEqualTo(11L);
        assertThat(again.status()).isEqualTo("expired");
        assertThat(again.user()).isNull();
    }

    @Test
    void waitingRunOutRefusedOrUnknown() {
        DeviceRequest r = request(5, anya, 47);
        when(requests.findBySecretHash(Devices.hash("s5"))).thenReturn(Optional.of(r));
        assertThat(service.waitFor("s5").status()).isEqualTo("waiting");

        ReflectionTestUtils.setField(r, "status", DeviceRequest.Status.REFUSED);
        assertThat(service.waitFor("s5").status()).isEqualTo("refused");

        ReflectionTestUtils.setField(r, "status", DeviceRequest.Status.PENDING);
        ReflectionTestUtils.setField(r, "expiresAt", NOW.minusSeconds(1));
        assertThat(service.waitFor("s5").status()).isEqualTo("expired");

        assertThat(service.waitFor("nope").status()).isEqualTo("expired");
        assertThat(service.waitFor(null).status()).isEqualTo("expired");
        verify(requests, never()).claim(anyLong());
    }

    @Test
    void removingADeviceEndsItsTokensAndLiveConnectionAtOnce() {
        TrustedDevice d = new TrustedDevice(anya, "h1", "Chrome sur Windows", NOW);
        ReflectionTestUtils.setField(d, "id", 11L);
        when(devices.findById(11L)).thenReturn(Optional.of(d));
        when(devices.removeOwned(11, 2)).thenReturn(1);

        service.remove("anya", 11);

        verify(tokens).forgetDevice(11L);
        verify(sockets).closeAllOf("anya");
        verify(journal).record(eq(NOW), eq(Kind.DEVICE_REMOVED), eq("anya"), eq(2L), any(), eq("Chrome sur Windows"));
    }

    @Test
    void nobodyRemovesSomeoneElsesDevice() {
        TrustedDevice d = new TrustedDevice(anya, "h1", "Chrome sur Windows", NOW);
        ReflectionTestUtils.setField(d, "id", 11L);
        when(devices.findById(11L)).thenReturn(Optional.of(d));

        assertThatThrownBy(() -> service.remove("ilya", 11)).isInstanceOf(ResourceNotFoundException.class);
        verify(devices, never()).removeOwned(anyLong(), anyLong());
        verify(tokens, never()).forgetDevice(anyLong());
    }

    @Test
    void aDeviceIsRecognisedOnlyByItsSecretOnItsAccount() {
        TrustedDevice d = new TrustedDevice(anya, Devices.hash("k"), "l", NOW.minusSeconds(3600));
        when(devices.findBySecretHashAndUserId(Devices.hash("k"), 2L)).thenReturn(Optional.of(d));

        assertThat(service.recognise(anya, "k")).isSameAs(d);
        assertThat(d.getLastSeenAt()).isEqualTo(NOW);
        assertThat(service.recognise(anya, "other")).isNull();
        assertThat(service.recognise(anya, null)).isNull();
        assertThat(service.trusts(anya, "k")).isTrue();
        assertThat(service.trusts(ilya, "k")).isFalse();
        assertThat(service.trusts(null, "k")).isFalse();
    }

    @Test
    void namesAndNumbers() {
        assertThat(Devices.label("MemoChat", "Mozilla/5.0 (Linux; Android 15; wv) Chrome/131")).isEqualTo("MemoChat · Android");
        assertThat(Devices.label(null, "Mozilla/5.0 (Windows NT 10.0) Chrome/131")).isEqualTo("Chrome sur Windows");
        assertThat(Devices.label("WuOS · Pixel 8", "okhttp/4.12")).as("the name it gives itself").isEqualTo("WuOS · Pixel 8");
        assertThat(Devices.label(" a\n\tb ", null)).isEqualTo("a b");
        assertThat(Devices.label("x".repeat(80), null)).hasSize(60).endsWith("…");
        assertThat(Devices.label(null, null)).isEqualTo("Inconnu");
        for (int i = 0; i < 200; i++) {
            int code = 10 + i % 90;
            List<Integer> choices = Devices.numbers(Devices.choices(code));
            assertThat(choices).hasSize(3).doesNotHaveDuplicates().contains(code).allMatch(n -> n >= 10 && n <= 99);
        }
        assertThat(Devices.newSecret()).hasSize(43).isNotEqualTo(Devices.newSecret());
        assertThat(Devices.hash("k")).hasSize(64).isEqualTo(Devices.hash("k"));
    }
}
