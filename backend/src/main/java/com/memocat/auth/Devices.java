package com.memocat.auth;

import com.memocat.chat.LiveSockets;
import com.memocat.domain.DeviceRequest;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.TrustedDevice;
import com.memocat.domain.User;
import com.memocat.guard.DeviceLabel;
import com.memocat.guard.GeoIp;
import com.memocat.live.LiveEvents;
import com.memocat.repository.DeviceRequestRepository;
import com.memocat.repository.TrustedDeviceRepository;
import com.memocat.repository.UserRepository;
import com.memocat.security.TokenGate;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.web.TooSoonException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Trusted devices: on a device it does not know, the right password is not enough any more.
 * The new device waits; on a trusted device of the guardian (account n°1, Ilya: he alone manages
 * devices, for both accounts), « Laisser entrer » lets it in, whenever he wants, with no number to
 * read or touch; « Refuser » refuses and bans the address for 7 days. Every step goes in the
 * security journal (and the alert mail). A device holds a random key, its own (WuOS) or one given
 * here at its first request (the apps), kept for good; only its SHA-256 is stored, once per account.
 * Removing a device ends its tokens and its notifications at once.
 */
@Service
public class Devices {

    static final Duration WAIT = Duration.ofMinutes(10);
    static final int MAX_WAITING = 3;
    static final Duration KEEP = Duration.ofDays(30);
    static final String QUEUE = "/queue/devices";
    static final Set<String> APPS = Set.of("MemoChat", "MemoCat");
    static final String TOO_MANY = "Trop de demandes en attente : réessaie dans quelques minutes.";
    static final String NOT_WAITING = "Cette demande n'attend plus.";
    static final String GUARDIAN_ONLY = "Réservé au compte n°1.";
    private static final SecureRandom RANDOM = new SecureRandom();
    /** A device's own key: 32 random bytes or more, URL-safe base64 (as given by {@link #newSecret()}). */
    private static final java.util.regex.Pattern KEY = java.util.regex.Pattern.compile("[A-Za-z0-9_-]{43,100}");
    /** Why Anya is stopped, when Ilya is asked to let her in (besides the door's reasons, auth/Thorns). */
    public static final String LOCKED = "compte verrouillé";
    public static final String REFUSED = "mot de passe refusé";
    /**
     * Who must say yes, as shown on the device asking to come in: never the guardian's own name (whoever
     * asks may not be Anya).
     */
    static final String APPROVER = "Cybwu";

    /**
     * A request made: what the device shows and keeps; {@code approver}: who must say yes (null: the
     * guardian himself). {@code code}: the number to show, only when she got it wrong many times (he
     * may ask her for it; his yes never depends on it), else null.
     */
    public record Asked(String secret, Integer code, Instant expiresAt, String approver, String reason) {
    }

    /** A request as the new device sees it when it asks again; the device is set once, when it is just let in. */
    public record Waited(String status, User user, Long deviceId) {
        static final String WAITING = "waiting";
        static final String APPROVED = "approved";
        static final String REFUSED = "refused";
        static final String EXPIRED = "expired";
    }

    public record DeviceView(long id, String account, boolean mine, String label, Instant createdAt,
                             Instant lastSeenAt, boolean current) {
    }

    /**
     * {@code reason}: null for a new device, else why she is stopped (« adresse bannie »…);
     * {@code newDevice}: the device asking is not one of the account's yet; {@code passwordOk}: the
     * password typed was the right one; {@code location}: where the address is (« Marbella, Espagne »),
     * or null; {@code check}: the number her screen shows, only when she got it wrong many times (to
     * check it is her, if he wants), else null. {@code choices} (always empty) and {@code needsCode}
     * (always false): no number to pick any more, only yes or no; kept for the app screens of before,
     * which then show the two buttons.
     */
    public record RequestView(long id, String account, boolean mine, String label, String ip, Instant createdAt,
                              Instant expiresAt, List<Integer> choices, String reason, boolean needsCode,
                              boolean passwordOk, String location, boolean newDevice, Integer check) {
    }

