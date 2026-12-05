package com.memocat.web;

import org.springframework.http.HttpStatus;

/** Thrown when user-supplied profile content fails allowlist validation (-> 400). */
public class ContentValidationException extends ApiException {

    public ContentValidationException(ErrorCode code, Object... args) {
        super(HttpStatus.BAD_REQUEST, code, args);
    }

    /** Still in words: see {@link ApiException}. */
    public ContentValidationException(String message) {
        super(HttpStatus.BAD_REQUEST, message);
    }
}
