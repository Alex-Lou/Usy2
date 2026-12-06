package com.memocat.chat;

import com.memocat.web.ErrorCode;

/** MemoChat's errors; their words are in i18n/errors.properties, under « chat. ». */
public enum ChatError implements ErrorCode {
    MESSAGE_NOT_FOUND("chat.message.notFound"),
    MESSAGE_EMPTY("chat.message.empty"),
    MESSAGE_TOO_LONG("chat.message.tooLong"),
    MESSAGE_TOO_MANY_FILES("chat.message.tooManyFiles"),
    MESSAGE_NOT_EDITABLE("chat.message.notEditable"),
    MESSAGE_EDIT_NOT_YOURS("chat.message.editNotYours"),
    MESSAGE_NOT_DELETABLE("chat.message.notDeletable"),
    MESSAGE_DELETE_NOT_YOURS("chat.message.deleteNotYours"),
    MESSAGE_RESTORE_TOO_LATE("chat.message.restoreTooLate"),
    QUOTE_GONE("chat.quote.gone"),
    THOUGHT_ONLY("chat.thought.only"),
    THOUGHT_NOT_FOR_YOU("chat.thought.notForYou"),
    THOUGHT_REPLY_INVALID("chat.thought.replyInvalid"),
    ATTACHMENT_UNKNOWN("chat.attachment.unknown"),
    ATTACHMENT_NOT_YOURS("chat.attachment.notYours"),
    STYLE_UNKNOWN("chat.looks.styleUnknown"),
    EFFECT_UNKNOWN("chat.looks.effectUnknown"),
    REACTION_NOT_ALLOWED("chat.reaction.notAllowed"),
    REACTION_ON_DELETED("chat.reaction.onDeleted"),
    MEDIA_NOT_FOUND("chat.media.notFound"),
    MEDIA_NOT_IN_CONVERSATION("chat.media.notInConversation"),
    MEDIA_SELECTION("chat.media.selection"),
    MEDIA_DELETE_NOT_YOURS("chat.media.deleteNotYours"),
    SANDBOX_GIF_UNKNOWN("chat.sandbox.gifUnknown"),
    SANDBOX_GIF_NOT_PICKED("chat.sandbox.gifNotPicked"),
    CALM_NOT_NOW("chat.calm.notNow"),
    CALM_NO_QUESTION("chat.calm.noQuestion"),
    CALM_NOT_ASKED("chat.calm.notAsked"),
    CALM_ALREADY("chat.calm.already");

    private final String key;

    ChatError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
