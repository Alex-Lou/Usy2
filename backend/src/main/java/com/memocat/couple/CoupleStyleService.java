package com.memocat.couple;

import com.memocat.couple.dto.CoupleStyleDto;
import com.memocat.domain.CoupleSettings;
import com.memocat.domain.CoupleStyle;
import com.memocat.domain.User;
import com.memocat.profile.BackgroundPatterns;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.CoupleSettingsRepository;
import com.memocat.repository.CoupleStyleRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Set;

/**
 * MemoCat's look, for both (Notre profil › Réglages communs › Style de MemoCat): colours, a
 * background and a material, numbers in fixed ranges and names turned into a look by the app. Each person's
 * « Mes couleurs » still win on their own screens. Until it is first saved, the old shared accent
 * and background (« Pour vous deux ») are offered in its place, so nothing changes for them.
 */
@Service
public class CoupleStyleService {

    static final Set<String> PATTERNS = BackgroundPatterns.ALL;
    static final Set<String> MATERIALS = Set.of("cushion", "pebble", "sewn");
    static final String PHOTO = "photo";
    static final String GRADIENT = "gradient";
    static final String PLAIN = "plain";
    /** The old background presets' two ends (see couple/appearance.ts BACKGROUNDS). */
    private static final Map<String, String[]> OLD_BACKGROUNDS = Map.of(
            "sunset", new String[] {"#ff9a8b", "#ff99ac"},
            "ocean", new String[] {"#2e3192", "#1bb5d8"},
            "forest", new String[] {"#134e5e", "#71b280"},
            "night", new String[] {"#0f2027", "#2c5364"},
            "rose", new String[] {"#f8cdda", "#6d5a9c"});
    /** The app's own tint (see appColors.ts APP_LOOK), for an old accent on its own. */
    private static final int APP_TINT_HUE = 215;
    private static final int APP_TINT_SAT = 40;

    private final CoupleStyleRepository styles;
    private final CoupleSettingsRepository settings;
    private final AssetRepository assets;
    private final UserRepository users;
    private final ApplicationEventPublisher events;

