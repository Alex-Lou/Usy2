package com.memocat.game;

import com.memocat.domain.SnakeBest;
import com.memocat.domain.User;
import com.memocat.repository.SnakeBestRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class SnakeServiceTest {

    @Mock private SnakeBestRepository bests;
    @Mock private UserRepository users;
    private SnakeService snake;
    private final Map<Long, SnakeBest> stored = new HashMap<>();

    @BeforeEach
    void setUp() {
        User lou = user(1L, "lou", "Lou"), mia = user(2L, "mia", "Mia");
        when(users.findAll()).thenReturn(List.of(lou, mia));
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        when(users.findByUsername("mia")).thenReturn(Optional.of(mia));
        when(bests.findById(anyLong())).thenAnswer(i -> Optional.ofNullable(stored.get(i.<Long>getArgument(0))));
        when(bests.save(any())).thenAnswer(i -> {
            SnakeBest b = i.getArgument(0);
            stored.put(b.getUserId(), b);
            return b;
        });
        snake = new SnakeService(bests, users);
    }

    @Test
    void neverPlayed_mineIsZeroAndTheirsUnknown() {
        assertThat(snake.bests("lou")).isEqualTo(new SnakeService.Bests(0, null, "Mia"));
    }

    @Test
    void keepsOnlyTheBest_andShowsTheOtherOnes() {
        snake.record("lou", 41);
        snake.record("lou", 12);
        snake.record("mia", 38);
        assertThat(snake.bests("lou")).isEqualTo(new SnakeService.Bests(41, 38, "Mia"));
        assertThat(snake.bests("mia")).isEqualTo(new SnakeService.Bests(38, 41, "Lou"));
    }

    @Test
    void refusesWhatIsNotAScore() {
        assertThatThrownBy(() -> snake.record("lou", -1)).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> snake.record("lou", SnakeService.MAX + 1)).isInstanceOf(ContentValidationException.class);
    }

    private User user(Long id, String username, String display) {
        User u = new User(username, "hash", display);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }
}
