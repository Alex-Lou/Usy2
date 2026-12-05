package com.memocat.profile;

import com.memocat.couple.StyleCheck;
import com.memocat.profile.dto.SidebarPrefsDto;
import com.memocat.profile.dto.ThemeDto;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Validates a theme against a strict allowlist. Because colors accept only
 * 6-digit hex, no CSS injection vector (url(), expression(), rgb(), etc.) can
 * pass through — this is what makes profile theming safe without a sandbox.
 */
@Component
public class ThemeValidator {

    static final Set<String> COLOR_KEYS = Set.of("bg", "surface", "primary", "text");
    public static final Set<String> FONTS = Set.of(
            "app", "trebuchet", "georgia", "courier", "comic", "system",
            // Rounded
            "nunito", "quicksand", "comfortaa", "baloo", "fredoka",
            // Handwritten
            "dancing", "pacifico", "satisfy", "indie", "patrick", "caveat",
            // Celtic / fairy
            "uncial", "medieval", "cinzel", "almendra", "imfell",
            // Elegant serif
            "playfair", "lora", "cormorant", "garamond");
    static final Set<String> FONT_SCOPES = Set.of("profile", "app");
    static final Set<String> LAYOUTS = Set.of("classic", "sidebar-left");
    static final Set<String> MODES = Set.of("app", "custom");
    static final Set<String> GAPS = Set.of("s", "m", "l");
    static final Set<String> GLASSES = Set.of("off", "light", "medium", "strong");
    static final int MAX_SIDEBAR_KEYS = 60;
    private static final Pattern SIDEBAR_KEY = Pattern.compile("^(c|l:\\d{1,19}):[0-9a-z]{1,16}$");
    private static final Pattern HEX = Pattern.compile("^#[0-9a-fA-F]{6}$");

    public void validate(ThemeDto theme) {
        if (theme == null) {
            throw new ContentValidationException(CommonError.FIELD_REQUIRED, "theme");
        }
        validateColors(theme.colors());

        if (theme.font() == null || !FONTS.contains(theme.font())) {
            throw new ContentValidationException(ProfileError.FONT_UNKNOWN, theme.font());
        }
        if (theme.headingFont() != null && !FONTS.contains(theme.headingFont())) {
            throw new ContentValidationException(ProfileError.HEADING_FONT_UNKNOWN, theme.headingFont());
        }
        if (theme.fontScope() != null && !FONT_SCOPES.contains(theme.fontScope())) {
            throw new ContentValidationException(ProfileError.FONT_SCOPE_UNKNOWN, theme.fontScope());
        }
        if (theme.layout() == null || !LAYOUTS.contains(theme.layout())) {
            throw new ContentValidationException(ProfileError.LAYOUT_UNKNOWN, theme.layout());
        }
        // Null mode means "app" (backward compatible with profiles saved before
        // the follow-app-theme option existed).
        if (theme.mode() != null && !MODES.contains(theme.mode())) {
            throw new ContentValidationException(ProfileError.THEME_MODE_UNKNOWN, theme.mode());
        }
        if (theme.widgetGap() != null && !GAPS.contains(theme.widgetGap())) {
            throw new ContentValidationException(ProfileError.WIDGET_GAP_UNKNOWN, theme.widgetGap());
        }
        StyleValidator.validateParts(theme.parts());
        StyleCheck.checked(theme.style()); // the tools of Style de MemoCat, the same rules
        validateGlass(theme.glass());
        validateSidebar(theme.sidebar());
    }

    /** My side menu choices: bounded lists of well-formed item keys. */
    public void validateSidebar(SidebarPrefsDto prefs) {
        if (prefs == null) {
            return;
        }
        for (List<String> keys : Arrays.asList(prefs.hidden(), prefs.order())) {
            if (keys == null) {
                continue;
            }
            if (keys.size() > MAX_SIDEBAR_KEYS) {
                throw new ContentValidationException(ProfileError.SIDEBAR_TOO_MANY, MAX_SIDEBAR_KEYS);
            }
            for (String key : keys) {
                if (key == null || !SIDEBAR_KEY.matcher(key).matches()) {
                    throw new ContentValidationException(ProfileError.SIDEBAR_ENTRY_INVALID);
                }
            }
        }
    }

    /** A glass choice: null (the default) or one of GLASSES. */
    public void validateGlass(String glass) {
        if (glass != null && !GLASSES.contains(glass)) {
            throw new ContentValidationException(ProfileError.GLASS_UNKNOWN, glass);
        }
    }

    private void validateColors(Map<String, String> colors) {
        if (colors == null) {
            throw new ContentValidationException(CommonError.FIELD_REQUIRED, "theme.colors");
        }
        for (String key : COLOR_KEYS) {
            if (!colors.containsKey(key)) {
                throw new ContentValidationException(ProfileError.COLOR_MISSING, key);
            }
        }
        for (Map.Entry<String, String> entry : colors.entrySet()) {
            if (!COLOR_KEYS.contains(entry.getKey())) {
                throw new ContentValidationException(ProfileError.COLOR_KEY_UNKNOWN, entry.getKey());
            }
            String value = entry.getValue();
            if (value == null || !HEX.matcher(value).matches()) {
                throw new ContentValidationException(ProfileError.COLOUR_INVALID, entry.getKey());
            }
        }
    }
}
