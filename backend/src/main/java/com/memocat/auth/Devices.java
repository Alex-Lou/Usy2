package com.memocat.auth;

import com.memocat.chat.LiveSockets;
import com.memocat.domain.DeviceRequest;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.TrustedDevice;
import com.memocat.domain.User;
import com.memocat.guard.DeviceLabel;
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
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Trusted devices: on a device it does not know, the right password is not enough any more.
 * The new device shows a number; on a trusted device of the guardian (account n°1, Ilya: he alone
 * manages devices, for both accounts), the right number among three must be touched. A wrong number
 * refuses; « Ce n'est pas moi » refuses and bans the address for 7 days. Every step goes in the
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

    /** A request made: what the new device shows and keeps; {@code approver}: who must say yes (null: the guardian himself). */
    public record Asked(String secret, int code, Instant expiresAt, String approver) {
    }

    /** A request as the new device sees it when it asks again; the device is set once, when it is just let in. */
    public record Waited(String status, User user, Long deviceId) {
        static final String WAITING = "waiting";
        static final String APPROVED = "approved";
        static final String REFUSED = "refused";
        static final String EXPIRED = "expired";
    }

    public enum Decision {
        APPROVED, WRONG_NUMBER
    }

    public record DeviceView(long id, String account, boolean mine, String label, Instant createdAt,
                             Instant lastSeenAt, boolean current) {
    }

    public record RequestView(long id, String account, boolean mine, String label, String ip, Instant createdAt,
                              Instant expiresAt, List<Integer> choices) {
    }

    /** {@code manager}: the guardian, who alone sees and manages devices (empty lists for anyone else). */
    public record View(boolean manager, List<DeviceView> devices, List<RequestView> requests) {
    }

    public record Adopted(TrustedDevice device, String secret) {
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
    private final Clock clock;

    @Autowired
    public Devices(TrustedDeviceRepository devices, DeviceRequestRepository requests, UserRepository users,
                   SecurityJournal journal, IpBans bans, TokenGate tokens, LiveSockets sockets,
                   SimpMessagingTemplate messaging, ApplicationEventPublisher events) {
        this(devices, requests, users, journal, bans, tokens, sockets, messaging, events, Clock.systemUTC());
    }

    Devices(TrustedDeviceRepository devices, DeviceRequestRepository requests, UserRepository users,
            SecurityJournal journal, IpBans bans, TokenGate tokens, LiveSockets sockets,
            SimpMessagingTemplate messaging, ApplicationEventPublisher events, Clock clock) {
        this.devices = devices;
        this.requests = requests;
        this.users = users;
        this.journal = journal;
        this.bans = bans;
        this.tokens = tokens;
        this.sockets = sockets;
        this.messaging = messaging;
        this.events = events;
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
     * The device's own key is used when it has one ({@code key}), else one is made for it; the same
     * device asking again replaces its earlier request.
     */
    @Transactional
    public Asked ask(User user, ClientInfo client, String name, String key) {
        Instant now = clock.instant();
        String secret = key != null && KEY.matcher(key).matches() ? key : newSecret();
        requests.forgetSecret(hash(secret));
        if (requests.countByUserIdAndStatusAndExpiresAtAfter(user.getId(), DeviceRequest.Status.PENDING, now)
                >= MAX_WAITING) {
            throw new TooSoonException(TOO_MANY);
        }
        int code = 10 + RANDOM.nextInt(90);
        String label = label(name, client.userAgent());
        DeviceRequest request = requests.save(new DeviceRequest(user, hash(secret), label, client.ip(),
                client.userAgent(), code, choices(code), now, now.plus(WAIT)));
        journal.record(now, Kind.DEVICE_PENDING, LoginThrottle.key(user.getUsername()), user.getId(), client, label);
        tell(user, true);
        String approver = guardian(user) ? null
                : users.findFirstByOrderByIdAsc().map(User::getDisplayName).orElse(null);
        return new Asked(secret, code, request.getExpiresAt(), approver);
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
                    return new RequestView(r.getId(), account.getDisplayName(), account.getId().equals(me.getId()),
                            r.getLabel(), r.getIp(), r.getCreatedAt(), r.getExpiresAt(), numbers(r.getChoices()));
                })
                .toList();
        return new View(true, all, waiting);
    }

    /** The number touched (by the guardian): the right one lets the device in, a wrong one refuses it. */
    @Transactional
    public Decision approve(String username, long requestId, int code) {
        User me = requireGuardian(username);
        DeviceRequest request = decidable(me, requestId);
        Instant now = clock.instant();
        ClientInfo newcomer = new ClientInfo(request.getIp(), request.getUserAgent());
        String key = LoginThrottle.key(request.getUser().getUsername());
        if (code != request.getCode()) {
            if (requests.decide(requestId, DeviceRequest.Status.REFUSED, now, me.getId()) == 0) {
                throw new ContentValidationException(NOT_WAITING);
            }
            journal.record(now, Kind.DEVICE_REFUSED, key, request.getUser().getId(), newcomer,
                    cut("mauvais nombre touché par " + me.getDisplayName()));
            tell(request.getUser(), false);
            return Decision.WRONG_NUMBER;
        }
        if (requests.decide(requestId, DeviceRequest.Status.APPROVED, now, me.getId()) == 0) {
            throw new ContentValidationException(NOT_WAITING);
        }
        devices.save(new TrustedDevice(request.getUser(), request.getSecretHash(), request.getLabel(), now));
        journal.record(now, Kind.DEVICE_APPROVED, key, request.getUser().getId(), newcomer,
                cut(request.getLabel() + ", validé par " + me.getDisplayName()));
        tell(request.getUser(), false);
        return Decision.APPROVED;
    }

    /** « Ce n'est pas moi » : refused, and its address banned for 7 days. */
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
        tell(request.getUser(), false);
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
    private void tell(User account, boolean newRequest) {
        User guardian = users.findFirstByOrderByIdAsc().orElse(null);
        if (guardian == null) {
            return;
        }
        Runnable send = () -> messaging.convertAndSendToUser(guardian.getUsername(), QUEUE, Map.of("type", "changed"));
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
        if (newRequest) {
            String body = guardian.getId().equals(account.getId())
                    ? "🔐 Un nouvel appareil veut entrer sur ton compte : touche le bon nombre, ou refuse."
                    : "🔐 Un nouvel appareil veut entrer sur le compte " + of(account.getDisplayName())
                    + " : touche le bon nombre, ou refuse.";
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

    /** Three different numbers from 10 to 99, the right one among them, in any order: "12,47,83". */
    static String choices(int code) {
        Set<Integer> picked = new LinkedHashSet<>();
        picked.add(code);
        while (picked.size() < 3) {
            picked.add(10 + RANDOM.nextInt(90));
        }
        List<Integer> shuffled = new ArrayList<>(picked);
        Collections.shuffle(shuffled, RANDOM);
        return shuffled.stream().map(String::valueOf).collect(Collectors.joining(","));
    }

    static List<Integer> numbers(String choices) {
        return Arrays.stream(choices.split(",")).map(Integer::valueOf).toList();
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
