package com.memocat.security;

import com.memocat.domain.User;
import com.memocat.repository.TrustedDeviceRepository;
import com.memocat.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Decides whether a connection token still opens the app: valid signature and
 * expiry, issued after the account last chose "log out all my devices", and its
 * device still trusted (removing a device ends its tokens at once, see auth/Devices), its
 * account not blocked (Réglages › Comptes, see auth/AccountsAdmin).
 * Both are cached (one lookup, then memory: the app runs as a single server), so
 * each request costs a map read. A token from before trusted devices names none:
 * it still opens until it runs out (a day), and its device can then be trusted (adopt).
 */
@Service
public class TokenGate {

    private final JwtService jwt;
    private final UserRepository users;
    private final TrustedDeviceRepository devices;
    private final Clock clock;
    private final Map<String, Optional<Instant>> validAfter = new ConcurrentHashMap<>();
    private final Map<Long, Boolean> deviceTrusted = new ConcurrentHashMap<>();
    private final Map<String, Boolean> blocked = new ConcurrentHashMap<>();

    @Autowired
    public TokenGate(JwtService jwt, UserRepository users, TrustedDeviceRepository devices) {
        this(jwt, users, devices, Clock.systemUTC());
    }

    TokenGate(JwtService jwt, UserRepository users, TrustedDeviceRepository devices, Clock clock) {
        this.jwt = jwt;
        this.users = users;
        this.devices = devices;
        this.clock = clock;
    }

    /** @return the username when the token is valid and not revoked. */
    public Optional<String> authenticate(String token) {
        return check(token).map(JwtService.Verified::username);
    }

    /** The trusted device of this "Bearer …" header's token, or null (none, invalid, or from before trusted devices). */
    public Long deviceOf(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            return null;
        }
        return check(authorizationHeader.substring(7)).map(JwtService.Verified::deviceId).orElse(null);
    }

    /** Whether this header's token is a valid one from before trusted devices (no device named). */
    public boolean fromBeforeDevices(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            return false;
        }
        return check(authorizationHeader.substring(7)).map(v -> v.deviceId() == null).orElse(false);
    }

    private Optional<JwtService.Verified> check(String token) {
        return jwt.verify(token)
                .filter(v -> !blocked(v.username()))
                .filter(v -> validAfter(v.username()).map(after -> !v.issuedAt().isBefore(after)).orElse(true))
                .filter(v -> v.deviceId() == null || deviceTrusted.computeIfAbsent(v.deviceId(), devices::existsById));
    }

    /**
     * A token that may be renewed (see JwtService#verifyRenewable, run out less than {@code within}
     * ago), issued after the account's last "log out all" (a password change included), its device
     * still trusted.
     */
    public Optional<JwtService.Verified> renewable(String token, Duration within) {
        return jwt.verifyRenewable(token, within)
                .filter(v -> !blocked(v.username()))
                .filter(v -> validAfter(v.username()).map(after -> !v.issuedAt().isBefore(after)).orElse(true))
                .filter(v -> deviceTrusted.computeIfAbsent(v.deviceId(), devices::existsById));
    }

    /** This device was removed: its tokens open nothing from now on. */
    public void forgetDevice(long deviceId) {
        deviceTrusted.put(deviceId, false);
    }

    /**
     * Refuses every token issued so far for this account, this device's too.
     * Tokens carry whole seconds, so the cut is the next second: a token issued
     * in the current one is refused as well.
     */
    @Transactional
    public void revokeAll(String username) {
        User user = users.findByUsername(username).orElseThrow();
        Instant cut = clock.instant().truncatedTo(ChronoUnit.SECONDS).plusSeconds(1);
        user.setTokensValidAfter(cut);
        users.save(user);
        validAfter.put(username, Optional.of(cut));
    }

    /** This account was blocked or unblocked (auth/AccountsAdmin): its tokens open, or not, from now on. */
    public void setBlocked(String username, boolean isBlocked) {
        blocked.put(username, isBlocked);
    }

    private boolean blocked(String username) {
        Boolean known = blocked.get(username);
        if (known == null) {
            read(username);
            known = blocked.get(username);
        }
        return known;
    }

    private Optional<Instant> validAfter(String username) {
        Optional<Instant> known = validAfter.get(username);
        if (known == null) {
            read(username);
            known = validAfter.get(username);
        }
        return known;
    }

    /** One lookup of the account for both (what a change put there since is kept). */
    private void read(String username) {
        Optional<User> user = users.findByUsername(username);
        validAfter.putIfAbsent(username, user.map(User::getTokensValidAfter));
        blocked.putIfAbsent(username, user.map(User::isBlocked).orElse(false));
    }
}
