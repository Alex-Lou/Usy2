package com.memocat.web;

import org.springframework.http.HttpStatusCode;

/** The errors every part of the app shares, and the one each HTTP status falls back to. */
public enum CommonError implements ErrorCode {
    BAD_REQUEST("common.badRequest"),
    INVALID_FIELD("common.invalidField"),
    FIELD_REQUIRED("common.fieldRequired"),
    UNAUTHORIZED("common.unauthorized"),
    FORBIDDEN("common.forbidden"),
    /** Also what a guardian-only route answers anyone else: the same as a route that does not exist. */
    NOT_FOUND("common.notFound"),
    ACCOUNT_NOT_FOUND("common.accountNotFound"),
    LINK_EXPIRED("common.linkExpired"),
    METHOD_NOT_ALLOWED("common.methodNotAllowed"),
    CONFLICT("common.conflict"),
    FILE_TOO_LARGE("common.fileTooLarge"),
    UNSUPPORTED_MEDIA("common.unsupportedMedia"),
    TOO_SOON("common.tooSoon"),
    UNAVAILABLE("common.unavailable"),
    UNEXPECTED("common.unexpected");

    private final String key;

    CommonError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }

    /** The code of an error that only has a status (Spring's own, or one still written in words). */
    public static CommonError forStatus(HttpStatusCode status) {
        return switch (status.value()) {
            case 400 -> BAD_REQUEST;
            case 401 -> UNAUTHORIZED;
            case 403 -> FORBIDDEN;
            case 404 -> NOT_FOUND;
            case 405 -> METHOD_NOT_ALLOWED;
            case 409 -> CONFLICT;
            case 413 -> FILE_TOO_LARGE;
            case 415 -> UNSUPPORTED_MEDIA;
            case 429 -> TOO_SOON;
            case 502, 503, 504 -> UNAVAILABLE;
            default -> status.is4xxClientError() ? BAD_REQUEST : UNEXPECTED;
        };
    }
}
