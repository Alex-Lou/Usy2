package com.memocat.guard;

import java.time.Instant;
import java.util.List;

/** What the security console (WuOS) reads: see docs/console-securite.md for the contract. */
public final class ConsoleDtos {

    private ConsoleDtos() {
    }

    public record EventDto(long id, Instant at, String kind, String severity, String result, String door,
                           String username, String account, String ip, String device, String userAgent,
                           String detail) {
    }

    public record EventPage(List<EventDto> items, Long nextBefore) {
    }

    public record BanDto(String ip, Instant bannedAt, Instant until, String reason, int failures, int attempts,
                         int strikes, boolean active) {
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

    /** One live message: type event | ban | unban. */
    public record Live(String type, Object data) {
    }
}
