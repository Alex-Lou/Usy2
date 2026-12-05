package com.memocat.call;

import com.memocat.web.ErrorCode;

/** The calls' errors; their words are in i18n/errors.properties, under « call. ». */
public enum CallError implements ErrorCode {
    NOT_FOUND("call.notFound"),
    BUSY("call.busy"),
    NOT_RINGING("call.notRinging"),
    ENDED("call.ended"),
    ANSWER_NOT_YOURS("call.answerNotYours");

    private final String key;

    CallError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
