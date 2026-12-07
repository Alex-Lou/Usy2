package com.memocat.profile;

import com.memocat.profile.dto.CybwujiSettingsDto;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/**
 * The current person's way with the Cybwuji (theirs only: nobody else can read or change it), and
 * the other one's companion alone (who may come to visit: nothing else of their settings).
 */
@RestController
@RequestMapping("/api/me/cybwuji")
public class CybwujiSettingsController {

    private final CybwujiSettingsService settings;

    public CybwujiSettingsController(CybwujiSettingsService settings) {
        this.settings = settings;
    }

    @GetMapping
    public CybwujiSettingsDto get(Principal principal) {
        return settings.get(principal.getName());
    }

    public record PartnerCompanion(String companion) {
    }

    @GetMapping("/partner-companion")
    public PartnerCompanion partnerCompanion(Principal principal) {
        return new PartnerCompanion(settings.partnerCompanion(principal.getName()));
    }

    @PutMapping
    public CybwujiSettingsDto save(Principal principal, @RequestBody(required = false) CybwujiSettingsDto request) {
        return settings.save(principal.getName(), request);
    }
}