    /** {@code manager}: the guardian, who alone sees and manages devices (empty lists for anyone else). */
    public record View(boolean manager, List<DeviceView> devices, List<RequestView> requests) {
    }

    public record Adopted(TrustedDevice device, String secret) {
    }

    /** Someone waits to come in: the guardian's MemoChat rings like an alarm until he decides (push/PushNotifier). */
    public record EntryAsked(long requestId, long guardianId, String title, String body, Instant expiresAt) {
    }

    /** A request was decided (or replaced): the alarm stops wherever it rings. */
    public record EntryClosed(long requestId, long guardianId) {
    }

    private final TrustedDeviceRepository devices;
    private final DeviceRequestRepository requests;
    private final UserRepository users;
    private final SecurityJournal journal;
    private final IpBans bans;
    private final TokenGate tokens;
    private final LiveSockets sockets;
    private final SimpMessagingTemplate messaging;
    private final ApplicationEventPublisher events;
    private final GeoIp geo;
    private final LoginThrottle throttle;
    private final Clock clock;

    @Autowired
    public Devices(TrustedDeviceRepository devices, DeviceRequestRepository requests, UserRepository users,
                   SecurityJournal journal, IpBans bans, TokenGate tokens, LiveSockets sockets,
                   SimpMessagingTemplate messaging, ApplicationEventPublisher events, GeoIp geo, LoginThrottle throttle) {
        this(devices, requests, users, journal, bans, tokens, sockets, messaging, events, geo, throttle, Clock.systemUTC());
    }

    Devices(TrustedDeviceRepository devices, DeviceRequestRepository requests, UserRepository users,
            SecurityJournal journal, IpBans bans, TokenGate tokens, LiveSockets sockets,
            SimpMessagingTemplate messaging, ApplicationEventPublisher events, GeoIp geo, LoginThrottle throttle,
            Clock clock) {
        this.devices = devices;
        this.requests = requests;
        this.users = users;
        this.journal = journal;
        this.bans = bans;
        this.tokens = tokens;
        this.sockets = sockets;
        this.messaging = messaging;
        this.events = events;
        this.geo = geo;
        this.throttle = throttle;
        this.clock = clock;
    }

    /** Whether this secret is one of this account's trusted devices (nothing written). */
    public boolean trusts(User user, String secret) {
        return user != null && secret != null && !secret.isBlank()
                && devices.findBySecretHashAndUserId(hash(secret), user.getId()).isPresent();
    }

    /** The secret's trusted device on this account, its last connection noted; null when it is not one. */
    @Transactional
    public TrustedDevice recognise(User user, String secret) {
        if (secret == null || secret.isBlank()) {
            return null;
        }
        TrustedDevice device = devices.findBySecretHashAndUserId(hash(secret), user.getId()).orElse(null);
        if (device != null) {
            device.seen(clock.instant());
        }
        return device;
    }

    /**
     * The right password from a device this account does not trust: a request, its number, and
     * the trusted devices (and the guardian) told. At most {@value #MAX_WAITING} waiting at once.
     * The device's own key is used when it has one ({@code key}), else one is made for it.
     */
    @Transactional
    public Asked ask(User user, ClientInfo client, String name, String key) {
        return ask(user, client, name, key, null);
    }

