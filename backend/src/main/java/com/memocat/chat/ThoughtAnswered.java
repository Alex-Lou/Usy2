package com.memocat.chat;

/**
 * An answer on a « je pense à toi » cloud (see MessageService#answerThought): {@code words}, what was
 * answered (null: « Moi aussi », as before the answers to choose from).
 */
public record ThoughtAnswered(Long answererId, String answererName, Long messageId, String words) {

    public ThoughtAnswered(Long answererId, String answererName, Long messageId) {
        this(answererId, answererName, messageId, null);
    }
}
