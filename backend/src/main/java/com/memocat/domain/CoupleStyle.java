package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * MemoCat's look, for both (one row): its colours (how many count, then accent, tint, glint) and
 * its background (a base and its own fields, patterns over it). Null: MemoCat's own. Checked by
 * CoupleStyleService, and by the table's constraints.
 */
@Entity
@Table(name = "couple_style")
public class CoupleStyle {

    public static final short SINGLETON_ID = 1;

    @Id
    private Short id;

    private Short colors;
    @Column(name = "accent_hue") private Short accentHue;
    @Column(name = "accent_sat") private Short accentSat;
    @Column(name = "tint_hue") private Short tintHue;
    @Column(name = "tint_sat") private Short tintSat;
    @Column(name = "glint_hue") private Short glintHue;
    @Column(name = "glint_sat") private Short glintSat;
    /** Its colours a little darker or lighter, 0 to 100 (null: 50, as they always were). */
    @Column private Short lum;

    @Column(name = "bg_kind", length = 10) private String bgKind;
    @Column(name = "bg_asset_id") private Long bgAssetId;
    @Column(name = "bg_hue1") private Short bgHue1;
    @Column(name = "bg_sat1") private Short bgSat1;
    @Column(name = "bg_hue2") private Short bgHue2;
    @Column(name = "bg_sat2") private Short bgSat2;

    @Column(length = 10)
    private String pattern;

    @Column(length = 10)
    private String material;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected CoupleStyle() {
        // for JPA
    }

    public static CoupleStyle create() {
        CoupleStyle s = new CoupleStyle();
        s.id = SINGLETON_ID;
        return s;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        this.updatedAt = Instant.now();
    }

    /** The colours, already checked ({@code colors} null: MemoCat's own, the rest null too). */
    public void setColors(Integer colors, Integer accentHue, Integer accentSat, Integer tintHue, Integer tintSat,
                          Integer glintHue, Integer glintSat) {
        this.colors = small(colors);
        this.accentHue = small(accentHue);
        this.accentSat = small(accentSat);
        this.tintHue = small(tintHue);
        this.tintSat = small(tintSat);
        this.glintHue = small(glintHue);
        this.glintSat = small(glintSat);
    }

    /** The background, already checked: what its base does not use is null. */
    public void setBackground(String kind, Long assetId, Integer hue1, Integer sat1, Integer hue2, Integer sat2, String pattern) {
        this.bgKind = kind;
        this.bgAssetId = assetId;
        this.bgHue1 = small(hue1);
        this.bgSat1 = small(sat1);
        this.bgHue2 = small(hue2);
        this.bgSat2 = small(sat2);
        this.pattern = pattern;
    }

    /** How light its colours, already checked (null: as they always were). */
    public void setLum(Integer lum) {
        this.lum = small(lum);
    }

    /** The material, already checked (null: glass). */
    public void setMaterial(String material) {
        this.material = material;
    }

    private static Short small(Integer v) {
        return v == null ? null : v.shortValue();
    }

    private static Integer big(Short v) {
        return v == null ? null : v.intValue();
    }

    public Integer getColors() { return big(colors); }
    public Integer getAccentHue() { return big(accentHue); }
    public Integer getAccentSat() { return big(accentSat); }
    public Integer getTintHue() { return big(tintHue); }
    public Integer getTintSat() { return big(tintSat); }
    public Integer getGlintHue() { return big(glintHue); }
    public Integer getGlintSat() { return big(glintSat); }
    public Integer getLum() { return big(lum); }
    public String getBgKind() { return bgKind; }
    public Long getBgAssetId() { return bgAssetId; }
    public Integer getBgHue1() { return big(bgHue1); }
    public Integer getBgSat1() { return big(bgSat1); }
    public Integer getBgHue2() { return big(bgHue2); }
    public Integer getBgSat2() { return big(bgSat2); }
    public String getPattern() { return pattern; }
    public String getMaterial() { return material; }
}
