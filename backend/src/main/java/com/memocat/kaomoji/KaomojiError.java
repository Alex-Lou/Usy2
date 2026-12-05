package com.memocat.kaomoji;

import com.memocat.web.ErrorCode;

/** The errors of « ★ Les nôtres »; their words are in i18n/errors.properties, under « kaomoji. ». */
public enum KaomojiError implements ErrorCode {
    EMPTY("kaomoji.empty"),
    TOO_LONG("kaomoji.tooLong"),
    HUE_INVALID("kaomoji.hueInvalid"),
    LIFE_UNKNOWN("kaomoji.lifeUnknown"),
    EXIT_UNKNOWN("kaomoji.exitUnknown"),
    ALREADY("kaomoji.already"),
    TOO_MANY("kaomoji.tooMany"),
    NOT_FOUND("kaomoji.notFound"),
    NOT_YOURS("kaomoji.notYours");

    private final String key;

    KaomojiError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
