package com.memocat.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * @param device     the key this device keeps (see auth/Devices); none on a device never seen
 * @param app        which app asks (MemoChat, MemoCat; none for a browser), for the device's name
 * @param deviceKey  the same as {@code device}, as WuOS sends it (its own key, made once)
 * @param deviceName the name a device gives itself (« WuOS · Pixel 8 »), when it is not one of our apps
 */
public record LoginRequest(
        @NotBlank String username,
        @NotBlank String password,
        @Size(max = 100) String device,
        @Size(max = 16) String app,
        @Size(max = 100) String deviceKey,
        @Size(max = 60) String deviceName) {

    public String key() {
        return device != null && !device.isBlank() ? device : deviceKey;
    }

    public String name() {
        return app != null && !app.isBlank() ? app : deviceName;
    }
}