    /**
     * As above; {@code reason}: Anya stopped for a reason (an address banned by a robot, a locked
     * account, a password refused twice from her own device): Ilya is asked whether to let her in.
     * Whatever the device, only yes or no. The same device asking again while its request waits gets
     * the same one, told once.
     */
    @Transactional
    public Asked ask(User user, ClientInfo client, String name, String key, String reason) {
        Instant now = clock.instant();
        String secret = key != null && KEY.matcher(key).matches() ? key : newSecret();
        String secretHash = hash(secret);
        DeviceRequest waiting = requests.findBySecretHash(secretHash)
                .filter(r -> r.getUser().getId().equals(user.getId()) && r.waiting(now))
                .orElse(null);
        if (waiting != null) {
            return asked(waiting, secret, user);
        }
        requests.forgetSecret(secretHash);
        if (requests.countByUserIdAndStatusAndExpiresAtAfter(user.getId(), DeviceRequest.Status.PENDING, now)
                >= MAX_WAITING) {
            throw new TooSoonException(TOO_MANY);
        }
        String label = label(name, client.userAgent());
        String why = reason == null ? null : (reason.length() <= 80 ? reason : reason.substring(0, 80));
        // Wrong many times (as many as it takes to lock, LoginThrottle): a number too, on both screens,
        // for him to check it is her if he wants. Never one to pick: his yes never depends on it.
        int code = throttle.failuresInARow(user.getUsername()) >= LoginThrottle.FIRST_LOCK ? 10 + RANDOM.nextInt(90) : 0;
        DeviceRequest request = requests.save(new DeviceRequest(user, secretHash, label, client.ip(),
                client.userAgent(), code, "", now, now.plus(WAIT), why));
        journal.record(now, why == null ? Kind.DEVICE_PENDING : Kind.HELP_ASKED, LoginThrottle.key(user.getUsername()),
                user.getId(), client, why == null ? label : cut(why + " · " + label));
        tell(user, request);
        return asked(request, secret, user);
    }

    private Asked asked(DeviceRequest request, String secret, User user) {
        String approver = guardian(user) ? null : APPROVER;
        return new Asked(secret, check(request), request.getExpiresAt(), approver, request.getReason());
    }

    /** The number shown on both screens, when she got it wrong many times; null otherwise. */
    private static Integer check(DeviceRequest request) {
        return request.getCode() > 0 ? request.getCode() : null;
    }

    /**
     * Anya's right password, not after many mistakes (see AuthService): in at once, nothing to decide.
     * A device not hers yet becomes hers (written down: Ilya sees it in the Dash, and can remove it);
     * {@code reason}: stopped at the door (a robot's address…), whose ban is lifted for her.
     */
    @Transactional
    public Adopted admit(User user, ClientInfo client, String name, String key, String reason) {
        Instant now = clock.instant();
        String secret = key != null && KEY.matcher(key).matches() ? key : newSecret();
        String secretHash = hash(secret);
        TrustedDevice device = devices.findBySecretHashAndUserId(secretHash, user.getId()).orElse(null);
        if (device == null) {
            device = devices.save(new TrustedDevice(user, secretHash, label(name, client.userAgent()), now));
            journal.record(now, Kind.DEVICE_APPROVED, LoginThrottle.key(user.getUsername()), user.getId(), client,
                    cut(device.getLabel() + ", entrée directe : bon mot de passe"));
        }
        device.seen(now);
        if (reason != null && client.ip() != null) {
            bans.lift(client.ip()); // her address, not a robot's for us
        }
        return new Adopted(device, secret);
    }

    /** Ilya may be asked to let this account in (Anya's: not his own, he decides). */
    public boolean helpable(User user) {
        return user != null && !guardian(user);
    }

    /**
     * Anya's password refused {@code failures} times from a device that is not hers: Ilya is told,
     * with nothing to approve (it may be anyone). Once, at the threshold (see AuthService).
     */
    public void tellFailed(User account, ClientInfo client, String name, long failures) {
        User guardian = users.findFirstByOrderByIdAsc().orElse(null);
        if (guardian == null) {
            return;
        }
        GeoIp.Place place = geo.locate(client.ip());
        String body = "⚠️ " + account.getDisplayName() + " n'arrive pas à entrer : mot de passe refusé " + failures
                + " fois depuis un appareil inconnu (" + label(name, client.userAgent())
                + (place == null ? "" : ", " + place.label()) + "). Si c'est elle, appelle-la.";
        events.publishEvent(new LiveEvents.Notice(guardian.getId(), body, "/", "entry-failed"));
    }