    public CoupleStyleService(CoupleStyleRepository styles, CoupleSettingsRepository settings, AssetRepository assets,
                              UserRepository users, ApplicationEventPublisher events) {
        this.styles = styles;
        this.settings = settings;
        this.assets = assets;
        this.users = users;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public CoupleStyleDto get() {
        return styles.findById(CoupleStyle.SINGLETON_ID).map(CoupleStyleService::toDto)
                .orElseGet(() -> settings.findById(CoupleSettings.SINGLETON_ID).map(CoupleStyleService::fromOld)
                        .orElse(CoupleStyleDto.NONE));
    }

    /** Saves it, all checked first; all null: MemoCat's own look (kept as such, the old one not offered again). */
    @Transactional
    public CoupleStyleDto save(String username, CoupleStyleDto request) {
        User me = users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        CoupleStyleDto r = request == null ? CoupleStyleDto.NONE : request;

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
                case PHOTO -> assetId = picture(r.assetId());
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

        CoupleStyle style = styles.findById(CoupleStyle.SINGLETON_ID).orElseGet(CoupleStyle::create);
        style.setColors(colors[0], colors[1], colors[2], colors[3], colors[4], colors[5], colors[6]);
        style.setBackground(r.kind(), assetId, hue1, sat1, hue2, sat2, pattern);
        style.setMaterial(r.material());
        style.setLum(lum);
        CoupleStyleDto saved = toDto(styles.save(style));
        events.publishEvent(CoupleActivity.of(CoupleActivity.STYLE, me, null, null));
        return saved;
    }

    /** A picture stored with us (never another kind of file). */
    private Long picture(Long assetId) {
        if (assetId == null) {
            throw new ContentValidationException("assetId is required for a photo");
        }
        var asset = assets.findById(assetId).orElseThrow(() -> new ResourceNotFoundException("Photo not found"));
        if (asset.getContentType() == null || !asset.getContentType().startsWith("image/")) {
            throw new ContentValidationException("The background must be a photo");
        }
        return assetId;
    }

    private static int hue(Integer value, String name) {
        return within(value, 0, 359, name);
    }

    private static int strength(Integer value, String name) {
        return within(value, 0, 100, name);
    }

    private static int within(Integer value, int min, int max, String name) {
        if (value == null || value < min || value > max) {
            throw new ContentValidationException(name + " must be between " + min + " and " + max);
        }
        return value;
    }

    /** Its photo deleted since (the column emptied): no base, the patterns kept. */
    private static CoupleStyleDto toDto(CoupleStyle s) {
        boolean photoGone = PHOTO.equals(s.getBgKind()) && s.getBgAssetId() == null;
        return new CoupleStyleDto(s.getColors(), s.getAccentHue(), s.getAccentSat(), s.getTintHue(), s.getTintSat(),
                s.getGlintHue(), s.getGlintSat(),
                photoGone ? null : s.getBgKind(), s.getBgAssetId(), s.getBgHue1(), s.getBgSat1(), s.getBgHue2(), s.getBgSat2(),
                s.getPattern(), s.getMaterial(), s.getLum());
    }

    /** The old shared accent and background, in the new terms (as close as they go). */
    static CoupleStyleDto fromOld(CoupleSettings old) {
        Integer colors = null, accentHue = null, accentSat = null, tintHue = null, tintSat = null, glintHue = null, glintSat = null;
        if (old.getAccentColor() != null && old.getAccentColor().matches("^#[0-9a-fA-F]{6}$")) {
            int[] accent = hueSat(old.getAccentColor());
            colors = 1;
            accentHue = accent[0];
            accentSat = accent[1];
            tintHue = APP_TINT_HUE;
            tintSat = APP_TINT_SAT;
            glintHue = accent[0];
            glintSat = accent[1];
        }
        String kind = null;
        Long assetId = null;
        Integer hue1 = null, sat1 = null, hue2 = null, sat2 = null;
        String[] ends = old.getBackground() == null ? null : OLD_BACKGROUNDS.get(old.getBackground());
        if (ends != null) {
            int[] top = hueSat(ends[0]);
            int[] bottom = hueSat(ends[1]);
            kind = GRADIENT;
            hue1 = top[0];
            sat1 = top[1];
            hue2 = bottom[0];
            sat2 = bottom[1];
        } else if (PHOTO.equals(old.getBackground()) && old.getBackgroundAssetId() != null) {
            kind = PHOTO;
            assetId = old.getBackgroundAssetId();
        }
        return new CoupleStyleDto(colors, accentHue, accentSat, tintHue, tintSat, glintHue, glintSat,
                kind, assetId, hue1, sat1, hue2, sat2, null, null);
    }

    /** A #rrggbb colour's hue (0 to 359) and saturation (0 to 100), as HSL has them. */
    static int[] hueSat(String hex) {
        int n = Integer.parseInt(hex.substring(1), 16);
        double r = ((n >> 16) & 255) / 255.0;
        double g = ((n >> 8) & 255) / 255.0;
        double b = (n & 255) / 255.0;
        double max = Math.max(r, Math.max(g, b));
        double min = Math.min(r, Math.min(g, b));
        double d = max - min;
        double l = (max + min) / 2;
        double h = 0;
        double s = 0;
        if (d > 0) {
            s = d / (1 - Math.abs(2 * l - 1));
            if (max == r) {
                h = ((g - b) / d) % 6;
            } else if (max == g) {
                h = (b - r) / d + 2;
            } else {
                h = (r - g) / d + 4;
            }
            h *= 60;
            if (h < 0) {
                h += 360;
            }
        }
        return new int[] {(int) Math.round(h) % 360, (int) Math.round(Math.min(1, s) * 100)};
    }
}
