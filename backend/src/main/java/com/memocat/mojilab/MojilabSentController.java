package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import com.memocat.mojilab.MojilabSentService.SentDto;
import com.memocat.mojilab.MojilabSentService.SentRecipeDto;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/** (⚗) Mojilab stickers sent into the conversation (see MojilabSentService): one sent, one read. */
@RestController
@RequestMapping("/api/mojilab/sent")
public class MojilabSentController {

    private final MojilabSentService sent;

    public MojilabSentController(MojilabSentService sent) {
        this.sent = sent;
    }

    public record SendRequest(JsonNode recipe) {
    }

    @PostMapping
    public SentDto send(Principal principal, @RequestBody(required = false) SendRequest request) {
        return sent.send(principal.getName(), request == null ? null : request.recipe());
    }

    @GetMapping("/{code}")
    public SentRecipeDto read(Principal principal, @PathVariable String code) {
        return sent.read(principal.getName(), code);
    }
}
