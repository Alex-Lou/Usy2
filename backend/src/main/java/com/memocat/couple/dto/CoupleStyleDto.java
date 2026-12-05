package com.memocat.couple.dto;

/**
 * MemoCat's look, for both. Its colours, as « Mes couleurs »: {@code colors} (1 to 3, null:
 * MemoCat's own) then the accent, the tint and the glint, each a hue (0 to 359) and its strength
 * (0 to 100). Its background, as MemoChat's: a base, {@code kind} photo ({@code assetId}),
 * gradient (hue1/sat1 then hue2/sat2), plain (hue1/sat1) or null (none); over it or not,
 * {@code pattern} (see BackgroundPatterns). Its {@code material}: cushion, pebble, sewn (null: glass).
 * {@code lum}: its colours a little darker or lighter, 0 to 100 (null: 50, as they always were).
 */
public record CoupleStyleDto(Integer colors, Integer accentHue, Integer accentSat, Integer tintHue, Integer tintSat,
                             Integer glintHue, Integer glintSat,
                             String kind, Long assetId, Integer hue1, Integer sat1, Integer hue2, Integer sat2,
                             String pattern, String material, Integer lum) {

    public static final CoupleStyleDto NONE = new CoupleStyleDto(null, null, null, null, null, null, null,
            null, null, null, null, null, null, null, null, null);

    /** Its colours as they always were (no lightness). */
    public CoupleStyleDto(Integer colors, Integer accentHue, Integer accentSat, Integer tintHue, Integer tintSat,
                          Integer glintHue, Integer glintSat,
                          String kind, Long assetId, Integer hue1, Integer sat1, Integer hue2, Integer sat2,
                          String pattern, String material) {
        this(colors, accentHue, accentSat, tintHue, tintSat, glintHue, glintSat, kind, assetId, hue1, sat1, hue2, sat2,
                pattern, material, null);
    }
}
