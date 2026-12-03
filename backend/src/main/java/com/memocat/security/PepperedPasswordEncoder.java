package com.memocat.security;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;

/**
 * Passwords stored "peppered": first sealed with HMAC-SHA256 under a key derived from the server's
 * own secret (MEMOCAT_JWT_SECRET, never in the database), then hashed with bcrypt at cost 12.
 * A copy of the database alone (a leaked backup) gives nothing to guess against, even for a
 * simple password. The seal also takes any length (bcrypt alone reads 72 bytes at most).
 * <p>
 * Hashes from before (plain bcrypt) still open, and say they want an upgrade: the next login
 * stores the peppered one (see AuthService). If the server's secret ever changes, peppered
 * passwords no longer open: it must stay as it is.
 */
public class PepperedPasswordEncoder implements PasswordEncoder {

    static final String PREFIX = "{pepper1}";
    static final int COST = 12;

    private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder(COST);
    private final SecretKeySpec key;

    public PepperedPasswordEncoder(String serverSecret) {
        if (serverSecret == null || serverSecret.isBlank()) {
            throw new IllegalStateException("The server's secret is required to pepper passwords");
        }
        try {
            byte[] derived = MessageDigest.getInstance("SHA-256")
                    .digest(("memocat:password-pepper:" + serverSecret).getBytes(StandardCharsets.UTF_8));
            this.key = new SecretKeySpec(derived, "HmacSHA256");
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public String encode(CharSequence rawPassword) {
        return PREFIX + bcrypt.encode(pepper(rawPassword));
    }

    @Override
    public boolean matches(CharSequence rawPassword, String encodedPassword) {
        if (rawPassword == null || encodedPassword == null || encodedPassword.isEmpty()) {
            return false;
        }
        if (encodedPassword.startsWith(PREFIX)) {
            return bcrypt.matches(pepper(rawPassword), encodedPassword.substring(PREFIX.length()));
        }
        return bcrypt.matches(rawPassword, encodedPassword); // from before: plain bcrypt
    }

    @Override
    public boolean upgradeEncoding(String encodedPassword) {
        return encodedPassword == null || !encodedPassword.startsWith(PREFIX);
    }

    private String pepper(CharSequence rawPassword) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            byte[] sealed = mac.doFinal(rawPassword.toString().getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(sealed);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
