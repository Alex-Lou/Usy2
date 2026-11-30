package com.memocat.feed.dto;

import com.memocat.auth.dto.UserDto;

import java.time.Instant;
import java.util.List;

public record PostDto(
        Long id,
        UserDto author,
        String text,
        Long imageAssetId,
        String imageEffect,
        Integer imageWidth,
        Integer imageHeight,
        List<PhotoDto> photos,
        Instant createdAt,
        Instant updatedAt,
        boolean edited,
        List<ReactionSummaryDto> reactions,
        long commentCount,
        Long albumId,
        String albumTitle,
        boolean linkImageHidden) {
}
