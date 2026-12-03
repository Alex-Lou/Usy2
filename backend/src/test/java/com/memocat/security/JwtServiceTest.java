package com.memocat.security;

import com.memocat.config.JwtProperties;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String SECRET = "test-secret-that-is-long-enough-32b!!";

    private JwtService newService(long expirationMinutes) {
        JwtProperties props = new JwtProperties();
        props.setSecret(SECRET);
        props.setExpirationMinutes(expirationMinutes);
        return new JwtService(props);
    }

    @Test
    void generatesTokenAndValidatesRoundTrip() {
        JwtService service = newService(60);

        JwtService.IssuedToken issued = service.generate("alice", 3L);

        assertThat(issued.token()).isNotBlank();
        assertThat(issued.expiresAt()).isNotNull();
        assertThat(service.validateAndGetUsername(issued.token())).contains("alice");
        assertThat(service.verify(issued.token()).orElseThrow().deviceId()).as("the device it was issued to").isEqualTo(3L);
    }

    @Test
    void rejectsTamperedToken() {
        JwtService service = newService(60);
        String token = service.generate("alice", 3L).token();

        String tampered = token.substring(0, token.length() - 2) + "xx";

        assertThat(service.validateAndGetUsername(tampered)).isEmpty();
    }

    @Test
    void rejectsGarbageToken() {
        JwtService service = newService(60);
        assertThat(service.validateAndGetUsername("not-a-jwt")).isEmpty();
    }

    @Test
    void rejectsExpiredToken() {
        JwtService service = newService(-1); // already expired

        String token = service.generate("alice", 3L).token();

        Optional<String> result = service.validateAndGetUsername(token);
        assertThat(result).isEmpty();
    }

    /** A token as they were before trusted devices (no device named), issued and expired at these times. */
    private static String fromBefore(String secret, java.time.Instant issued, java.time.Instant expires, Long device) {
        var b = io.jsonwebtoken.Jwts.builder().subject("alice").issuedAt(java.util.Date.from(issued))
                .expiration(java.util.Date.from(expires));
        if (device != null) {
            b.claim("dev", device);
        }
        return b.signWith(io.jsonwebtoken.security.Keys.hmacShaKeyFor(secret.getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                .compact();
    }

    @Test
    void aDeviceLoggedInBeforeTrustedDevicesKeepsItsAccessPastItsDayUpTo30Days() {
        JwtService service = newService(60);
        java.time.Instant now = java.time.Instant.now();

        String yesterday = fromBefore(SECRET, now.minus(java.time.Duration.ofDays(2)), now.minus(java.time.Duration.ofDays(1)), null);
        assertThat(service.verify(yesterday)).as("expired a day ago, issued before: still opens")
                .hasValueSatisfying(v -> assertThat(v.deviceId()).isNull());

        String tooOld = fromBefore(SECRET, now.minus(java.time.Duration.ofDays(31)), now.minus(java.time.Duration.ofDays(30)), null);
        assertThat(service.verify(tooOld)).as("issued more than 30 days ago").isEmpty();

        String deviceToken = fromBefore(SECRET, now.minus(java.time.Duration.ofDays(2)), now.minus(java.time.Duration.ofDays(1)), 3L);
        assertThat(service.verify(deviceToken)).as("a token naming a device ends with its day").isEmpty();

        String forged = fromBefore("another-secret-another-secret-another-1", now.minus(java.time.Duration.ofDays(2)),
                now.minus(java.time.Duration.ofDays(1)), null);
        assertThat(service.verify(forged)).as("signed with another key: never").isEmpty();
        String tampered = yesterday.substring(0, yesterday.length() - 2) + (yesterday.endsWith("A") ? "BB" : "AA");
        assertThat(service.verify(tampered)).as("altered signature: never").isEmpty();
    }

    @Test
    void failsFastWhenSecretTooShort() {
        JwtProperties props = new JwtProperties();
        props.setSecret("too-short");

        assertThatThrownBy(() -> new JwtService(props))
                .isInstanceOf(IllegalStateException.class);
    }
}
