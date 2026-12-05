package com.memocat.web;

import org.springframework.http.HttpStatus;

/**
 * An error the API answers on purpose: its status, its code, and the values its words take
 * (« {0} fichiers au plus »). ApiExceptionHandler turns it into the JSON the app reads. Its
 * {@link #getMessage()} is the code's key, for the logs and the tests: the words are only looked
 * up when answering.
 */
public abstract class ApiException extends RuntimeException {

    private static final Object[] NO_ARGS = {};

    private final HttpStatus status;
    private final ErrorCode code;
    private final Object[] args;

    protected ApiException(HttpStatus status, ErrorCode code, Object... args) {
        super(code.key());
        this.status = status;
        this.code = code;
        this.args = args == null ? NO_ARGS : args.clone();
    }

    public HttpStatus status() {
        return status;
    }

    public ErrorCode code() {
        return code;
    }

    public Object[] args() {
        return args.clone();
    }
}
