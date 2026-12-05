package com.memocat.feed;

import com.memocat.web.ErrorCode;

/** The errors of « feed »; their words are in i18n/errors.properties, under « feed. ». */
public enum FeedError implements ErrorCode {
    ALBUM_GONE("feed.albumGone"),
    ALBUM_NEEDS_PHOTO("feed.albumNeedsPhoto"),
    COMMENT_EMPTY("feed.commentEmpty"),
    COMMENT_IMAGES_ONLY("feed.commentImagesOnly"),
    COMMENT_NOT_FOUND("feed.commentNotFound"),
    COMMENT_NOT_YOURS("feed.commentNotYours"),
    COMMENT_TOO_LONG("feed.commentTooLong"),
    IMAGE_GONE("feed.imageGone"),
    IMAGE_NOT_YOURS("feed.imageNotYours"),
    PHOTO_NOT_YOURS("feed.photoNotYours"),
    POST_EMPTY("feed.postEmpty"),
    POST_IMAGES_ONLY("feed.postImagesOnly"),
    POST_NOT_FOUND("feed.postNotFound"),
    POST_NOT_YOURS("feed.postNotYours"),
    POST_TOO_LONG("feed.postTooLong"),
    POST_TOO_MANY_PHOTOS("feed.postTooManyPhotos"),
    REACTION_NOT_ALLOWED("feed.reactionNotAllowed");

    private final String key;

    FeedError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
