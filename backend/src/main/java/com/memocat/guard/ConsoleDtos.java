package com.memocat.guard;

import java.time.Instant;
import java.util.List;

/** What the security console (WuOS) reads: see docs/console-securite.md for the contract. */
public final class ConsoleDtos {

    private ConsoleDtos() {
    }

    /**
     * {@code location}: « Paris, France », where {@code ip} is (guard/GeoIp), null if unknown.
     * {@code unusual}: one of our accounts came in from a country never seen for it in the 90 days before.
     */
    public record EventDto(long id, Instant at, String kind, String severity, String result, String door,
                           String username, String account, String ip, String device, String userAgent,
                           String location, boolean unusual, String detail) {
    }

    public record EventPage(List<EventDto> items, Long nextBefore) {
    }

    /** {@code reportedAt}: when it was last reported to AbuseIPDB, null if never. */
    public record BanDto(String ip, Instant bannedAt, Instant until, String reason, int failures, int attempts,
                         int strikes, boolean active, Instant reportedAt) {
    }

    public record Last24h(long success, long refused, long blocked) {
    }

    public record Now(long bannedIps, long lockedNames, Long trustedDevices, Long pendingRequests) {
    }

    public record Gate(String id, String name, String detail, String status, String figure) {
    }

    public record Overview(String state, String summary, Instant lastEventAt, Last24h last24h, long repelled30d,
                           Now now, List<Gate> gates) {
    }

    /**
     * Where they stopped in the maze over a period (1h, 24h, 7d): one count per door; then what the
     * thorns cost them: fake pages served ({@code maze}), seconds held ({@code drip}), both counted
     * since the server started, and fake credentials used ({@code honeytoken}).
     */
    public record Stops(String period, Instant since, long trap, long sentinel, long quicksand, long lock, long password,
                        long inside, long maze, long drip, long honeytoken) {
    }

    /**
     * The report to read in the console (the words of the morning mail): over 24h or 7d.
     * {@code counts}: the same figures as numbers, to colour them (tone ok | refused | blocked).
     */
    public record ReportDto(String period, Instant since, String title, String state, String summary, String figures,
                            List<Count> counts, List<ReportSection> sections, String footer) {
    }

    public record Count(String label, long value, String tone) {
    }

    public record ReportSection(String title, List<String> lines) {
    }

    /** One live message: type event | ban | unban | stuck. */
    public record Live(String type, Object data) {
    }
}
