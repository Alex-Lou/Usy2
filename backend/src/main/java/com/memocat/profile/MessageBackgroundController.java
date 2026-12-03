package com.memocat.profile;

import com.memocat.profile.dto.MessageBackgroundDto;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/** The current person's MemoChat background (theirs only: nobody else can read or change it). */
@RestController
@RequestMapping("/api/me/message-background")
public class MessageBackgroundController {

    private final MessageBackgroundService backgrounds;

    public MessageBackgroundController(MessageBackgroundService backgrounds) {
        this.backgrounds = backgrounds;
    }

    @GetMapping
    public MessageBackgroundDto get(Principal principal) {
        return backgrounds.get(principal.getName());
    }

    @PutMapping
    public MessageBackgroundDto save(Principal principal, @RequestBody(required = false) MessageBackgroundDto request) {
        return backgrounds.save(principal.getName(), request);
    }
}
