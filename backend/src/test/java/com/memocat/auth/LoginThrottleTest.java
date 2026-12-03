package com.memocat.auth;

import com.memocat.domain.IpBan;
import com.memocat.domain.LoginEvent;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.User;
import com.memocat.repository.IpBanRepository;
import com.memocat.repository.LoginEventRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Predicate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The gates against the journal, kept in memory here as the database keeps it. */
class LoginThrottleTest {

    private Instant now = Instant.parse("2026-09-25T10:00:00Z");
    private final List<LoginEvent> journal = new ArrayList<>();
    private final Map<String, IpBan> banned = new HashMap<>();
    private LoginThrottle throttle;
    private int nextIp;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        LoginEventRepository events = mock(LoginEventRepository.class);
        when(events.save(any())).thenAnswer(i -> {
            journal.add(i.getArgument(0));
            return i.getArgument(0);
        });
        when(events.findFirstByUsernameKeyAndKindInOrderByAtDesc(anyString(), anyCollection()))
                .thenAnswer(i -> latest(name(i.getArgument(0)).and(kinds(i.getArgument(1)))));
        when(events.countByUsernameKeyAndKindInAndAtAfter(anyString(), anyCollection(), any()))
                .thenAnswer(i -> count(name(i.getArgument(0)).and(kinds(i.getArgument(1))).and(after(i.getArgument(2)))));
        when(events.findFirstByUsernameKeyAndKindInAndAtAfterOrderByAtDesc(anyString(), anyCollection(), any()))
                .thenAnswer(i -> latest(name(i.getArgument(0)).and(kinds(i.getArgument(1))).and(after(i.getArgument(2)))));
        when(events.countByIpAndKindInAndAtAfter(anyString(), anyCollection(), any()))
                .thenAnswer(i -> count(e -> i.getArgument(0).equals(e.getIp()),
                        kinds(i.getArgument(1)), after(i.getArgument(2))));
        IpBanRepository bans = mock(IpBanRepository.class);
        when(bans.findById(anyString())).thenAnswer(i -> Optional.ofNullable(banned.get(i.<String>getArgument(0))));
        when(bans.save(any())).thenAnswer(i -> {
            IpBan b = i.getArgument(0);
            banned.put(b.getIp(), b);
            return b;
        });
        throttle = new LoginThrottle(events, bans, new Clock() {
            @Override
            public ZoneOffset getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(java.time.ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return now;
            }
        });
    }

    private static Predicate<LoginEvent> name(String key) {
        return e -> key.equals(e.getUsernameKey());
    }

    private static Predicate<LoginEvent> kinds(Collection<Kind> kinds) {
        return e -> kinds.contains(e.getKind());
    }

    private static Predicate<LoginEvent> after(Instant at) {
        return e -> e.getAt().isAfter(at);
    }

    private Optional<LoginEvent> latest(Predicate<LoginEvent> p) {
        return journal.stream().filter(p).max(Comparator.comparing(LoginEvent::getAt));
    }

    @SafeVarargs
    private long count(Predicate<LoginEvent>... all) {
        return journal.stream().filter(e -> {
            for (Predicate<LoginEvent> p : all) {
                if (!p.test(e)) {
                    return false;
                }
            }
            return true;
        }).count();
    }

    /** Each from its own address (so the account's lock is seen apart from the address bans). */
    private ClientInfo someone() {
        return new ClientInfo("203.0.113." + (++nextIp), "Test/1.0");
    }

    private void fail(String username, int times) {
        for (int i = 0; i < times; i++) {
            throttle.failed(Kind.LOGIN_FAILED, username, null, someone());
            now = now.plusSeconds(1);
        }
    }

    private static User lou() {
        User u = new User("lou", "hash", "Lou");
        ReflectionTestUtils.setField(u, "id", 1L);
        return u;
    }

    @Test
    void aFewTyposDoNotLock() {
        fail("lou", 4);
        assertThat(throttle.refuses("lou", someone())).isFalse();
    }

    @Test
    void theLockGrowsFifteenMinutesThenAnHourThenADay() {
        fail("lou", 5);
        assertThat(throttle.refuses("lou", someone())).isTrue();
        assertThat(throttle.refuses("LOU ", someone())).as("the same name, however typed").isTrue();
        assertThat(throttle.refuses("sam", someone())).isFalse();
        now = now.plus(Duration.ofMinutes(15));
        assertThat(throttle.refuses("lou", someone())).isFalse();

        fail("lou", 5);
        now = now.plus(Duration.ofMinutes(59));
        assertThat(throttle.refuses("lou", someone())).isTrue();
        now = now.plus(Duration.ofMinutes(1));
        assertThat(throttle.refuses("lou", someone())).isFalse();

        fail("lou", 5);
        now = now.plus(Duration.ofHours(23));
        assertThat(throttle.refuses("lou", someone())).isTrue();
        now = now.plus(Duration.ofHours(1));
        assertThat(throttle.refuses("lou", someone())).isFalse();
        assertThat(journal).filteredOn(e -> e.getKind() == Kind.LOCKED).hasSize(4);
    }

    @Test
    void aSuccessClearsTheCountAPasswordChangeToo() {
        fail("lou", 4);
        throttle.succeeded(Kind.LOGIN_OK, lou(), someone());
        fail("lou", 4);
        assertThat(throttle.refuses("lou", someone())).isFalse();
        throttle.succeeded(Kind.PASSWORD_CHANGED, lou(), someone());
        fail("lou", 4);
        assertThat(throttle.refuses("lou", someone())).isFalse();
    }

    @Test
    void aNameNoAccountHasLocksAlikeSoTheAnswerTellsNothing() {
        for (int i = 0; i < 5; i++) {
            throttle.failed(Kind.UNKNOWN_USER, "ghost", null, someone());
        }
        assertThat(throttle.refuses("ghost", someone())).isTrue();
    }

    @Test
    void failuresAMonthOldAreForgotten() {
        fail("lou", 4);
        now = now.plus(Duration.ofDays(31));
        fail("lou", 1);
        assertThat(throttle.refuses("lou", someone())).isFalse();
    }

    @Test
    void anAddressWithTenFailuresInAnHourIsBannedADayWhateverTheNames() {
        ClientInfo bot = new ClientInfo("198.51.100.66", "curl/8");
        for (int i = 0; i < 10; i++) {
            throttle.failed(Kind.UNKNOWN_USER, "admin" + i, null, bot);
            now = now.plusSeconds(30);
        }
        assertThat(throttle.refuses("lou", bot)).isTrue();
        assertThat(throttle.refuses("sam", bot)).isTrue();
        assertThat(throttle.refuses("lou", someone())).isFalse();
        IpBan ban = banned.get("198.51.100.66");
        assertThat(ban.getFailures()).isEqualTo(10);
        assertThat(ban.getAttempts()).isEqualTo(2);
        assertThat(journal).filteredOn(e -> e.getKind() == Kind.IP_BANNED).hasSize(1);

        now = now.plus(Duration.ofDays(1));
        assertThat(throttle.refuses("lou", bot)).isFalse();
    }

    @Test
    void failuresSpreadOverMoreThanAnHourDoNotBan() {
        ClientInfo home = new ClientInfo("198.51.100.20", "Phone");
        for (int i = 0; i < 10; i++) {
            throttle.failed(Kind.UNKNOWN_USER, "name" + i, null, home);
            now = now.plus(Duration.ofMinutes(7));
        }
        assertThat(banned).isEmpty();
    }

    @Test
    void triesOnALockedAccountAreBlamedOnTheAddress() {
        fail("lou", 5);
        ClientInfo bot = new ClientInfo("198.51.100.77", "curl/8");
        for (int i = 0; i < 10; i++) {
            assertThat(throttle.refuses("lou", bot)).isTrue();
        }
        assertThat(banned).containsKey("198.51.100.77");
    }

    @Test
    void aPrivateAddressIsNeverBanned() {
        ClientInfo proxy = new ClientInfo("172.18.0.3", "Caddy");
        for (int i = 0; i < 30; i++) {
            throttle.failed(Kind.UNKNOWN_USER, "name" + i, null, proxy);
        }
        assertThat(banned).isEmpty();
        assertThat(throttle.refuses("lou", proxy)).isFalse();
    }

    @Test
    void lockTiers() {
        assertThat(LoginThrottle.lockFor(4)).isNull();
        assertThat(LoginThrottle.lockFor(5)).isEqualTo(Duration.ofMinutes(15));
        assertThat(LoginThrottle.lockFor(9)).isEqualTo(Duration.ofMinutes(15));
        assertThat(LoginThrottle.lockFor(10)).isEqualTo(Duration.ofHours(1));
        assertThat(LoginThrottle.lockFor(15)).isEqualTo(Duration.ofDays(1));
        assertThat(LoginThrottle.lockFor(40)).isEqualTo(Duration.ofDays(1));
    }

    @Test
    void publicAddressesOnly() {
        assertThat(LoginThrottle.isPublic("203.0.113.9")).isTrue();
        assertThat(LoginThrottle.isPublic("2a01:cb00:1234::1")).isTrue();
        for (String inside : new String[] {"127.0.0.1", "10.0.0.4", "172.18.0.3", "192.168.1.10", "100.64.0.1",
                "169.254.1.1", "::1", "fd00::1", "fe80::1", "0.0.0.0", "", "memocat.fr", "1.2.3.4; drop"}) {
            assertThat(LoginThrottle.isPublic(inside)).as(inside).isFalse();
        }
        assertThat(LoginThrottle.isPublic(null)).isFalse();
    }
}
