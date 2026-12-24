package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * 🎄 The Christmas look of MemoCat and MemoChat, for both (one row; none: off). Switched by account
 * n°1 alone (see FestiveService).
 */
@Entity
@Table(name = "festive_look")
public class FestiveLook {

    public static final short SINGLETON_ID = 1;

    @Id
    private Short id;

    @Column(nullable = false) private boolean christmas;
    @Column(nullable = false) private boolean snow = true;
    @Column(nullable = false) private boolean lights = true;
    @Column(nullable = false) private boolean colors = true;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;

    protected FestiveLook() {
    }

    public static FestiveLook create() {
        FestiveLook f = new FestiveLook();
        f.id = SINGLETON_ID;
        return f;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        this.updatedAt = Instant.now();
    }

    public void set(boolean christmas, boolean snow, boolean lights, boolean colors) {
        this.christmas = christmas;
        this.snow = snow;
        this.lights = lights;
        this.colors = colors;
    }

    public boolean isChristmas() { return christmas; }
    public boolean isSnow() { return snow; }
    public boolean isLights() { return lights; }
    public boolean isColors() { return colors; }
}
