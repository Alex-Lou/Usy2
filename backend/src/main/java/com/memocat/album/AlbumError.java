package com.memocat.album;

import com.memocat.web.ErrorCode;

/** The errors of « album »; their words are in i18n/errors.properties, under « album. ». */
public enum AlbumError implements ErrorCode {
    CAPTION_TOO_LONG("album.captionTooLong"),
    DESCRIPTION_TOO_LONG("album.descriptionTooLong"),
    NOT_FOUND("album.notFound"),
    PHOTO_NOT_FOUND("album.photoNotFound"),
    PHOTO_NOT_IN_ALBUM("album.photoNotInAlbum"),
    REORDER_INCOMPLETE("album.reorderIncomplete"),
    REORDER_MISMATCH("album.reorderMismatch"),
    TITLE_REQUIRED("album.titleRequired"),
    TITLE_TOO_LONG("album.titleTooLong");

    private final String key;

    AlbumError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
