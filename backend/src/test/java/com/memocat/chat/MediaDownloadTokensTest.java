package com.memocat.chat;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class MediaDownloadTokensTest {

    @Test
    void aLinkWorksForItsFilesUntilItExpires() {
        MediaDownloadTokens tokens = new MediaDownloadTokens();
        String token = tokens.issue(List.of(3L, 5L));

        assertThat(tokens.redeem(token)).contains(List.of(3L, 5L));
        assertThat(tokens.redeem(token)).contains(List.of(3L, 5L)); // the download manager asks again
        assertThat(tokens.redeem("made-up")).isEmpty();
        assertThat(tokens.redeem(null)).isEmpty();
    }

    @Test
    void aLinkExpiresAfterAFewMinutes() {
        Instant start = Instant.parse("2026-09-29T17:00:00Z");
        Instant[] now = {start};
        Clock clock = new Clock() {
            @Override
            public ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return now[0];
            }
        };
        MediaDownloadTokens tokens = new MediaDownloadTokens(clock);
        String token = tokens.issue(List.of(3L));

        now[0] = start.plus(MediaDownloadTokens.VALID_FOR).plusSeconds(1);

        assertThat(tokens.redeem(token)).isEmpty();
    }
}
