package com.memocat.web;

import org.springframework.http.HttpStatus;

/**
 * Too many tries from a device the account does not trust: answered like {@link TooSoonException}
 * (429, same message), plus {@code "challenge": "questions"}, on which the app shows the trap's
 * questions (see auth/AuthService). A trusted device never gets this.
 */
public class ChallengeException extends ApiException {

    public ChallengeException(ErrorCode code, Object... args) {
        super(HttpStatus.TOO_MANY_REQUESTS, code, args);
    }

    /** Still in words: see {@link ApiException}. */
    public ChallengeException(String message) {
        super(HttpStatus.TOO_MANY_REQUESTS, message);
    }
}
