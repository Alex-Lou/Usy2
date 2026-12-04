package com.memocat.auth;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * What the thorns cost the robots, per hour, for the console's « Où ils s'arrêtent » (1 h, 24 h,
 * 7 days): fake pages served in the maze (and fake files), and seconds held in the drip. Counted in
 * memory only (nothing written per robot): back to zero when the server restarts.
 */
@Component
public class ThornStats {

    /** Counts kept: 8 days of hours. */
    static final long KEPT_HOURS = 8 * 24;

    /** Pages and seconds over a period. */
    public record Totals(long pages, long heldSeconds) {
    }

    private final Clock clock;
    private final Map<Long, long[]> hours = new ConcurrentHashMap<>();

    public ThornStats() {
        this(Clock.systemUTC());
    }

    ThornStats(Clock clock) {
        this.clock = clock;
    }

    /** One fake page or file served. */
    public void page() {
        bucket()[0]++;
    }

    /** A robot held this many seconds. */
    public void held(long seconds) {
        bucket()[1] += Math.max(0, seconds);
    }

    public Totals since(Instant since) {
        long from = since.getEpochSecond() / 3600;
        long pages = 0;
        long held = 0;
        for (Map.Entry<Long, long[]> e : hours.entrySet()) {
            if (e.getKey() >= from) {
                pages += e.getValue()[0];
                held += e.getValue()[1];
            }
        }
        return new Totals(pages, held);
    }

    private long[] bucket() {
        long hour = clock.instant().getEpochSecond() / 3600;
        if (hours.size() > KEPT_HOURS) {
            hours.keySet().removeIf(h -> h < hour - KEPT_HOURS);
        }
        // Slightly racy under heavy load (a lost increment at worst): these are rough counts.
        return hours.computeIfAbsent(hour, h -> new long[2]);
    }
}
