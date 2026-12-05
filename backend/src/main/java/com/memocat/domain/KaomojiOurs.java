package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.Instant;

/** (◕ᴗ◕) A kaomoji made in the workshop, shared by both (see kaomoji/KaomojiService). */
@Entity
@Table(name = "kaomoji_ours")
public class KaomojiOurs {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 64)
    private String kaomoji;

    @Column(nullable = false)
    private short hue;

    @Column(nullable = false, length = 12)
    private String life;

    /** Its own way out of the screen (null: the one that goes with how it lives; "none": none). */
    @Column(name = "exit_way", length = 12)
    private String exitWay;

    /** Its colour turning (the hue then only a starting point). */
    @Column(nullable = false)
    private boolean rainbow;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected KaomojiOurs() {
    }

    public KaomojiOurs(String kaomoji, int hue, String life, String exitWay, boolean rainbow, User createdBy, Instant createdAt) {
        this.kaomoji = kaomoji;
        this.hue = (short) hue;
        this.life = life;
        this.exitWay = exitWay;
        this.rainbow = rainbow;
        this.createdBy = createdBy;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getKaomoji() {
        return kaomoji;
    }

    public int getHue() {
        return hue;
    }

    public String getLife() {
        return life;
    }

    public String getExitWay() {
        return exitWay;
    }

    public boolean isRainbow() {
        return rainbow;
    }

    public User getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
