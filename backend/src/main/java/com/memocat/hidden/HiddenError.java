package com.memocat.hidden;

import com.memocat.web.ErrorCode;

/** The errors of « hidden »; their words are in i18n/errors.properties, under « hidden. ». */
public enum HiddenError implements ErrorCode {
    ALREADY_WAITING("hidden.alreadyWaiting"),
    OWN_WORD("hidden.ownWord"),
    PHOTO_NOT_FOUND("hidden.photoNotFound"),
    REMOVE_NOT_YOURS("hidden.removeNotYours"),
    WORD_EMPTY("hidden.wordEmpty"),
    WORD_NOT_FOUND("hidden.wordNotFound"),
    WORD_TOO_LONG("hidden.wordTooLong");

    private final String key;

    HiddenError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
