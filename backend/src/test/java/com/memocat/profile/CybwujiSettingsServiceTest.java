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
        lenient().when(users.findFirstByOrderByIdAsc()).thenReturn(Optional.of(lou));
        lenient().when(repository.findById(anyLong())).thenAnswer(i -> Optional.ofNullable(rows.get(i.<Long>getArgument(0))));
        lenient().when(repository.save(any())).thenAnswer(i -> {
            CybwujiSettings s = i.getArgument(0);
            rows.put(s.getUserId(), s);
            return s;
        });
    }

    private User mia() {
        User mia = new User("mia", "hash", "Mia");
        ReflectionTestUtils.setField(mia, "id", 2L);
        lenient().when(users.findByUsername("mia")).thenReturn(Optional.of(mia));
        User lou = users.findByUsername("lou").orElseThrow();
        lenient().when(users.findAll()).thenReturn(java.util.List.of(lou, mia));
        return mia;
    }

    @Test
    void theOtherOnesCompanionAlone_eachOnesPip() {
        mia();
        assertThat(service.partnerCompanion("mia")).isEqualTo("none");
        assertThat(service.partnerCompanion("lou")).isEqualTo("none");
        service.save("lou", new CybwujiSettingsDto(true, "last", "theirs", "pip"));
        assertThat(service.partnerCompanion("mia")).isEqualTo("pip");
        service.save("mia", new CybwujiSettingsDto(true, "last", "theirs", "pip"));
        assertThat(service.partnerCompanion("lou")).isEqualTo("pip");
    }

    @Test
    void theSecondAccountSwitchesItsOwnOnAndOff() {
        mia();
        assertThat(service.get("mia")).isEqualTo(new CybwujiSettingsDto(true, "last", "theirs", "none", true));
        CybwujiSettingsDto saved = service.save("mia", new CybwujiSettingsDto(true, "last", "theirs", "pip"));
        assertThat(saved).isEqualTo(new CybwujiSettingsDto(true, "last", "theirs", "pip", true));
        assertThat(rows.get(2L).getCompanion()).isEqualTo("pip");
        assertThat(rows.get(1L)).isNull(); // (mine untouched)
        service.save("mia", new CybwujiSettingsDto(true, "last", "theirs", "none"));
        assertThat(service.get("mia").companion()).isEqualTo("none");
    }

    @Test
    void anOtherCompanionChosenBeforeIsPipNow() {
        CybwujiSettings mine = new CybwujiSettings(1L);
        mine.setCompanion("miko");
        rows.put(1L, mine);
        assertThat(service.get("lou").companion()).isEqualTo("pip");
    }

    @Test
    void noRowGivesTheDefaults() {
        assertThat(service.get("lou")).isEqualTo(new CybwujiSettingsDto(true, "last", "theirs", "none", true));
    }

    @Test
    void savedThenReadBack() {
        CybwujiSettingsDto mine = new CybwujiSettingsDto(false, "open", "theme", "pip", true);
        assertThat(service.save("lou", mine)).isEqualTo(mine);
        assertThat(service.get("lou")).isEqualTo(mine);
        CybwujiSettingsDto again = new CybwujiSettingsDto(true, "closed", "theirs", "none", true);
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
                new CybwujiSettingsDto(true, "last", "theirs", "MIKO"),
                new CybwujiSettingsDto(true, "last", "theirs", "miko")}) {
            assertThatThrownBy(() -> service.save("lou", bad)).isInstanceOf(ContentValidationException.class);
        }
        assertThat(rows).isEmpty();
    }

    @Test
    void anOlderAppThatSaysNoCompanionKeepsTheOneChosen() {
        service.save("lou", new CybwujiSettingsDto(true, "last", "theirs", "pip"));

        CybwujiSettingsDto saved = service.save("lou", new CybwujiSettingsDto(false, "open", "theme"));

        assertThat(saved).isEqualTo(new CybwujiSettingsDto(false, "open", "theme", "pip", true));
    }

    @Test
    void anUnknownAccountIsNotFound() {
        when(users.findByUsername("nobody")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get("nobody")).isInstanceOf(ResourceNotFoundException.class);
    }
}
