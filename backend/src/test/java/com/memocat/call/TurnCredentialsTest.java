package com.memocat.call;

import com.memocat.call.dto.IceServersDto;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class TurnCredentialsTest {

    private final Clock clock = Clock.fixed(Instant.parse("2026-12-01T20:00:00Z"), ZoneOffset.UTC);

    @Test
    void aShortLivedPasswordForTheRelay() {
        IceServersDto ice = new TurnCredentials("s3cret", "memocat.fr", clock).forUser(7);

        assertThat(ice.iceServers()).hasSize(2);
        assertThat(ice.iceServers().get(0).urls()).containsExactly("stun:memocat.fr:3478");
        IceServersDto.IceServer relay = ice.iceServers().get(1);
        assertThat(relay.urls()).containsExactly("turn:memocat.fr:3478?transport=udp", "turn:memocat.fr:3478?transport=tcp");
        long expiry = Instant.parse("2026-12-01T20:00:00Z").plus(TurnCredentials.VALID_FOR).getEpochSecond();
        assertThat(relay.username()).isEqualTo(expiry + ":7");
        // coturn's use-auth-secret: base64(HMAC-SHA1(secret, username)), checked with openssl.
        assertThat(relay.credential()).isEqualTo(new TurnCredentials("s3cret", "memocat.fr", clock).password(relay.username()));
        assertThat(new TurnCredentials("s3cret", "memocat.fr", clock).password("1764633600:7")).isEqualTo("PMrHpxGnYMgf+StEIAaz5BNEruM=");
    }

    @Test
    void withoutASecretThePhonesConnectDirectly() {
        assertThat(new TurnCredentials("", "memocat.fr", clock).forUser(7).iceServers()).isEmpty();
    }
}
