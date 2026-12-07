package com.memocat.chat;

import com.memocat.chat.dto.PetMove;
import com.memocat.repository.UserRepository;
import jakarta.validation.Valid;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;

/**
 * (✦) /app/pet: a companion's trip to the other phone (« Pip en voyage »), checked then passed on to
 * /topic/pet with its sender; nothing kept. Each phone keeps what comes from the other one. Quiet
 * while « Calmer le jeu » is on.
 */
@Controller
public class PetController {

    static final String TOPIC = "/topic/pet";

    private final PetThrottle throttle;
    private final CalmService calm;
    private final UserRepository users;
    private final SimpMessagingTemplate messaging;

    public PetController(PetThrottle throttle, CalmService calm, UserRepository users, SimpMessagingTemplate messaging) {
        this.throttle = throttle;
        this.calm = calm;
        this.users = users;
        this.messaging = messaging;
    }

    @MessageMapping("/pet")
    public void move(@Valid @Payload PetMove move, Principal principal) {
        if (calm.isOn() || !throttle.allow(principal.getName())) {
            return;
        }
        users.findByUsername(principal.getName())
                .ifPresent(u -> messaging.convertAndSend(TOPIC, move.withSender(u.getId())));
    }
}
