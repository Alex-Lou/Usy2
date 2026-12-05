package com.memocat.gif;

import com.memocat.web.ErrorCode;

/** The errors of « gif »; their words are in i18n/errors.properties, under « gif. ». */
public enum GifError implements ErrorCode {
    GIPHY_DOWN("gif.giphyDown"),
    NOT_CONFIGURED("gif.notConfigured"),
    UNKNOWN("gif.unknown"),
    UNREACHABLE("gif.unreachable");

    private final String key;

    GifError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
