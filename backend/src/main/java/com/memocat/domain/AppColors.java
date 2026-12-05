package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * One person's MemoCat colours (one row per user, none: the app's own look): how many count, and
 * three hues with their strength (accent, tint, glint). Checked by AppColorsService, and by the
 * table's constraints.
 */
@Entity
@Table(name = "app_colors")
public class AppColors {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false)
    private short colors;

    @Column(name = "accent_hue", nullable = false)
    private short accentHue;

    @Column(name = "accent_sat", nullable = false)
    private short accentSat;

    @Column(name = "tint_hue", nullable = false)
    private short tintHue;

    @Column(name = "tint_sat", nullable = false)
    private short tintSat;

    @Column(name = "glint_hue", nullable = false)
    private short glintHue;

    @Column(name = "glint_sat", nullable = false)
    private short glintSat;

    /** A little darker or lighter, 0 to 100 (null: 50, as they always were). */
    @Column
    private Short lum;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected AppColors() {
        // for JPA
    }

    public AppColors(Long userId) {
        this.userId = userId;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        this.updatedAt = Instant.now();
    }

    /** The values, already checked. */
    public void set(int colors, int accentHue, int accentSat, int tintHue, int tintSat, int glintHue, int glintSat, Integer lum) {
        this.lum = lum == null ? null : lum.shortValue();
        this.colors = (short) colors;
        this.accentHue = (short) accentHue;
        this.accentSat = (short) accentSat;
        this.tintHue = (short) tintHue;
        this.tintSat = (short) tintSat;
        this.glintHue = (short) glintHue;
        this.glintSat = (short) glintSat;
    }

    public Long getUserId() {
        return userId;
    }

    public int getColors() {
        return colors;
    }

    public int getAccentHue() {
        return accentHue;
    }

    public int getAccentSat() {
        return accentSat;
    }

    public int getTintHue() {
        return tintHue;
    }

    public int getTintSat() {
        return tintSat;
    }

    public int getGlintHue() {
        return glintHue;
    }

    public int getGlintSat() {
        return glintSat;
    }

    public Integer getLum() {
        return lum == null ? null : lum.intValue();
    }
}
