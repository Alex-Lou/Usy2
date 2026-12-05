package com.memocat.chat;

import com.memocat.chat.ChatQuietService.QuietDto;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/**
 * 🔕 The sourdine, the guardian's alone: « not found » for anyone else (see ChatQuietService).
 * A change reaches his other open screens at once (/user/queue/quiet), so none buzzes by mistake.
 */
@RestController
@RequestMapping("/api/messages/quiet")
public class ChatQuietController {

    static final String QUEUE = "/queue/quiet";

    private final ChatQuietService quiet;
    private final SimpMessagingTemplate messaging;

    public ChatQuietController(ChatQuietService quiet, SimpMessagingTemplate messaging) {
        this.quiet = quiet;
        this.messaging = messaging;
    }

    public record QuietRequest(Boolean muted) {
    }

    @GetMapping
    public QuietDto get(Principal principal) {
        return quiet.get(principal.getName());
    }

    @PutMapping
    public QuietDto set(Principal principal, @RequestBody(required = false) QuietRequest request) {
        QuietDto now = quiet.set(principal.getName(), request == null ? null : request.muted());
        messaging.convertAndSendToUser(principal.getName(), QUEUE, now); // committed by now
        return now;
    }
}
