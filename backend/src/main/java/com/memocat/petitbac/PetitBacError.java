package com.memocat.petitbac;

import com.memocat.web.ErrorCode;

/** The errors of « petitbac »; their words are in i18n/errors.properties, under « petitbac. ». */
public enum PetitBacError implements ErrorCode {
    ALREADY_CHECKED("petitbac.alreadyChecked"),
    CANNOT_REFUSE("petitbac.cannotRefuse"),
    CATEGORIES_COUNT("petitbac.categoriesCount"),
    CATEGORIES_REQUIRED("petitbac.categoriesRequired"),
    CATEGORY_LENGTH("petitbac.categoryLength"),
    CATEGORY_TWICE("petitbac.categoryTwice"),
    DELETE_NOT_YOURS("petitbac.deleteNotYours"),
    FINISH_ROUND("petitbac.finishRound"),
    GAME_NOT_FOUND("petitbac.gameNotFound"),
    MODE_UNKNOWN("petitbac.modeUnknown"),
    NOTHING_TO_CHECK("petitbac.nothingToCheck"),
    NO_PARTNER("petitbac.noPartner"),
    ONE_PER_CATEGORY("petitbac.onePerCategory"),
    ROUND_NOT_FOUND("petitbac.roundNotFound"),
    ROUND_NOT_STARTED("petitbac.roundNotStarted"),
    TIME_UP("petitbac.timeUp");

    private final String key;

    PetitBacError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
