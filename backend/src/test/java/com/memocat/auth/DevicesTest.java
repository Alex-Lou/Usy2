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
import com.memocat.web.ForbiddenException;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.web.TooSoonException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Duration;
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
    private final LoginThrottle throttle = mock(LoginThrottle.class);
    private final Devices service = new Devices(devices, requests, users, journal, bans, tokens, sockets, messaging,
            events, mock(com.memocat.guard.GeoIp.class), throttle, Clock.fixed(NOW, ZoneOffset.UTC));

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
        when(requests.save(any())).thenAnswer(i -> {
            DeviceRequest saved = i.getArgument(0);
            if (saved.getId() == null) {
                ReflectionTestUtils.setField(saved, "id", 99L); // as the database gives one
            }
            return saved;
        });
        when(devices.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void theRightPasswordFromANewDeviceAsksIlyaYesOrNoWithoutANumber() {
        Devices.Asked asked = service.ask(anya, NEWCOMER, "MemoChat", null);

        ArgumentCaptor<DeviceRequest> saved = ArgumentCaptor.forClass(DeviceRequest.class);
        verify(requests).save(saved.capture());
        DeviceRequest r = saved.getValue();
        assertThat(asked.code()).as("no number to show any more").isNull();
        assertThat(r.getCode()).isZero();
        assertThat(r.getChoices()).isEmpty();
        assertThat(r.getSecretHash()).isEqualTo(Devices.hash(asked.secret())).isNotEqualTo(asked.secret());
        assertThat(r.getLabel()).isEqualTo("MemoChat · Android");
        assertThat(asked.expiresAt()).isEqualTo(NOW.plus(Devices.WAIT));
        verify(journal).record(NOW, Kind.DEVICE_PENDING, "anya", 2L, NEWCOMER, "MemoChat · Android");
        assertThat(asked.approver()).as("Anya's new device: he says yes, never shown by his name").isEqualTo("Cybwu");
        // Only the guardian: refreshed, and notified.
        verify(messaging).convertAndSendToUser(eq("ilya"), eq(Devices.QUEUE), any());
        verify(messaging, never()).convertAndSendToUser(eq("anya"), any(), any());
        ArgumentCaptor<Object> notice = ArgumentCaptor.forClass(Object.class);
        verify(events, org.mockito.Mockito.atLeastOnce()).publishEvent(notice.capture());
        LiveEvents.Notice n = notice.getAllValues().stream().filter(LiveEvents.Notice.class::isInstance)
                .map(LiveEvents.Notice.class::cast).findFirst().orElseThrow();
        assertThat(notice.getAllValues()).as("and his MemoChat rings like an alarm")
                .anyMatch(e -> e instanceof Devices.EntryAsked a && a.requestId() == 99L && a.guardianId() == 1L
                        && a.title().equals("Anya veut entrer"));
        assertThat(n.recipientId()).isEqualTo(1L);
        assertThat(n.body()).isEqualTo("🔐 Un nouvel appareil veut entrer sur le compte d'Anya : laisse-le entrer, ou refuse.");
        assertThat(service.ask(ilya, NEWCOMER, null, null).approver()).as("his own: no one else").isNull();
    }

    @Test
    void wrongManyTimesANumberShowsOnBothScreensButNeverHasToBePicked() {
        when(throttle.failuresInARow("anya")).thenReturn((long) LoginThrottle.FIRST_LOCK);

        Devices.Asked asked = service.ask(anya, NEWCOMER, "MemoChat", null, Devices.LOCKED);

        ArgumentCaptor<DeviceRequest> saved = ArgumentCaptor.forClass(DeviceRequest.class);
        verify(requests).save(saved.capture());
        DeviceRequest r = saved.getValue();
        assertThat(asked.code()).as("on her screen").isBetween(10, 99).isEqualTo(r.getCode());
        assertThat(r.getChoices()).as("nothing to pick").isEmpty();
        when(requests.findByUserIdInAndStatusAndExpiresAtAfterOrderByCreatedAtAsc(any(), eq(DeviceRequest.Status.PENDING),
                eq(NOW))).thenReturn(List.of(r));
        assertThat(service.list("ilya", null).requests()).singleElement()
                .satisfies(v -> assertThat(v.check()).as("on his").isEqualTo(asked.code()));

        // Once fewer: no number.
        when(throttle.failuresInARow("anya")).thenReturn((long) LoginThrottle.FIRST_LOCK - 1);
        assertThat(service.ask(anya, NEWCOMER, "MemoChat", null).code()).isNull();
    }

    @Test
    void herRightPasswordTrustsANewDeviceAtOnceAndLiftsTheBanOfHerAddress() {
        Devices.Adopted fresh = service.admit(anya, NEWCOMER, "MemoChat", null, null);

        ArgumentCaptor<TrustedDevice> saved = ArgumentCaptor.forClass(TrustedDevice.class);
        verify(devices).save(saved.capture());
        assertThat(saved.getValue().getUser()).isSameAs(anya);
        assertThat(saved.getValue().getSecretHash()).isEqualTo(Devices.hash(fresh.secret()));
        verify(journal).record(NOW, Kind.DEVICE_APPROVED, "anya", 2L, NEWCOMER, "MemoChat · Android, entrée directe : bon mot de passe");
        verify(bans, never()).lift(any());
        verify(requests, never()).save(any()); // nothing for Ilya to decide

        // Already hers, stopped at the door: no second device, the ban of her address lifted.
        String hers = "h".repeat(43);
        TrustedDevice known = new TrustedDevice(anya, Devices.hash(hers), "MemoChat · Android", NOW.minusSeconds(60));
        when(devices.findBySecretHashAndUserId(Devices.hash(hers), 2L)).thenReturn(Optional.of(known));
        assertThat(service.admit(anya, NEWCOMER, "MemoChat", hers, "adresse bannie").device()).isSameAs(known);
        verify(devices).save(any()); // still the one above only
        verify(bans).lift(NEWCOMER.ip());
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
    void anyaStoppedOnHerOwnDeviceAsksIlyaWithoutANumber() {
        String hers = "h".repeat(43);
        when(devices.findBySecretHashAndUserId(Devices.hash(hers), 2L))
                .thenReturn(Optional.of(new TrustedDevice(anya, Devices.hash(hers), "MemoChat · Android", NOW)));

        Devices.Asked asked = service.ask(anya, NEWCOMER, "MemoChat", hers, "adresse bannie");

        ArgumentCaptor<DeviceRequest> saved = ArgumentCaptor.forClass(DeviceRequest.class);
        verify(requests).save(saved.capture());
        assertThat(saved.getValue().getChoices()).as("only yes or no").isEmpty();
        assertThat(saved.getValue().getReason()).isEqualTo("adresse bannie");
        assertThat(asked.code()).isNull();
        assertThat(asked.reason()).isEqualTo("adresse bannie");
        verify(journal).record(NOW, Kind.HELP_ASKED, "anya", 2L, NEWCOMER, "adresse bannie · MemoChat · Android");
        ArgumentCaptor<Object> notice = ArgumentCaptor.forClass(Object.class);
        verify(events, org.mockito.Mockito.atLeastOnce()).publishEvent(notice.capture());
        assertThat(notice.getAllValues()).anyMatch(e -> e instanceof Devices.EntryAsked a && a.body().equals("MemoChat · Android · adresse bannie"));
        assertThat(notice.getAllValues().stream().filter(LiveEvents.Notice.class::isInstance)
                .map(LiveEvents.Notice.class::cast).findFirst().orElseThrow().body())
                .isEqualTo("🔐 Anya veut entrer : bloquée (adresse bannie), son mot de passe est bon. Touche pour décider.");
    }

    @Test
    void askingAgainWhileItWaitsGetsTheSameRequestToldOnce() {
        String hers = "h".repeat(43);
        DeviceRequest waiting = new DeviceRequest(anya, Devices.hash(hers), "MemoChat · Android", NEWCOMER.ip(),
                NEWCOMER.userAgent(), 0, "", NOW.minusSeconds(60), NOW.plus(Duration.ofMinutes(9)), "mot de passe refusé 2 fois");
        when(requests.findBySecretHash(Devices.hash(hers))).thenReturn(Optional.of(waiting));

        Devices.Asked asked = service.ask(anya, NEWCOMER, "MemoChat", hers, "mot de passe refusé 3 fois");

        assertThat(asked.reason()).isEqualTo("mot de passe refusé 2 fois");
        assertThat(asked.expiresAt()).isEqualTo(NOW.plus(Duration.ofMinutes(9)));
        verify(requests, never()).save(any());
        verify(events, never()).publishEvent(any());
    }

    @Test
    void ilyasYesLetsHerInWithoutANumberAndLiftsTheBanOfHerAddress() {
        DeviceRequest r = new DeviceRequest(anya, Devices.hash("s9"), "MemoChat · Android", NEWCOMER.ip(),
                NEWCOMER.userAgent(), 0, "", NOW.minusSeconds(30), NOW.plus(Devices.WAIT), "adresse bannie");
        ReflectionTestUtils.setField(r, "id", 9L);
        when(requests.findById(9L)).thenReturn(Optional.of(r));
        when(requests.decide(9, DeviceRequest.Status.APPROVED, NOW, 1L)).thenReturn(1);
        when(devices.findBySecretHashAndUserId(Devices.hash("s9"), 2L))
                .thenReturn(Optional.of(new TrustedDevice(anya, Devices.hash("s9"), "MemoChat · Android", NOW)));

        service.approve("ilya", 9);

        verify(devices, never()).save(any()); // already hers
        verify(bans).lift(NEWCOMER.ip());
        verify(events).publishEvent(new Devices.EntryClosed(9L, 1L)); // its alarm stops wherever it rings
        verify(journal).record(NOW, Kind.DEVICE_APPROVED, "anya", 2L, NEWCOMER, "MemoChat · Android, entrée accordée par Ilya");
    }

    @Test
    void evenARequestOfBeforeWithANumberIsLetInWithoutIt() {
        request(6, anya, 47);
        when(requests.decide(6, DeviceRequest.Status.APPROVED, NOW, 1L)).thenReturn(1);

        service.approve("ilya", 6);

        verify(requests, never()).decide(anyLong(), eq(DeviceRequest.Status.REFUSED), any(), any());
        verify(devices).save(any());
    }

    @Test
    void ilyaIsNeverAskedForHisOwnAccount() {
        assertThat(service.helpable(anya)).isTrue();
        assertThat(service.helpable(ilya)).isFalse();
        assertThat(service.helpable(null)).isFalse();
    }

    @Test
    void atMostThreeRequestsWaitAtOnce() {
        when(requests.countByUserIdAndStatusAndExpiresAtAfter(2L, DeviceRequest.Status.PENDING, NOW)).thenReturn(3L);

        assertThatThrownBy(() -> service.ask(anya, NEWCOMER, null, null)).isInstanceOf(TooSoonException.class);
        verify(requests, never()).save(any());
    }

    @Test
    void letInTrustsTheNewDeviceWithItsOwnSecret() {
        DeviceRequest r = request(5, anya, 47);
        when(requests.decide(5, DeviceRequest.Status.APPROVED, NOW, 1L)).thenReturn(1);

        service.approve("ilya", 5);

        ArgumentCaptor<TrustedDevice> trusted = ArgumentCaptor.forClass(TrustedDevice.class);
        verify(devices).save(trusted.capture());
        assertThat(trusted.getValue().getSecretHash()).isEqualTo(r.getSecretHash());
        assertThat(trusted.getValue().getUser()).isSameAs(anya);
        verify(journal).record(eq(NOW), eq(Kind.DEVICE_APPROVED), eq("anya"), eq(2L), eq(NEWCOMER),
                eq("MemoChat · Android, validé par Ilya"));
    }

    @Test
    void notMeRefusesAndBansTheAddressAWeek() {
        request(5, anya, 47);
        when(requests.decide(5, DeviceRequest.Status.REFUSED, NOW, 1L)).thenReturn(1);

        service.refuse("ilya", 5);

        verify(bans).ban(NEWCOMER, "appareil refusé", IpBans.TRAP_BAN, 1);
        verify(journal).record(NOW, Kind.DEVICE_REFUSED, "anya", 2L, NEWCOMER, "« ce n'est pas moi » (Ilya)");
    }

    @Test
    void onlyTheGuardianDecidesEvenForHerOwnDevices() {
        request(5, anya, 47);
        assertThatThrownBy(() -> service.approve("anya", 5)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> service.refuse("anya", 5)).isInstanceOf(ForbiddenException.class);
        verify(requests, never()).decide(anyLong(), any(), any(), any());

        when(requests.decide(5, DeviceRequest.Status.APPROVED, NOW, 1L)).thenReturn(1);
        service.approve("ilya", 5);
        verify(requests).decide(5, DeviceRequest.Status.APPROVED, NOW, 1L);
    }

    @Test
    void onlyTheGuardianSeesTheDevicesOfBothAccountsHisFirst() {
        TrustedDevice hers = new TrustedDevice(anya, "h2", "MemoCat · Android", NOW);
        ReflectionTestUtils.setField(hers, "id", 12L);
        TrustedDevice his = new TrustedDevice(ilya, "h1", "MemoChat · Android", NOW);
        ReflectionTestUtils.setField(his, "id", 11L);
        when(devices.findByUserIdOrderByLastSeenAtDesc(1L)).thenReturn(List.of(his));
        when(devices.findByUserIdOrderByLastSeenAtDesc(2L)).thenReturn(List.of(hers));
        DeviceRequest r = request(5, anya, 47);
        when(requests.findByUserIdInAndStatusAndExpiresAtAfterOrderByCreatedAtAsc(any(), eq(DeviceRequest.Status.PENDING),
                eq(NOW))).thenReturn(List.of(r));

        Devices.View forAnya = service.list("anya", null);
        assertThat(forAnya.manager()).isFalse();
        assertThat(forAnya.devices()).isEmpty();
        assertThat(forAnya.requests()).isEmpty();

        Devices.View forIlya = service.list("ilya", 11L);
        assertThat(forIlya.manager()).isTrue();
        assertThat(forIlya.devices()).extracting(Devices.DeviceView::account).containsExactly("Ilya", "Anya");
        assertThat(forIlya.devices()).extracting(Devices.DeviceView::current).containsExactly(true, false);
        assertThat(forIlya.requests()).singleElement().satisfies(v -> {
            assertThat(v.account()).isEqualTo("Anya");
            assertThat(v.mine()).isFalse();
            assertThat(v.choices()).as("no number any more, even for a request of before").isEmpty();
            assertThat(v.needsCode()).as("the screens of before then show the two buttons").isFalse();
            assertThat(v.newDevice()).isTrue();
            assertThat(v.check()).as("a request of before: its number, to read only").isEqualTo(47);
        });
    }

    @Test
    void aRequestDecidedOrRunOutCannotBeDecidedAgain() {
        DeviceRequest old = new DeviceRequest(anya, "x", "l", null, null, 47, "12,47,83", NOW.minusSeconds(900),
                NOW.minusSeconds(300));
        ReflectionTestUtils.setField(old, "id", 8L);
        when(requests.findById(8L)).thenReturn(Optional.of(old));
        assertThatThrownBy(() -> service.approve("ilya", 8)).isInstanceOf(ContentValidationException.class);

        request(9, anya, 47);
        when(requests.decide(9, DeviceRequest.Status.APPROVED, NOW, 1L)).thenReturn(0); // decided meanwhile
        assertThatThrownBy(() -> service.approve("ilya", 9)).isInstanceOf(ContentValidationException.class);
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
    void theGuardianRemovesAnyasDeviceItsTokensAndLiveConnectionEndAtOnce() {
        TrustedDevice d = new TrustedDevice(anya, "h1", "Chrome sur Windows", NOW);
        ReflectionTestUtils.setField(d, "id", 11L);
        when(devices.findById(11L)).thenReturn(Optional.of(d));
        when(users.findById(2L)).thenReturn(Optional.of(anya));
        when(devices.removeOwned(11, 2)).thenReturn(1);

        service.remove("ilya", 11);

        verify(tokens).forgetDevice(11L);
        verify(sockets).closeAllOf("anya");
        verify(journal).record(eq(NOW), eq(Kind.DEVICE_REMOVED), eq("anya"), eq(2L), any(),
                eq("Chrome sur Windows, retiré par Ilya"));
    }

    @Test
    void nobodyElseRemovesADevice() {
        assertThatThrownBy(() -> service.remove("anya", 11)).isInstanceOf(ForbiddenException.class);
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
    void namesAndKeys() {
        assertThat(Devices.label("MemoChat", "Mozilla/5.0 (Linux; Android 15; wv) Chrome/131")).isEqualTo("MemoChat · Android");
        assertThat(Devices.label("Mojilab", "Mozilla/5.0 (Linux; Android 15; wv) Chrome/131")).isEqualTo("Mojilab · Android");
        assertThat(Devices.label(null, "Mozilla/5.0 (Windows NT 10.0) Chrome/131")).isEqualTo("Chrome sur Windows");
        assertThat(Devices.label("WuOS · Pixel 8", "okhttp/4.12")).as("the name it gives itself").isEqualTo("WuOS · Pixel 8");
        assertThat(Devices.label(" a\n\tb ", null)).isEqualTo("a b");
        assertThat(Devices.label("x".repeat(80), null)).hasSize(60).endsWith("…");
        assertThat(Devices.label(null, null)).isEqualTo("Inconnu");
        assertThat(Devices.newSecret()).hasSize(43).isNotEqualTo(Devices.newSecret());
        assertThat(Devices.hash("k")).hasSize(64).isEqualTo(Devices.hash("k"));
        assertThat(Devices.of("Anya")).isEqualTo("d'Anya");
        assertThat(Devices.of("Ilya")).isEqualTo("d'Ilya");
        assertThat(Devices.of("Lou")).isEqualTo("de Lou");
    }

    @Test
    void aDeviceRenewingItsConnectionMustHoldTheSecretOfTheDeviceItNames() {
        TrustedDevice d = new TrustedDevice(anya, Devices.hash("k"), "MemoChat · Android", NOW.minusSeconds(3600));
        org.springframework.test.util.ReflectionTestUtils.setField(d, "id", 5L);
        when(devices.findBySecretHashAndUserId(Devices.hash("k"), 2L)).thenReturn(Optional.of(d));

        assertThat(service.holds(anya, 5L, "k")).isTrue();
        assertThat(d.getLastSeenAt()).as("seen now").isEqualTo(NOW);
        assertThat(service.holds(anya, 6L, "k")).as("the secret of another of her devices").isFalse();
        assertThat(service.holds(anya, 5L, "other")).isFalse();
        assertThat(service.holds(anya, 5L, null)).isFalse();
        assertThat(service.holds(anya, 5L, " ")).isFalse();
    }
}
