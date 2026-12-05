package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * One person's MemoChat colours (one row per user, none: the emerald): how many count, three
 * hues with their strength, and the clarity (null: MemoChat's own dark). Checked by
 * MessageColorsService, and by the table's constraints.
 */
@Entity
@Table(name = "message_colors")
public class MessageColors {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false)
    private short colors;

    @Column(name = "stone_hue", nullable = false)
    private short stoneHue;

    @Column(name = "stone_sat", nullable = false)
    private short stoneSat;

    @Column(name = "glass_hue", nullable = false)
    private short glassHue;

    @Column(name = "glass_sat", nullable = false)
    private short glassSat;

    @Column(name = "glow_hue", nullable = false)
    private short glowHue;

    @Column(name = "glow_sat", nullable = false)
    private short glowSat;

    @Column
    private Short lum;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected MessageColors() {
        // for JPA
    }

    public MessageColors(Long userId) {
        this.userId = userId;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        this.updatedAt = Instant.now();
    }

    /** The values, already checked. */
    public void set(int colors, int stoneHue, int stoneSat, int glassHue, int glassSat, int glowHue, int glowSat, Integer lum) {
        this.colors = (short) colors;
        this.stoneHue = (short) stoneHue;
        this.stoneSat = (short) stoneSat;
        this.glassHue = (short) glassHue;
        this.glassSat = (short) glassSat;
        this.glowHue = (short) glowHue;
        this.glowSat = (short) glowSat;
        this.lum = lum == null ? null : lum.shortValue();
    }

    public Long getUserId() {
        return userId;
    }

    public int getColors() {
        return colors;
    }

    public int getStoneHue() {
        return stoneHue;
    }

    public int getStoneSat() {
        return stoneSat;
    }

    public int getGlassHue() {
        return glassHue;
    }

    public int getGlassSat() {
        return glassSat;
    }

    public int getGlowHue() {
        return glowHue;
    }

    public int getGlowSat() {
        return glowSat;
    }

    public Integer getLum() {
        return lum == null ? null : lum.intValue();
    }
}
