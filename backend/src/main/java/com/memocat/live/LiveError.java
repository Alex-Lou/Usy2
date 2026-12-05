package com.memocat.live;

import com.memocat.web.ErrorCode;

/** The errors of « live »; their words are in i18n/errors.properties, under « live. ». */
public enum LiveError implements ErrorCode {
    ALREADY_ANSWERED("live.alreadyAnswered"),
    ALREADY_PLAYING("live.alreadyPlaying"),
    ANSWER_INVALID("live.answerInvalid"),
    GAME_NOT_FOUND("live.gameNotFound"),
    GAME_OVER("live.gameOver"),
    GAME_UNKNOWN("live.gameUnknown"),
    INVITE_EXPIRED("live.inviteExpired"),
    NOBODY_TO_NUDGE("live.nobodyToNudge"),
    NOT_PAUSED("live.notPaused"),
    NO_PARTNER("live.noPartner"),
    NO_QUESTIONS("live.noQuestions"),
    NUDGED_RECENTLY("live.nudgedRecently"),
    ONE_ANSWER_ONLY("live.oneAnswerOnly"),
    THEME_UNKNOWN("live.themeUnknown"),
    TICK_ONE("live.tickOne"),
    TOO_LATE("live.tooLate"),
    WAITING_FOR_OTHER("live.waitingForOther");

    private final String key;

    LiveError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
