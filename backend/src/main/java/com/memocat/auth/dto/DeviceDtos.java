package com.memocat.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

/** What goes in and out around trusted devices (see auth/Devices). */
public final class DeviceDtos {

    private DeviceDtos() {
    }

    /**
     * The right password from a device this account does not trust yet: show {@code code} and wait.
     * {@code secret} is kept by the device (it becomes its own once approved). {@code approver}: who
     * must touch the number (« Ilya »), or null when it is the guardian's own account. {@code reason}:
     * Anya stopped for a reason, Ilya asked to let her in (then {@code code} is null: nothing to show).
     */
    public record PendingLogin(boolean pending, Integer code, Instant expiresAt, String secret, String approver,
                               String reason) {
    }

    public record WaitRequest(@NotBlank @Size(max = 100) String secret) {
    }

    /** {@code status}: waiting, approved (then {@code login} is set, once), refused or expired. */
    public record WaitResponse(String status, LoginResponse login) {
    }

    public record AdoptRequest(@Size(max = 16) String app) {
    }

    /** A token naming this device now, and the secret it keeps for its next logins. */
    public record AdoptResponse(String token, Instant expiresAt, String device) {
    }

    /** {@code code}: not looked at any more (no number: only yes or no), still accepted from the app screens of before. */
    public record ApproveRequest(Integer code) {
    }

    /** {@code result}: approved (the screens of before also knew wrong-number, which no longer happens). */
    public record ApproveResponse(String result) {
    }

    public record TrapAnswer(@NotBlank @Size(max = 64) String username, @Size(max = 200) String question,
                             @Size(max = 200) String answer) {
    }
}
