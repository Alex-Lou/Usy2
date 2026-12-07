package com.memocat.push;

import com.memocat.domain.User;
import com.memocat.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.security.Principal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PartnerPresenceControllerTest {

    private final PresenceRegistry presence = new PresenceRegistry();
    private final UserRepository users = mock(UserRepository.class);
    private final PartnerPresenceController controller = new PartnerPresenceController(presence, users);
    private final Principal lou = () -> "lou";

    PartnerPresenceControllerTest() {
        when(users.findAll()).thenReturn(List.of(user(1L, "lou"), user(2L, "mia")));
    }

    @Test
    void theOtherOneLookingAtTheApp_isThere() {
        presence.report("s2", "mia", true);
        assertThat(controller.partner(lou).online()).isTrue();
    }

    @Test
    void onlyMeHere_orHerAppHidden_isNotThere() {
        presence.report("s1", "lou", true);
        presence.report("s2", "mia", false);
        assertThat(controller.partner(lou).online()).isFalse();
    }

    private static User user(Long id, String username) {
        User u = new User(username, "hash", username);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }
}
