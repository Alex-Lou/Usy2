package com.memocat.web;

import org.springframework.http.HttpStatus;

/** A service the server relies on is off or not answering (GIPHY…): try again later (-> 503). */
public class UnavailableException extends ApiException {

    public UnavailableException(ErrorCode code, Object... args) {
        super(HttpStatus.SERVICE_UNAVAILABLE, code, args);
    }
}
