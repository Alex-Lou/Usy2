package com.memocat.profile;

import com.memocat.profile.dto.MessageColorsDto;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/** The current person's MemoChat colours (theirs only: nobody else can read or change them). */
@RestController
@RequestMapping("/api/me/message-colors")
public class MessageColorsController {

    private final MessageColorsService colors;

    public MessageColorsController(MessageColorsService colors) {
        this.colors = colors;
    }

    @GetMapping
    public MessageColorsDto get(Principal principal) {
        return colors.get(principal.getName());
    }

    @PutMapping
    public MessageColorsDto save(Principal principal, @RequestBody(required = false) MessageColorsDto request) {
        return colors.save(principal.getName(), request);
    }
}
