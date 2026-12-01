package com.memocat.call;

import com.memocat.call.dto.IceServersDto;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.List;

/**
 * The relay on our server (coturn, see deploy/docker-compose.yml): in 4G/5G the operators often
 * block a direct path between two phones, the call then goes through it, still encrypted from
 * phone to phone. Each user gets a short-lived password for it, made from the shared secret
 * (coturn's « use-auth-secret »: username = expiry:userId, password = HMAC-SHA1 of it, Base64).
 * Without a secret (tests, a computer): no relay, the phones connect directly.
 */
@Component
public class TurnCredentials {

    /** Longer than any call: the relay checks the password at each refresh. */
    static final Duration VALID_FOR = Duration.ofHours(12);

    private final String secret;
    private final String host;
    private final Clock clock;

    @Autowired
    public TurnCredentials(@Value("${memocat.turn.secret:}") String secret, @Value("${memocat.turn.host:}") String host) {
        this(secret, host, Clock.systemUTC());
    }

    TurnCredentials(String secret, String host, Clock clock) {
        this.secret = secret;
        this.host = host;
        this.clock = clock;
    }

    public IceServersDto forUser(long userId) {
        if (secret.isBlank() || host.isBlank()) {
            return new IceServersDto(List.of());
        }
        String username = (clock.instant().plus(VALID_FOR).getEpochSecond()) + ":" + userId;
        return new IceServersDto(List.of(
                new IceServersDto.IceServer(List.of("stun:" + host + ":3478"), null, null),
                new IceServersDto.IceServer(List.of("turn:" + host + ":3478?transport=udp", "turn:" + host + ":3478?transport=tcp"),
                        username, password(username))));
    }

    String password(String username) {
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
            return Base64.getEncoder().encodeToString(mac.doFinal(username.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA1 unavailable", e);
        }
    }
}
