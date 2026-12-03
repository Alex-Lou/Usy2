package com.memocat.auth;

import com.memocat.domain.LoginEvent;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.repository.LoginEventRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.time.Instant;

/**
 * Writes one line of the security journal (login_event) and says so to whoever listens (the
 * console, live, once the line is stored: see guard/SecurityConsole).
 */
@Component
public class SecurityJournal {

    /** A line just written. */
    public record Recorded(LoginEvent event) {
    }

    private final LoginEventRepository events;
    private final ApplicationEventPublisher publisher;

    public SecurityJournal(LoginEventRepository events, ApplicationEventPublisher publisher) {
        this.events = events;
        this.publisher = publisher;
    }

    public LoginEvent record(Instant at, Kind kind, String usernameKey, Long userId, ClientInfo client, String detail) {
        LoginEvent event = events.save(new LoginEvent(at, kind, usernameKey, userId, client.ip(), client.userAgent(), detail));
        publisher.publishEvent(new Recorded(event));
        return event;
    }
}
