package com.memocat.chat;

/** « Moi aussi » on a « je pense à toi » cloud (see MessageService#answerThought). */
public record ThoughtAnswered(Long answererId, String answererName, Long messageId) {
}
