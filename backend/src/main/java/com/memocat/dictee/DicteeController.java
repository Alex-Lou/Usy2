package com.memocat.dictee;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.security.Principal;
import java.time.Instant;
import java.util.Map;

/**
 * POST /api/dictee?langue=fr: the WuOS keyboard's dictation (DicteeService). The body is the raw
 * sound (Content-Type audio/ogg or audio/mp4); the answer {@code {"texte": "…"}}, empty when nothing
 * was heard. 401 without a valid token, 413 too long or too heavy, 415 other format or unreadable,
 * 429 too many, 503 busy (the keyboard shows « serveur occupé, réessaie »).
 */
@RestController
@RequestMapping("/api/dictee")
public class DicteeController {

    private final DicteeService dictee;

    public DicteeController(DicteeService dictee) {
        this.dictee = dictee;
    }

    @PostMapping
    public Map<String, String> dictate(Principal principal, HttpServletRequest request,
                                       @RequestParam(defaultValue = "fr") String langue) throws IOException {
        return Map.of("texte", dictee.dictate(principal.getName(), request.getContentType(), langue, request.getInputStream()));
    }

    @ExceptionHandler(DicteeService.Refused.class)
    ResponseEntity<Map<String, Object>> refused(DicteeService.Refused e) {
        return ResponseEntity.status(e.status()).body(Map.of(
                "timestamp", Instant.now().toString(),
                "status", e.status().value(),
                "error", e.status().getReasonPhrase(),
                "message", e.getMessage()));
    }
}
