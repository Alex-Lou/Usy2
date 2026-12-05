package com.memocat.guard;

import com.memocat.auth.BadAddresses;
import com.memocat.auth.IpBans;
import com.memocat.auth.LoginThrottle;
import com.memocat.auth.ThornStats;
import com.memocat.domain.IpBan;
import com.memocat.domain.LoginEvent;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.User;
import com.memocat.guard.ConsoleDtos.BanDto;
import com.memocat.guard.ConsoleDtos.EventDto;
import com.memocat.guard.ConsoleDtos.EventPage;
import com.memocat.guard.ConsoleDtos.Gate;
import com.memocat.guard.ConsoleDtos.Last24h;
import com.memocat.guard.ConsoleDtos.Now;
import com.memocat.guard.ConsoleDtos.Overview;
import com.memocat.guard.ConsoleDtos.Stops;
import com.memocat.domain.DeviceRequest;
import com.memocat.repository.DeviceRequestRepository;
import com.memocat.repository.IpBanRepository;
import com.memocat.repository.TrustedDeviceRepository;
import com.memocat.repository.LoginEventRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * The security console, for account n°1 alone (Ilya's): the state of the maze, the journal, the
 * bans. Every line of the journal said in the console's words: how serious (info, warning,
 * critical), how it ended (success, refused, blocked) and which door of the maze it touched.
 */
@Service
public class SecurityConsoleService {

    static final int MAX_PAGE = 100;
    static final String PEPPERED = "{pepper1}";

    static final Set<Kind> SUCCESS = EnumSet.of(Kind.LOGIN_OK, Kind.PASSWORD_CHANGED, Kind.LOGOUT_ALL,
            Kind.DEVICE_APPROVED, Kind.DEVICE_REMOVED, Kind.DEVICE_ADOPTED);
    static final Set<Kind> REFUSED = EnumSet.of(Kind.LOGIN_FAILED, Kind.UNKNOWN_USER, Kind.PASSWORD_CHANGE_FAILED);
    static final Set<Kind> BLOCKED = EnumSet.of(Kind.LOCKED, Kind.IP_BANNED, Kind.TRAP, Kind.DEVICE_REFUSED,
            Kind.HONEYTOKEN, Kind.LOGIN_HELD);
    /** Done to one of our accounts: was it us? (A new device with the right password, its yes or no, one removed.) */
    static final Set<Kind> ACCOUNT_CHANGES = EnumSet.of(Kind.PASSWORD_CHANGED, Kind.LOGOUT_ALL,
            Kind.DEVICE_PENDING, Kind.DEVICE_APPROVED, Kind.DEVICE_REFUSED, Kind.DEVICE_REMOVED);
    /** The trusted devices' door (auth/Devices). */
    static final Set<Kind> DEVICE = EnumSet.of(Kind.DEVICE_PENDING, Kind.DEVICE_APPROVED, Kind.DEVICE_REFUSED,
            Kind.DEVICE_REMOVED, Kind.DEVICE_ADOPTED, Kind.HELP_ASKED);
    /** One of our accounts coming in (or the right password from an unknown device): from an unusual country? */
    static final Set<Kind> WHERE_FROM_MATTERS = EnumSet.of(Kind.LOGIN_OK, Kind.DEVICE_PENDING);
    /** The countries an account came in from over that long are its usual ones (the journal keeps 90 days). */
    static final Duration USUAL = Duration.ofDays(90);
    /** The addresses read to know them, at most. */
    static final int USUAL_ADDRESSES = 200;

    private final LoginEventRepository events;
    private final IpBanRepository bans;
    private final IpBans ipBans;
    private final LoginThrottle throttle;
    private final UserRepository users;
    private final BadAddresses bad;
    private final TrustedDeviceRepository trusted;
    private final DeviceRequestRepository requests;
    private final ThornStats thorns;
    private final GeoIp geo;
    private final Clock clock;

