package com.memocat.game;

import com.memocat.web.ErrorCode;

/** The errors of « game »; their words are in i18n/errors.properties, under « game. ». */
public enum GameError implements ErrorCode {
    CELL_INVALID("game.cellInvalid"),
    CELL_TAKEN("game.cellTaken"),
    NOT_A_PLAYER("game.notAPlayer"),
    NOT_YOUR_TURN("game.notYourTurn"),
    NO_ACTIVE_GAME("game.noActiveGame"),
    TYPE_UNKNOWN("game.typeUnknown");

    private final String key;

    GameError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
