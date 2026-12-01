package com.memocat.chat.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Files picked in the media gallery (to download or to delete). */
public record MediaSelection(@NotEmpty @Size(max = 200) List<Long> assetIds) {
}
