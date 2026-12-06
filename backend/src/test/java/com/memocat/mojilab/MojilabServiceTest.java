package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.memocat.domain.MojilabCreation;
import com.memocat.domain.User;
import com.memocat.repository.MojilabCreationRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ConflictException;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.web.TooSoonException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** (⚗) Mojilab: each one's creations are theirs alone; the same id again changes the same one. */
@ExtendWith(MockitoExtension.class)
class MojilabServiceTest {

    @Mock private MojilabCreationRepository creations;
    @Mock private UserRepository users;

    private final ObjectMapper json = new ObjectMapper();
    private final User lou = user(1, "lou", "Ilya");
    private final User sam = user(2, "sam", "Anya");
    private final UUID heart = UUID.fromString("7d3f6a52-1a7b-4bb8-9a3e-1b1f0d6a0c11");
    private MojilabService service;

    private static User user(long id, String username, String name) {
        User u = new User(username, "hash", name);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    private JsonNode kao() throws Exception {
        return json.readTree("{\"v\":1,\"kind\":\"kao\",\"text\":\"(◕ᴗ◕)\",\"hue\":155,\"life\":\"blink\",\"exit\":null,\"look\":\"neon\"}");
    }

    @BeforeEach
    void setUp() {
        service = new MojilabService(creations, users, json, Clock.fixed(Instant.parse("2026-12-06T13:00:00Z"), ZoneOffset.UTC));
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(users.findByUsername("sam")).thenReturn(Optional.of(sam));
        lenient().when(creations.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void aNewOneIsKeptAsChecked() throws Exception {
        when(creations.findByOwnerIdAndClientId(2L, heart)).thenReturn(Optional.empty());
        MojilabService.CreationDto made = service.put("sam", heart, kao());
        assertThat(made.id()).isEqualTo(heart);
        assertThat(made.kind()).isEqualTo("kao");
        assertThat(made.recipe().get("text").stringValue()).isEqualTo("(◕ᴗ◕)");
        assertThat(made.removed()).isFalse();
    }

    @Test
    void sendingTheSameOneAgainChangesItInsteadOfMakingAnother() throws Exception {
        MojilabCreation known = new MojilabCreation(sam, heart, "kao", "{}", 1, Instant.parse("2026-12-06T12:00:00Z"));
        when(creations.findByOwnerIdAndClientId(2L, heart)).thenReturn(Optional.of(known));
        service.put("sam", heart, kao());
        verify(creations, never()).save(any());
        assertThat(known.getRecipe()).contains("(◕ᴗ◕)");
        assertThat(known.getUpdatedAt()).isEqualTo(Instant.parse("2026-12-06T13:00:00Z"));
    }

    @Test
    void anotherOnesCreationIsNotEvenFound() {
        // Ilya's lookup is by his own account: Anya's creation, under the same id, is not there.
        when(creations.findByOwnerIdAndClientId(1L, heart)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.remove("lou", heart)).isInstanceOf(ResourceNotFoundException.class);
        verify(creations, never()).findByOwnerIdAndClientId(eq(2L), any());
    }

    @Test
    void removedLeavesAMarkAndRemovingAgainChangesNothing() {
        MojilabCreation known = new MojilabCreation(sam, heart, "kao", "{}", 1, Instant.parse("2026-12-06T12:00:00Z"));
        when(creations.findByOwnerIdAndClientId(2L, heart)).thenReturn(Optional.of(known));
        service.remove("sam", heart);
        assertThat(known.getDeletedAt()).isEqualTo(Instant.parse("2026-12-06T13:00:00Z"));
        service.remove("sam", heart);
        assertThat(known.getDeletedAt()).isEqualTo(Instant.parse("2026-12-06T13:00:00Z"));
    }

    @Test
    void theOtherPhonesLearnWhatChangedSinceTheirCursor() {
        MojilabCreation removed = new MojilabCreation(sam, heart, "kao", "{}", 1, Instant.parse("2026-12-06T12:00:00Z"));
        removed.remove(Instant.parse("2026-12-06T12:30:00Z"));
        Instant since = Instant.parse("2026-12-06T12:10:00Z");
        when(creations.findByOwnerIdAndUpdatedAtAfterOrderByUpdatedAtAscIdAsc(2L, since)).thenReturn(List.of(removed));
        MojilabService.ChangesDto changes = service.changes("sam", since);
        assertThat(changes.creations()).singleElement().satisfies(c -> {
            assertThat(c.removed()).isTrue();
            assertThat(c.recipe()).isNull();
        });
        assertThat(changes.cursor()).isEqualTo(Instant.parse("2026-12-06T12:30:00Z"));
    }

    @Test
    void fullIsFull() throws Exception {
        when(creations.findByOwnerIdAndClientId(2L, heart)).thenReturn(Optional.empty());
        when(creations.countByOwnerIdAndDeletedAtIsNull(2L)).thenReturn((long) MojilabService.MAX);
        assertThatThrownBy(() -> service.put("sam", heart, kao())).isInstanceOf(ConflictException.class);
    }

    @Test
    void aPhoneInALoopIsStoppedForAMinute() throws Exception {
        lenient().when(creations.findByOwnerIdAndClientId(eq(2L), any())).thenReturn(Optional.empty());
        for (int i = 0; i < MojilabService.WRITES_PER_MINUTE; i++) {
            service.put("sam", UUID.randomUUID(), kao());
        }
        assertThatThrownBy(() -> service.put("sam", UUID.randomUUID(), kao())).isInstanceOf(TooSoonException.class);
        // Ilya is not slowed down by Anya's phone.
        lenient().when(creations.findByOwnerIdAndClientId(eq(1L), any())).thenReturn(Optional.empty());
        service.put("lou", UUID.randomUUID(), kao());
    }
}
