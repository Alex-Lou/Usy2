package com.memocat.challenge;

import com.memocat.web.ErrorCode;

/** The errors of « challenge »; their words are in i18n/errors.properties, under « challenge. ». */
public enum ChallengeError implements ErrorCode {
    CAPTION_TOO_LONG("challenge.captionTooLong"),
    JOKER_USED("challenge.jokerUsed"),
    PHOTO_NOT_FOUND("challenge.photoNotFound"),
    PHOTO_NOT_YOURS("challenge.photoNotYours"),
    PHOTO_REQUIRED("challenge.photoRequired"),
    THEME_EMPTY("challenge.themeEmpty"),
    THEME_LOCKED("challenge.themeLocked"),
    THEME_TOO_LONG("challenge.themeTooLong");

    private final String key;

    ChallengeError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
