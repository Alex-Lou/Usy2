package com.memocat.web;

import org.springframework.http.HttpStatus;

/** Not logged in, or not any more: wrong password, connection run out (-> 401). */
public class UnauthorizedException extends ApiException {

    public UnauthorizedException(ErrorCode code, Object... args) {
        super(HttpStatus.UNAUTHORIZED, code, args);
    }
}
