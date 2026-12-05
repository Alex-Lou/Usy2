package com.memocat.link;

import com.memocat.web.ErrorCode;

/** The errors of « link »; their words are in i18n/errors.properties, under « link. ». */
public enum LinkError implements ErrorCode {
    ADDRESS_FORBIDDEN("link.addressForbidden"),
    HTTP_ONLY("link.httpOnly"),
    INVALID("link.invalid"),
    PORT_FORBIDDEN("link.portForbidden"),
    SITE_NOT_FOUND("link.siteNotFound");

    private final String key;

    LinkError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