    @Autowired
    public SecurityConsoleService(LoginEventRepository events, IpBanRepository bans, IpBans ipBans,
                                  LoginThrottle throttle, UserRepository users, BadAddresses bad,
                                  TrustedDeviceRepository trusted, DeviceRequestRepository requests,
                                  ThornStats thorns, GeoIp geo) {
        this(events, bans, ipBans, throttle, users, bad, trusted, requests, thorns, geo, Clock.systemUTC());
    }

    SecurityConsoleService(LoginEventRepository events, IpBanRepository bans, IpBans ipBans, LoginThrottle throttle,
                           UserRepository users, BadAddresses bad, TrustedDeviceRepository trusted,
                           DeviceRequestRepository requests, ThornStats thorns, GeoIp geo, Clock clock) {
        this.events = events;
        this.bans = bans;
        this.ipBans = ipBans;
        this.throttle = throttle;
        this.users = users;
        this.bad = bad;
        this.trusted = trusted;
        this.requests = requests;
        this.thorns = thorns;
        this.geo = geo;
        this.clock = clock;
    }

    /** The guardian (account n°1), or null if there is no account yet. */
    public String guardian() {
        return users.findFirstByOrderByIdAsc().map(User::getUsername).orElse(null);
    }

    public void requireGuardian(String username) {
        if (username == null || !username.equals(guardian())) {
            throw new ForbiddenException(CommonError.FORBIDDEN);
        }
    }

    @Transactional(readOnly = true)
    public Overview overview() {
        Instant now = clock.instant();
        Map<String, User> accounts = accounts();
        Map<Kind, Long> day = counts(now.minus(Duration.ofDays(1)));
        Map<Kind, Long> month = counts(now.minus(Duration.ofDays(30)));
        Last24h last24h = new Last24h(sum(day, SUCCESS), sum(day, REFUSED), sum(day, BLOCKED));
        long repelled30d = sum(month, REFUSED) + sum(month, BLOCKED);
        long bannedIps = bans.countByUntilAfter(now);
        List<String> locked = events.namesSince(LoginThrottle.FAILURES, now.minus(Duration.ofDays(1))).stream()
                .limit(MAX_PAGE)
                .filter(name -> throttle.lockedUntil(name, now) != null)
                .toList();
        long trustedDevices = trusted.count();
        long pendingRequests = requests.countByStatusAndExpiresAtAfter(DeviceRequest.Status.PENDING, now);
        long peppered = accounts.values().stream()
                .filter(u -> u.getPasswordHash() != null && u.getPasswordHash().startsWith(PEPPERED)).count();

        LoginEvent alarm = alarm(now, accounts, locked);
        String state = alarm != null ? "alert" : last24h.refused() + last24h.blocked() > 0 ? "watch" : "calm";
        String summary = alarm != null ? summary(alarm, accounts, now)
                : "watch".equals(state)
                ? (last24h.refused() + last24h.blocked()) + " essai" + plural(last24h.refused() + last24h.blocked())
                  + " repoussé" + plural(last24h.refused() + last24h.blocked()) + " en 24 h · "
                  + bannedIps + " adresse" + plural(bannedIps) + " bannie" + plural(bannedIps)
                : "Rien à signaler en 24 h";
        Instant lastEventAt = events.findFirstByOrderByIdDesc().map(LoginEvent::getAt).orElse(null);

        List<Gate> gates = List.of(
                new Gate("tunnel", "Tunnel chiffré", "HTTPS forcé (TLS 1.3, HSTS 1 an) : rien ne circule en clair.",
                        "on", "actif"),
                new Gate("trap", "Pièges", "Fausses portes que seuls les robots essaient (/wp-admin, /.env…), qui "
                        + "mènent à un labyrinthe sans fin, et comptes-leurres (« admin », « root »…) : y toucher, c'est "
                        + "être banni 7 jours. Les faux identifiants qu'on y trouve : banni 1 an.", "on",
                        month.getOrDefault(Kind.TRAP, 0L) + " déclenché" + plural(month.getOrDefault(Kind.TRAP, 0L))
                                + " (30 j)"),
                new Gate("sentinel", "Sentinelle d'adresses", "Listes noires mondiales (botnets, Spamhaus, abuse.ch) "
                        + "mises à jour chaque jour, ou 10 échecs en 1 h : bannie 7 jours, puis 30, puis 1 an ; chacune de "
                        + "ses demandes s'enlise jusqu'à 3 min pour rien. Nos appareils de confiance passent toujours. "
                        + "Plus de 60 appels sans jeton par minute : freinée.",
                        bannedIps > 0 ? "warn" : "on", bannedIps + " bannie" + plural(bannedIps)
                        + (bad.size() > 0 ? " · " + bad.size() + " plages sur liste noire" : "")),
                new Gate("lock", "Verrou qui s'aggrave", "5 échecs : 15 min · 10 : 1 h · 15 et plus : 24 h. "
                        + "Même un nom inexistant se verrouille : rien n'est révélé.",
                        locked.isEmpty() ? "on" : "warn",
                        locked.isEmpty() ? "aucun nom verrouillé" : locked.size() + " verrouillé" + plural(locked.size())),
                new Gate("device", "Appareils de confiance", "Sur un appareil inconnu, même le bon mot de passe "
                        + "n'ouvre rien : il faut « Laisser entrer » sur un appareil de confiance. « Refuser » : "
                        + "banni 7 jours.", pendingRequests > 0 ? "warn" : "on",
                        trustedDevices + " appareil" + plural(trustedDevices) + " de confiance"
                                + (pendingRequests > 0 ? " · " + pendingRequests + " en attente" : "")),
                new Gate("password", "Mots de passe poivrés", "HMAC-SHA256 avec une clé hors de la base, puis bcrypt "
                        + "(coût 12) : une base volée ne donne rien.", peppered < accounts.size() ? "warn" : "on",
                        peppered + "/" + accounts.size() + " comptes poivrés"),
                new Gate("token", "Jeton signé", "HMAC-SHA256, valable 24 h, révocable à tout moment.", "on", "actif"));
        return new Overview(state, summary, lastEventAt, last24h, repelled30d,
                new Now(bannedIps, locked.size(), trustedDevices, pendingRequests), gates);
    }

