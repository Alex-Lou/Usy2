package com.memocat.profile;

import com.memocat.domain.CybwujiSettings;
import com.memocat.domain.User;
import com.memocat.profile.dto.CybwujiSettingsDto;
import com.memocat.repository.CybwujiSettingsRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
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
class CybwujiSettingsServiceTest {

    @Mock private CybwujiSettingsRepository repository;
    @Mock private UserRepository users;

    @InjectMocks
    private CybwujiSettingsService service;

    /** The table, in memory. */
    private final Map<Long, CybwujiSettings> rows = new HashMap<>();

    @BeforeEach
    void setUp() {
        User lou = new User("lou", "hash", "Lou");
        ReflectionTestUtils.setField(lou, "id", 1L);
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(repository.findById(anyLong())).thenAnswer(i -> Optional.ofNullable(rows.get(i.<Long>getArgument(0))));
        lenient().when(repository.save(any())).thenAnswer(i -> {
            CybwujiSettings s = i.getArgument(0);
            rows.put(s.getUserId(), s);
            return s;
        });
    }

    @Test
    void theOtherOnesCompanionAlone_noneUntilChosen() {
        User lou = users.findByUsername("lou").orElseThrow(), mia = new User("mia", "hash", "Mia");
        ReflectionTestUtils.setField(mia, "id", 2L);
        when(users.findAll()).thenReturn(java.util.List.of(lou, mia));
        assertThat(service.partnerCompanion("lou")).isEqualTo("none");
        CybwujiSettings hers = new CybwujiSettings(2L);
        hers.setCompanion("pip");
        rows.put(2L, hers);
        assertThat(service.partnerCompanion("lou")).isEqualTo("pip");
    }

    @Test
    void noRowGivesTheDefaults() {
        assertThat(service.get("lou")).isEqualTo(new CybwujiSettingsDto(true, "last", "theirs", "none"));
    }

    @Test
    void savedThenReadBack() {
        CybwujiSettingsDto mine = new CybwujiSettingsDto(false, "open", "theme", "luna");
        assertThat(service.save("lou", mine)).isEqualTo(mine);
        assertThat(service.get("lou")).isEqualTo(mine);
        CybwujiSettingsDto again = new CybwujiSettingsDto(true, "closed", "theirs", "none");
        service.save("lou", again);
        assertThat(service.get("lou")).isEqualTo(again);
        assertThat(rows).hasSize(1);
    }

    @Test
    void unknownValuesAreRefusedAndNothingIsKept() {
        for (CybwujiSettingsDto bad : new CybwujiSettingsDto[] {
                null,
                new CybwujiSettingsDto(true, null, "theirs"),
                new CybwujiSettingsDto(true, "sometimes", "theirs"),
                new CybwujiSettingsDto(true, "last", null),
                new CybwujiSettingsDto(true, "last", "pink"),
                new CybwujiSettingsDto(true, "LAST", "theirs"),
                new CybwujiSettingsDto(true, "last", "theirs", "garfield"),
                new CybwujiSettingsDto(true, "last", "theirs", "MIKO")}) {
            assertThatThrownBy(() -> service.save("lou", bad)).isInstanceOf(ContentValidationException.class);
        }
        assertThat(rows).isEmpty();
    }

    @Test
    void anOlderAppThatSaysNoCompanionKeepsTheOneChosen() {
        service.save("lou", new CybwujiSettingsDto(true, "last", "theirs", "nuage"));

        CybwujiSettingsDto saved = service.save("lou", new CybwujiSettingsDto(false, "open", "theme"));

        assertThat(saved).isEqualTo(new CybwujiSettingsDto(false, "open", "theme", "nuage"));
    }

    @Test
    void anUnknownAccountIsNotFound() {
        when(users.findByUsername("nobody")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get("nobody")).isInstanceOf(ResourceNotFoundException.class);
    }
}
