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

        assertThat(service.validateAndGetUsername(tamper(token))).isEmpty();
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
        assertThat(service.verify(tamper(yesterday))).as("altered signature: never").isEmpty();
    }

    /**
     * The token with its signature's first character changed: it carries 6 whole bits, so the
     * signature always decodes differently. (Not the last ones: the last character has 2 unused
     * bits, so changing the end could decode to the same bytes, about one run in a thousand.)
     */
    private static String tamper(String token) {
        int sig = token.lastIndexOf('.') + 1;
        char first = token.charAt(sig) == 'A' ? 'B' : 'A';
        return token.substring(0, sig) + first + token.substring(sig + 1);
    }

    @Test
    void failsFastWhenSecretTooShort() {
        JwtProperties props = new JwtProperties();
        props.setSecret("too-short");

        assertThatThrownBy(() -> new JwtService(props))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void aTrustedDevicesTokenStaysRenewableUpTo90DaysAfterItRanOut() {
        JwtService service = newService(60);
        java.time.Instant now = java.time.Instant.now();
        java.time.Duration within = java.time.Duration.ofDays(90);

        assertThat(service.verifyRenewable(service.generate("alice", 3L).token(), within)).as("still running")
                .hasValueSatisfying(v -> assertThat(v.deviceId()).isEqualTo(3L));
        String lastWeek = fromBefore(SECRET, now.minus(java.time.Duration.ofDays(8)), now.minus(java.time.Duration.ofDays(7)), 3L);
        assertThat(service.verifyRenewable(lastWeek, within)).as("ran out a week ago").isPresent();
        assertThat(service.verify(lastWeek)).as("but it opens nothing by itself").isEmpty();

        String tooOld = fromBefore(SECRET, now.minus(java.time.Duration.ofDays(92)), now.minus(java.time.Duration.ofDays(91)), 3L);
        assertThat(service.verifyRenewable(tooOld, within)).as("ran out 91 days ago: the password").isEmpty();
        String noDevice = fromBefore(SECRET, now.minus(java.time.Duration.ofDays(2)), now.minus(java.time.Duration.ofDays(1)), null);
        assertThat(service.verifyRenewable(noDevice, within)).as("names no device").isEmpty();
        String forged = fromBefore("another-secret-another-secret-another-1", now.minus(java.time.Duration.ofDays(2)),
                now.minus(java.time.Duration.ofDays(1)), 3L);
        assertThat(service.verifyRenewable(forged, within)).as("signed with another key: never").isEmpty();
        assertThat(service.verifyRenewable(tamper(lastWeek), within)).as("altered signature: never").isEmpty();
        assertThat(service.verifyRenewable("not-a-jwt", within)).isEmpty();
    }
}