    /**
     * The device asking to renew its connection is the one the connection names: its secret is that
     * trusted device's, and it belongs to this account. Seen now when it is.
     */
    @Transactional
    public boolean holds(User user, long deviceId, String secret) {
        if (secret == null || secret.isBlank()) {
            return false;
        }
        return devices.findBySecretHashAndUserId(hash(secret), user.getId())
                .filter(device -> Long.valueOf(deviceId).equals(device.getId()))
                .map(device -> {
                    device.seen(clock.instant());
                    return true;
                })
                .orElse(false);
    }

    /** The new device asks again with its secret: still waiting, let in (once), refused, or run out. */
    @Transactional
    public Waited waitFor(String secret) {
        if (secret == null || secret.isBlank()) {
            return new Waited(Waited.EXPIRED, null, null);
        }
        DeviceRequest request = requests.findBySecretHash(hash(secret)).orElse(null);
        if (request == null) {
            return new Waited(Waited.EXPIRED, null, null);
        }
        Instant now = clock.instant();
        return switch (request.getStatus()) {
            case PENDING -> new Waited(request.waiting(now) ? Waited.WAITING : Waited.EXPIRED, null, null);
            case REFUSED -> new Waited(Waited.REFUSED, null, null);
            case CLAIMED -> new Waited(Waited.EXPIRED, null, null);
            case APPROVED -> {
                TrustedDevice device = devices.findBySecretHashAndUserId(request.getSecretHash(),
                        request.getUser().getId()).orElse(null);
                if (device == null || requests.claim(request.getId()) == 0) {
                    yield new Waited(Waited.EXPIRED, null, null);
                }
                device.seen(now);
                yield new Waited(Waited.APPROVED, device.getUser(), device.getId());
            }
        };
    }

    /** For the guardian: the trusted devices of both accounts (his first), and the requests waiting. Nothing for anyone else. */
    @Transactional(readOnly = true)
    public View list(String username, Long currentDevice) {
        User me = user(username);
        if (!guardian(me)) {
            return new View(false, List.of(), List.of());
        }
        Instant now = clock.instant();
        Map<Long, User> accounts = users.findAll().stream()
                .sorted(java.util.Comparator.comparing((User u) -> !u.getId().equals(me.getId())).thenComparing(User::getId))
                .collect(Collectors.toMap(User::getId, Function.identity(), (a, b) -> a, java.util.LinkedHashMap::new));
        List<DeviceView> all = accounts.values().stream()
                .flatMap(account -> devices.findByUserIdOrderByLastSeenAtDesc(account.getId()).stream()
                        .map(d -> new DeviceView(d.getId(), account.getDisplayName(), account.getId().equals(me.getId()),
                                d.getLabel(), d.getCreatedAt(), d.getLastSeenAt(), d.getId().equals(currentDevice))))
                .toList();
        List<RequestView> waiting = requests.findByUserIdInAndStatusAndExpiresAtAfterOrderByCreatedAtAsc(
                        accounts.keySet(), DeviceRequest.Status.PENDING, now).stream()
                .map(r -> {
                    User account = accounts.get(r.getUser().getId());
                    GeoIp.Place place = geo.locate(r.getIp());
                    return new RequestView(r.getId(), account.getDisplayName(), account.getId().equals(me.getId()),
                            r.getLabel(), r.getIp(), r.getCreatedAt(), r.getExpiresAt(),
                            List.of(), r.getReason(), false,
                            r.getReason() == null || !r.getReason().startsWith(REFUSED),
                            place == null ? null : place.label(),
                            devices.findBySecretHashAndUserId(r.getSecretHash(), r.getUser().getId()).isEmpty(),
                            check(r));
                })
                .toList();
        return new View(true, all, waiting);
    }

