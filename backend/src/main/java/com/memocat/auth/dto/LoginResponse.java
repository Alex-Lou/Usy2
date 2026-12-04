package com.memocat.auth.dto;

import java.time.Instant;

/**
 * {@code device}: the secret this device keeps for its next logins, when it has just become trusted on
 * the spot (Anya's right password, see auth/Devices.admit); null otherwise.
 */
public record LoginResponse(String token, Instant expiresAt, UserDto user, String device) {

    public LoginResponse(String token, Instant expiresAt, UserDto user) {
        this(token, expiresAt, user, null);
    }
}
