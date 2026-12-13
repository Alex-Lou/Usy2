package com.memocat.security;

import com.memocat.config.JwtProperties;
import com.memocat.domain.User;
import com.memocat.repository.TrustedDeviceRepository;
import com.memocat.repository.UserRepository;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Date;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TokenGateTest {

    private static final String SECRET = "test-secret-test-secret-test-secret-42";
    private final JwtService jwt = jwt();
    private final UserRepository users = mock(UserRepository.class);
    private final TrustedDeviceRepository devices = mock(TrustedDeviceRepository.class);
    private final User lou = new User("lou", "hash", "Lou");

    private static JwtService jwt() {
        JwtProperties props = new JwtProperties();
        props.setSecret(SECRET);
        return new JwtService(props);
    }

    /** A token as they were before trusted devices: no device named. */
    private static String tokenFromBefore(String username) {
        return Jwts.builder().subject(username).issuedAt(new Date())
                .expiration(Date.from(Instant.now().plusSeconds(3600)))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8))).compact();
    }

    private TokenGate gateAt(Instant now) {
        return new TokenGate(jwt, users, devices, Clock.fixed(now, ZoneOffset.UTC));
    }

    @BeforeEach
    void trustedDeviceOne() {
        lenient().when(devices.existsById(1L)).thenReturn(true);
    }

    @Test
    void aValidTokenOpensUntilTheAccountLogsOutEverywhere() {
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        String token = jwt.generate("lou", 1L).token();
        TokenGate gate = gateAt(Instant.now());

        assertThat(gate.authenticate(token)).contains("lou");
        gate.revokeAll("lou");

        assertThat(gate.authenticate(token)).isEmpty();
        assertThat(lou.getTokensValidAfter()).isNotNull();
    }

    @Test
    void aBlockedAccountsTokensOpenNothingNorRenewUntilUnblocked() {
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        String token = jwt.generate("lou", 1L).token();
        TokenGate gate = gateAt(Instant.now());
        assertThat(gate.authenticate(token)).contains("lou");

        gate.setBlocked("lou", true);

        assertThat(gate.authenticate(token)).isEmpty();
        assertThat(gate.renewable(token, java.time.Duration.ofDays(90))).isEmpty();
        gate.setBlocked("lou", false);
        assertThat(gate.authenticate(token)).contains("lou");
    }

    @Test
    void anAccountBlockedInTheDatabaseIsRefusedFromTheFirstToken() {
        lou.block(Instant.now(), false);
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));

        assertThat(gateAt(Instant.now()).authenticate(jwt.generate("lou", 1L).token())).isEmpty();
    }

    @Test
    void tokensIssuedAfterTheCutStillOpen() {
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        TokenGate gate = gateAt(Instant.now().minusSeconds(10));
        gate.revokeAll("lou");

        assertThat(gate.authenticate(jwt.generate("lou", 1L).token())).contains("lou");
    }

    @Test
    void theCutAndTheDeviceAreReadOnceThenKept() {
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        String token = jwt.generate("lou", 1L).token();
        TokenGate gate = gateAt(Instant.now());

        gate.authenticate(token);
        gate.authenticate(token);
        verify(users, times(1)).findByUsername("lou");
        verify(devices, times(1)).existsById(1L);
    }

    @Test
    void aRemovedDeviceOpensNothingAnyMoreAtOnce() {
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        String token = jwt.generate("lou", 1L).token();
        TokenGate gate = gateAt(Instant.now());
        assertThat(gate.authenticate(token)).contains("lou");

        gate.forgetDevice(1L);

        assertThat(gate.authenticate(token)).isEmpty();
        assertThat(gate.deviceOf("Bearer " + token)).isNull();
    }

    @Test
    void aDeviceNoLongerKnownOpensNothing() {
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        when(devices.existsById(2L)).thenReturn(false);

        assertThat(gateAt(Instant.now()).authenticate(jwt.generate("lou", 2L).token())).isEmpty();
    }

    @Test
    void theDeviceOfARequestAndTokensFromBeforeTrustedDevices() {
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        TokenGate gate = gateAt(Instant.now());
        String now = jwt.generate("lou", 1L).token();
        String before = tokenFromBefore("lou");

        assertThat(gate.deviceOf("Bearer " + now)).isEqualTo(1L);
        assertThat(gate.fromBeforeDevices("Bearer " + now)).isFalse();

        assertThat(gate.authenticate(before)).as("still opens until it runs out").contains("lou");
        assertThat(gate.deviceOf("Bearer " + before)).isNull();
        assertThat(gate.fromBeforeDevices("Bearer " + before)).isTrue();

        assertThat(gate.deviceOf(null)).isNull();
        assertThat(gate.fromBeforeDevices("Basic xyz")).isFalse();
    }

    @Test
    void aBadTokenNeverOpens() {
        assertThat(gateAt(Instant.now()).authenticate("not-a-token")).isEmpty();
    }

    @Test
    void aTokenIsRenewableUntilTheAccountLogsOutEverywhereOrItsDeviceIsRemoved() {
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        String token = jwt.generate("lou", 1L).token();
        TokenGate gate = gateAt(Instant.now());
        java.time.Duration within = java.time.Duration.ofDays(90);

        assertThat(gate.renewable(token, within)).hasValueSatisfying(v -> assertThat(v.deviceId()).isEqualTo(1L));
        gate.forgetDevice(1L);
        assertThat(gate.renewable(token, within)).as("device removed").isEmpty();

        TokenGate other = gateAt(Instant.now());
        assertThat(other.renewable(token, within)).isPresent();
        other.revokeAll("lou"); // « Tout déconnecter », or a new password
        assertThat(other.renewable(token, within)).as("logged out everywhere").isEmpty();
    }
}
