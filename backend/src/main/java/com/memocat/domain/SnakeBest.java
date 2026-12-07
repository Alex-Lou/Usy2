package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/** One person's best at Snake (only ever raised; SnakeService). */
@Entity
@Table(name = "snake_best")
public class SnakeBest {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false)
    private int best;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SnakeBest() {
        // for JPA
    }

    public SnakeBest(Long userId) {
        this.userId = userId;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    /** @return true when it is a new best. */
    public boolean raise(int score) {
        if (score <= best) return false;
        best = score;
        return true;
    }

    public Long getUserId() {
        return userId;
    }

    public int getBest() {
        return best;
    }
}