    /**
     * « Laisser entrer » (the guardian, whenever he wants, no number): the device is trusted and let
     * in; for her stopped for a reason, the ban of her address is lifted too, if there was one.
     */
    @Transactional
    public void approve(String username, long requestId) {
        User me = requireGuardian(username);
        DeviceRequest request = decidable(me, requestId);
        Instant now = clock.instant();
        ClientInfo newcomer = new ClientInfo(request.getIp(), request.getUserAgent());
        String key = LoginThrottle.key(request.getUser().getUsername());
        if (requests.decide(requestId, DeviceRequest.Status.APPROVED, now, me.getId()) == 0) {
            throw new ContentValidationException(NOT_WAITING);
        }
        if (devices.findBySecretHashAndUserId(request.getSecretHash(), request.getUser().getId()).isEmpty()) {
            devices.save(new TrustedDevice(request.getUser(), request.getSecretHash(), request.getLabel(), now));
        }
        if (request.getReason() != null && request.getIp() != null) {
            bans.lift(request.getIp()); // let in from there: that address is not a robot's for us
        }
        journal.record(now, Kind.DEVICE_APPROVED, key, request.getUser().getId(), newcomer,
                cut(request.getLabel() + (request.getReason() == null ? ", validé par " : ", entrée accordée par ")
                        + me.getDisplayName()));
        closed(request);
    }

    /** « Refuser » : refused, and its address banned for 7 days (her own devices still pass, auth/Thorns). */
    @Transactional
    public void refuse(String username, long requestId) {
        User me = requireGuardian(username);
        DeviceRequest request = decidable(me, requestId);
        Instant now = clock.instant();
        if (requests.decide(requestId, DeviceRequest.Status.REFUSED, now, me.getId()) == 0) {
            throw new ContentValidationException(NOT_WAITING);
        }
        ClientInfo newcomer = new ClientInfo(request.getIp(), request.getUserAgent());
        journal.record(now, Kind.DEVICE_REFUSED, LoginThrottle.key(request.getUser().getUsername()),
                request.getUser().getId(), newcomer, cut("« ce n'est pas moi » (" + me.getDisplayName() + ")"));
        bans.ban(newcomer, "appareil refusé", IpBans.TRAP_BAN, 1);
        closed(request);
    }

    /**
     * The guardian removes a device (his, or the other account's): its tokens end now, its
     * notifications go with it, its live connection closes.
     */
    public void remove(String username, long deviceId) {
        User me = requireGuardian(username);
        TrustedDevice device = devices.findById(deviceId)
                .orElseThrow(() -> new ResourceNotFoundException("Appareil introuvable"));
        User owner = users.findById(device.getUser().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Appareil introuvable"));
        String label = device.getLabel();
        if (devices.removeOwned(deviceId, owner.getId()) == 0) {
            throw new ResourceNotFoundException("Appareil introuvable");
        }
        tokens.forgetDevice(deviceId);
        sockets.closeAllOf(owner.getUsername()); // the others reconnect at once; the removed one cannot
        journal.record(clock.instant(), Kind.DEVICE_REMOVED, LoginThrottle.key(owner.getUsername()), owner.getId(),
                new ClientInfo(null, null), cut(owner.getId().equals(me.getId()) ? label
                        : label + ", retiré par " + me.getDisplayName()));
    }

    /** A device logged in from before trusted devices (its token names none): trusted from now on. */
    @Transactional
    public Adopted adopt(User user, ClientInfo client, String app) {
        Instant now = clock.instant();
        String secret = newSecret();
        TrustedDevice device = devices.save(new TrustedDevice(user, hash(secret), label(app, client.userAgent()), now));
        journal.record(now, Kind.DEVICE_ADOPTED, LoginThrottle.key(user.getUsername()), user.getId(), client,
                device.getLabel());
        return new Adopted(device, secret);
    }

    /** A request decided: the guardian's views refresh, and the alarm for it stops wherever it rings. */
    private void closed(DeviceRequest request) {
        tell(request.getUser(), null);
        users.findFirstByOrderByIdAsc().ifPresent(g -> events.publishEvent(new EntryClosed(request.getId(), g.getId())));
    }

    /** « Anya veut entrer », « Anya n'arrive pas à entrer », « Quelqu'un veut entrer sur ton compte ». */
    private String entryTitle(User account, DeviceRequest asked) {
        if (guardian(account)) {
            return "Quelqu'un veut entrer sur ton compte";
        }
        return account.getDisplayName() + (asked.getReason() != null && asked.getReason().startsWith(REFUSED)
                ? " n'arrive pas à entrer" : " veut entrer");
    }

    /** Requests are kept 30 days (the journal keeps the story). */
    @Scheduled(cron = "0 23 4 * * *")
    public void forgetOld() {
        requests.forgetBefore(clock.instant().minus(KEEP));
    }

    private DeviceRequest decidable(User me, long requestId) {
        DeviceRequest request = requests.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Demande introuvable"));
        if (!request.waiting(clock.instant())) {
            throw new ContentValidationException(NOT_WAITING);
        }
        return request;
    }

    private boolean guardian(User me) {
        return users.findFirstByOrderByIdAsc().map(u -> u.getId().equals(me.getId())).orElse(false);
    }

    /** Devices are the guardian's business alone (account n°1): anyone else is refused. */
    private User requireGuardian(String username) {
        User me = user(username);
        if (!guardian(me)) {
            throw new ForbiddenException(GUARDIAN_ONLY);
        }
        return me;
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("Compte introuvable"));
    }

