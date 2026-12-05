package com.memocat.chat;

import com.memocat.chat.CalmService.CalmAccepted;
import com.memocat.chat.CalmService.CalmView;
import com.memocat.chat.CalmService.Phase;
import com.memocat.domain.Calm;
import com.memocat.domain.User;
import com.memocat.repository.CalmRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** 🕊️ « Calmer le jeu »: his to start and reopen, hers to answer, nothing for her otherwise. */
@ExtendWith(MockitoExtension.class)
class CalmServiceTest {

    @Mock private CalmRepository repo;
    @Mock private UserRepository users;
    @Mock private SimpMessagingTemplate messaging;
    @Mock private ApplicationEventPublisher events;

    private final User lou = user(1, "lou", "Ilya"); // account n°1, the guardian
    private final User sam = user(2, "sam", "Anya");
    private final List<Calm> rows = new ArrayList<>(); // the table, in memory
    private Instant now = Instant.parse("2026-12-05T18:00:00Z");
    private CalmService calm;

    private static User user(long id, String username, String name) {
        User u = new User(username, "hash", name);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    @BeforeEach
    void setUp() {
        Clock clock = new Clock() {
            @Override public ZoneId getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(ZoneId zone) { return this; }
            @Override public Instant instant() { return now; }
        };
        calm = new CalmService(repo, new GuardianOnly(users), users, messaging, events, clock);
        lenient().when(users.findFirstByOrderByIdAsc()).thenReturn(Optional.of(lou));
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(users.findByUsername("sam")).thenReturn(Optional.of(sam));
        lenient().when(users.findAll()).thenReturn(List.of(lou, sam));
        lenient().when(repo.findAll()).thenAnswer(i -> List.copyOf(rows));
        lenient().when(repo.count()).thenAnswer(i -> (long) rows.size());
        lenient().when(repo.findById(1L)).thenAnswer(i -> rows.stream().findFirst());
        lenient().when(repo.save(any())).thenAnswer(i -> {
            Calm c = i.getArgument(0);
            if (!rows.contains(c)) rows.add(c);
            return c;
        });
        lenient().doAnswer(i -> { rows.clear(); return null; }).when(repo).deleteById(1L);
        lenient().doAnswer(i -> rows.remove((Calm) i.getArgument(0))).when(repo).delete(any());
    }

    @Test
    void offByDefaultAndNothingForHer() {
        assertThat(calm.isOn()).isFalse();
        assertThat(calm.view("sam").phase()).isEqualTo(Phase.NONE);
        calm.requireOpen(); // nothing refused
    }

    @Test
    void onlyHeStartsOrReopens() {
        assertThatThrownBy(() -> calm.start("sam", true)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> calm.reopen("sam")).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> calm.start("lou", null)).isInstanceOf(ContentValidationException.class);
        assertThat(rows).isEmpty();
        verify(messaging, never()).convertAndSendToUser(anyString(), anyString(), any(Object.class));
    }

    @Test
    void withTheQuestionSheIsAskedAndTheConversationIsPausedBothWays() {
        CalmView view = calm.start("lou", true);

        assertThat(view.phase()).isEqualTo(Phase.ASKED);
        assertThat(calm.view("sam").phase()).isEqualTo(Phase.ASKED);
        assertThat(calm.isOn()).isTrue();
        assertThatThrownBy(calm::requireOpen).isInstanceOf(ForbiddenException.class);
        assertThat(view.mine()).isTrue();
        assertThat(calm.view("sam").mine()).isFalse();
        assertThat(calm.view("lou").mine()).isTrue();
        verify(messaging).convertAndSendToUser("sam", CalmService.QUEUE, new CalmView(Phase.ASKED, null, false, false)); // live, on her screen
        verify(messaging).convertAndSendToUser("lou", CalmService.QUEUE, new CalmView(Phase.ASKED, null, false, true));
    }

    @Test
    void withoutTheQuestionSheOnlySeesThatHeNeedsAMoment() {
        calm.start("lou", false);

        assertThat(calm.view("sam").phase()).isEqualTo(Phase.QUIET);
        assertThatThrownBy(() -> calm.answer("sam", true)).isInstanceOf(ConflictException.class); // nothing to answer
        assertThat(calm.isOn()).isTrue();
    }

    @Test
    void herYesReopensAndHeIsTold() {
        calm.start("lou", true);

        assertThat(calm.answer("sam", true).phase()).isEqualTo(Phase.NONE);

        assertThat(calm.isOn()).isFalse();
        verify(events).publishEvent(new CalmAccepted(1L, "Anya"));
        verify(messaging).convertAndSendToUser("lou", CalmService.QUEUE, new CalmView(Phase.NONE, null, true, true));
        verify(messaging).convertAndSendToUser("sam", CalmService.QUEUE, new CalmView(Phase.NONE, null, false, false));
    }

    @Test
    void herNoBringsTheQuestionBackFifteenMinutesLater() {
        calm.start("lou", true);

        CalmView waiting = calm.answer("sam", false);
        assertThat(waiting.phase()).isEqualTo(Phase.WAITING);
        assertThat(waiting.retryAt()).isEqualTo(now.plus(Duration.ofMinutes(15)));
        assertThatThrownBy(() -> calm.answer("sam", true)).isInstanceOf(ConflictException.class); // not before
        assertThat(calm.isOn()).isTrue();

        now = now.plus(Duration.ofMinutes(15));
        assertThat(calm.view("sam").phase()).isEqualTo(Phase.ASKED);
        assertThat(calm.answer("sam", true).phase()).isEqualTo(Phase.NONE);
        verify(events, never()).publishEvent(eq(new CalmAccepted(2L, "Ilya")));
    }

    @Test
    void heCannotAnswerHisOwnQuestionNorCanSheWithoutOne() {
        assertThatThrownBy(() -> calm.answer("sam", true)).isInstanceOf(ConflictException.class);
        calm.start("lou", true);
        assertThatThrownBy(() -> calm.answer("lou", true)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> calm.answer("sam", null)).isInstanceOf(ContentValidationException.class);
    }

    @Test
    void heReopensWheneverHeWants() {
        calm.start("lou", false);

        assertThat(calm.reopen("lou").phase()).isEqualTo(Phase.NONE);

        assertThat(calm.isOn()).isFalse();
        verify(messaging).convertAndSendToUser("sam", CalmService.QUEUE, new CalmView(Phase.NONE, null, false, false));
        verify(events, never()).publishEvent(any(CalmAccepted.class));
    }
}
