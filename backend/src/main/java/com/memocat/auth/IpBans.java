package com.memocat.auth;

import com.memocat.domain.IpBan;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.repository.IpBanRepository;
import com.memocat.repository.LoginEventRepository;
import com.memocat.repository.OurAddressRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Banned addresses: refused everywhere, slowly (see Thorns). Each ban is longer than the one
 * before for the same address: a week, then a month, then a year; a fake credential used, a year
 * at once (Honeytokens).
 * Never a private address (a proxy wrongly seen as the visitor must not lock everyone out), nor
 * one of ours: an address one of us logged in from, or one of our connected devices was seen at
 * (a VPN's exit, see {@link #seenOurs}), within the last 30 days (a trap opened by mistake from
 * home is written down, never a week locked out). The bans in force are also kept in memory: every
 * request asks.
 */
@Component
public class IpBans {

    static final Duration TRAP_BAN = Duration.ofDays(7);
    /** The longest: a fake credential used, or the third time. */
    static final Duration YEAR = Duration.ofDays(365);
    /** An ended ban is remembered this long, so a comeback counts as a repeat. */
    static final Duration REMEMBERED = Duration.ofDays(90);
    /** An address one of us logged in from this recently is ours: never banned. */
    static final Duration OURS = Duration.ofDays(30);
    /** One of our devices seen at an address: written down at most this often (not each request). */
    static final Duration NOTE_EVERY = Duration.ofHours(1);

    /** A ban given or lifted. */
    public record Changed(IpBan ban, boolean banned) {
    }

    /** A banned address tried again, and is stuck in the quicksand (not written down: only counted). */
    public record Stuck(String ip, Instant at) {
    }

    private final IpBanRepository bans;
    private final LoginEventRepository events;
    private final OurAddressRepository ours;
    private final SecurityJournal journal;
    private final ApplicationEventPublisher publisher;
    private final Clock clock;
    private final Map<String, Instant> inForce = new ConcurrentHashMap<>();
    /** Our addresses, when last written down (memory: each request of ours asks). */
    private final Map<String, Instant> oursNoted = new ConcurrentHashMap<>();
    private volatile boolean loaded;

    @Autowired
    public IpBans(IpBanRepository bans, LoginEventRepository events, OurAddressRepository ours,
                  SecurityJournal journal, ApplicationEventPublisher publisher) {
        this(bans, events, ours, journal, publisher, Clock.systemUTC());
    }

    IpBans(IpBanRepository bans, LoginEventRepository events, OurAddressRepository ours, SecurityJournal journal,
           ApplicationEventPublisher publisher, Clock clock) {
        this.bans = bans;
        this.events = events;
        this.ours = ours;
        this.journal = journal;
        this.publisher = publisher;
        this.clock = clock;
    }

    public boolean isBanned(String ip) {
        if (ip == null) {
            return false;
        }
        load();
        Instant until = inForce.get(ip);
        if (until == null) {
            return false;
        }
        if (clock.instant().isBefore(until)) {
            return true;
        }
        inForce.remove(ip, until);
        return false;
    }

    /**
     * One of our devices, connected (a valid token), is at this address: it is ours for 30 days, and
     * a ban on it ends now (a robot sharing a VPN's exit got it banned: the app keeps refusing that
     * robot by itself, everything of ours asks to be connected). Written at most once an hour per
     * address; nothing (and no database) otherwise. A failure is only missed: tried again next time.
     */
    public void seenOurs(String ip) {
        if (!isPublic(ip)) {
            return;
        }
        Instant now = clock.instant();
        Instant noted = oursNoted.get(ip);
        if (noted != null && noted.isAfter(now.minus(NOTE_EVERY))) {
            return;
        }
        ours.seen(ip, now);
        oursNoted.put(ip, now);
        if (isBanned(ip)) {
            lift(ip);
        }
    }

    /** An address one of us logged in from, or one of our devices was seen at, within the last 30 days. */
    boolean isOurs(String ip, Instant now) {
        Instant after = now.minus(OURS);
        return events.existsByIpAndKindAndAtAfter(ip, Kind.LOGIN_OK, after) || ours.existsByIpAndLastSeenAfter(ip, after);
    }

    /** One more try refused from a banned address: counted on its ban, and said to the console. */
    @Transactional
    public void refusedOnce(String ip) {
        bans.countRefused(ip);
        publisher.publishEvent(new Stuck(ip, clock.instant()));
    }

