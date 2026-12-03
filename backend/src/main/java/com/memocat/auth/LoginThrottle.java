package com.memocat.auth;

import com.memocat.domain.IpBan;
import com.memocat.domain.LoginEvent;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.User;
import com.memocat.repository.IpBanRepository;
import com.memocat.repository.LoginEventRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.net.InetAddress;
import java.net.UnknownHostException;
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
 * <li>an address with 10 failures within an hour, all accounts together, is banned for a day:
 * every try refused, only counted. Never a private one (a proxy wrongly seen as the visitor
 * must not lock everyone out).</li>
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

    static final Set<Kind> FAILURES = EnumSet.of(Kind.LOGIN_FAILED, Kind.UNKNOWN_USER, Kind.PASSWORD_CHANGE_FAILED);
    static final Set<Kind> SUCCESSES = EnumSet.of(Kind.LOGIN_OK, Kind.PASSWORD_CHANGED);
    /** What an address is blamed for: the failures, and the tries on a locked account. */
    static final Set<Kind> IP_BLAME = EnumSet.of(Kind.LOGIN_FAILED, Kind.UNKNOWN_USER, Kind.PASSWORD_CHANGE_FAILED,
            Kind.LOCKED);

    private final LoginEventRepository events;
    private final IpBanRepository bans;
    private final Clock clock;

    @Autowired
    public LoginThrottle(LoginEventRepository events, IpBanRepository bans) {
        this(events, bans, Clock.systemUTC());
    }

    LoginThrottle(LoginEventRepository events, IpBanRepository bans, Clock clock) {
        this.events = events;
        this.bans = bans;
        this.clock = clock;
    }

    /**
     * @return true when this try must be refused without looking at the password: its address is
     * banned (counted on the ban) or the name is locked (written down, and blamed on the address).
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean refuses(String username, ClientInfo client) {
        Instant now = clock.instant();
        IpBan ban = client.ip() == null ? null : bans.findById(client.ip()).filter(b -> now.isBefore(b.getUntil())).orElse(null);
        if (ban != null) {
            ban.refusedOnce();
            bans.save(ban);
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

    /** A way in that worked (or a logout everywhere): written down; a success clears the failures. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void succeeded(Kind kind, User user, ClientInfo client) {
        record(clock.instant(), kind, key(user.getUsername()), user.getId(), client);
    }

    /** Until when this name is locked, or null. */
    Instant lockedUntil(String key, Instant now) {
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
        if (!isPublic(ip)) {
            return;
        }
        long failures = events.countByIpAndKindInAndAtAfter(ip, IP_BLAME, now.minus(IP_WINDOW));
        if (failures < IP_FAILURES) {
            return;
        }
        IpBan ban = bans.findById(ip).orElse(null);
        if (ban != null && now.isBefore(ban.getUntil())) {
            return;
        }
        if (ban == null) {
            ban = new IpBan(ip, now, now.plus(IP_BAN), (int) failures);
        } else {
            ban.renew(now, now.plus(IP_BAN), (int) failures);
        }
        bans.save(ban);
        record(now, Kind.IP_BANNED, null, null, client);
    }

    private void record(Instant at, Kind kind, String key, Long userId, ClientInfo client) {
        events.save(new LoginEvent(at, kind, key, userId, client.ip(), client.userAgent()));
    }

    /** The journal kept 90 days, the bans a week after they end. Every night. */
    @Scheduled(cron = "0 17 4 * * *")
    @Transactional
    public void forgetOld() {
        Instant now = clock.instant();
        events.deleteOlderThan(now.minus(JOURNAL_KEPT));
        bans.deleteEndedBefore(now.minus(Duration.ofDays(7)));
    }

    /** An address on the internet (never this machine, a private network or a proxy's). */
    static boolean isPublic(String ip) {
        if (ip == null || ip.isBlank() || !ip.matches("[0-9a-fA-F:.]+")) {
            return false; // a literal address only: never a name to look up
        }
        try {
            InetAddress a = InetAddress.getByName(ip);
            byte[] b = a.getAddress();
            boolean uniqueLocalV6 = b.length == 16 && (b[0] & 0xfe) == 0xfc;
            boolean sharedV4 = b.length == 4 && (b[0] & 0xff) == 100 && (b[1] & 0xc0) == 64; // 100.64.0.0/10
            return !(a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress()
                    || a.isSiteLocalAddress() || uniqueLocalV6 || sharedV4);
        } catch (UnknownHostException e) {
            return false;
        }
    }

    static String key(String username) {
        if (username == null) {
            return "";
        }
        String key = username.trim().toLowerCase(Locale.ROOT);
        return key.length() > 64 ? key.substring(0, 64) : key;
    }
}
