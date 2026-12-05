package com.memocat.journal;

import com.memocat.web.ErrorCode;

/** The errors of « journal »; their words are in i18n/errors.properties, under « journal. ». */
public enum JournalError implements ErrorCode {
    DAY_INVALID("journal.dayInvalid"),
    LINE_TOO_LONG("journal.lineTooLong"),
    MONTH_INVALID("journal.monthInvalid"),
    YEAR_INVALID("journal.yearInvalid");

    private final String key;

    JournalError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
