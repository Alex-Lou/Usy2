package com.memocat.couple;

import com.memocat.web.ErrorCode;

/** The errors of « couple »; their words are in i18n/errors.properties, under « couple. ». */
public enum CoupleError implements ErrorCode {
    BACKGROUND_KIND_UNKNOWN("couple.backgroundKindUnknown"),
    BACKGROUND_NOT_A_PHOTO("couple.backgroundNotAPhoto"),
    BACKGROUND_PHOTO_NOT_UPLOADED("couple.backgroundPhotoNotUploaded"),
    BACKGROUND_UNKNOWN("couple.backgroundUnknown"),
    COLOUR_INVALID("couple.colourInvalid"),
    DATE_IN_FUTURE("couple.dateInFuture"),
    DATE_REQUIRED("couple.dateRequired"),
    EVENTS_TOO_MANY("couple.eventsTooMany"),
    EVENT_NOT_FOUND("couple.eventNotFound"),
    FONT_UNKNOWN("couple.fontUnknown"),
    ITEM_NOT_FOUND("couple.itemNotFound"),
    LISTS_TOO_MANY("couple.listsTooMany"),
    LIST_FULL("couple.listFull"),
    LIST_NOT_FOUND("couple.listNotFound"),
    MATERIAL_UNKNOWN("couple.materialUnknown"),
    NOTE_NOT_FOUND("couple.noteNotFound"),
    NOTE_NOT_YOURS("couple.noteNotYours"),
    PART_UNKNOWN("couple.partUnknown"),
    PATTERN_UNKNOWN("couple.patternUnknown"),
    PHOTO_NOT_FOUND("couple.photoNotFound"),
    PHOTO_REQUIRED("couple.photoRequired"),
    SIZE_UNKNOWN("couple.sizeUnknown"),
    TEXT_EMPTY("couple.textEmpty"),
    TEXT_TOO_LONG("couple.textTooLong"),
    THOUGHT_TOO_SOON("couple.thoughtTooSoon"),
    VALUE_RANGE("couple.valueRange"),
    WIDGETS_CHANGED("couple.widgetsChanged");

    private final String key;

    CoupleError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
