package com.memocat.chat;

import com.memocat.chat.CalmService.CalmView;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/**
 * 🕊️ « Calmer le jeu » (see CalmService): what my screen shows (both accounts: « none » unless he
 * started it); start and reopen, his alone (« not found » for anyone else); the answer, hers alone.
 */
@RestController
@RequestMapping("/api/calm")
public class CalmController {

    private final CalmService calm;

    public CalmController(CalmService calm) {
        this.calm = calm;
    }

    public record StartRequest(Boolean ask) {
    }

    public record AnswerRequest(Boolean yes) {
    }

    @GetMapping
    public CalmView view(Principal principal) {
        return calm.view(principal.getName());
    }

    @PostMapping
    public CalmView start(Principal principal, @RequestBody(required = false) StartRequest request) {
        return calm.start(principal.getName(), request == null ? null : request.ask());
    }

    @DeleteMapping
    public CalmView reopen(Principal principal) {
        return calm.reopen(principal.getName());
    }

    @PostMapping("/answer")
    public CalmView answer(Principal principal, @RequestBody(required = false) AnswerRequest request) {
        return calm.answer(principal.getName(), request == null ? null : request.yes());
    }
}
