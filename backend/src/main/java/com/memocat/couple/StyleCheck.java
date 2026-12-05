package com.memocat.couple;

import com.memocat.couple.dto.CoupleStyleDto;
import com.memocat.profile.BackgroundPatterns;
import com.memocat.web.ContentValidationException;

import java.util.Set;

/**
 * The rules of a MemoCat style: Style de MemoCat for both, and the look of a profile or of « Notre
 * profil », chosen with the same tools. Numbers in fixed ranges and names from closed lists, turned
 * into a look by the app: nothing can inject CSS. A photo's id is only required here; the caller
 * checks it is a picture (and whose).
 */
public final class StyleCheck {

    static final Set<String> PATTERNS = BackgroundPatterns.ALL;
    static final Set<String> MATERIALS = Set.of("cushion", "pebble", "sewn");
    public static final String PHOTO = "photo";
    static final String GRADIENT = "gradient";
    static final String PLAIN = "plain";

    private StyleCheck() {
    }

    /**
     * Checked, with only what its base needs (a gradient: its two colours, a photo: its id…) and the
     * lightness only with colours. Null stays null.
     *
     * @throws ContentValidationException at the first rule broken
     */
    public static CoupleStyleDto checked(CoupleStyleDto r) {
        if (r == null) {
            return null;
        }
        Integer[] colors = r.colors() == null ? new Integer[7] : new Integer[] {
                within(r.colors(), 1, 3, "colors"),
                hue(r.accentHue(), "accentHue"), strength(r.accentSat(), "accentSat"),
                hue(r.tintHue(), "tintHue"), strength(r.tintSat(), "tintSat"),
                hue(r.glintHue(), "glintHue"), strength(r.glintSat(), "glintSat")};
        Integer lum = r.colors() == null || r.lum() == null ? null : within(r.lum(), 0, 100, "lum"); // with colours only
        String pattern = r.pattern();
        if (pattern != null && !PATTERNS.contains(pattern)) {
            throw new ContentValidationException("pattern must be one of " + PATTERNS);
        }
        if (r.material() != null && !MATERIALS.contains(r.material())) {
            throw new ContentValidationException("material must be one of " + MATERIALS);
        }
        Long assetId = null;
        Integer hue1 = null, sat1 = null, hue2 = null, sat2 = null;
        if (r.kind() != null) {
            switch (r.kind()) {
                case PHOTO -> {
                    if (r.assetId() == null) {
                        throw new ContentValidationException("assetId is required for a photo");
                    }
                    assetId = r.assetId();
                }
                case GRADIENT -> {
                    hue1 = hue(r.hue1(), "hue1");
                    sat1 = strength(r.sat1(), "sat1");
                    hue2 = hue(r.hue2(), "hue2");
                    sat2 = strength(r.sat2(), "sat2");
                }
                case PLAIN -> {
                    hue1 = hue(r.hue1(), "hue1");
                    sat1 = strength(r.sat1(), "sat1");
                }
                default -> throw new ContentValidationException("kind must be photo, gradient or plain");
            }
        }
        return new CoupleStyleDto(colors[0], colors[1], colors[2], colors[3], colors[4], colors[5], colors[6],
                r.kind(), assetId, hue1, sat1, hue2, sat2, pattern, r.material(), lum);
    }

    /** Nothing chosen: the look stays as it was without a style. */
    public static boolean isEmpty(CoupleStyleDto s) {
        return s == null || (s.colors() == null && s.kind() == null && s.pattern() == null && s.material() == null);
    }

    private static int hue(Integer value, String name) {
        return within(value, 0, 359, name);
    }

    private static int strength(Integer value, String name) {
        return within(value, 0, 100, name);
    }

    static int within(Integer value, int min, int max, String name) {
        if (value == null || value < min || value > max) {
            throw new ContentValidationException(name + " must be between " + min + " and " + max);
        }
        return value;
    }
}
