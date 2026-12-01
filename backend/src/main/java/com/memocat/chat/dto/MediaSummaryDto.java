package com.memocat.chat.dto;

/** How many files of each kind the conversation holds, and how much room they take. */
public record MediaSummaryDto(KindTotal visual, KindTotal audio, KindTotal file) {

    public record KindTotal(long count, long bytes) {
    }
}
