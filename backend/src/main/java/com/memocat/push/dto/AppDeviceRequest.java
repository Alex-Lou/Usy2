package com.memocat.push.dto;

import com.memocat.domain.AppDevice;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * The token Firebase Cloud Messaging gave one of the apps on this phone, which app it is
 * (memochat or memocat; none from MemoChat before MemoCat existed: memochat), and whether this
 * version shows incoming calls itself (none from older versions: no).
 */
public record AppDeviceRequest(
        @NotBlank @Size(max = 1024) @Pattern(regexp = "[A-Za-z0-9_:-]+") String token,
        @Pattern(regexp = AppDevice.MEMOCHAT + "|" + AppDevice.MEMOCAT) String app,
        Boolean nativeCalls) {

    public AppDeviceRequest(String token, String app) {
        this(token, app, null);
    }

    public String appOrDefault() {
        return app == null ? AppDevice.MEMOCHAT : app;
    }
}
