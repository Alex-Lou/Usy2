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

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected KaomojiOurs() {
    }

    public KaomojiOurs(String kaomoji, int hue, String life, User createdBy, Instant createdAt) {
        this.kaomoji = kaomoji;
        this.hue = (short) hue;
        this.life = life;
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

    public User getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
