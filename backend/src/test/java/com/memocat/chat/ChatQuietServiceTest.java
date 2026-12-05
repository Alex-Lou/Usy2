package com.memocat.chat;

import com.memocat.domain.ChatQuiet;
import com.memocat.domain.User;
import com.memocat.repository.ChatQuietRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 🔕 The sourdine: off unless the guardian turns it on, and nobody else's business. */
@ExtendWith(MockitoExtension.class)
class ChatQuietServiceTest {

    @Mock private ChatQuietRepository quiet;
    @Mock private UserRepository users;
    private ChatQuietService service;

    private final User lou = user(1, "lou"); // account n°1, the guardian; "sam" is the other account

    private static User user(long id, String username) {
        User u = new User(username, "hash", username);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    @BeforeEach
    void setUp() {
        service = new ChatQuietService(quiet, new GuardianOnly(users));
        lenient().when(users.findFirstByOrderByIdAsc()).thenReturn(Optional.of(lou));
    }

    @Test
    void offByDefault() {
        assertThat(service.get("lou").muted()).isFalse(); // no row
        assertThat(service.isMuted(1L)).isFalse();
        assertThat(service.isMuted(null)).isFalse();
    }

    @Test
    void theGuardianTurnsItOnThenOff() {
        assertThat(service.set("lou", true).muted()).isTrue();
        verify(quiet).save(argThat((ChatQuiet q) -> q.getUserId().equals(1L) && q.getSince() != null));

        assertThat(service.set("lou", false).muted()).isFalse();
        verify(quiet).deleteById(1L);
    }

    @Test
    void onAgainKeepsTheOneRow() {
        when(quiet.existsById(1L)).thenReturn(true);

        assertThat(service.set("lou", true).muted()).isTrue();
        assertThat(service.get("lou").muted()).isTrue();

        verify(quiet, never()).save(any());
    }

    @Test
    void forAnyoneElseItDoesNotExist() {
        assertThatThrownBy(() -> service.get("sam")).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.set("sam", true)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.set("sam", false)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.set(null, true)).isInstanceOf(ResourceNotFoundException.class);

        verify(quiet, never()).save(any());
        verify(quiet, never()).deleteById(anyLong());
        verify(quiet, never()).existsById(2L); // not even read
    }

    @Test
    void sayingNeitherOnNorOffIsRefused() {
        assertThatThrownBy(() -> service.set("lou", null)).isInstanceOf(ContentValidationException.class);
        verify(quiet, never()).save(any());
        verify(quiet, never()).deleteById(anyLong());
    }

    @Test
    void noAccountYetMeansNothingToMute() {
        when(users.findFirstByOrderByIdAsc()).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get("lou")).isInstanceOf(ResourceNotFoundException.class);
    }
}
