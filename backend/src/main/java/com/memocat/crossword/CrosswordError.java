package com.memocat.crossword;

import com.memocat.web.ErrorCode;

/** The errors of « crossword »; their words are in i18n/errors.properties, under « crossword. ». */
public enum CrosswordError implements ErrorCode {
    CELL_INVALID("crossword.cellInvalid"),
    DELETE_NOT_YOURS("crossword.deleteNotYours"),
    GRID_FINISHED("crossword.gridFinished"),
    GRID_NOT_FOUND("crossword.gridNotFound"),
    LEVEL_UNKNOWN("crossword.levelUnknown"),
    ONE_LETTER("crossword.oneLetter"),
    SIZE_UNKNOWN("crossword.sizeUnknown"),
    THEME_UNKNOWN("crossword.themeUnknown"),
    TOO_MANY_CELLS("crossword.tooManyCells");

    private final String key;

    CrosswordError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
