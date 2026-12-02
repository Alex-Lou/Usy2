package com.memocat.profile;

import com.memocat.domain.MessageColors;
import com.memocat.domain.User;
import com.memocat.profile.dto.MessageColorsDto;
import com.memocat.repository.MessageColorsRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MessageColorsServiceTest {

    @Mock private MessageColorsRepository repository;
    @Mock private UserRepository users;

    @InjectMocks
    private MessageColorsService service;

    /** The table, in memory. */
    private final Map<Long, MessageColors> rows = new HashMap<>();

    @BeforeEach
    void setUp() {
        User lou = new User("lou", "hash", "Lou");
        ReflectionTestUtils.setField(lou, "id", 1L);
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(repository.findById(anyLong())).thenAnswer(i -> Optional.ofNullable(rows.get(i.<Long>getArgument(0))));
        lenient().when(repository.save(any())).thenAnswer(i -> {
            MessageColors c = i.getArgument(0);
            rows.put(c.getUserId(), c);
            return c;
        });
        lenient().doAnswer(i -> rows.remove(i.<Long>getArgument(0))).when(repository).deleteById(anyLong());
    }

    @Test
    void theEmeraldUntilChosen() {
        assertThat(service.get("lou")).isEqualTo(MessageColorsDto.EMERALD);
    }

    @Test
    void savesThreeHuesAndTheirStrength() {
        MessageColorsDto aurora = new MessageColorsDto(3, 318, 90, 196, 75, 268, 85);
        assertThat(service.save("lou", aurora)).isEqualTo(aurora);
        assertThat(service.get("lou")).isEqualTo(aurora);
        MessageColorsDto sapphire = new MessageColorsDto(1, 212, 100, 0, 0, 359, 100);
        assertThat(service.save("lou", sapphire)).isEqualTo(sapphire);
        assertThat(rows).hasSize(1);
    }

    @Test
    void noCountPutsTheEmeraldBack() {
        service.save("lou", new MessageColorsDto(2, 272, 100, 262, 100, 262, 100));
        assertThat(service.save("lou", MessageColorsDto.EMERALD)).isEqualTo(MessageColorsDto.EMERALD);
        assertThat(service.save("lou", null)).isEqualTo(MessageColorsDto.EMERALD);
        assertThat(service.get("lou")).isEqualTo(MessageColorsDto.EMERALD);
        assertThat(rows).isEmpty();
    }

    @Test
    void outOfRangeOrMissingIsRefusedAndNothingChanges() {
        MessageColorsDto mine = new MessageColorsDto(2, 156, 100, 177, 100, 177, 100);
        service.save("lou", mine);
        for (MessageColorsDto wrong : new MessageColorsDto[] {
                new MessageColorsDto(4, 156, 100, 177, 100, 177, 100),
                new MessageColorsDto(0, 156, 100, 177, 100, 177, 100),
                new MessageColorsDto(2, 360, 100, 177, 100, 177, 100),
                new MessageColorsDto(2, 156, 101, 177, 100, 177, 100),
                new MessageColorsDto(2, 156, 100, -1, 100, 177, 100),
                new MessageColorsDto(3, 156, 100, 177, 100, null, 100),
        }) {
            assertThatThrownBy(() -> service.save("lou", wrong)).isInstanceOf(ContentValidationException.class);
        }
        assertThat(service.get("lou")).isEqualTo(mine);
    }
}
