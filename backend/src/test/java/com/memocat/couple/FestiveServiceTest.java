package com.memocat.couple;

import com.memocat.chat.GuardianOnly;
import com.memocat.couple.dto.FestiveDto;
import com.memocat.domain.FestiveLook;
import com.memocat.domain.User;
import com.memocat.repository.FestiveLookRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FestiveServiceTest {

    private final FestiveLookRepository looks = mock(FestiveLookRepository.class);
    private final GuardianOnly guardian = mock(GuardianOnly.class);
    private final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
    private final FestiveService service = new FestiveService(looks, guardian, events);

    private final User ilya = new User("ilya", "hash", "Ilya");

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(ilya, "id", 1L);
        lenient().when(guardian.require("ilya")).thenReturn(ilya);
        lenient().when(guardian.require("anya")).thenThrow(new ResourceNotFoundException(CommonError.NOT_FOUND));
        lenient().when(looks.save(any(FestiveLook.class))).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void offUntilFirstSwitchedOn() {
        when(looks.findById(FestiveLook.SINGLETON_ID)).thenReturn(Optional.empty());
        assertThat(service.get()).isEqualTo(FestiveDto.OFF);
        assertThat(service.get().christmas()).isFalse();
    }

    @Test
    void theGuardianSwitchesItForBothAndTheyAreToldWithoutANotification() {
        when(looks.findById(FestiveLook.SINGLETON_ID)).thenReturn(Optional.empty());

        FestiveDto saved = service.save("ilya", new FestiveDto(true, false, true, true));

        assertThat(saved).isEqualTo(new FestiveDto(true, false, true, true));
        ArgumentCaptor<CoupleActivity> told = ArgumentCaptor.forClass(CoupleActivity.class);
        verify(events).publishEvent(told.capture());
        assertThat(told.getValue().kind()).isEqualTo(CoupleActivity.FESTIVE);
    }

    @Test
    void switchedOffItIsOffAgain() {
        FestiveLook on = FestiveLook.create();
        on.set(true, true, true, true);
        when(looks.findById(FestiveLook.SINGLETON_ID)).thenReturn(Optional.of(on));

        assertThat(service.save("ilya", new FestiveDto(false, true, true, true)).christmas()).isFalse();
        assertThat(service.get().christmas()).isFalse();
    }

    @Test
    void anyoneElseGetsNotFoundAndNothingChanges() {
        assertThatThrownBy(() -> service.save("anya", new FestiveDto(true, true, true, true)))
                .isInstanceOf(ResourceNotFoundException.class);
        verify(looks, never()).save(any());
        verify(events, never()).publishEvent(any(Object.class));
    }
}
