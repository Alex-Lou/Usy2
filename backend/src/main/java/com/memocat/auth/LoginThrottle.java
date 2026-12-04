package com.memocat.auth;

import com.memocat.domain.LoginEvent;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.User;
import com.memocat.repository.LoginEventRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.Locale;
import java.util.Set;

/**
 * The gates in front of the passwords, written down in the security journal (login_event), so a
 * restart forgets nothing:
 * <ul>
 * <li>an account (or a name typed, even one no account has: the answer never tells which names
 * exist) locks after 5 failures since its last success: 15 minutes, after 10: an hour, after 15
 * and more: a day; tries while it is locked are refused without a password check;</li>
 * <li>an address with 10 failures within an hour, all accounts together, is banned (see IpBans:
 * a week, then a month, then a year for a repeat offender): every try refused, only counted.</li>
 * </ul>
 * Each method writes in its own transaction: a failure is kept even though the request then fails.
 */
@Component
public class LoginThrottle {

    static final String TOO_MANY = "Trop d'essais : réessaie plus tard.";

    static final int FIRST_LOCK = 5;
    static final int SECOND_LOCK = 10;
    static final int THIRD_LOCK = 15;
    /** Failures older than this, with no success since, no longer count. */
    static final Duration MEMORY = Duration.ofDays(30);

    static final int IP_FAILURES = 10;
    static final Duration IP_WINDOW = Duration.ofHours(1);
    static final Duration IP_BAN = Duration.ofDays(1);

    static final Duration JOURNAL_KEPT = Duration.ofDays(90);
    /** Tries in a row: the failures since the last success, in this window (see #failuresInARow). */
    static final Duration IN_A_ROW = Duration.ofMinutes(15);

    public static final Set<Kind> FAILURES = EnumSet.of(Kind.LOGIN_FAILED, Kind.UNKNOWN_USER, Kind.PASSWORD_CHANGE_FAILED);
    static final Set<Kind> SUCCESSES = EnumSet.of(Kind.LOGIN_OK, Kind.PASSWORD_CHANGED);
    /** What an address is blamed for: the failures, and the tries on a locked account. */
    static final Set<Kind> IP_BLAME = EnumSet.of(Kind.LOGIN_FAILED, Kind.UNKNOWN_USER, Kind.PASSWORD_CHANGE_FAILED,
            Kind.LOCKED);

    private final LoginEventRepository events;
    private final SecurityJournal journal;
    private final IpBans bans;
    private final Clock clock;

    @Autowired
    public LoginThrottle(LoginEventRepository events, SecurityJournal journal, IpBans bans) {
        this(events, journal, bans, Clock.systemUTC());
    }

    LoginThrottle(LoginEventRepository events, SecurityJournal journal, IpBans bans, Clock clock) {
        this.events = events;
        this.journal = journal;
        this.bans = bans;
        this.clock = clock;
    }

    /**
     * @return true when this try must be refused without looking at the password: its address is
     * banned (counted on the ban) or the name is locked (written down, and blamed on the address).
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean refuses(String username, ClientInfo client) {
        return refuses(username, client, false);
    }

    /**
     * As above; {@code trustedDevice}: the try comes from one of the account's trusted devices, so
     * its address being banned (a robot sharing a phone network's address) does not stop it. A
     * locked account still does.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean refuses(String username, ClientInfo client, boolean trustedDevice) {
        Instant now = clock.instant();
        if (!trustedDevice && bans.isBanned(client.ip())) {
            bans.refusedOnce(client.ip());
            return true;
        }
        String key = key(username);
        if (lockedUntil(key, now) == null) {
            return false;
        }
        record(now, Kind.LOCKED, key, null, client);
        blame(client, now);
        return true;
    }

    /** A wrong password (or a name no account has): written down, the address maybe banned. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void failed(Kind kind, String username, User user, ClientInfo client) {
        Instant now = clock.instant();
        record(now, kind, key(username), user == null ? null : user.getId(), client);
        blame(client, now);
    }

    /** An answer typed into the trap's questions (see AuthService#trapAnswer): written down, nothing else. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void trapAnswered(String username, ClientInfo client, String detail) {
        journal.record(clock.instant(), Kind.TRAP, key(username), null, client, detail);
    }

    /** A way in that worked (or a logout everywhere): written down; a success clears the failures. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void succeeded(Kind kind, User user, ClientInfo client) {
        record(clock.instant(), kind, key(user.getUsername()), user.getId(), client);
    }

    /** This name's failures since its last success, within the last {@link #IN_A_ROW} (Anya stuck: see AuthService). */
    public long failuresInARow(String username) {
        String key = key(username);
        Instant now = clock.instant();
        Instant since = events.findFirstByUsernameKeyAndKindInOrderByAtDesc(key, SUCCESSES)
                .map(LoginEvent::getAt)
                .filter(at -> at.isAfter(now.minus(IN_A_ROW)))
                .orElse(now.minus(IN_A_ROW));
        return events.countByUsernameKeyAndKindInAndAtAfter(key, FAILURES, since);
    }

    /** Whether this name is locked now (nothing written). */
    public boolean isLocked(String username) {
        return lockedUntil(key(username), clock.instant()) != null;
    }

    /** Until when this name is locked, or null. */
    public Instant lockedUntil(String key, Instant now) {
        Instant since = events.findFirstByUsernameKeyAndKindInOrderByAtDesc(key, SUCCESSES)
                .map(LoginEvent::getAt)
                .filter(at -> at.isAfter(now.minus(MEMORY)))
                .orElse(now.minus(MEMORY));
        long failures = events.countByUsernameKeyAndKindInAndAtAfter(key, FAILURES, since);
        Duration lock = lockFor(failures);
        if (lock == null) {
            return null;
        }
        Instant until = events.findFirstByUsernameKeyAndKindInAndAtAfterOrderByAtDesc(key, FAILURES, since)
                .map(e -> e.getAt().plus(lock))
                .orElse(null);
        return until != null && now.isBefore(until) ? until : null;
    }

    /** How long a name stays locked after its last failure, or null: not locked. */
    static Duration lockFor(long failures) {
        if (failures >= THIRD_LOCK) {
            return Duration.ofDays(1);
        }
        if (failures >= SECOND_LOCK) {
            return Duration.ofHours(1);
        }
        if (failures >= FIRST_LOCK) {
            return Duration.ofMinutes(15);
        }
        return null;
    }

    private void blame(ClientInfo client, Instant now) {
        String ip = client.ip();
        if (!IpBans.isPublic(ip)) {
            return;
        }
        long failures = events.countByIpAndKindInAndAtAfter(ip, IP_BLAME, now.minus(IP_WINDOW));
        if (failures >= IP_FAILURES) {
            bans.ban(client, failures + " échecs en 1 h", IP_BAN, (int) failures);
        }
    }

    private void record(Instant at, Kind kind, String key, Long userId, ClientInfo client) {
        journal.record(at, kind, key, userId, client, null);
    }

    /** The journal kept 90 days, ended bans 90 days too (for repeat offenders). Every night. */
    @Scheduled(cron = "0 17 4 * * *")
    @Transactional
    public void forgetOld() {
        events.deleteOlderThan(clock.instant().minus(JOURNAL_KEPT));
        bans.forgetOld();
    }

    static String key(String username) {
        if (username == null) {
            return "";
        }
        String key = username.trim().toLowerCase(Locale.ROOT);
        return key.length() > 64 ? key.substring(0, 64) : key;
    }
}