    /**
     * The guardian's open views refresh (once this is saved); on a new request, he is also
     * notified (a push, when the app is not open). Only him: he alone decides.
     */
    private void tell(User account, DeviceRequest asked) {
        User guardian = users.findFirstByOrderByIdAsc().orElse(null);
        if (guardian == null) {
            return;
        }
        Runnable send = () -> messaging.convertAndSendToUser(guardian.getUsername(), QUEUE, Map.of("type", "changed"));
        if (asked != null) {
            events.publishEvent(new EntryAsked(asked.getId(), guardian.getId(), entryTitle(account, asked),
                    asked.getLabel() + (asked.getReason() == null ? "" : " · " + asked.getReason()), asked.getExpiresAt()));
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send.run();
                }
            });
        } else {
            send.run();
        }
        if (asked != null) {
            String reason = asked.getReason();
            String body = reason == null
                    ? (guardian.getId().equals(account.getId())
                            ? "🔐 Un nouvel appareil veut entrer sur ton compte : laisse-le entrer, ou refuse."
                            : "🔐 Un nouvel appareil veut entrer sur le compte " + of(account.getDisplayName())
                            + " : laisse-le entrer, ou refuse.")
                    : reason.startsWith(REFUSED)
                    ? "🆘 " + account.getDisplayName() + " n'arrive pas à entrer (" + reason + ") depuis « "
                    + asked.getLabel() + " » : touche pour l'aider."
                    : "🔐 " + account.getDisplayName() + " veut entrer : bloquée (" + reason
                    + "), son mot de passe est bon. Touche pour décider.";
            events.publishEvent(new LiveEvents.Notice(guardian.getId(), body, "/", "device-request"));
        }
    }

    /**
     * The device's name: « MemoChat · Android » for our apps, the name it gives itself otherwise
     * (« WuOS · Pixel 8 », cleaned, 60 characters at most), else what its browser says.
     */
    /** « d'Anya », « de Lou ». */
    static String of(String name) {
        return name != null && name.matches("(?iu)^[aeiouyhàâäéèêëîïôöûùü].*") ? "d'" + name : "de " + name;
    }

    static String label(String name, String userAgent) {
        String device = DeviceLabel.of(userAgent);
        if (name != null && APPS.contains(name)) {
            return cut(name + " · " + device.replace("Appli ", ""));
        }
        String given = name == null ? "" : name.replaceAll("\\p{Cntrl}", " ").replaceAll("\\s+", " ").strip();
        if (!given.isEmpty()) {
            return given.length() <= 60 ? given : given.substring(0, 59) + "…";
        }
        return cut(device);
    }

    /** 32 random bytes, URL-safe. */
    static String newSecret() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String hash(String secret) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String cut(String text) {
        return text.length() <= 120 ? text : text.substring(0, 119) + "…";
    }
}
