package com.memocat.profile;

import com.memocat.web.ErrorCode;

/** The errors of « profile »; their words are in i18n/errors.properties, under « profile. ». */
public enum ProfileError implements ErrorCode {
    BACKGROUND_KIND_UNKNOWN("profile.backgroundKindUnknown"),
    BACKGROUND_NOT_A_PHOTO("profile.backgroundNotAPhoto"),
    BACKGROUND_PHOTO_INVALID("profile.backgroundPhotoInvalid"),
    BACKGROUND_PHOTO_NOT_FOUND("profile.backgroundPhotoNotFound"),
    BACKGROUND_PHOTO_NOT_YOURS("profile.backgroundPhotoNotYours"),
    BACKGROUND_PHOTO_PAGE_ONLY("profile.backgroundPhotoPageOnly"),
    BIO_TOO_LONG("profile.bioTooLong"),
    CYBWUJI_COLOURS_UNKNOWN("profile.cybwujiColoursUnknown"),
    CYBWUJI_ROW_UNKNOWN("profile.cybwujiRowUnknown"),
    CYBWUJI_COMPANION_UNKNOWN("profile.cybwujiCompanionUnknown"),
    COLOR_KEY_UNKNOWN("profile.colorKeyUnknown"),
    COLOR_MISSING("profile.colorMissing"),
    COLOR_MODE_UNKNOWN("profile.colorModeUnknown"),
    COLOUR_INVALID("profile.colourInvalid"),
    COMPANION_UNKNOWN("profile.companionUnknown"),
    COUNTDOWN_DATE_INVALID("profile.countdownDateInvalid"),
    COUNTDOWN_DATE_UNREAL("profile.countdownDateUnreal"),
    FONT_SCOPE_UNKNOWN("profile.fontScopeUnknown"),
    FONT_UNKNOWN("profile.fontUnknown"),
    GLASS_UNKNOWN("profile.glassUnknown"),
    HEADING_FONT_UNKNOWN("profile.headingFontUnknown"),
    IMAGE_NOT_FOUND("profile.imageNotFound"),
    IMAGE_REQUIRED("profile.imageRequired"),
    LABEL_TOO_LONG("profile.labelTooLong"),
    LAYOUT_UNKNOWN("profile.layoutUnknown"),
    MOOD_EMOJI_TOO_LONG("profile.moodEmojiTooLong"),
    NOT_AN_IMAGE("profile.notAnImage"),
    OPACITY_RANGE("profile.opacityRange"),
    PART_UNKNOWN("profile.partUnknown"),
    PATTERN_UNKNOWN("profile.patternUnknown"),
    PHOTO_NOT_FOUND("profile.photoNotFound"),
    PHOTO_REQUIRED("profile.photoRequired"),
    PINS_RANGE("profile.pinsRange"),
    PIN_ADDRESS_INVALID("profile.pinAddressInvalid"),
    PIN_NAME_TOO_LONG("profile.pinNameTooLong"),
    SIDEBAR_ENTRY_INVALID("profile.sidebarEntryInvalid"),
    SIDEBAR_TOO_MANY("profile.sidebarTooMany"),
    SIZE_UNKNOWN("profile.sizeUnknown"),
    SVG_VARIANT_UNKNOWN("profile.svgVariantUnknown"),
    THEME_MODE_UNKNOWN("profile.themeModeUnknown"),
    VALUE_RANGE("profile.valueRange"),
    VALUE_UNSUPPORTED("profile.valueUnsupported"),
    VEIL_RANGE("profile.veilRange"),
    WIDGETS_TOO_MANY("profile.widgetsTooMany"),
    WIDGET_CELLS_RANGE("profile.widgetCellsRange"),
    WIDGET_GAP_UNKNOWN("profile.widgetGapUnknown"),
    WIDGET_TEXT_REQUIRED("profile.widgetTextRequired"),
    WIDGET_TEXT_TOO_LONG("profile.widgetTextTooLong"),
    WIDGET_TYPE_UNKNOWN("profile.widgetTypeUnknown");

    private final String key;

    ProfileError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
