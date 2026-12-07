package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * One person's way with the Cybwuji (one row per user; none: the defaults). Checked by
 * CybwujiSettingsService, and by the table's constraints.
 */
@Entity
@Table(name = "cybwuji_settings")
public class CybwujiSettings {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false)
    private boolean enabled = true;

    @Column(name = "row_mode", nullable = false, length = 8)
    private String rowMode = "last";

    @Column(nullable = false, length = 8)
    private String colours = "theirs";

    /** (✦) The one that lives in this person's conversation; "none": none. */
    @Column(nullable = false, length = 8)
    private String companion = "none";

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected CybwujiSettings() {
        // for JPA
    }

    public CybwujiSettings(Long userId) {
        this.userId = userId;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public void set(boolean enabled, String rowMode, String colours) {
        this.enabled = enabled;
        this.rowMode = rowMode;
        this.colours = colours;
    }

    public void setCompanion(String companion) {
        this.companion = companion;
    }

    public String getCompanion() {
        return companion;
    }

    public Long getUserId() {
        return userId;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public String getRowMode() {
        return rowMode;
    }

    public String getColours() {
        return colours;
    }
}
