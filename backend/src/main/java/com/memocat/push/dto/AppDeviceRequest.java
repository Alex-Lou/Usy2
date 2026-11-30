package com.memocat.push.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** The token Firebase Cloud Messaging gave the MemoChat app on this phone. */
public record AppDeviceRequest(
        @NotBlank @Size(max = 1024) @Pattern(regexp = "[A-Za-z0-9_:-]+") String token) {
}
