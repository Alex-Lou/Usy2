package com.memocat.profile.dto;

/**
 * One person's MemoChat colours: how many count (1: the stone everywhere, 2: + the glass,
 * 3: + the glow), then three hues (0 to 359) with their strength (0 to 100), and the clarity
 * (0: the deepest night, 100: the brightest light; null: MemoChat's own dark).
 * All null: the emerald, in MemoChat's own dark (never chosen, or put back).
 */
public record MessageColorsDto(Integer colors, Integer stoneHue, Integer stoneSat, Integer glassHue, Integer glassSat,
                               Integer glowHue, Integer glowSat, Integer lum) {

    public static final MessageColorsDto EMERALD = new MessageColorsDto(null, null, null, null, null, null, null, null);
}
