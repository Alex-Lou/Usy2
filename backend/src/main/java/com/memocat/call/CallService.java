package com.memocat.call;

import com.memocat.call.dto.CallSignal;
import com.memocat.chat.CalmService;
import com.memocat.chat.MessageService;
import com.memocat.chat.dto.MessageDto;
import com.memocat.domain.Message;
import com.memocat.domain.User;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ConflictException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Voice and video calls between the two of us (MemoChat). The sound and the image go from
 * phone to phone (WebRTC); the server only keeps the call's story, as a message of the
 * conversation (kind "call"), and passes on what the phones tell each other to connect:
 * <ul>
 *   <li>a call rings ({@link #start}): the other phone gets a notification; the caller already
 *   says how to connect (its offer, its network paths), kept here for the one called
 *   ({@link #early}), so picking up connects at once;</li>
 *   <li>the other one picks up ({@link #answer}) or declines ({@link #decline});</li>
 *   <li>either one hangs up ({@link #end}); without an answer it ends as missed;</li>
 *   <li>a call nobody picks up, or whose phones are both gone, is closed by {@link #sweep}.</li>
 * </ul>
 * Each change goes out live (CallBroadcaster), so both screens follow the call.
 */
@Service
public class CallService {

    /** How long a call rings before it is missed. */
    static final Duration RING = Duration.ofSeconds(45);
    /**
     * An ongoing call whose phones stopped saying « still here » (both gone: closed, no network)
     * ends at their last sign. Generous: a phone in the background may only speak once a minute.
     */
    static final Duration SILENT = Duration.ofMinutes(2);
    private static final List<String> ACTIVE = List.of(Message.RINGING, Message.ONGOING);
    /** What the caller says while it rings, kept for the one called: at most this many (an offer, network paths). */
    static final int EARLY_AT_MOST = 100;

    private final MessageRepository messages;
    private final UserRepository users;
    private final MessageService messageService;
    private final ApplicationEventPublisher events;
    private final CalmService calm;
    private final Clock clock;
    /** Last sign of life of each ongoing call (in memory: after a restart, the sweep starts counting again). */
    private final Map<Long, Instant> lastAlive = new ConcurrentHashMap<>();
    private final Map<Long, List<CallSignal>> early = new ConcurrentHashMap<>();

    @Autowired
    public CallService(MessageRepository messages, UserRepository users, MessageService messageService,
                       ApplicationEventPublisher events, CalmService calm) {
        this(messages, users, messageService, events, calm, Clock.systemUTC());
    }

    CallService(MessageRepository messages, UserRepository users, MessageService messageService,
                ApplicationEventPublisher events, CalmService calm, Clock clock) {
        this.messages = messages;
        this.users = users;
        this.messageService = messageService;
        this.events = events;
        this.calm = calm;
        this.clock = clock;
    }

    /** {@code username} calls the other one; one call at a time. */
    @Transactional
    public MessageDto start(String username, boolean video) {
        calm.requireOpen(); // 🕊️ « Calmer le jeu »: nobody calls meanwhile
        User caller = user(username);
        if (!messages.findByCallStateIn(ACTIVE).isEmpty()) {
            throw new ConflictException(CallError.BUSY);
        }
        Message call = messages.save(Message.call(caller, video));
        events.publishEvent(new CallRinging(caller.getId(), caller.getDisplayName(), call.getId(), video));
        return changed(call, true);
    }

    /** The one called picks up. */
    @Transactional
    public MessageDto answer(String username, Long callId) {
        Message call = callOf(callId);
        requireCallee(user(username), call);
        if (!Message.RINGING.equals(call.getCallState())) {
            throw new ConflictException(CallError.NOT_RINGING);
        }
        Instant now = clock.instant();
        call.pickUp(now);
        lastAlive.put(callId, now);
        return changed(call, false);
    }

    /** The one called says no. */
    @Transactional
    public MessageDto decline(String username, Long callId) {
        Message call = callOf(callId);
        requireCallee(user(username), call);
        if (Message.RINGING.equals(call.getCallState())) {
            close(call, Message.DECLINED, clock.instant());
        }
        return changed(call, false);
    }

    /** Either one hangs up: before an answer, the call is missed. Again changes nothing. */
    @Transactional
    public MessageDto end(String username, Long callId) {
        user(username);
        Message call = callOf(callId);
        if (call.isActiveCall()) {
            close(call, Message.RINGING.equals(call.getCallState()) ? Message.MISSED : Message.ENDED, clock.instant());
        }
        return changed(call, false);
    }

    /** A phone in an ongoing call is still there. */
    @Transactional(readOnly = true)
    public void alive(String username, Long callId) {
        user(username);
        if (Message.ONGOING.equals(callOf(callId).getCallState())) {
            lastAlive.put(callId, clock.instant());
        }
    }

    /**
     * What a phone tells the other one, checked: a call still going on, its sender stamped.
     * @return the signal to pass on
     */
    @Transactional(readOnly = true)
    public CallSignal relay(String username, CallSignal signal) {
        User sender = user(username);
        Message call = callOf(signal.callId());
        if (!call.isActiveCall()) {
            throw new ConflictException(CallError.ENDED);
        }
        CallSignal stamped = signal.withSender(sender.getId());
        boolean fromCaller = call.getSender().getId().equals(sender.getId());
        if (fromCaller && Message.RINGING.equals(call.getCallState()) && ("offer".equals(signal.type()) || "ice".equals(signal.type()))) {
            early.compute(call.getId(), (id, kept) -> {
                List<CallSignal> list = kept == null ? new ArrayList<>() : kept;
                synchronized (list) { // read by early() meanwhile
                    if (list.size() < EARLY_AT_MOST) {
                        list.add(stamped);
                    }
                }
                return list;
            });
        }
        return stamped;
    }

    /**
     * What the caller said while it rang (its offer, its network paths), for the one called, who
     * picks up with the app just opened (it was not there to hear them). Empty once the call is over.
     */
    @Transactional(readOnly = true)
    public List<CallSignal> early(String username, Long callId) {
        Message call = callOf(callId);
        requireCallee(user(username), call);
        if (!call.isActiveCall()) {
            return List.of();
        }
        List<CallSignal> kept = early.get(callId);
        if (kept == null) {
            return List.of();
        }
        synchronized (kept) {
            return List.copyOf(kept);
        }
    }

    /** Closes the calls nobody picked up in time, and those whose phones are both gone. */
    @Scheduled(initialDelay = 10_000, fixedDelay = 5_000)
    @Transactional
    public void sweep() {
        Instant now = clock.instant();
        for (Message call : messages.findByCallStateIn(ACTIVE)) {
            if (Message.RINGING.equals(call.getCallState())) {
                if (call.getCreatedAt().plus(RING).isBefore(now)) {
                    close(call, Message.MISSED, now);
                    changed(call, false);
                }
                continue;
            }
            Instant last = lastAlive.computeIfAbsent(call.getId(), id -> now); // a restart: count from now
            if (last.plus(SILENT).isBefore(now)) {
                close(call, Message.ENDED, last);
                changed(call, false);
            }
        }
    }

    private void close(Message call, String state, Instant at) {
        call.closeCall(state, at);
        lastAlive.remove(call.getId());
        early.remove(call.getId());
        if (Message.MISSED.equals(state)) {
            User caller = call.getSender();
            events.publishEvent(new CallMissed(caller.getId(), caller.getDisplayName(), call.getId(), Boolean.TRUE.equals(call.getCallVideo())));
        }
    }

    /** The new state, sent to both screens once committed. */
    private MessageDto changed(Message call, boolean created) {
        messages.flush();
        MessageDto dto = messageService.view(call.getId());
        events.publishEvent(new CallChanged(dto, created));
        return dto;
    }

    private static void requireCallee(User me, Message call) {
        if (call.getSender().getId().equals(me.getId())) {
            throw new ForbiddenException(CallError.ANSWER_NOT_YOURS);
        }
    }

    private Message callOf(Long callId) {
        Message call = messages.findById(callId).orElseThrow(() -> new ResourceNotFoundException(CallError.NOT_FOUND));
        if (!Message.CALL.equals(call.getKind())) {
            throw new ResourceNotFoundException(CallError.NOT_FOUND);
        }
        return call;
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
