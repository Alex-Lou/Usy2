package com.memocat.couple;

import com.memocat.couple.dto.FestiveDto;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/** 🎄 The Christmas look: read by both, switched by account n°1 alone (see FestiveService). */
@RestController
@RequestMapping("/api/couple/festive")
public class FestiveController {

    private final FestiveService festive;

    public FestiveController(FestiveService festive) {
        this.festive = festive;
    }

    @GetMapping
    public FestiveDto get() {
        return festive.get();
    }

    @PutMapping
    public FestiveDto save(Principal principal, @RequestBody FestiveDto request) {
        return festive.save(principal.getName(), request);
    }
}
