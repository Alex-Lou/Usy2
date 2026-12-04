package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** An address that tried too often (see auth/LoginThrottle): refused until {@code until}. */
@Entity
@Table(name = "ip_ban")
public class IpBan {

    @Id
    @Column(length = 45)
    private String ip;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant until;

    /** Failed tries that got it banned. */
    @Column(nullable = false)
    private int failures;

    /** Tries refused since. */
    @Column(nullable = false)
    private int attempts;

    @Column(length = 120)
    private String reason;

    /** How many times this address was banned (each time longer). */
    @Column(nullable = false)
    private int strikes = 1;

    /** When it was last reported to AbuseIPDB (guard/AbuseReports), null if never. */
    @Column(name = "reported_at")
    private Instant reportedAt;

    protected IpBan() {
        // for JPA
    }

    public IpBan(String ip, Instant createdAt, Instant until, int failures, String reason) {
        this.ip = ip;
        this.createdAt = createdAt;
        this.until = until;
        this.failures = failures;
        this.reason = reason;
    }

    public String getIp() {
        return ip;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUntil() {
        return until;
    }

    public int getFailures() {
        return failures;
    }

    public int getAttempts() {
        return attempts;
    }

    public String getReason() {
        return reason;
    }

    public int getStrikes() {
        return strikes;
    }

    public Instant getReportedAt() {
        return reportedAt;
    }

    public void reported(Instant at) {
        this.reportedAt = at;
    }

    public void refusedOnce() {
        attempts++;
    }

    /** Banned anew, one strike more (an old ban, run out, replaced). */
    public void renew(Instant createdAt, Instant until, int failures, String reason) {
        this.createdAt = createdAt;
        this.until = until;
        this.failures = failures;
        this.reason = reason;
        this.attempts = 0;
        this.strikes++;
    }

    /** Lifted by hand: ends now (its strikes are kept). */
    public void lift(Instant now) {
        this.until = now;
    }
}
