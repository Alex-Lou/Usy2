package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** 🔕 The guardian's sourdine is on (see chat/ChatQuietService): one row, from {@code since}. */
@Entity
@Table(name = "chat_quiet")
public class ChatQuiet {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false)
    private Instant since;

    protected ChatQuiet() {
    }

    public ChatQuiet(Long userId, Instant since) {
        this.userId = userId;
        this.since = since;
    }

    public Long getUserId() {
        return userId;
    }

    public Instant getSince() {
        return since;
    }
}
