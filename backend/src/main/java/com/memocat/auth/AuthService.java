package com.memocat.auth;

import com.memocat.auth.dto.LoginResponse;
import com.memocat.auth.dto.UserDto;
import com.memocat.domain.LoginEvent;
import com.memocat.domain.User;
import com.memocat.repository.UserRepository;
import com.memocat.chat.LiveSockets;
import com.memocat.push.PushSubscriptionService;
import com.memocat.security.JwtService;
import com.memocat.security.TokenGate;
import com.memocat.web.ContentValidationException;
import com.memocat.web.TooSoonException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Set;

@Service
public class AuthService {

    static final int MIN_PASSWORD_LENGTH = 12;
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
    /** Checked against for unknown users, so both failures take the same time. */
    private final String dummyHash;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       LoginThrottle throttle,
                       TokenGate tokenGate,
                       LiveSockets liveSockets,
                       PushSubscriptionService pushSubscriptions,
                       IpBans ipBans) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.throttle = throttle;
        this.tokenGate = tokenGate;
        this.liveSockets = liveSockets;
        this.pushSubscriptions = pushSubscriptions;
        this.ipBans = ipBans;
        this.dummyHash = passwordEncoder.encode("memocat-no-such-user");
    }

    /**
     * Authenticates a username/password pair. Uses a generic error for both
     * unknown-user and wrong-password so login does not leak which usernames exist.
     * Every try is written down; a banned address or a locked name is refused before any
     * password check (see {@link LoginThrottle}). A password stored the old way (plain bcrypt)
     * is stored again peppered once it has opened.
     */
    public LoginResponse login(String username, String rawPassword, ClientInfo client) {
        if (throttle.refuses(username, client)) {
            throw new TooSoonException(LoginThrottle.TOO_MANY);
        }
        User user = userRepository.findByUsername(username).orElse(null);
        if (user == null) {
            passwordEncoder.matches(rawPassword, dummyHash);
            throttle.failed(LoginEvent.Kind.UNKNOWN_USER, username, null, client);
            String key = LoginThrottle.key(username);
            if (DECOY_NAMES.contains(key)) {
                ipBans.ban(client, "compte-leurre « " + key + " »", IpBans.TRAP_BAN, 1);
            }
            throw new BadCredentialsException("Invalid username or password");
        }

        if (!passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
            throttle.failed(LoginEvent.Kind.LOGIN_FAILED, user.getUsername(), user, client);
            throw new BadCredentialsException("Invalid username or password");
        }
        if (passwordEncoder.upgradeEncoding(user.getPasswordHash())) {
            user.setPasswordHash(passwordEncoder.encode(rawPassword));
            userRepository.save(user);
        }
        throttle.succeeded(LoginEvent.Kind.LOGIN_OK, user, client);

        JwtService.IssuedToken issued = jwtService.generate(user.getUsername());
        return new LoginResponse(issued.token(), issued.expiresAt(), UserDto.from(user));
    }

    /**
     * "Changer mon mot de passe": the current one first (a wrong one counts as a failed
     * login, see {@link LoginThrottle}), then the new one, 12 characters or more and at most
     * 72 bytes. Then, as "log out all my devices", every device of this account is logged out,
     * this one included: an intruder already in is put out too.
     */
    @Transactional
    public void changePassword(String username, String currentPassword, String newPassword, ClientInfo client) {
        if (throttle.refuses(username, client)) {
            throw new TooSoonException(LoginThrottle.TOO_MANY);
        }
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
        if (newPassword == null || newPassword.codePointCount(0, newPassword.length()) < MIN_PASSWORD_LENGTH) {
            throw new ContentValidationException("Le nouveau mot de passe doit faire au moins "
                    + MIN_PASSWORD_LENGTH + " caractères.");
        }
        if (newPassword.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new ContentValidationException("Le nouveau mot de passe est trop long.");
        }
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throttle.failed(LoginEvent.Kind.PASSWORD_CHANGE_FAILED, user.getUsername(), user, client);
            throw new ContentValidationException("Mot de passe actuel incorrect.");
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