    @Transactional(readOnly = true)
    public EventPage events(Long before, Integer limit, String severity) {
        int size = limit == null ? 50 : Math.max(1, Math.min(MAX_PAGE, limit));
        long from = before == null ? Long.MAX_VALUE : before;
        Map<String, User> accounts = accounts();
        if (severity == null || severity.isBlank()) {
            List<LoginEvent> page = events.findByIdLessThanOrderByIdDesc(from, PageRequest.of(0, size));
            return new EventPage(page.stream().map(e -> toDto(e, accounts)).toList(),
                    page.size() == size ? page.get(page.size() - 1).getId() : null);
        }
        // A severity depends a little on the account (a lock on one of ours is critical): read on until full.
        List<EventDto> found = new ArrayList<>();
        Long next = from;
        while (found.size() < size && next != null) {
            List<LoginEvent> page = events.findByIdLessThanOrderByIdDesc(next, PageRequest.of(0, MAX_PAGE));
            for (LoginEvent e : page) {
                EventDto dto = toDto(e, accounts);
                if (dto.severity().equals(severity)) {
                    found.add(dto);
                    if (found.size() == size) {
                        return new EventPage(found, e.getId());
                    }
                }
            }
            next = page.size() == MAX_PAGE ? page.get(page.size() - 1).getId() : null;
        }
        return new EventPage(found, null);
    }

    static final Map<String, Duration> PERIODS = Map.of("1h", Duration.ofHours(1), "24h", Duration.ofDays(1),
            "7d", Duration.ofDays(7));

