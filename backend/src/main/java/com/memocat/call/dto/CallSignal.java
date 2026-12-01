package com.memocat.call.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * What the two phones tell each other to connect (WebRTC), passed on as is: an offer or an
 * answer (SDP), a network path (ICE candidate), or the camera turned on or off. {@code from}:
 * set by the server (the sender), never trusted from the phone.
 */
public record CallSignal(@NotNull Long callId,
                         @NotNull @Pattern(regexp = "offer|answer|ice|camera") String type,
                         @Size(max = 20_000) String data,
                         Long from) {

    public CallSignal withSender(Long sender) {
        return new CallSignal(callId, type, data, sender);
    }
}
