package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * One person's MemoChat background (one row per user, none: MemoChat's own): its base (kind, and
 * only what that kind needs: the photo, one or two colours; null: MemoChat's own) and the
 * patterns over it, if any. Checked by MessageBackgroundService, and by the table's constraints.
 */
@Entity
@Table(name = "message_background")
public class MessageBackground {

    public static final String PHOTO = "photo";
    public static final String GRADIENT = "gradient";
    public static final String PLAIN = "plain";

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(length = 10)
    private String kind;

    @Column(name = "asset_id")
    private Long assetId;

    private Short hue1;
    private Short sat1;
    private Short hue2;
    private Short sat2;

    /** How dark or light a gradient or plain colour is (0 to 100; null: as MemoChat's clarity draws it). */
    private Short lum;

    @Column(length = 10)
    private String pattern;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected MessageBackground() {
        // for JPA
    }

    public MessageBackground(Long userId) {
        this.userId = userId;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        this.updatedAt = Instant.now();
    }

    /** The values, already checked; what the kind does not use is null (kind null: no base). */
    public void set(String kind, Long assetId, Integer hue1, Integer sat1, Integer hue2, Integer sat2, Integer lum, String pattern) {
        this.kind = kind;
        this.assetId = assetId;
        this.hue1 = hue1 == null ? null : hue1.shortValue();
        this.sat1 = sat1 == null ? null : sat1.shortValue();
        this.hue2 = hue2 == null ? null : hue2.shortValue();
        this.sat2 = sat2 == null ? null : sat2.shortValue();
        this.lum = lum == null ? null : lum.shortValue();
        this.pattern = pattern;
    }

    public Long getUserId() {
        return userId;
    }

    public String getKind() {
        return kind;
    }

    public Long getAssetId() {
        return assetId;
    }

    public Integer getHue1() {
        return hue1 == null ? null : hue1.intValue();
    }

    public Integer getSat1() {
        return sat1 == null ? null : sat1.intValue();
    }

    public Integer getHue2() {
        return hue2 == null ? null : hue2.intValue();
    }

    public Integer getSat2() {
        return sat2 == null ? null : sat2.intValue();
    }

    public Integer getLum() {
        return lum == null ? null : lum.intValue();
    }

    public String getPattern() {
        return pattern;
    }
}
