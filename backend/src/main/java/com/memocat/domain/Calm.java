package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** 🕊️ « Calmer le jeu » is on (see chat/CalmService): one row, the guardian's. */
@Entity
@Table(name = "calm")
public class Calm {

    @Id
    @Column(name = "guardian_id")
    private Long guardianId;

    @Column(nullable = false)
    private boolean ask;

    @Column(name = "retry_at")
    private Instant retryAt;

    @Column(nullable = false)
    private Instant since;

    protected Calm() {
    }

    public Calm(Long guardianId, boolean ask, Instant since) {
        this.guardianId = guardianId;
        this.ask = ask;
        this.since = since;
    }

    /** Started again: the new choice, from now. */
    public void restart(boolean ask, Instant now) {
        this.ask = ask;
        this.retryAt = null;
        this.since = now;
    }

    /** « Non, je préfère attendre »: the question comes back then. */
    public void waitUntil(Instant retryAt) {
        this.retryAt = retryAt;
    }

    public Long getGuardianId() {
        return guardianId;
    }

    public boolean isAsk() {
        return ask;
    }

    public Instant getRetryAt() {
        return retryAt;
    }

    public Instant getSince() {
        return since;
    }
}
