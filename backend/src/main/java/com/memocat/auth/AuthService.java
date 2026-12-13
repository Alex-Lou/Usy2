package com.memocat.auth;

import com.memocat.auth.dto.DeviceDtos.AdoptResponse;
import com.memocat.auth.dto.DeviceDtos.PendingLogin;
import com.memocat.auth.dto.DeviceDtos.WaitResponse;
import com.memocat.auth.dto.LoginResponse;
import com.memocat.auth.dto.UserDto;
import com.memocat.domain.LoginEvent;
import com.memocat.domain.TrustedDevice;
import com.memocat.domain.User;
import com.memocat.repository.UserRepository;
import com.memocat.chat.LiveSockets;
import com.memocat.push.PushSubscriptionService;
import com.memocat.security.JwtService;
import com.memocat.security.TokenGate;
import com.memocat.web.ChallengeException;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.TooSoonException;
import com.memocat.web.UnauthorizedException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Set;

@Service
public class AuthService {

    static final int MIN_PASSWORD_LENGTH = 12;
    /** Anya's password refused this many times in a row: Ilya is told, and from her device asked to let her in. */
    static final int HELP_AFTER = 2;
    /**
     * Names only robots try: typing one (when no account has it) bans the address a week at once
     * (the answer stays the same as any wrong name: nothing tells it was a decoy).
     */
    static final Set<String> DECOY_NAMES = Set.of("admin", "administrator", "administrateur", "root", "test", "user",
            "guest", "demo", "support", "info", "webmaster", "oracle", "postgres", "mysql", "ubuntu", "pi", "ftp",
            "operator", "manager", "sysadmin", "superuser", "default", "backup");
    /** A sane maximum (what bcrypt alone reads; the pepper itself takes any length). */
    static final int MAX_PASSWORD_BYTES = 72;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginThrottle throttle;
    private final TokenGate tokenGate;
    private final LiveSockets liveSockets;
    private final PushSubscriptionService pushSubscriptions;
    private final IpBans ipBans;
    private final Honeytokens honeytokens;
    private final Devices devices;
    /** Checked against for unknown users, so both failures take the same time. */
    private final String dummyHash;

