package com.memocat.chat;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class CompanionTripThrottleTest {

    @Test
    void atMostTenInFiveSecondsPerPerson() {
        CompanionTripThrottle throttle = new CompanionTripThrottle(Clock.fixed(Instant.parse("2026-12-07T10:00:00Z"), ZoneOffset.UTC));
        for (int i = 0; i < CompanionTripThrottle.MAX; i++) {
            assertThat(throttle.allow("lou")).isTrue();
        }
        assertThat(throttle.allow("lou")).isFalse(); // the eleventh: dropped
        assertThat(throttle.allow("sam")).isTrue();  // someone else: independent
    }

    @Test
    void againInTheNextWindow() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-07T10:00:00Z"));
        CompanionTripThrottle throttle = new CompanionTripThrottle(clock);
        for (int i = 0; i <= CompanionTripThrottle.MAX; i++) {
            throttle.allow("lou");
        }
        assertThat(throttle.allow("lou")).isFalse();
        clock.now = clock.now.plus(CompanionTripThrottle.WINDOW);
        assertThat(throttle.allow("lou")).isTrue();
    }

    private static final class MutableClock extends Clock {
        Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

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
            return now;
        }
    }
}
