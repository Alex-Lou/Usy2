package com.memocat.push;

import com.memocat.domain.User;
import com.memocat.repository.UserRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/**
 * « Anya est là »: whether the other one is looking at the app right now (the same thing that keeps
 * a push from being sent; PresenceRegistry). Only yes or no, nothing about where or since when.
 */
@RestController
@RequestMapping("/api/presence")
public class PartnerPresenceController {

    public record Partner(boolean online) {
    }

    private final PresenceRegistry presence;
    private final UserRepository users;

    public PartnerPresenceController(PresenceRegistry presence, UserRepository users) {
        this.presence = presence;
        this.users = users;
    }

    @GetMapping("/partner")
    public Partner partner(Principal principal) {
        boolean online = users.findAll().stream()
                .filter(u -> !u.getUsername().equals(principal.getName()))
                .map(User::getUsername)
                .findFirst()
                .map(presence::isLookingAtApp)
                .orElse(false);
        return new Partner(online);
    }
}