    /** Where they stopped in the maze over the period (1h, 24h by default, 7d). */
    @Transactional(readOnly = true)
    public Stops stops(String period) {
        String p = period == null || period.isBlank() ? "24h" : period;
        Duration length = PERIODS.get(p);
        if (length == null) {
            throw new ContentValidationException(GuardError.PERIOD_HOURS);
        }
        Instant since = clock.instant().minus(length);
        Map<Kind, Long> c = counts(since);
        ThornStats.Totals cost = thorns.since(since);
        return new Stops(p, since, c.getOrDefault(Kind.TRAP, 0L), c.getOrDefault(Kind.IP_BANNED, 0L),
                bans.attemptsSince(since), c.getOrDefault(Kind.LOCKED, 0L), sum(c, REFUSED),
                c.getOrDefault(Kind.LOGIN_OK, 0L), cost.pages(), cost.heldSeconds(), c.getOrDefault(Kind.HONEYTOKEN, 0L));
    }

    /** The journal since then, oldest first (the reports): its latest 500 lines at most. */
    @Transactional(readOnly = true)
    public List<EventDto> since(Instant after) {
        Map<String, User> accounts = accounts();
        List<EventDto> latest = new ArrayList<>(events.findByAtAfterOrderByIdDesc(after, PageRequest.of(0, 500)).stream()
                .map(e -> toDto(e, accounts)).toList());
        Collections.reverse(latest);
        return latest;
    }

    /** How many ways in went through, were refused, were blocked since then (the reports). */
    @Transactional(readOnly = true)
    public SecurityReport.Totals totals(Instant after) {
        Map<Kind, Long> c = counts(after);
        return new SecurityReport.Totals(sum(c, SUCCESS), sum(c, REFUSED), sum(c, BLOCKED));
    }

    @Transactional(readOnly = true)
    public List<BanDto> bans() {
        Instant now = clock.instant();
        return bans.findAllByOrderByCreatedAtDesc().stream().map(b -> toDto(b, now)).toList();
    }

    public boolean lift(String ip) {
        return ipBans.lift(ip);
    }

    public EventDto toDto(LoginEvent e) {
        return toDto(e, accounts());
    }

    public BanDto toDto(IpBan b) {
        return toDto(b, clock.instant());
    }

    EventDto toDto(LoginEvent e, Map<String, User> accounts) {
        User account = e.getUsernameKey() == null ? null : accounts.get(e.getUsernameKey());
        GeoIp.Place place = geo.locate(e.getIp());
        return new EventDto(e.getId(), e.getAt(), e.getKind().name(), severity(e.getKind(), account != null),
                result(e.getKind()), door(e), e.getUsernameKey(), account == null ? null : account.getDisplayName(),
                e.getIp(), DeviceLabel.of(e.getUserAgent()), e.getUserAgent(), place == null ? null : place.label(),
                account != null && unusual(e, place), e.getDetail());
    }

    /**
     * One of our accounts coming in from a country never seen for it in the 90 days before (its
     * successful logins): « c'était bien toi ? ». Never for its first known login, nor when the
     * place is unknown.
     */
    private boolean unusual(LoginEvent e, GeoIp.Place place) {
        if (place == null || !WHERE_FROM_MATTERS.contains(e.getKind())) {
            return false;
        }
        Set<String> usual = events.ipsBetween(e.getUsernameKey(), Kind.LOGIN_OK, e.getAt().minus(USUAL), e.getAt(),
                        PageRequest.of(0, USUAL_ADDRESSES)).stream()
                .map(geo::locate)
                .filter(Objects::nonNull)
                .map(GeoIp.Place::country)
                .collect(Collectors.toSet());
        return !usual.isEmpty() && !usual.contains(place.country());
    }

    private static BanDto toDto(IpBan b, Instant now) {
        return new BanDto(b.getIp(), b.getCreatedAt(), b.getUntil(), b.getReason(), b.getFailures(), b.getAttempts(),
                b.getStrikes(), now.isBefore(b.getUntil()), b.getReportedAt());
    }

