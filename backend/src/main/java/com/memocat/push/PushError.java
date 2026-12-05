package com.memocat.push;

import com.memocat.web.ErrorCode;

/** The errors of « push »; their words are in i18n/errors.properties, under « push. ». */
public enum PushError implements ErrorCode {
    KEY_INVALID("push.keyInvalid"),
    SERVICE_UNKNOWN("push.serviceUnknown"),
    TEST_PENDING("push.testPending");

    private final String key;

    PushError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
