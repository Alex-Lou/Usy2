package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.memocat.domain.MojilabSent;
import com.memocat.domain.User;
import com.memocat.repository.MessageReactionRepository;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.MojilabSentRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.web.TooSoonException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * (⚗) A Mojilab sticker sent into the conversation: its recipe is checked (MojilabRecipes), kept frozen,
 * and named by a short code (MojilabCode) that the message, or a reaction, carries. Only the one who made
 * the copy may put its code in a message or a reaction ({@link #requireOwn}); it can then be read by the one
 * who made it, and by the other once its maker said it in a message still there, or reacted with it (there
 * is one conversation, both accounts take part in it). Anything else is « not found ». At most
 * {@link #MAX_PER_DAY} copies per account in a day; those never put in the conversation go after {@link #KEEP_WAITING}.
 * Logged: who, which one, its size; never what it shows.
 */
@Service
public class MojilabSentService {

    /** Stickers sent per account and per minute. */
    static final int SENDS_PER_MINUTE = 30;
    /** Frozen copies per account over the last 24 hours. */
    static final int MAX_PER_DAY = 200;
    /** How long a frozen copy never put in the conversation is kept. */
    static final Duration KEEP_WAITING = Duration.ofDays(7);

    private static final Logger log = LoggerFactory.getLogger(MojilabSentService.class);

    public record SentDto(String code) {
    }

    public record SentRecipeDto(String code, JsonNode recipe) {
    }

    private final MojilabSentRepository sent;
    private final MessageRepository messages;
    private final MessageReactionRepository reactions;
    private final UserRepository users;
    private final ObjectMapper json;
    private final MojilabRecipes recipes;
    private final Clock clock;
    private final Map<Long, long[]> sends = new ConcurrentHashMap<>();

    @Autowired
    public MojilabSentService(MojilabSentRepository sent, MessageRepository messages, MessageReactionRepository reactions,
                              UserRepository users, ObjectMapper json) {
        this(sent, messages, reactions, users, json, Clock.systemUTC());
    }

    MojilabSentService(MojilabSentRepository sent, MessageRepository messages, MessageReactionRepository reactions,
                       UserRepository users, ObjectMapper json, Clock clock) {
        this.sent = sent;
        this.messages = messages;
        this.reactions = reactions;
        this.users = users;
        this.json = json;
        this.recipes = new MojilabRecipes(json);
        this.clock = clock;
    }

    /** A sticker about to be sent: kept frozen, its code given back (the phone then sends the code as the message). */
    @Transactional
    public SentDto send(String username, JsonNode recipe) {
        User me = user(username);
        long minute = clock.millis() / 60_000;
        long[] now = sends.compute(me.getId(), (id, w) -> w == null || w[0] != minute ? new long[] {minute, 1} : new long[] {minute, w[1] + 1});
        if (now[1] > SENDS_PER_MINUTE) {
            log.warn("mojilab.send.refused account={} reason=too_fast", me.getId());
            throw new TooSoonException(MojilabError.TOO_FAST);
        }
        if (sent.countBySenderIdAndCreatedAtAfter(me.getId(), clock.instant().minus(Duration.ofDays(1))) >= MAX_PER_DAY) {
            log.warn("mojilab.send.refused account={} reason=too_many_today", me.getId());
            throw new ConflictException(MojilabError.TOO_MANY_TODAY, MAX_PER_DAY);
        }
        MojilabRecipes.Checked checked = recipes.check(recipe);
        if (!"sticker".equals(checked.kind())) {
            throw new ContentValidationException(MojilabError.RECIPE_INVALID); // a kaomoji is sent as its text
        }
        MojilabSent s = sent.save(new MojilabSent(me, checked.json(), MojilabRecipes.VERSION, clock.instant()));
        String code = MojilabCode.of(s.getId());
        log.info("mojilab.sticker.sent account={} code={} bytes={}", me.getId(), code, checked.json().length());
        return new SentDto(code);
    }

    /**
     * A sent sticker's recipe, for the one who made it, or once its maker put it in the conversation:
     * a message of theirs not deleted saying its code, or a reaction of theirs with it.
     */
    @Transactional(readOnly = true)
    public SentRecipeDto read(String username, String code) {
        User me = user(username);
        long id = MojilabCode.idOf(code);
        MojilabSent s = id < 0 ? null : sent.findById(id).orElse(null);
        if (s == null) {
            throw new ResourceNotFoundException(MojilabError.NOT_FOUND);
        }
        Long maker = s.getSender().getId();
        if (!maker.equals(me.getId()) && !said(maker, code)) {
            log.warn("mojilab.sticker.read.refused account={} code={}", me.getId(), code);
            throw new ResourceNotFoundException(MojilabError.NOT_FOUND);
        }
        return new SentRecipeDto(code, json.readTree(s.getRecipe()));
    }

    /**
     * A message or a reaction about to say {@code text}: when it is a sticker's code (as the phone reads it,
     * spaces around left out), it must be one {@code author} made, else « not found ».
     */
    @Transactional(readOnly = true)
    public void requireOwn(User author, String text) {
        String code = text == null ? null : text.strip();
        if (!MojilabCode.isCode(code)) {
            return;
        }
        long id = MojilabCode.idOf(code);
        MojilabSent s = id < 0 ? null : sent.findById(id).orElse(null);
        if (s == null || !s.getSender().getId().equals(author.getId())) {
            log.warn("mojilab.code.refused account={} code={}", author.getId(), code);
            throw new ResourceNotFoundException(MojilabError.NOT_FOUND);
        }
    }

    /** Whether its maker said it in a message still there, or reacted with it. */
    private boolean said(Long maker, String code) {
        return messages.existsBySenderIdAndContentAndDeletedAtIsNull(maker, code)
                || reactions.existsByUserIdAndEmoji(maker, code);
    }

    /**
     * Frozen copies never put in the conversation go after {@link #KEEP_WAITING}: once a day, those made
     * a day before that limit are looked at once (each copy is looked at on one day only).
     */
    @Scheduled(cron = "0 47 4 * * *")
    @Transactional
    public void purgeWaiting() {
        Instant to = clock.instant().minus(KEEP_WAITING);
        List<MojilabSent> unsent = sent.findByCreatedAtBetween(to.minus(Duration.ofDays(1)), to).stream()
                .filter(s -> !said(s.getSender().getId(), MojilabCode.of(s.getId())))
                .toList();
        sent.deleteAll(unsent);
        int gone = unsent.size();
        if (gone > 0) {
            log.info("mojilab.sent.purged count={}", gone);
        }
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
