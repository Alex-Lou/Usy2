package com.memocat.pet;

import com.memocat.web.ErrorCode;

/** The errors of « pet »; their words are in i18n/errors.properties, under « pet. ». */
public enum PetError implements ErrorCode {
    ACTION_UNKNOWN("pet.actionUnknown"),
    ALREADY_BOUGHT("pet.alreadyBought"),
    GAME_UNKNOWN("pet.gameUnknown"),
    HOUSE_CHANGED("pet.houseChanged"),
    ITEM_FOR_HOUSE("pet.itemForHouse"),
    ITEM_OUTSIDE("pet.itemOutside"),
    ITEM_UNKNOWN("pet.itemUnknown"),
    ITEM_UNKNOWN_NAMED("pet.itemUnknownNamed"),
    LAYOUT_INCOMPLETE("pet.layoutIncomplete"),
    NAME_LENGTH("pet.nameLength"),
    NOT_BOUGHT("pet.notBought"),
    NOT_BOUGHT_NAMED("pet.notBoughtNamed"),
    NOT_ENOUGH_COINS("pet.notEnoughCoins"),
    PET_NOT_FOUND("pet.petNotFound"),
    SCENE_NOT_FOUND("pet.sceneNotFound"),
    SCORE_INVALID("pet.scoreInvalid"),
    TOO_MANY_PLACED("pet.tooManyPlaced");

    private final String key;

    PetError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
