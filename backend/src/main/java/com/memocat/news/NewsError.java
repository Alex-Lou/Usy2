package com.memocat.news;

import com.memocat.web.ErrorCode;

/** The errors of « news »; their words are in i18n/errors.properties, under « news. ». */
public enum NewsError implements ErrorCode {
    ACCOUNT_INVALID("news.accountInvalid"),
    FOLLOWS_TOO_MANY("news.followsTooMany"),
    HANDLE_INVALID("news.handleInvalid"),
    REDDIT_LINK_INVALID("news.redditLinkInvalid"),
    SEARCH_LENGTH("news.searchLength"),
    SOURCE_UNKNOWN("news.sourceUnknown"),
    YOUTUBE_DOWN("news.youtubeDown");

    private final String key;

    NewsError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
