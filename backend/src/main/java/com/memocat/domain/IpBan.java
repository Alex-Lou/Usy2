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

    protected IpBan() {
        // for JPA
    }

    public IpBan(String ip, Instant createdAt, Instant until, int failures) {
        this.ip = ip;
        this.createdAt = createdAt;
        this.until = until;
        this.failures = failures;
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

    public void refusedOnce() {
        attempts++;
    }

    /** Banned anew (an old ban, run out, replaced). */
    public void renew(Instant createdAt, Instant until, int failures) {
        this.createdAt = createdAt;
        this.until = until;
        this.failures = failures;
        this.attempts = 0;
    }
}
