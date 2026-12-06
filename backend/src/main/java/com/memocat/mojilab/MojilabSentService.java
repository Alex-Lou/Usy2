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
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.web.TooSoonException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * (⚗) A Mojilab sticker sent into the conversation: its recipe is checked (MojilabRecipes), kept frozen,
 * and named by a short code (MojilabCode) that the message, or a reaction, carries. It can be read by the
 * one who sent it, and by anyone once its code is in the conversation (a message, a reaction): the two of
 * it. Anything else is « not found ». Logged: who, which one, its size; never what it shows.
 */
@Service
public class MojilabSentService {

    /** Stickers sent per account and per minute. */
    static final int SENDS_PER_MINUTE = 30;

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
        MojilabRecipes.Checked checked = recipes.check(recipe);
        if (!"sticker".equals(checked.kind())) {
            throw new ContentValidationException(MojilabError.RECIPE_INVALID); // a kaomoji is sent as its text
        }
        MojilabSent s = sent.save(new MojilabSent(me, checked.json(), MojilabRecipes.VERSION, clock.instant()));
        String code = MojilabCode.of(s.getId());
        log.info("mojilab.sticker.sent account={} code={} bytes={}", me.getId(), code, checked.json().length());
        return new SentDto(code);
    }

    /** A sent sticker's recipe, for the one who sent it or once it is in the conversation. */
    @Transactional(readOnly = true)
    public SentRecipeDto read(String username, String code) {
        User me = user(username);
        long id = MojilabCode.idOf(code);
        MojilabSent s = id < 0 ? null : sent.findById(id).orElse(null);
        boolean mine = s != null && s.getSender().getId().equals(me.getId());
        if (s == null || !(mine || messages.existsByContent(code) || reactions.existsByEmoji(code))) {
            throw new ResourceNotFoundException(MojilabError.NOT_FOUND);
        }
        return new SentRecipeDto(code, json.readTree(s.getRecipe()));
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
