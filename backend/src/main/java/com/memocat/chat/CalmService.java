package com.memocat.chat;

import com.memocat.domain.Calm;
import com.memocat.domain.User;
import com.memocat.repository.CalmRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * 🕊️ « Calmer le jeu »: the guardian (account n°1) alone starts it, when he wants (off unless he
 * does), and reopens when he wants. Meanwhile MemoChat's conversation is paused both ways: nobody
 * writes, reacts, edits, sends « je pense à toi » or calls (refused here, not only on screen), and
 * he seems away (no « écrit… », nothing of hers counts as seen by him). The other one sees nothing
 * of it before he starts it, and nothing else than this: with {@code ask}, the question « … voudrais-tu
 * parler calmement ? » — « Oui, d'accord » reopens and he is told; « Non, je préfère attendre » brings
 * it back {@value #RETRY_MINUTES} minutes later — or, without, « … a besoin d'un moment de calme. ».
 * No notification for her: she sees it when she opens MemoChat. Every change reaches both screens
 * live (/user/queue/calm).
 */
@Service
public class CalmService {

    static final int RETRY_MINUTES = 15;
    static final Duration RETRY = Duration.ofMinutes(RETRY_MINUTES);
    static final String QUEUE = "/queue/calm";

    /** What a screen shows: none, the question, waiting for it to come back, or « a besoin d'un moment de calme ». */
    public enum Phase { NONE, ASKED, WAITING, QUIET }

    /**
     * {@code retryAt}: when the question comes back (WAITING); {@code accepted}: she just said yes (his
     * screen only); {@code mine}: his screen (he started it), else hers.
     */
    public record CalmView(Phase phase, Instant retryAt, boolean accepted, boolean mine) {

        static CalmView none(boolean mine) {
            return new CalmView(Phase.NONE, null, false, mine);
        }

        CalmView forHim() {
            return new CalmView(phase, retryAt, accepted, true);
        }
    }

    /** She said « Oui, d'accord »: he is told (push/PushNotifier). */
    public record CalmAccepted(Long guardianId, String name) {
    }

    private final CalmRepository calm;
    private final GuardianOnly guardian;
    private final UserRepository users;
    private final SimpMessagingTemplate messaging;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    @Autowired
    public CalmService(CalmRepository calm, GuardianOnly guardian, UserRepository users, SimpMessagingTemplate messaging,
                       ApplicationEventPublisher events) {
        this(calm, guardian, users, messaging, events, Clock.systemUTC());
    }

    CalmService(CalmRepository calm, GuardianOnly guardian, UserRepository users, SimpMessagingTemplate messaging,
                ApplicationEventPublisher events, Clock clock) {
        this.calm = calm;
        this.guardian = guardian;
        this.users = users;
        this.messaging = messaging;
        this.events = events;
        this.clock = clock;
    }

    /** The conversation is paused. */
    @Transactional(readOnly = true)
    public boolean isOn() {
        return calm.count() > 0;
    }

    /** Writing, reacting, calling: refused while the conversation is paused. */
    public void requireOpen() {
        if (isOn()) {
            throw new ForbiddenException(ChatError.CALM_NOT_NOW);
        }
    }

    /** What this account's screen shows now. */
    @Transactional(readOnly = true)
    public CalmView view(String username) {
        boolean mine = isGuardian(user(username));
        CalmView view = current().map(this::viewOf).orElse(CalmView.none(false));
        return mine ? view.forHim() : view;
    }

    /** He calms things down, asking her or not (again: the new choice, from now). */
    @Transactional
    public CalmView start(String username, Boolean ask) {
        User me = guardian.require(username);
        if (ask == null) {
            throw new ContentValidationException(CommonError.FIELD_REQUIRED, "ask");
        }
        Instant now = clock.instant();
        Calm row = calm.findById(me.getId()).orElse(null);
        if (row == null) {
            row = new Calm(me.getId(), ask, now);
        } else {
            row.restart(ask, now);
        }
        calm.save(row);
        CalmView view = viewOf(row);
        tellBoth(view.forHim(), view);
        return view.forHim();
    }

    /** He reopens the conversation, whenever he wants. */
    @Transactional
    public CalmView reopen(String username) {
        User me = guardian.require(username);
        calm.deleteById(me.getId());
        tellBoth(CalmView.none(true), CalmView.none(false));
        return CalmView.none(true);
    }

    /**
     * Her answer to the question (only while it is asked, and never his): yes reopens and he is told;
     * no brings it back in {@value #RETRY_MINUTES} minutes.
     */
    @Transactional
    public CalmView answer(String username, Boolean yes) {
        User me = user(username);
        User first = users.findFirstByOrderByIdAsc().orElseThrow(() -> new ResourceNotFoundException(CommonError.NOT_FOUND));
        if (first.getId().equals(me.getId())) {
            throw new ResourceNotFoundException(CommonError.NOT_FOUND); // his own question: not his to answer
        }
        if (yes == null) {
            throw new ContentValidationException(CommonError.FIELD_REQUIRED, "yes");
        }
        Calm row = current().orElseThrow(() -> new ConflictException(ChatError.CALM_NO_QUESTION));
        if (viewOf(row).phase() != Phase.ASKED) {
            throw new ConflictException(ChatError.CALM_NOT_ASKED);
        }
        if (yes) {
            calm.delete(row);
            tellBoth(new CalmView(Phase.NONE, null, true, true), CalmView.none(false));
            events.publishEvent(new CalmAccepted(row.getGuardianId(), me.getDisplayName()));
            return CalmView.none(false);
        }
        row.waitUntil(clock.instant().plus(RETRY));
        CalmView view = viewOf(row);
        tellBoth(view.forHim(), view);
        return view;
    }

    private Optional<Calm> current() {
        List<Calm> all = calm.findAll();
        return all.isEmpty() ? Optional.empty() : Optional.of(all.get(0));
    }

    private CalmView viewOf(Calm row) {
        if (!row.isAsk()) {
            return new CalmView(Phase.QUIET, null, false, false);
        }
        Instant retry = row.getRetryAt();
        return retry != null && clock.instant().isBefore(retry)
                ? new CalmView(Phase.WAITING, retry, false, false)
                : new CalmView(Phase.ASKED, null, false, false);
    }

    /** Both screens follow, once this is saved: his view to him, hers to her. */
    private void tellBoth(CalmView his, CalmView hers) {
        Runnable send = () -> users.findAll().forEach(u -> messaging.convertAndSendToUser(u.getUsername(), QUEUE,
                isGuardian(u) ? his : hers));
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send.run();
                }
            });
        } else {
            send.run();
        }
    }

    private boolean isGuardian(User u) {
        return users.findFirstByOrderByIdAsc().map(first -> first.getId().equals(u.getId())).orElse(false);
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
