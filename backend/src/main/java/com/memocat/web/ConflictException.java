package com.memocat.web;

import org.springframework.http.HttpStatus;

/** The data changed since the client read it (HTTP 409): reload, then retry. */
public class ConflictException extends ApiException {

    public ConflictException(ErrorCode code, Object... args) {
        super(HttpStatus.CONFLICT, code, args);
    }

    /** Still in words: see {@link ApiException}. */
    public ConflictException(String message) {
        super(HttpStatus.CONFLICT, message);
    }
}
