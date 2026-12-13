package com.memocat.auth;

import com.memocat.web.ErrorCode;

/** The errors of « auth »; their words are in i18n/errors.properties, under « auth. ». */
public enum AuthError implements ErrorCode {
    ACCOUNT_BLOCKED("auth.accountBlocked"),
    ACCOUNT_BLOCKED_FOR_GOOD("auth.accountBlockedForGood"),
    ACCOUNT_NOT_FOUND("auth.accountNotFound"),
    ANSWER_WRONG("auth.answerWrong"),
    BAD_CREDENTIALS("auth.badCredentials"),
    DEVICE_ALREADY_TRUSTED("auth.deviceAlreadyTrusted"),
    DEVICE_NOT_FOUND("auth.deviceNotFound"),
    DEVICE_REQUESTS_TOO_MANY("auth.deviceRequestsTooMany"),
    GUARDIAN_ONLY("auth.guardianOnly"),
    OWN_ACCOUNT("auth.ownAccount"),
    PASSWORD_TOO_LONG("auth.passwordTooLong"),
    PASSWORD_TOO_SHORT("auth.passwordTooShort"),
    PASSWORD_WRONG("auth.passwordWrong"),
    REQUEST_NOT_FOUND("auth.requestNotFound"),
    REQUEST_NOT_WAITING("auth.requestNotWaiting"),
    SESSION_EXPIRED("auth.sessionExpired"),
    TOO_MANY_TRIES("auth.tooManyTries");

    private final String key;

    AuthError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
