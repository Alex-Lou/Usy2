package com.memocat.chat;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** (✦) A companion's trips: at most {@link #MAX} messages per person in {@link #WINDOW}, whatever a client sends. */
@Component
public class CompanionTripThrottle {

    static final Duration WINDOW = Duration.ofSeconds(5);
    static final int MAX = 10;

    private record Window(Instant start, int count) {
    }

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final Clock clock;

    public CompanionTripThrottle() {
        this(Clock.systemUTC());
    }

    CompanionTripThrottle(Clock clock) {
        this.clock = clock;
    }

    public boolean allow(String username) {
        Instant now = clock.instant();
        Window w = windows.compute(username, (u, before) ->
                before == null || !now.isBefore(before.start().plus(WINDOW)) ? new Window(now, 1) : new Window(before.start(), before.count() + 1));
        return w.count() <= MAX;
    }
}