    static String severity(Kind kind, boolean ourAccount) {
        if (ACCOUNT_CHANGES.contains(kind) || (kind == Kind.LOCKED && ourAccount)) {
            return "critical";
        }
        return kind == Kind.LOGIN_OK || kind == Kind.DEVICE_ADOPTED ? "info" : "warning";
    }

    static String result(Kind kind) {
        if (SUCCESS.contains(kind)) {
            return "success";
        }
        return REFUSED.contains(kind) ? "refused" : "blocked";
    }

    static String door(LoginEvent e) {
        if (DEVICE.contains(e.getKind())) {
            return "device";
        }
        return switch (e.getKind()) {
            case LOCKED -> "lock";
            case TRAP, HONEYTOKEN -> "trap";
            case LOGIN_HELD -> "sentinel"; // one of ours, held at the door before the password
            case IP_BANNED -> e.getDetail() != null
                    && (e.getDetail().startsWith("piège") || e.getDetail().startsWith("faux identifiant")) ? "trap" : "sentinel";
            // An action on one of our accounts (« c'était vous ? »), at the token's door (docs/console-securite.md § 7).
            case LOGOUT_ALL, PASSWORD_CHANGED -> "token";
            default -> "password";
        };
    }

    /** What needs Ilya now: in the last hour, a change done to one of our accounts, or one of them locked. */
    private LoginEvent alarm(Instant now, Map<String, User> accounts, List<String> locked) {
        LoginEvent change = events.findFirstByKindInAndAtAfterOrderByIdDesc(ACCOUNT_CHANGES, now.minus(Duration.ofHours(1)))
                .orElse(null);
        if (change != null) {
            return change;
        }
        if (locked.stream().anyMatch(accounts::containsKey)) {
            return events.findFirstByKindInAndAtAfterOrderByIdDesc(EnumSet.of(Kind.LOCKED), now.minus(Duration.ofDays(1)))
                    .filter(e -> accounts.containsKey(e.getUsernameKey()))
                    .orElse(null);
        }
        return null;
    }

    private static String summary(LoginEvent e, Map<String, User> accounts, Instant now) {
        User account = accounts.get(e.getUsernameKey());
        String who = account == null ? e.getUsernameKey() : account.getDisplayName();
        long minutes = Math.max(0, Duration.between(e.getAt(), now).toMinutes());
        String ago = minutes < 1 ? "à l'instant" : "il y a " + minutes + " min";
        return switch (e.getKind()) {
            case PASSWORD_CHANGED -> "Mot de passe de " + who + " changé " + ago + " : c'était vous ?";
            case LOGOUT_ALL -> who + " a déconnecté tous ses appareils " + ago + " : c'était vous ?";
            case DEVICE_PENDING -> "Un appareil inconnu a donné le bon mot de passe de " + who + " " + ago
                    + " : c'était vous ?";
            case DEVICE_APPROVED -> "Nouvel appareil de confiance pour " + who + " " + ago + " : c'était vous ?";
            case DEVICE_REFUSED -> "Entrée refusée pour " + who + " " + ago + " : si ce n'était pas " + who
                    + ", changez le mot de passe";
            case DEVICE_REMOVED -> who + " a retiré un appareil " + ago + " : c'était vous ?";
            default -> "Le compte de " + who + " est verrouillé : quelqu'un insiste";
        };
    }

    private Map<String, User> accounts() {
        return users.findAll().stream()
                .collect(Collectors.toMap(u -> u.getUsername().toLowerCase(Locale.ROOT), Function.identity(), (a, b) -> a));
    }

    private Map<Kind, Long> counts(Instant after) {
        Map<Kind, Long> counts = new EnumMap<>(Kind.class);
        for (Object[] row : events.countKindsSince(after)) {
            counts.put((Kind) row[0], (Long) row[1]);
        }
        return counts;
    }

    private static long sum(Map<Kind, Long> counts, Set<Kind> kinds) {
        return kinds.stream().mapToLong(k -> counts.getOrDefault(k, 0L)).sum();
    }

    private static String plural(long n) {
        return n > 1 ? "s" : "";
    }
}
