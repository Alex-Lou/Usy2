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
 * 🕊️ « Calmer le jeu »: either of the two starts it, when they want (off unless one does), and
 * reopens it when they want; one pause at a time. Meanwhile MemoChat's conversation is paused both
 * ways: nobody writes, reacts, edits, sends « je pense à toi » or calls (refused here, not only on
 * screen), and the one who started it seems away (no « écrit… », nothing of the other's counts as
 * seen). The other one sees nothing of it before, and nothing else than this: with {@code ask}, the
 * question « … voudrais-tu parler calmement ? » — « Oui, d'accord » reopens and the one who started
 * it is told; « Non, je préfère attendre » brings it back {@value #RETRY_MINUTES} minutes later — or,
 * without, « … a besoin d'un moment de calme. ».
 * Started by Ilya (account n°1): no notification for Anya, she sees it when she opens MemoChat, and
 * he is notified of her yes. Started by Anya: Ilya sees it on screen and is notified too; her own
 * « he said yes » shows on her screen only. Every change reaches both screens live (/user/queue/calm).
 */
@Service
public class CalmService {

    static final int RETRY_MINUTES = 15;
    static final Duration RETRY = Duration.ofMinutes(RETRY_MINUTES);
    static final String QUEUE = "/queue/calm";

    /** What a screen shows: none, the question, waiting for it to come back, or « a besoin d'un moment de calme ». */
    public enum Phase { NONE, ASKED, WAITING, QUIET }

    /**
     * {@code retryAt}: when the question comes back (WAITING); {@code accepted}: the other one just said
     * yes (the starter's screen only); {@code mine}: the screen of the one who started it, else the other's.
     */
    public record CalmView(Phase phase, Instant retryAt, boolean accepted, boolean mine) {

        static CalmView none(boolean mine) {
            return new CalmView(Phase.NONE, null, false, mine);
        }

        CalmView forStarter() {
            return new CalmView(phase, retryAt, accepted, true);
        }
    }

    /** Anya said « Oui, d'accord » to Ilya's pause: he is told (push/PushNotifier). */
    public record CalmAccepted(Long guardianId, String name) {
    }

    /** Anya calmed things down: Ilya is told (push/PushNotifier), besides his screen. */
    public record CalmStarted(Long guardianId, String name, boolean ask) {
    }

    private final CalmRepository calm;
    private final UserRepository users;
    private final SimpMessagingTemplate messaging;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    @Autowired
    public CalmService(CalmRepository calm, UserRepository users, SimpMessagingTemplate messaging,
                       ApplicationEventPublisher events) {
        this(calm, users, messaging, events, Clock.systemUTC());
    }

    CalmService(CalmRepository calm, UserRepository users, SimpMessagingTemplate messaging,
                ApplicationEventPublisher events, Clock clock) {
        this.calm = calm;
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

    /** The pause is on and this one started it: they seem away meanwhile (nothing they read counts as seen). */
    @Transactional(readOnly = true)
    public boolean isStartedBy(Long userId) {
        return current().map(row -> row.getStartedBy().equals(userId)).orElse(false);
    }

    /** What this account's screen shows now. */
    @Transactional(readOnly = true)
    public CalmView view(String username) {
        User me = user(username);
        return current().map(row -> {
            CalmView view = viewOf(row);
            return row.getStartedBy().equals(me.getId()) ? view.forStarter() : view;
        }).orElse(CalmView.none(false));
    }

    /**
     * One of the two calms things down, asking the other or not (again: the new choice, from now);
     * refused while the other one's pause is on.
     */
    @Transactional
    public CalmView start(String username, Boolean ask) {
        User me = user(username);
        if (ask == null) {
            throw new ContentValidationException(CommonError.FIELD_REQUIRED, "ask");
        }
        Optional<Calm> on = current();
        if (on.isPresent() && !on.get().getStartedBy().equals(me.getId())) {
            throw new ConflictException(ChatError.CALM_ALREADY);
        }
        Instant now = clock.instant();
        Calm row = on.orElse(null);
        if (row == null) {
            row = new Calm(me.getId(), ask, now);
        } else {
            row.restart(ask, now);
        }
        calm.save(row);
        CalmView view = viewOf(row);
        tellBoth(me.getId(), view.forStarter(), view);
        if (!isGuardian(me)) {
            guardian().ifPresent(g -> events.publishEvent(new CalmStarted(g.getId(), me.getDisplayName(), ask)));
        }
        return view.forStarter();
    }

    /** The one who started it reopens the conversation, whenever they want (the other cannot). */
    @Transactional
    public CalmView reopen(String username) {
        User me = user(username);
        Optional<Calm> on = current();
        if (on.isEmpty()) {
            return CalmView.none(false);
        }
        if (!on.get().getStartedBy().equals(me.getId())) {
            throw new ResourceNotFoundException(CommonError.NOT_FOUND); // the other one's pause: not theirs to lift
        }
        calm.delete(on.get());
        tellBoth(me.getId(), CalmView.none(true), CalmView.none(false));
        return CalmView.none(true);
    }

    /**
     * The other one's answer to the question (only while it is asked, and never the starter's): yes
     * reopens and the one who started it is told; no brings it back in {@value #RETRY_MINUTES} minutes.
     */
    @Transactional
    public CalmView answer(String username, Boolean yes) {
        User me = user(username);
        if (yes == null) {
            throw new ContentValidationException(CommonError.FIELD_REQUIRED, "yes");
        }
        Calm row = current().orElseThrow(() -> new ConflictException(ChatError.CALM_NO_QUESTION));
        if (row.getStartedBy().equals(me.getId())) {
            throw new ResourceNotFoundException(CommonError.NOT_FOUND); // one's own question: not one's to answer
        }
        if (viewOf(row).phase() != Phase.ASKED) {
            throw new ConflictException(ChatError.CALM_NOT_ASKED);
        }
        if (yes) {
            calm.delete(row);
            tellBoth(row.getStartedBy(), new CalmView(Phase.NONE, null, true, true), CalmView.none(false));
            if (guardian().map(g -> g.getId().equals(row.getStartedBy())).orElse(false)) {
                events.publishEvent(new CalmAccepted(row.getStartedBy(), me.getDisplayName()));
            }
            return CalmView.none(false);
        }
        row.waitUntil(clock.instant().plus(RETRY));
        CalmView view = viewOf(row);
        tellBoth(row.getStartedBy(), view.forStarter(), view);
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

    /** Both screens follow, once this is saved: the starter's view to the starter, the other's to the other. */
    private void tellBoth(Long starterId, CalmView starters, CalmView others) {
        Runnable send = () -> users.findAll().forEach(u -> messaging.convertAndSendToUser(u.getUsername(), QUEUE,
                u.getId().equals(starterId) ? starters : others));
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

    private Optional<User> guardian() {
        return users.findFirstByOrderByIdAsc();
    }

    private boolean isGuardian(User u) {
        return guardian().map(first -> first.getId().equals(u.getId())).orElse(false);
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
