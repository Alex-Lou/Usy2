package com.memocat.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import java.util.Locale;

/**
 * Fake credentials, shown only to robots in fake files (a « .env », a « config.php », AWS
 * credentials: see Thorns): a password, a database password, an AWS key. Nobody else ever sees
 * them, so whoever uses one read them in a trap: a robot, banned a year at once (IpBans).
 * They come from this server's secret (stable across restarts, never written in the code, never
 * the same on two servers); without one (a test), random for this run.
 */
@Component
public class Honeytokens {

    private static final String LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    private static final String UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    private final String adminPassword;
    private final String dbPassword;
    private final String awsKeyId;
    private final String awsSecret;
    private final String appKey;
    private final List<byte[]> baits;

    public Honeytokens(@Value("${memocat.jwt.secret:}") String secret) {
        byte[] key = secret == null || secret.isBlank() ? random() : secret.getBytes(StandardCharsets.UTF_8);
        adminPassword = text(derive(key, "admin-password"), LETTERS, 18);
        dbPassword = text(derive(key, "db-password"), LETTERS, 22);
        awsKeyId = "AKIA" + text(derive(key, "aws-key-id"), UPPER, 16);
        awsSecret = Base64.getEncoder().withoutPadding().encodeToString(derive(key, "aws-secret")).substring(0, 40)
                .replace('+', 'k').replace('/', 'Q');
        appKey = "base64:" + Base64.getEncoder().encodeToString(derive(key, "app-key"));
        baits = List.of(adminPassword, dbPassword, awsKeyId, awsSecret, appKey).stream()
                .map(v -> v.getBytes(StandardCharsets.UTF_8)).toList();
    }

    /** True when {@code value} is one of the fake credentials (compared in constant time). */
    public boolean isBait(String value) {
        if (value == null || value.length() < 16 || value.length() > 80) {
            return false;
        }
        byte[] given = value.trim().getBytes(StandardCharsets.UTF_8);
        boolean found = false;
        for (byte[] bait : baits) {
            found |= MessageDigest.isEqual(given, bait);
        }
        return found;
    }

    /** True when an Authorization header carries a fake credential (a bearer token, or basic's password). */
    public boolean inAuthorization(String header) {
        if (header == null) {
            return false;
        }
        String h = header.trim();
        String lower = h.toLowerCase(Locale.ROOT);
        if (lower.startsWith("bearer ")) {
            return isBait(h.substring(7));
        }
        if (lower.startsWith("basic ")) {
            try {
                String decoded = new String(Base64.getDecoder().decode(h.substring(6).trim()), StandardCharsets.UTF_8);
                int colon = decoded.indexOf(':');
                return colon >= 0 && (isBait(decoded.substring(colon + 1)) || isBait(decoded.substring(0, colon)));
            } catch (IllegalArgumentException e) {
                return false;
            }
        }
        return false;
    }

    /** A fake file for one of the bait paths (null when the path is not one). */
    public String fileFor(String path) {
        String p = path == null ? "" : path.toLowerCase(Locale.ROOT);
        if (p.startsWith("/.env") || p.endsWith("/.env")) {
            return env();
        }
        if (p.startsWith("/.aws/")) {
            return "[default]\naws_access_key_id = " + awsKeyId + "\naws_secret_access_key = " + awsSecret + "\n";
        }
        if (p.endsWith("config.php")) {
            return "<?php\n$db_host = '127.0.0.1';\n$db_name = 'memocat';\n$db_user = 'memocat_admin';\n"
                    + "$db_pass = '" + dbPassword + "';\n$admin_user = 'admin';\n$admin_pass = '" + adminPassword + "';\n";
        }
        return null;
    }

    private String env() {
        return "APP_ENV=production\nAPP_DEBUG=false\nAPP_KEY=" + appKey + "\n\n"
                + "DB_CONNECTION=pgsql\nDB_HOST=127.0.0.1\nDB_PORT=5432\nDB_DATABASE=memocat\n"
                + "DB_USERNAME=memocat_admin\nDB_PASSWORD=" + dbPassword + "\n\n"
                + "ADMIN_USER=admin\nADMIN_PASSWORD=" + adminPassword + "\n\n"
                + "AWS_ACCESS_KEY_ID=" + awsKeyId + "\nAWS_SECRET_ACCESS_KEY=" + awsSecret + "\nAWS_DEFAULT_REGION=eu-west-3\n";
    }

    private static byte[] derive(byte[] key, String label) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(("memocat-honeytoken:" + label).getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }

    private static String text(byte[] bytes, String alphabet, int length) {
        StringBuilder out = new StringBuilder(length);
        for (int i = 0; i < length; i++) {
            out.append(alphabet.charAt((bytes[i % bytes.length] & 0xff) % alphabet.length()));
        }
        return out.toString();
    }

    private static byte[] random() {
        byte[] b = new byte[32];
        new SecureRandom().nextBytes(b);
        return b;
    }
}
