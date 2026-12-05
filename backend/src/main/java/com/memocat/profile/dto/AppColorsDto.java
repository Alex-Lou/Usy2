package com.memocat.profile.dto;

/**
 * One person's MemoCat colours: how many count (1: the accent, 2: + the tint of the background,
 * 3: + the glint), then three hues (0 to 359) with their strength (0 to 100).
 * {@code lum}: a little darker or lighter, 0 to 100 (null: 50, as they always were).
 * All null: the app's own look (never chosen, or put back).
 */
public record AppColorsDto(Integer colors, Integer accentHue, Integer accentSat, Integer tintHue, Integer tintSat,
                           Integer glintHue, Integer glintSat, Integer lum) {

    public static final AppColorsDto APP = new AppColorsDto(null, null, null, null, null, null, null, null);

    /** As they always were (no lightness). */
    public AppColorsDto(Integer colors, Integer accentHue, Integer accentSat, Integer tintHue, Integer tintSat,
                        Integer glintHue, Integer glintSat) {
        this(colors, accentHue, accentSat, tintHue, tintSat, glintHue, glintSat, null);
    }
}
