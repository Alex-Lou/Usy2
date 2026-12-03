package com.memocat.security;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PepperedPasswordEncoderTest {

    /** Stand-ins: the server's secret, a simple password. */
    private static final String SECRET = "s".repeat(40);
    private static final String SIMPLE = "c".repeat(4);

    private final PepperedPasswordEncoder encoder = new PepperedPasswordEncoder(SECRET);

    @Test
    void storedPepperedThenBcryptAtCost12() {
        String hash = encoder.encode(SIMPLE);
        assertThat(hash).startsWith("{pepper1}$2a$12$");
        assertThat(encoder.matches(SIMPLE, hash)).isTrue();
        assertThat(encoder.matches(SIMPLE + "x", hash)).isFalse();
        assertThat(encoder.upgradeEncoding(hash)).isFalse();
    }

    @Test
    void theBcryptPartAloneOpensNothingWithoutTheServersSecret() {
        String bcryptPart = encoder.encode(SIMPLE).substring("{pepper1}".length());
        assertThat(new BCryptPasswordEncoder().matches(SIMPLE, bcryptPart)).as("a stolen database, guessed at").isFalse();
        assertThat(new PepperedPasswordEncoder("o".repeat(40)).matches(SIMPLE, "{pepper1}" + bcryptPart))
                .as("another secret").isFalse();
    }

    @Test
    void anOldPlainBcryptHashStillOpensAndAsksForTheUpgrade() {
        String old = new BCryptPasswordEncoder().encode(SIMPLE);
        assertThat(encoder.matches(SIMPLE, old)).isTrue();
        assertThat(encoder.upgradeEncoding(old)).isTrue();
    }

    @Test
    void anyLengthIsSealedWhole() {
        String longOne = "a".repeat(100);
        String hash = encoder.encode(longOne);
        assertThat(encoder.matches(longOne, hash)).isTrue();
        assertThat(encoder.matches("a".repeat(99) + "b", hash)).as("past bcrypt's 72 bytes too").isFalse();
    }

    @Test
    void nothingMatchesNothing() {
        assertThat(encoder.matches(SIMPLE, null)).isFalse();
        assertThat(encoder.matches(SIMPLE, "")).isFalse();
        assertThat(encoder.matches(null, encoder.encode(SIMPLE))).isFalse();
        assertThatThrownBy(() -> new PepperedPasswordEncoder(" ")).isInstanceOf(IllegalStateException.class);
    }
}
