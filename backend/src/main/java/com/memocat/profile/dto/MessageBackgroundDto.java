package com.memocat.profile.dto;

/**
 * One person's MemoChat background. Its base, {@code kind}: photo (the picture {@code assetId}),
 * gradient (two colours: hue1/sat1 then hue2/sat2), plain (one colour: hue1/sat1) or null
 * (MemoChat's own). Over it, or not, {@code pattern}: paws, hearts, stars or mix (null: none).
 * Hues 0 to 359, strengths 0 to 100. {@code lum}: a gradient's or plain colour's own clarity, 0
 * (darkest) to 100 (lightest); null: as MemoChat's clarity draws it. All null: MemoChat's own
 * background, no patterns.
 */
public record MessageBackgroundDto(String kind, Long assetId, Integer hue1, Integer sat1, Integer hue2, Integer sat2,
                                   String pattern, Integer lum) {

    public static final MessageBackgroundDto NONE = new MessageBackgroundDto(null, null, null, null, null, null, null, null);
}
