package com.memocat.chat.dto;

import java.time.Instant;

/** A file sent in the conversation, for the media gallery (« Médias partagés »). */
public record MediaItemDto(Long assetId, Long messageId, String contentType, String filename, long sizeBytes,
                           Integer width, Integer height, Instant createdAt, boolean mine) {
}
