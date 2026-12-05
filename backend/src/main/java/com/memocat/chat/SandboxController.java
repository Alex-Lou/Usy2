package com.memocat.chat;

import com.memocat.chat.SandboxService.SandboxMessageDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

/** ✎ The sandbox, the guardian's alone: « not found » for anyone else (see SandboxService). */
@RestController
@RequestMapping("/api/sandbox/messages")
public class SandboxController {

    private final SandboxService sandbox;

    public SandboxController(SandboxService sandbox) {
        this.sandbox = sandbox;
    }

    /** {@code assetId}: a GIF; {@code echo}: it comes back « as received ». */
    public record SendRequest(String content, Long assetId, Boolean echo) {
    }

    @GetMapping
    public List<SandboxMessageDto> list(Principal principal) {
        return sandbox.list(principal.getName());
    }

    @PostMapping
    public List<SandboxMessageDto> send(Principal principal, @RequestBody(required = false) SendRequest request) {
        SendRequest r = request == null ? new SendRequest(null, null, false) : request;
        return sandbox.send(principal.getName(), r.content(), r.assetId(), Boolean.TRUE.equals(r.echo()));
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clear(Principal principal) {
        sandbox.clear(principal.getName());
    }
}
