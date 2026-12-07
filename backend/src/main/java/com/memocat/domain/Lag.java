package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** One freeze of the app on a phone (perf/LagService). */
@Entity
@Table(name = "lag")
public class Lag {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false)
    private Instant at;

    @Column(nullable = false, length = 20)
    private String app;

    @Column(nullable = false, length = 60)
    private String screen;

    @Column(nullable = false)
    private int ms;

    @Column(nullable = false)
    private boolean lite;

    protected Lag() {
        // for JPA
    }

    public Lag(Long userId, Instant at, String app, String screen, int ms, boolean lite) {
        this.userId = userId;
        this.at = at;
        this.app = app;
        this.screen = screen;
        this.ms = ms;
        this.lite = lite;
    }

    public Long getUserId() {
        return userId;
    }

    public Instant getAt() {
        return at;
    }

    public String getApp() {
        return app;
    }

    public String getScreen() {
        return screen;
    }

    public int getMs() {
        return ms;
    }

    public boolean isLite() {
        return lite;
    }
}
