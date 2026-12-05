package com.memocat.web;

import org.springframework.http.HttpStatus;

/** Thrown when the authenticated user may not act on a resource (-> 403). */
public class ForbiddenException extends ApiException {

    public ForbiddenException(ErrorCode code, Object... args) {
        super(HttpStatus.FORBIDDEN, code, args);
    }

    /** Still in words: see {@link ApiException}. */
    public ForbiddenException(String message) {
        super(HttpStatus.FORBIDDEN, message);
    }
}
