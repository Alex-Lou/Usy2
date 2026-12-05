package com.memocat.web;

import org.springframework.http.HttpStatus;

/** The same action was just done: wait a little before doing it again (HTTP 429). */
public class TooSoonException extends ApiException {

    public TooSoonException(ErrorCode code, Object... args) {
        super(HttpStatus.TOO_MANY_REQUESTS, code, args);
    }

    /** Still in words: see {@link ApiException}. */
    public TooSoonException(String message) {
        super(HttpStatus.TOO_MANY_REQUESTS, message);
    }
}
