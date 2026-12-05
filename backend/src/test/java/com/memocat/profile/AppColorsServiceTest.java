package com.memocat.profile;

import com.memocat.domain.AppColors;
import com.memocat.domain.User;
import com.memocat.profile.dto.AppColorsDto;
import com.memocat.repository.AppColorsRepository;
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
class AppColorsServiceTest {

    @Mock private AppColorsRepository repository;
    @Mock private UserRepository users;

    @InjectMocks
    private AppColorsService service;

    /** The table, in memory. */
    private final Map<Long, AppColors> rows = new HashMap<>();

    @BeforeEach
    void setUp() {
        User lou = new User("lou", "hash", "Lou");
        ReflectionTestUtils.setField(lou, "id", 1L);
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(repository.findById(anyLong())).thenAnswer(i -> Optional.ofNullable(rows.get(i.<Long>getArgument(0))));
        lenient().when(repository.save(any())).thenAnswer(i -> {
            AppColors c = i.getArgument(0);
            rows.put(c.getUserId(), c);
            return c;
        });
        lenient().doAnswer(i -> rows.remove(i.<Long>getArgument(0))).when(repository).deleteById(anyLong());
    }

    @Test
    void theAppsOwnLookUntilChosen() {
        assertThat(service.get("lou")).isEqualTo(AppColorsDto.APP);
    }

    @Test
    void savesThreeHuesAndTheirStrength() {
        AppColorsDto lavender = new AppColorsDto(3, 262, 100, 255, 100, 300, 80);
        assertThat(service.save("lou", lavender)).isEqualTo(lavender);
        assertThat(service.get("lou")).isEqualTo(lavender);
        AppColorsDto amber = new AppColorsDto(1, 36, 100, 0, 0, 359, 100);
        assertThat(service.save("lou", amber)).isEqualTo(amber);
        assertThat(rows).hasSize(1);
    }

    @Test
    void noCountPutsTheAppsLookBack() {
        service.save("lou", new AppColorsDto(2, 335, 100, 330, 100, 330, 100));
        assertThat(service.save("lou", AppColorsDto.APP)).isEqualTo(AppColorsDto.APP);
        assertThat(service.save("lou", null)).isEqualTo(AppColorsDto.APP);
        assertThat(service.get("lou")).isEqualTo(AppColorsDto.APP);
        assertThat(rows).isEmpty();
    }

    @Test
    void outOfRangeOrMissingIsRefusedAndNothingChanges() {
        AppColorsDto mine = new AppColorsDto(2, 335, 100, 330, 100, 330, 100);
        service.save("lou", mine);
        for (AppColorsDto wrong : new AppColorsDto[] {
                new AppColorsDto(4, 335, 100, 330, 100, 330, 100),
                new AppColorsDto(0, 335, 100, 330, 100, 330, 100),
                new AppColorsDto(2, 360, 100, 330, 100, 330, 100),
                new AppColorsDto(2, 335, 101, 330, 100, 330, 100),
                new AppColorsDto(2, 335, 100, -1, 100, 330, 100),
                new AppColorsDto(3, 335, 100, 330, 100, null, 100),
        }) {
            assertThatThrownBy(() -> service.save("lou", wrong)).isInstanceOf(ContentValidationException.class);
        }
        assertThat(service.get("lou")).isEqualTo(mine);
    }

    @Test
    void aLittleDarkerOrLighterKeptWithTheColours() {
        AppColorsDto darker = new AppColorsDto(2, 262, 100, 255, 100, 262, 100, 20);
        assertThat(service.save("lou", darker)).isEqualTo(darker);
        assertThat(service.get("lou").lum()).isEqualTo(20);
        AppColorsDto asAlways = new AppColorsDto(2, 262, 100, 255, 100, 262, 100);
        assertThat(service.save("lou", asAlways).lum()).isNull();
        for (int wrong : new int[] {-1, 101}) {
            assertThatThrownBy(() -> service.save("lou", new AppColorsDto(2, 262, 100, 255, 100, 262, 100, wrong)))
                    .isInstanceOf(ContentValidationException.class);
        }
        assertThat(service.get("lou")).isEqualTo(asAlways);
    }
}
