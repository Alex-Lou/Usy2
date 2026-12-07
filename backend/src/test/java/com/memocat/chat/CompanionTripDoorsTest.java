package com.memocat.chat;

import com.memocat.chat.dto.CompanionTrip;
import com.memocat.domain.User;
import com.memocat.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CompanionTripDoorsTest {

    private final UserRepository users = mock(UserRepository.class);
    private final SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
    private final CompanionTripDoors doors = new CompanionTripDoors(users, messaging);

    @Test
    void lastConnectionGoneShutsTheDoor() {
        User anya = mock(User.class);
        when(anya.getId()).thenReturn(2L);
        when(users.findByUsername("anya")).thenReturn(Optional.of(anya));
        doors.connected("s1", "anya");
        doors.disconnected("s1");
        verify(messaging).convertAndSend(CompanionTripController.TOPIC, new CompanionTrip("door", null, null, false, null, 2L));
    }

    @Test
    void anotherConnectionLeftKeepsItOpen() {
        doors.connected("s1", "anya");
        doors.connected("s2", "anya");
        doors.disconnected("s1");
        doors.disconnected("unknown");
        verify(messaging, never()).convertAndSend(anyString(), any(Object.class));
    }
}
