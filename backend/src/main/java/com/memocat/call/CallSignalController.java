package com.memocat.call;

import com.memocat.call.dto.CallSignal;
import jakarta.validation.Valid;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;

/**
 * /app/call.signal: what one phone tells the other to connect (offer, answer, network paths,
 * camera on/off), checked then passed on to /topic/call-signal with its sender; each phone
 * keeps what comes from the other one.
 */
@Controller
public class CallSignalController {

    static final String TOPIC = "/topic/call-signal";

    private final CallService calls;
    private final SimpMessagingTemplate messaging;

    public CallSignalController(CallService calls, SimpMessagingTemplate messaging) {
        this.calls = calls;
        this.messaging = messaging;
    }

    @MessageMapping("/call.signal")
    public void signal(@Valid @Payload CallSignal signal, Principal principal) {
        messaging.convertAndSend(TOPIC, calls.relay(principal.getName(), signal));
    }
}
