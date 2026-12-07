package com.memocat.chat;

import com.memocat.chat.dto.CompanionTrip;
import com.memocat.repository.UserRepository;
import jakarta.validation.Valid;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;

/**
 * (✦) /app/companion.trip: a companion's trip to the other phone (« Pip en voyage »), checked then passed on to
 * /topic/companion-trip with its sender; nothing kept. Each phone keeps what comes from the other one. Quiet
 * while « Calmer le jeu » is on.
 */
@Controller
public class CompanionTripController {

    static final String TOPIC = "/topic/companion-trip";

    private final CompanionTripThrottle throttle;
    private final CalmService calm;
    private final UserRepository users;
    private final SimpMessagingTemplate messaging;

    public CompanionTripController(CompanionTripThrottle throttle, CalmService calm, UserRepository users, SimpMessagingTemplate messaging) {
        this.throttle = throttle;
        this.calm = calm;
        this.users = users;
        this.messaging = messaging;
    }

    @MessageMapping("/companion.trip")
    public void move(@Valid @Payload CompanionTrip move, Principal principal) {
        if (calm.isOn() || !throttle.allow(principal.getName())) {
            return;
        }
        users.findByUsername(principal.getName())
                .ifPresent(u -> messaging.convertAndSend(TOPIC, move.withSender(u.getId())));
    }
}