    /**
     * A login stopped at the door before its password ({@code why}: a banned address, the world's
     * lists, too many calls). Written down when the name typed is one of ours (it has come in before),
     * so the console shows one of us held there; a robot's guess is only counted, as before.
     */
    @Transactional
    public boolean held(ClientInfo client, String username, String why) {
        String key = LoginThrottle.key(username);
        if (key.isEmpty() || !events.existsByUsernameKeyAndKind(key, Kind.LOGIN_OK)) {
            return false;
        }
        journal.record(clock.instant(), Kind.LOGIN_HELD, key, null, client, why);
        return true;
    }

    /** Someone opened a trap door: written down, and banned a week at least. */
    @Transactional
    public void trap(ClientInfo client, String path) {
        journal.record(clock.instant(), Kind.TRAP, null, null, client, path);
        ban(client, "piège " + path, TRAP_BAN, 1);
    }

    /**
     * Someone used a fake credential (Honeytokens) {@code where}: written down, and banned a year.
     * Already banned a year: only counted, like a try from a banned address.
     */
    @Transactional
    public void honeytoken(ClientInfo client, String where) {
        Instant now = clock.instant();
        IpBan ban = bans.findById(client.ip()).orElse(null);
        boolean inForce = ban != null && now.isBefore(ban.getUntil());
        if (inForce && Duration.between(ban.getCreatedAt(), ban.getUntil()).compareTo(YEAR) >= 0) {
            refusedOnce(client.ip());
            return;
        }
        journal.record(now, Kind.HONEYTOKEN, null, null, client, where);
        if (inForce) {
            lift(client.ip()); // banned for less: made a year
        }
        ban(client, "faux identifiant (" + where + ")", YEAR, 1);
    }

    /** Reported to AbuseIPDB (guard/AbuseReports) at this moment. */
    @Transactional
    public void reported(String ip, Instant at) {
        bans.findById(ip).ifPresent(b -> {
            b.reported(at);
            bans.save(b);
        });
    }

    /**
     * Bans this address (unless it is already, private or ours): for {@code minimum} at least, longer
     * for a repeat offender. Written down, and said to the console.
     */
    @Transactional
    public IpBan ban(ClientInfo client, String reason, Duration minimum, int failures) {
        String ip = client.ip();
        Instant now = clock.instant();
        if (!isPublic(ip) || isOurs(ip, now)) {
            return null;
        }
        IpBan ban = bans.findById(ip).orElse(null);
        if (ban != null && now.isBefore(ban.getUntil())) {
            return ban;
        }
        int strikes = ban == null ? 1 : ban.getStrikes() + 1;
        Duration length = forStrike(strikes).compareTo(minimum) >= 0 ? forStrike(strikes) : minimum;
        if (ban == null) {
            ban = new IpBan(ip, now, now.plus(length), failures, reason);
        } else {
            ban.renew(now, now.plus(length), failures, reason);
        }
        bans.save(ban);
        inForce.put(ip, ban.getUntil());
        journal.record(now, Kind.IP_BANNED, null, null, client,
                reason + (strikes > 1 ? " · récidive n°" + strikes : ""));
        publisher.publishEvent(new Changed(ban, true));
        return ban;
    }

    /** Lifted by hand (the console): ends now; its strikes are kept. @return false if it was not in force. */
    @Transactional
    public boolean lift(String ip) {
        Instant now = clock.instant();
        IpBan ban = bans.findById(ip).filter(b -> now.isBefore(b.getUntil())).orElse(null);
        inForce.remove(ip);
        if (ban == null) {
            return false;
        }
        ban.lift(now);
        bans.save(ban);
        publisher.publishEvent(new Changed(ban, false));
        return true;
    }

    /**
     * Ended bans forgotten after 90 days (a later comeback is then a first time again); our addresses
     * not seen for 30 days, too.
     */
    @Transactional
    public void forgetOld() {
        bans.deleteEndedBefore(clock.instant().minus(REMEMBERED));
        ours.forgetBefore(clock.instant().minus(OURS));
        oursNoted.clear();
    }

    static Duration forStrike(int strikes) {
        if (strikes >= 3) {
            return YEAR;
        }
        return strikes == 2 ? Duration.ofDays(30) : Duration.ofDays(7);
    }

    private void load() {
        if (loaded) {
            return;
        }
        synchronized (this) {
            if (!loaded) {
                Instant now = clock.instant();
                bans.findAll().stream()
                        .filter(b -> now.isBefore(b.getUntil()))
                        .forEach(b -> inForce.put(b.getIp(), b.getUntil()));
                loaded = true;
            }
        }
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
}
