package com.memocat.profile.dto;

/**
 * One person's MemoCat colours: how many count (1: the accent, 2: + the tint of the background,
 * 3: + the glint), then three hues (0 to 359) with their strength (0 to 100).
 * All null: the app's own look (never chosen, or put back).
 */
public record AppColorsDto(Integer colors, Integer accentHue, Integer accentSat, Integer tintHue, Integer tintSat,
                           Integer glintHue, Integer glintSat) {

    public static final AppColorsDto APP = new AppColorsDto(null, null, null, null, null, null, null);
}
