package com.memocat.profile.dto;

/**
 * One person's MemoChat colours: how many count (1: the stone everywhere, 2: + the glass,
 * 3: + the glow), then three hues (0 to 359) with their strength (0 to 100).
 * All null: the emerald (never chosen, or put back).
 */
public record MessageColorsDto(Integer colors, Integer stoneHue, Integer stoneSat, Integer glassHue, Integer glassSat,
                               Integer glowHue, Integer glowSat) {

    public static final MessageColorsDto EMERALD = new MessageColorsDto(null, null, null, null, null, null, null);
}