    /** What a login gives: a connection, or (on a device the account does not trust) a number to wait with. */
    public record LoginOutcome(LoginResponse login, PendingLogin pending) {
    }

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       LoginThrottle throttle,
                       TokenGate tokenGate,
                       LiveSockets liveSockets,
                       PushSubscriptionService pushSubscriptions,
                       IpBans ipBans,
                       Devices devices,
                       Honeytokens honeytokens) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.throttle = throttle;
        this.tokenGate = tokenGate;
        this.liveSockets = liveSockets;
        this.pushSubscriptions = pushSubscriptions;
        this.ipBans = ipBans;
        this.devices = devices;
        this.honeytokens = honeytokens;
        this.dummyHash = passwordEncoder.encode("memocat-no-such-user");
    }

    /**
     * Authenticates a username/password pair. Uses a generic error for both
     * unknown-user and wrong-password so login does not leak which usernames exist.
     * Every try is written down; a banned address or a locked name is refused before any
     * password check (see {@link LoginThrottle}): on a device the account does not trust, that
     * refusal comes with the trap's questions (they never open anything). A password stored the
     * old way (plain bcrypt) is stored again peppered once it has opened. For Ilya's own account,
     * the right password opens only on a trusted device ({@code deviceSecret}); elsewhere it starts a
     * request that a trusted device must approve (see {@link Devices}). The name is found whatever its
     * capitals and spaces around (« Anya », a phone's keyboard).
     * <p>
     * Anya (as Ilya chose): her right password lets her in at once, from any device, even stopped at
     * the door ({@code held}: a banned address, the world's lists, too many calls), the device then
     * trusted (see {@link Devices#admit}). Only after many mistakes (as many as lock) does Ilya decide,
     * with a number to check (see {@link Devices#ask}): the right password stopped at the door or on a
     * new device, her account locked with the right password on one of her devices. Her password
     * refused {@link #HELP_AFTER} times in a row from one of her devices: Ilya is asked too. From a
     * device not hers, refused twice: Ilya is only told (it may be anyone).
     */
    public LoginOutcome login(String username, String rawPassword, String deviceSecret, String app, ClientInfo client) {
        return login(username, rawPassword, deviceSecret, app, client, null);
    }

    public LoginOutcome login(String username, String rawPassword, String deviceSecret, String app, ClientInfo client,
                              String held) {
        if (honeytokens.isBait(rawPassword) || honeytokens.isBait(username)) {
            // A fake credential, only ever shown to robots in a fake file: banned a year, told as a failure.
            ipBans.honeytoken(client, "connexion");
            throw new UnauthorizedException(AuthError.BAD_CREDENTIALS);
        }
        username = username == null ? "" : username.strip();
        User user = userRepository.findByUsernameIgnoreCase(username).orElse(null);
        boolean trustedDevice = devices.trusts(user, deviceSecret);
        if (held != null) {
            // Let through by the door (auth/Thorns) only for one of ours: her password says whether to ask Ilya.
            if (!devices.helpable(user) || (!trustedDevice && throttle.isLocked(user.getUsername()))) {
                throw new ForbiddenException(CommonError.FORBIDDEN); // and the lock holds for a device not hers
            }
            if (!passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
                throttle.failed(LoginEvent.Kind.LOGIN_FAILED, user.getUsername(), user, client);
                PendingLogin help = helpAfterFailures(user, client, app, deviceSecret, trustedDevice);
                if (help != null) {
                    return new LoginOutcome(null, help);
                }
                throw new ForbiddenException(CommonError.FORBIDDEN);
            }
            refuseIfBlocked(user);
            if (!manyMistakes(user)) {
                return admitted(user, devices.admit(user, client, app, deviceSecret, held), client);
            }
            return new LoginOutcome(null, pending(devices.ask(user, client, app, deviceSecret, held)));
        }
        if (throttle.refuses(username, client, trustedDevice)) {
            if (trustedDevice && devices.helpable(user)) {
                // Her own device, her account locked: the right password asks Ilya to let her in.
                if (passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
                    refuseIfBlocked(user);
                    return new LoginOutcome(null, pending(devices.ask(user, client, app, deviceSecret, Devices.LOCKED)));
                }
                PendingLogin help = helpAfterFailures(user, client, app, deviceSecret, true);
                if (help != null) {
                    return new LoginOutcome(null, help);
                }
            }
            if (trustedDevice) {
                throw new TooSoonException(AuthError.TOO_MANY_TRIES);
            }
            throw new ChallengeException(AuthError.TOO_MANY_TRIES);
        }
        if (user == null) {
            passwordEncoder.matches(rawPassword, dummyHash);
            throttle.failed(LoginEvent.Kind.UNKNOWN_USER, username, null, client);
            String key = LoginThrottle.key(username);
            if (DECOY_NAMES.contains(key)) {
                ipBans.ban(client, "compte-leurre « " + key + " »", IpBans.TRAP_BAN, 1);
            }
            throw new UnauthorizedException(AuthError.BAD_CREDENTIALS);
        }

        if (!passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
            throttle.failed(LoginEvent.Kind.LOGIN_FAILED, user.getUsername(), user, client);
            PendingLogin help = devices.helpable(user)
                    ? helpAfterFailures(user, client, app, deviceSecret, trustedDevice) : null;
            if (help != null) {
                return new LoginOutcome(null, help);
            }
            throw new UnauthorizedException(AuthError.BAD_CREDENTIALS);
        }
        refuseIfBlocked(user);
        if (passwordEncoder.upgradeEncoding(user.getPasswordHash())) {
            user.setPasswordHash(passwordEncoder.encode(rawPassword));
            userRepository.save(user);
        }
        TrustedDevice device = devices.recognise(user, deviceSecret);
        if (device == null) {
            if (devices.helpable(user) && !manyMistakes(user)) {
                return admitted(user, devices.admit(user, client, app, deviceSecret, null), client);
            }
            return new LoginOutcome(null, pending(devices.ask(user, client, app, deviceSecret)));
        }
        throttle.succeeded(LoginEvent.Kind.LOGIN_OK, user, client);

        JwtService.IssuedToken issued = jwtService.generate(user.getUsername(), device.getId());
        return new LoginOutcome(new LoginResponse(issued.token(), issued.expiresAt(), UserDto.from(user)), null);
    }

    /**
     * Her password refused {@link #HELP_AFTER} times in a row: from one of her devices, Ilya is asked
     * to let her in (null otherwise); from a device not hers, he is only told, once.
     */
    private PendingLogin helpAfterFailures(User user, ClientInfo client, String app, String deviceSecret,
                                           boolean trustedDevice) {
        long failures = throttle.failuresInARow(user.getUsername());
        if (failures < HELP_AFTER) {
            return null;
        }
        if (trustedDevice) {
            return pending(devices.ask(user, client, app, deviceSecret, Devices.REFUSED + " " + failures + " fois"));
        }
        if (failures == HELP_AFTER) {
            devices.tellFailed(user, client, app, failures);
        }
        return null;
    }

    /**
     * Blocked by account n°1 (Réglages › Comptes): said only once the password was right, so a
     * stranger learns nothing. TokenGate refuses its tokens anyway; this is the words on the screen.
     */
    private static void refuseIfBlocked(User user) {
        if (user.isBlocked()) {
            throw new ForbiddenException(AuthError.ACCOUNT_BLOCKED);
        }
    }

    /** Wrong as many times as it takes to lock, lately: then Ilya decides (with the number), even with the right password. */
    private boolean manyMistakes(User user) {
        return throttle.failuresInARow(user.getUsername()) >= LoginThrottle.FIRST_LOCK;
    }

    /** Anya in at once (auth/Devices.admit): her connection, naming the device, and its secret to keep. */
    private LoginOutcome admitted(User user, Devices.Adopted adopted, ClientInfo client) {
        throttle.succeeded(LoginEvent.Kind.LOGIN_OK, user, client);
        JwtService.IssuedToken issued = jwtService.generate(user.getUsername(), adopted.device().getId());
        return new LoginOutcome(new LoginResponse(issued.token(), issued.expiresAt(), UserDto.from(user), adopted.secret()), null);
    }

    private static PendingLogin pending(Devices.Asked asked) {
        return new PendingLogin(true, asked.code(), asked.expiresAt(), asked.secret(), asked.approver(), asked.reason());
    }

    /** How long a trusted device may stay unopened and still renew its connection by itself (then: the password). */
    static final java.time.Duration RENEW_WITHIN = java.time.Duration.ofDays(90);

    /**
     * A trusted device renews its connection by itself (like any app that keeps you logged in): its
     * token, still running or run out less than {@link #RENEW_WITHIN} ago, and its own secret. Refused
     * once the account chose "log out all" or changed its password, once the device was removed, or
     * with another device's secret: the password is asked then.
     */
    @Transactional
    public LoginResponse renew(String token, String deviceSecret) {
        JwtService.Verified verified = tokenGate.renewable(token, RENEW_WITHIN)
                .orElseThrow(() -> new UnauthorizedException(AuthError.SESSION_EXPIRED));
        User user = userRepository.findByUsername(verified.username())
                .orElseThrow(() -> new UnauthorizedException(AuthError.SESSION_EXPIRED));
        if (!devices.holds(user, verified.deviceId(), deviceSecret)) {
            throw new UnauthorizedException(AuthError.SESSION_EXPIRED);
        }
        JwtService.IssuedToken issued = jwtService.generate(user.getUsername(), verified.deviceId());
        return new LoginResponse(issued.token(), issued.expiresAt(), UserDto.from(user));
    }

    /** The new device asks whether it was let in: once it was, its connection (only once). */
    @Transactional
    public WaitResponse waitForApproval(String secret, ClientInfo client) {
        Devices.Waited waited = devices.waitFor(secret);
        if (waited.user() == null) {
            return new WaitResponse(waited.status(), null);
        }
        User user = waited.user();
        refuseIfBlocked(user);
        throttle.succeeded(LoginEvent.Kind.LOGIN_OK, user, client);
        JwtService.IssuedToken issued = jwtService.generate(user.getUsername(), waited.deviceId());
        return new WaitResponse(waited.status(), new LoginResponse(issued.token(), issued.expiresAt(), UserDto.from(user)));
    }

    /**
     * A device logged in from before trusted devices (its token names none) becomes trusted: a
     * new token naming it, and the secret it keeps for its next logins.
     */
    @Transactional
    public AdoptResponse adopt(String username, String authorizationHeader, String app, ClientInfo client) {
        if (!tokenGate.fromBeforeDevices(authorizationHeader)) {
            throw new ContentValidationException(AuthError.DEVICE_ALREADY_TRUSTED);
        }
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
        Devices.Adopted adopted = devices.adopt(user, client, app);
        JwtService.IssuedToken issued = jwtService.generate(user.getUsername(), adopted.device().getId());
        return new AdoptResponse(issued.token(), issued.expiresAt(), adopted.secret());
    }

    /** An answer to the trap's questions: written down in the journal (shown in the console), never right. */
    public void trapAnswer(String username, String question, String answer, ClientInfo client) {
        String detail = "« " + clip(answer, 50) + " » à « " + clip(question, 50) + " »";
        throttle.trapAnswered(username, client, detail);
    }

    private static String clip(String text, int max) {
        String t = text == null ? "" : text.strip().replaceAll("\\s+", " ");
        return t.length() <= max ? t : t.substring(0, max - 1) + "…";
    }

    /**
     * "Changer mon mot de passe": the current one first (a wrong one counts as a failed
     * login, see {@link LoginThrottle}), then the new one, 12 characters or more and at most
     * 72 bytes. Then, as "log out all my devices", every device of this account is logged out,
     * this one included: an intruder already in is put out too.
     */
    @Transactional
    public void changePassword(String username, String currentPassword, String newPassword, ClientInfo client) {
        // Signed in: one of the account's trusted devices (only they get a token). An address ban
        // (a robot sharing the address) does not stop it; a locked account does.
        if (throttle.refuses(username, client, true)) {
            throw new TooSoonException(AuthError.TOO_MANY_TRIES);
        }
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
        if (newPassword == null || newPassword.codePointCount(0, newPassword.length()) < MIN_PASSWORD_LENGTH) {
            throw new ContentValidationException(AuthError.PASSWORD_TOO_SHORT, MIN_PASSWORD_LENGTH);
        }
        if (newPassword.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new ContentValidationException(AuthError.PASSWORD_TOO_LONG);
        }
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throttle.failed(LoginEvent.Kind.PASSWORD_CHANGE_FAILED, user.getUsername(), user, client);
            throw new ContentValidationException(AuthError.PASSWORD_WRONG);
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        logoutEverywhere(user.getUsername());
        throttle.succeeded(LoginEvent.Kind.PASSWORD_CHANGED, user, client);
    }

    /** The "Zone rouge" button: written down in the security journal, then {@link #logoutEverywhere(String)}. */
    public void logoutEverywhere(String username, ClientInfo client) {
        logoutEverywhere(username);
        userRepository.findByUsername(username)
                .ifPresent(user -> throttle.succeeded(LoginEvent.Kind.LOGOUT_ALL, user, client));
    }

    /** "Log out all my devices": every connection of this account, this one included, ends now, and no device keeps its notifications. */
    public void logoutEverywhere(String username) {
        tokenGate.revokeAll(username);
        liveSockets.closeAllOf(username);
        pushSubscriptions.removeAllOf(username);
    }

    /** Looks up the currently authenticated user by username (from the JWT subject). */
    public UserDto currentUser(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
        return UserDto.from(user);
    }
}
