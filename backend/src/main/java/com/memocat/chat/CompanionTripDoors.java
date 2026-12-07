package com.memocat.chat;

import com.memocat.chat.dto.CompanionTrip;
import com.memocat.repository.UserRepository;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.security.Principal;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * (✦) « Pip en voyage »: someone's last live connection is gone (the app closed, the network lost,
 * a dead socket dropped by the heartbeats): their door shuts for the other phone, so a companion
 * visiting them comes home at once instead of after its two minutes.
 */
@Component
public class CompanionTripDoors {

    private final Map<String, String> sessions = new ConcurrentHashMap<>();
    private final UserRepository users;
    private final SimpMessagingTemplate messaging;

    public CompanionTripDoors(UserRepository users, SimpMessagingTemplate messaging) {
        this.users = users;
        this.messaging = messaging;
    }

    @EventListener
    public void onConnected(SessionConnectedEvent event) {
        Principal user = event.getUser();
        String id = (String) event.getMessage().getHeaders().get("simpSessionId");
        if (user != null && id != null) {
            connected(id, user.getName());
        }
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        disconnected(event.getSessionId());
    }

    void connected(String sessionId, String username) {
        sessions.put(sessionId, username);
    }

    void disconnected(String sessionId) {
        String username = sessionId == null ? null : sessions.remove(sessionId);
        if (username == null || sessions.containsValue(username)) {
            return; // (still there on another connection)
        }
        users.findByUsername(username).ifPresent(u ->
                messaging.convertAndSend(CompanionTripController.TOPIC, new CompanionTrip("door", null, null, false, null, u.getId())));
    }
}
