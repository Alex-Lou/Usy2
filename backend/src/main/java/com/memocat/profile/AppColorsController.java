package com.memocat.profile;

import com.memocat.profile.dto.AppColorsDto;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/** The current person's MemoCat colours (theirs only: nobody else can read or change them). */
@RestController
@RequestMapping("/api/me/app-colors")
public class AppColorsController {

    private final AppColorsService colors;

    public AppColorsController(AppColorsService colors) {
        this.colors = colors;
    }

    @GetMapping
    public AppColorsDto get(Principal principal) {
        return colors.get(principal.getName());
    }

    @PutMapping
    public AppColorsDto save(Principal principal, @RequestBody(required = false) AppColorsDto request) {
        return colors.save(principal.getName(), request);
    }
}
