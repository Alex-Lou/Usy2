package com.memocat.web;

import org.springframework.http.HttpStatus;

/** Thrown when a requested resource does not exist (-> 404). */
public class ResourceNotFoundException extends ApiException {

    public ResourceNotFoundException(ErrorCode code, Object... args) {
        super(HttpStatus.NOT_FOUND, code, args);
    }
}
