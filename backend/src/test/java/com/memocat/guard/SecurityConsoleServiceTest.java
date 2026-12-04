package com.memocat.guard;

import com.memocat.auth.IpBans;
import com.memocat.auth.LoginThrottle;
import com.memocat.domain.LoginEvent;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.User;
import com.memocat.guard.ConsoleDtos.EventDto;
import com.memocat.guard.ConsoleDtos.Overview;
import com.memocat.repository.IpBanRepository;
import com.memocat.repository.LoginEventRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ForbiddenException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SecurityConsoleServiceTest {

    private final Instant now = Instant.parse("2026-12-03T20:00:00Z");
    private final LoginEventRepository events = mock(LoginEventRepository.class);
    private final IpBanRepository bans = mock(IpBanRepository.class);
    private final LoginThrottle throttle = mock(LoginThrottle.class);
    private final UserRepository users = mock(UserRepository.class);
    private final com.memocat.auth.ThornStats thorns = mock(com.memocat.auth.ThornStats.class);
    private final GeoIp geo = mock(GeoIp.class);
    private final List<LoginEvent> journal = new ArrayList<>();
    private SecurityConsoleService console;
    private User ilya;
    private User anya;

    private static User user(long id, String username, String name, String hash) {
        User u = new User(username, hash, name);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    private LoginEvent event(long id, Instant at, Kind kind, String name, String detail) {
        LoginEvent e = new LoginEvent(at, kind, name, null, "198.51.100.7", "curl/8", detail);
        ReflectionTestUtils.setField(e, "id", id);
        journal.add(0, e);
        return e;
    }

    @BeforeEach
    void setUp() {
        ilya = user(1, "lou", "Ilya", "{pepper1}$2a$12$x");
        anya = user(2, "sam", "Anya", "$2a$10$y");
        when(users.findFirstByOrderByIdAsc()).thenReturn(Optional.of(ilya));
        when(users.findAll()).thenReturn(List.of(ilya, anya));
        when(events.countKindsSince(any())).thenReturn(List.of());
        when(events.namesSince(anyCollection(), any())).thenReturn(List.of());
        when(events.findFirstByKindInAndAtAfterOrderByIdDesc(anyCollection(), any())).thenReturn(Optional.empty());
        when(events.findFirstByOrderByIdDesc()).thenAnswer(i -> journal.stream().findFirst());
        when(events.findByIdLessThanOrderByIdDesc(anyLong(), any())).thenAnswer(i -> {
            long before = i.getArgument(0);
            int size = ((org.springframework.data.domain.Pageable) i.getArgument(1)).getPageSize();
            return journal.stream().filter(e -> e.getId() < before).limit(size).toList();
        });
        Clock clock = Clock.fixed(now, ZoneOffset.UTC);
        console = new SecurityConsoleService(events, bans, mock(IpBans.class), throttle, users,
                mock(com.memocat.auth.BadAddresses.class), mock(com.memocat.repository.TrustedDeviceRepository.class),
                mock(com.memocat.repository.DeviceRequestRepository.class), thorns, geo, clock);
    }

    @Test
    void whereTheyStoppedPerDoorOverAPeriod() {
        when(events.countKindsSince(now.minus(java.time.Duration.ofHours(1)))).thenReturn(List.of(
                new Object[] {Kind.TRAP, 3L}, new Object[] {Kind.IP_BANNED, 1L}, new Object[] {Kind.LOCKED, 2L},
                new Object[] {Kind.UNKNOWN_USER, 4L}, new Object[] {Kind.LOGIN_FAILED, 1L}, new Object[] {Kind.LOGIN_OK, 2L},
                new Object[] {Kind.HONEYTOKEN, 1L}));
        when(bans.attemptsSince(now.minus(java.time.Duration.ofHours(1)))).thenReturn(12L);
        when(thorns.since(any())).thenReturn(new com.memocat.auth.ThornStats.Totals(0, 0));
        when(thorns.since(now.minus(java.time.Duration.ofHours(1)))).thenReturn(new com.memocat.auth.ThornStats.Totals(40, 900));

        ConsoleDtos.Stops s = console.stops("1h");

        assertThat(s.period()).isEqualTo("1h");
        assertThat(s.since()).isEqualTo(now.minus(java.time.Duration.ofHours(1)));
        assertThat(List.of(s.trap(), s.sentinel(), s.quicksand(), s.lock(), s.password(), s.inside()))
                .containsExactly(3L, 1L, 12L, 2L, 5L, 2L);
        assertThat(List.of(s.maze(), s.drip(), s.honeytoken())).as("what the thorns cost them").containsExactly(40L, 900L, 1L);
        assertThat(console.stops(null).period()).isEqualTo("24h");
        assertThat(console.stops("7d").since()).isEqualTo(now.minus(java.time.Duration.ofDays(7)));
        assertThatThrownBy(() -> console.stops("1y")).isInstanceOf(com.memocat.web.ContentValidationException.class);
    }

    private LoginEvent from(long id, Kind kind, String name, String ip) {
        LoginEvent e = new LoginEvent(now, kind, name, null, ip, "MemoChat/36 (Android)", null);
        ReflectionTestUtils.setField(e, "id", id);
        return e;
    }

    @Test
    void whereTheyCameFromAndACountryNeverSeen() {
        when(geo.locate("89.160.20.112")).thenReturn(new GeoIp.Place("DE", "Allemagne", "Berlin"));
        when(geo.locate("81.2.69.160")).thenReturn(new GeoIp.Place("FR", "France", "Paris"));
        when(geo.locate("81.2.69.161")).thenReturn(new GeoIp.Place("FR", "France", "Paris"));
        // Ilya came in from France only, in the 90 days before (and once from a place unknown).
        when(events.ipsBetween(eq("lou"), eq(Kind.LOGIN_OK), eq(now.minus(java.time.Duration.ofDays(90))), eq(now), any()))
                .thenReturn(List.of("81.2.69.160", "81.2.69.161", "10.0.0.1"));

        EventDto berlin = console.toDto(from(1, Kind.LOGIN_OK, "lou", "89.160.20.112"));
        assertThat(berlin.location()).isEqualTo("Berlin, Allemagne");
        assertThat(berlin.unusual()).isTrue();
        assertThat(console.toDto(from(2, Kind.DEVICE_PENDING, "lou", "89.160.20.112")).unusual())
                .as("the right password from an unknown device, from there").isTrue();

        EventDto paris = console.toDto(from(3, Kind.LOGIN_OK, "lou", "81.2.69.160"));
        assertThat(paris.location()).isEqualTo("Paris, France");
        assertThat(paris.unusual()).isFalse();

        assertThat(console.toDto(from(4, Kind.LOGIN_OK, "sam", "89.160.20.112")).unusual())
                .as("no login known before: not unusual").isFalse();
        EventDto robot = console.toDto(from(5, Kind.TRAP, null, "89.160.20.112"));
        assertThat(robot.location()).as("robots are placed too").isEqualTo("Berlin, Allemagne");
        assertThat(robot.unusual()).isFalse();
        assertThat(console.toDto(from(6, Kind.LOGIN_FAILED, "lou", "89.160.20.112")).unusual())
                .as("only the ways in").isFalse();
        EventDto unknown = console.toDto(from(7, Kind.LOGIN_OK, "lou", "8.8.8.8"));
        assertThat(unknown.location()).isNull();
        assertThat(unknown.unusual()).as("place unknown: never unusual").isFalse();
    }

    @Test
    void theReportsReadTheLatestLinesOldestFirst() {
        LoginEvent a = event(1, now.minusSeconds(30), Kind.TRAP, null, "/.env");
        LoginEvent b = event(2, now.minusSeconds(20), Kind.UNKNOWN_USER, "admin", null);
        LoginEvent c = event(3, now.minusSeconds(10), Kind.LOGIN_OK, "lou", null);
        when(events.findByAtAfterOrderByIdDesc(eq(now.minusSeconds(3600)), any())).thenReturn(List.of(c, b, a));
        assertThat(console.since(now.minusSeconds(3600))).extracting(EventDto::id).containsExactly(1L, 2L, 3L);

        when(events.countKindsSince(now.minusSeconds(3600))).thenReturn(List.of(new Object[] {Kind.LOGIN_OK, 2L},
                new Object[] {Kind.UNKNOWN_USER, 4L}, new Object[] {Kind.TRAP, 1L}, new Object[] {Kind.IP_BANNED, 1L}));
        assertThat(console.totals(now.minusSeconds(3600))).isEqualTo(new SecurityReport.Totals(2, 4, 2));
    }

    @Test
    void onlyAccountNumberOne() {
        console.requireGuardian("lou");
        assertThatThrownBy(() -> console.requireGuardian("sam")).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> console.requireGuardian(null)).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void eachLineInTheConsolesWords() {
        EventDto failed = console.toDto(event(1, now, Kind.LOGIN_FAILED, "sam", null));
        assertThat(failed.severity()).isEqualTo("warning");
        assertThat(failed.result()).isEqualTo("refused");
        assertThat(failed.door()).isEqualTo("password");
        assertThat(failed.account()).isEqualTo("Anya");
        assertThat(failed.device()).isEqualTo("Robot (curl)");

        EventDto trap = console.toDto(event(2, now, Kind.TRAP, null, "/wp-login.php"));
        assertThat(trap.door()).isEqualTo("trap");
        assertThat(trap.result()).isEqualTo("blocked");
        assertThat(trap.detail()).isEqualTo("/wp-login.php");
        assertThat(console.toDto(event(3, now, Kind.IP_BANNED, null, "piège /wp-login.php")).door()).isEqualTo("trap");
        assertThat(console.toDto(event(4, now, Kind.IP_BANNED, null, "10 échecs en 1 h")).door()).isEqualTo("sentinel");
        assertThat(console.toDto(event(4, now, Kind.IP_BANNED, null, "faux identifiant (connexion)")).door()).isEqualTo("trap");
        assertThat(console.toDto(event(4, now, Kind.HONEYTOKEN, null, "connexion")).door()).isEqualTo("trap");
        assertThat(console.toDto(event(4, now, Kind.HONEYTOKEN, null, "connexion")).result()).isEqualTo("blocked");
        EventDto held = console.toDto(event(4, now, Kind.LOGIN_HELD, "sam", "adresse bannie"));
        assertThat(held.door()).as("one of ours held at the door, before the password").isEqualTo("sentinel");
        assertThat(held.result()).isEqualTo("blocked");
        assertThat(held.account()).isEqualTo("Anya");

        assertThat(console.toDto(event(5, now, Kind.LOCKED, "sam", null)).severity()).as("one of ours").isEqualTo("critical");
        assertThat(console.toDto(event(6, now, Kind.LOCKED, "admin", null)).severity()).as("a robot's guess").isEqualTo("warning");
        assertThat(console.toDto(event(7, now, Kind.PASSWORD_CHANGED, "lou", null)).severity()).isEqualTo("critical");
        assertThat(console.toDto(event(7, now, Kind.PASSWORD_CHANGED, "lou", null)).door()).as("an action on our account: the token's door").isEqualTo("token");
        assertThat(console.toDto(event(7, now, Kind.LOGOUT_ALL, "lou", null)).door()).isEqualTo("token");
        assertThat(console.toDto(event(7, now, Kind.PASSWORD_CHANGE_FAILED, "lou", null)).door()).as("bounced off the password").isEqualTo("password");
        assertThat(console.toDto(event(8, now, Kind.LOGIN_OK, "lou", null)).severity()).isEqualTo("info");
        assertThat(console.toDto(event(9, now, Kind.LOGIN_OK, "lou", null)).account()).isEqualTo("Ilya");
    }

    @Test
    void theJournalByPagesFromTheLatest() {
        for (long id = 1; id <= 7; id++) {
            event(id, now.minusSeconds(100 - id), id % 2 == 0 ? Kind.LOGIN_OK : Kind.UNKNOWN_USER, "x" + id, null);
        }
        var first = console.events(null, 3, null);
        assertThat(first.items()).extracting(EventDto::id).containsExactly(7L, 6L, 5L);
        assertThat(first.nextBefore()).isEqualTo(5L);
        var last = console.events(3L, 3, null);
        assertThat(last.items()).extracting(EventDto::id).containsExactly(2L, 1L);
        assertThat(last.nextBefore()).isNull();
        assertThat(console.events(null, 10, "info").items()).extracting(EventDto::id).containsExactly(6L, 4L, 2L);
        assertThat(console.events(null, 500, null).items()).hasSize(7);
    }

    @Test
    void calmWhenNothingHappened() {
        Overview o = console.overview();
        assertThat(o.state()).isEqualTo("calm");
        assertThat(o.summary()).isEqualTo("Rien à signaler en 24 h");
        assertThat(o.gates()).extracting(ConsoleDtos.Gate::id)
                .containsExactly("tunnel", "trap", "sentinel", "lock", "device", "password", "token");
        assertThat(o.gates().get(5).figure()).isEqualTo("1/2 comptes poivrés");
        assertThat(o.gates().get(5).status()).isEqualTo("warn");
        assertThat(o.now().trustedDevices()).isZero();
        assertThat(o.now().pendingRequests()).isZero();
        assertThat(o.gates().get(4).status()).as("trusted devices: on").isEqualTo("on");
        assertThat(o.gates().get(4).figure()).isEqualTo("0 appareil de confiance");
    }

    @Test
    void watchfulWhenRobotsWereRepelled() {
        when(events.countKindsSince(any())).thenReturn(List.of(new Object[] {Kind.UNKNOWN_USER, 9L},
                new Object[] {Kind.TRAP, 2L}, new Object[] {Kind.LOGIN_OK, 3L}));
        when(bans.countByUntilAfter(now)).thenReturn(2L);
        Overview o = console.overview();
        assertThat(o.state()).isEqualTo("watch");
        assertThat(o.summary()).isEqualTo("11 essais repoussés en 24 h · 2 adresses bannies");
        assertThat(o.last24h().success()).isEqualTo(3);
        assertThat(o.last24h().blocked()).isEqualTo(2);
        assertThat(o.repelled30d()).isEqualTo(11);
    }

    @Test
    void alertWhenSomethingWasDoneToOneOfOurAccounts() {
        LoginEvent changed = event(40, now.minusSeconds(240), Kind.PASSWORD_CHANGED, "sam", null);
        when(events.findFirstByKindInAndAtAfterOrderByIdDesc(anyCollection(), any())).thenReturn(Optional.of(changed));
        Overview o = console.overview();
        assertThat(o.state()).isEqualTo("alert");
        assertThat(o.summary()).isEqualTo("Mot de passe de Anya changé il y a 4 min : c'était vous ?");
    }

    @Test
    void alertWhenOneOfOurAccountsIsLocked() {
        when(events.namesSince(anyCollection(), any())).thenReturn(List.of("sam", "admin"));
        when(throttle.lockedUntil(anyString(), any())).thenReturn(now.plusSeconds(600));
        LoginEvent locked = event(41, now.minusSeconds(60), Kind.LOCKED, "sam", null);
        when(events.findFirstByKindInAndAtAfterOrderByIdDesc(anyCollection(), any()))
                .thenAnswer(i -> ((java.util.Collection<?>) i.getArgument(0)).contains(Kind.LOCKED)
                        ? Optional.of(locked) : Optional.empty());
        Overview o = console.overview();
        assertThat(o.state()).isEqualTo("alert");
        assertThat(o.summary()).isEqualTo("Le compte de Anya est verrouillé : quelqu'un insiste");
        assertThat(o.now().lockedNames()).isEqualTo(2);
    }
}
