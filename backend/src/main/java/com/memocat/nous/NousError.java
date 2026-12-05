package com.memocat.nous;

import com.memocat.web.ErrorCode;

/** The errors of « nous »; their words are in i18n/errors.properties, under « nous. ». */
public enum NousError implements ErrorCode {
    ALREADY_GUESSED("nous.alreadyGuessed"),
    ANSWER_INVALID("nous.answerInvalid"),
    CARD_TALK_ONLY("nous.cardTalkOnly"),
    CATEGORY_UNKNOWN("nous.categoryUnknown"),
    GUESS_NOT_FOUND("nous.guessNotFound"),
    HANGMAN_ONLY("nous.hangmanOnly"),
    LETTER_INVALID("nous.letterInvalid"),
    MARK_UNKNOWN("nous.markUnknown"),
    NOBODY_TO_GUESS("nous.nobodyToGuess"),
    NOT_HANGMAN("nous.notHangman"),
    NO_RESET_PENDING("nous.noResetPending"),
    ONE_ANSWER_ONLY("nous.oneAnswerOnly"),
    ORDER_ALL("nous.orderAll"),
    PARTNER_NOT_ANSWERED("nous.partnerNotAnswered"),
    QUESTION_UNKNOWN("nous.questionUnknown"),
    RESET_NOT_YOURS("nous.resetNotYours"),
    RESET_PENDING("nous.resetPending"),
    SELF_CORRECTING("nous.selfCorrecting"),
    TEXT_EMPTY("nous.textEmpty"),
    TEXT_TOO_LONG("nous.textTooLong"),
    TICK_ONE("nous.tickOne"),
    VERDICT_UNKNOWN("nous.verdictUnknown"),
    WORD_INVALID("nous.wordInvalid");

    private final String key;

    NousError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
