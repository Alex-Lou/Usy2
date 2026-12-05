package com.memocat.dictee;

import com.memocat.web.ErrorCode;

/** The errors of « dictee »; their words are in i18n/errors.properties, under « dictee. ». */
public enum DicteeError implements ErrorCode {
    BUSY("dictee.busy"),
    FORMAT("dictee.format"),
    LANGUAGE("dictee.language"),
    NO_SOUND("dictee.noSound"),
    TOO_LONG("dictee.tooLong"),
    TOO_MANY("dictee.tooMany"),
    UNAVAILABLE("dictee.unavailable"),
    UNREADABLE("dictee.unreadable");

    private final String key;

    DicteeError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
