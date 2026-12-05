package com.memocat.quiz;

import com.memocat.web.ErrorCode;

/** The errors of « quiz »; their words are in i18n/errors.properties, under « quiz. ». */
public enum QuizError implements ErrorCode {
    ANSWER_INVALID("quiz.answerInvalid"),
    CHALLENGE_DONE("quiz.challengeDone"),
    CHALLENGE_NOT_DONE("quiz.challengeNotDone"),
    CHALLENGE_NOT_FOUND("quiz.challengeNotFound"),
    LEVEL_LOCKED("quiz.levelLocked"),
    LEVEL_UNKNOWN("quiz.levelUnknown"),
    NOBODY_TO_CHALLENGE("quiz.nobodyToChallenge"),
    NO_QUESTIONS("quiz.noQuestions"),
    PARTNER_BUSY("quiz.partnerBusy"),
    RUN_EXPIRED("quiz.runExpired"),
    RUN_FINISHED("quiz.runFinished"),
    THEME_UNKNOWN("quiz.themeUnknown");

    private final String key;

    QuizError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
