package com.memocat.naval;

import com.memocat.web.ErrorCode;

/** The errors of « naval »; their words are in i18n/errors.properties, under « naval. ». */
public enum NavalError implements ErrorCode {
    ALREADY_PLAYING("naval.alreadyPlaying"),
    ALREADY_SHOT("naval.alreadyShot"),
    CELL_INVALID("naval.cellInvalid"),
    FLEET_INCOMPLETE("naval.fleetIncomplete"),
    FLEET_PLACED("naval.fleetPlaced"),
    GAME_NOT_FOUND("naval.gameNotFound"),
    GAME_OVER("naval.gameOver"),
    NOT_YOUR_TURN("naval.notYourTurn"),
    NO_PARTNER("naval.noPartner"),
    SHIPS_OVERLAP("naval.shipsOverlap"),
    SHIP_OUTSIDE("naval.shipOutside"),
    THEME_UNKNOWN("naval.themeUnknown"),
    THEME_WINNER_ONLY("naval.themeWinnerOnly");

    private final String key;

    NavalError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
