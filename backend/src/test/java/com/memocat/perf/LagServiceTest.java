package com.memocat.perf;

import com.memocat.domain.Lag;
import com.memocat.domain.User;
import com.memocat.repository.LagRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class LagServiceTest {

    private final Instant now = Instant.parse("2026-12-07T17:00:00Z");
    private final LagRepository lags = mock(LagRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final LagService service = new LagService(lags, users, Clock.fixed(now, ZoneOffset.UTC));
    private final User anya = new User("anya", "hash", "Anya");

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(anya, "id", 2L);
        when(users.findByUsername("anya")).thenReturn(Optional.of(anya));
        when(users.findAll()).thenReturn(List.of(anya));
    }

    @SuppressWarnings("unchecked")
    private List<Lag> saved() {
        ArgumentCaptor<List<Lag>> captor = ArgumentCaptor.forClass(List.class);
        verify(lags).saveAll(captor.capture());
        return captor.getValue();
    }

    @Test
    void aFreezeIsKeptWithItsScreenAndTheBatteryMode() {
        service.report("anya", new LagService.Report("memochat", true,
                List.of(new LagService.Item(now.minusSeconds(60), "/messages/:id", 420))));

        Lag lag = saved().get(0);
        assertThat(lag.getScreen()).isEqualTo("/messages/:id");
        assertThat(lag.getMs()).isEqualTo(420);
        assertThat(lag.isLite()).isTrue();
        assertThat(lag.getAt()).isEqualTo(now.minusSeconds(60));
    }

    @Test
    void aTimeInTheFutureOrTooOldBecomesNow() {
        service.report("anya", new LagService.Report("memocat", false, List.of(
                new LagService.Item(now.plusSeconds(600), "/", 300),
                new LagService.Item(now.minus(Duration.ofDays(2)), "/", 300))));

        assertThat(saved()).extracting(Lag::getAt).containsOnly(now);
    }

    @Test
    void pastTheDaysShareTheRestIsDropped() {
        when(lags.countByUserIdAndAtAfter(eq(2L), any())).thenReturn((long) LagService.PER_DAY - 1);

        service.report("anya", new LagService.Report("memochat", false, List.of(
                new LagService.Item(null, "/", 300), new LagService.Item(null, "/", 300))));

        assertThat(saved()).hasSize(1);
    }

    @Test
    void anythingElseThanAPathOrARealFreezeIsRefused() {
        for (LagService.Report bad : new LagService.Report[] {
                null,
                new LagService.Report("autre", false, List.of()),
                new LagService.Report("memochat", false, List.of(new LagService.Item(null, "/Messages/Anya", 300))),
                new LagService.Report("memochat", false, List.of(new LagService.Item(null, "<script>", 300))),
                new LagService.Report("memochat", false, List.of(new LagService.Item(null, "/", 50))),
                new LagService.Report("memochat", false, List.of(new LagService.Item(null, "/", 90_000)))}) {
            assertThatThrownBy(() -> service.report("anya", bad)).isInstanceOf(ContentValidationException.class);
        }
    }

    @Test
    void theSummaryGroupsByScreen() {
        when(lags.findTop2000ByAtAfterOrderByAtDesc(any())).thenReturn(List.of(
                new Lag(2L, now, "memochat", "/messages/:id", 400, true),
                new Lag(2L, now, "memochat", "/messages/:id", 800, true),
                new Lag(2L, now, "memocat", "/", 250, true)));

        LagService.Summary summary = service.summary(null);

        assertThat(summary.days()).isEqualTo(7);
        assertThat(summary.screens().get(0)).isEqualTo(new LagService.Screen("Anya", "memochat", "/messages/:id", 2, 800, 600));
        assertThat(summary.latest()).hasSize(3);
    }
}
