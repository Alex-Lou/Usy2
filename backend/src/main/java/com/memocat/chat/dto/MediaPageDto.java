package com.memocat.chat.dto;

import java.util.List;

/** A page of the media gallery; {@code hasMore}: there are older (or smaller) ones. */
public record MediaPageDto(List<MediaItemDto> items, boolean hasMore) {
}
