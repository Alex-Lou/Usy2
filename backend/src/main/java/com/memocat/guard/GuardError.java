package com.memocat.guard;

import com.memocat.web.ErrorCode;

/** The errors of « guard »; their words are in i18n/errors.properties, under « guard. ». */
public enum GuardError implements ErrorCode {
    MAIL_NOT_SET("guard.mailNotSet"),
    NO_BAN("guard.noBan"),
    PERIOD_DAYS("guard.periodDays"),
    PERIOD_HOURS("guard.periodHours");

    private final String key;

    GuardError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
