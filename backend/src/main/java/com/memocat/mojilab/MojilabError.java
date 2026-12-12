package com.memocat.mojilab;

import com.memocat.web.ErrorCode;

/** The errors of Mojilab; their words are in i18n/errors.properties, under « mojilab. ». */
public enum MojilabError implements ErrorCode {
    RECIPE_INVALID("mojilab.recipeInvalid"),
    RECIPE_VERSION("mojilab.recipeVersion"),
    RECIPE_TOO_BIG("mojilab.recipeTooBig"),
    RECIPE_TOO_MANY_LOOKS("mojilab.tooManyLooks"),
    TOO_MANY("mojilab.tooMany"),
    TOO_MANY_TODAY("mojilab.tooManyToday"),
    TOO_FAST("mojilab.tooFast"),
    NOT_FOUND("mojilab.notFound"),
    CURSOR_INVALID("mojilab.cursorInvalid"),
    SAVED_TWICE("mojilab.savedTwice"),
    MARKET_FULL("mojilab.marketFull"),
    MARKET_MINE("mojilab.marketMine");

    private final String key;

    MojilabError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
