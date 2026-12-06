package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.memocat.domain.MojilabCreation;
import com.memocat.domain.User;
import com.memocat.repository.MojilabCreationRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ConflictException;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.web.TooSoonException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * (⚗) Mojilab: each person's own creations, private to their account (another's is « not found »,
 * never « not yours »: it is not even said to exist). The phone names each one, so sending it again
 * changes it (made offline, synced later, sent twice: still one). Removed ones stay as a mark, so the
 * account's other phones learn it. What is kept is the recipe as checked (MojilabRecipes).
 * Logged: who (the account's number), which one, its kind and size; never what it shows.
 */
@Service
public class MojilabService {

    /** Creations kept per account (removed ones aside). */
    static final int MAX = 500;
    /** Writes per account and per minute: room for a phone catching up, not for a loop. */
    static final int WRITES_PER_MINUTE = 60;

    private static final Logger log = LoggerFactory.getLogger(MojilabService.class);

    /** One creation as the phone gets it ({@code removed}: only its mark is left). */
    public record CreationDto(UUID id, String kind, JsonNode recipe, Instant updatedAt, boolean removed) {
    }

    /** What changed, and where to start next time ({@code cursor}: give it back as {@code since}). */
    public record ChangesDto(List<CreationDto> creations, Instant cursor) {
    }

    private final MojilabCreationRepository creations;
    private final UserRepository users;
    private final ObjectMapper json;
    private final MojilabRecipes recipes;
    private final Clock clock;
    /** Per account: the minute counted, and how many writes in it. */
    private final Map<Long, long[]> writes = new ConcurrentHashMap<>();

    @Autowired
    public MojilabService(MojilabCreationRepository creations, UserRepository users, ObjectMapper json) {
        this(creations, users, json, Clock.systemUTC());
    }

    MojilabService(MojilabCreationRepository creations, UserRepository users, ObjectMapper json, Clock clock) {
        this.creations = creations;
        this.users = users;
        this.json = json;
        this.recipes = new MojilabRecipes(json);
        this.clock = clock;
    }

    /** Mine: all of them, or what changed after {@code since} (removed ones too). */
    @Transactional(readOnly = true)
    public ChangesDto changes(String username, Instant since) {
        User me = user(username);
        List<MojilabCreation> found = since == null
                ? creations.findByOwnerIdOrderByUpdatedAtAscIdAsc(me.getId())
                : creations.findByOwnerIdAndUpdatedAtAfterOrderByUpdatedAtAscIdAsc(me.getId(), since);
        Instant cursor = found.isEmpty() ? since : found.get(found.size() - 1).getUpdatedAt();
        return new ChangesDto(found.stream().map(this::dto).toList(), cursor);
    }

    /** Made or changed (also brings back one removed): the same id again changes the same one. */
    @Transactional
    public CreationDto put(String username, UUID clientId, JsonNode recipe) {
        User me = user(username);
        countWrite(me);
        MojilabRecipes.Checked checked = recipes.check(recipe);
        Instant now = clock.instant();
        MojilabCreation c = creations.findByOwnerIdAndClientId(me.getId(), clientId).orElse(null);
        if (c == null || c.getDeletedAt() != null) {
            if (creations.countByOwnerIdAndDeletedAtIsNull(me.getId()) >= MAX) {
                throw new ConflictException(MojilabError.TOO_MANY, MAX);
            }
        }
        if (c == null) {
            c = creations.save(new MojilabCreation(me, clientId, checked.kind(), checked.json(), MojilabRecipes.VERSION, now));
        } else {
            c.change(checked.kind(), checked.json(), MojilabRecipes.VERSION, now);
        }
        log.info("mojilab.creation.saved account={} creation={} kind={} bytes={}", me.getId(), clientId, checked.kind(), checked.json().length());
        return dto(c);
    }

    /** Removed (a mark stays); removing it again changes nothing. */
    @Transactional
    public void remove(String username, UUID clientId) {
        User me = user(username);
        countWrite(me);
        MojilabCreation c = creations.findByOwnerIdAndClientId(me.getId(), clientId)
                .orElseThrow(() -> new ResourceNotFoundException(MojilabError.NOT_FOUND));
        if (c.getDeletedAt() == null) {
            c.remove(clock.instant());
            log.info("mojilab.creation.removed account={} creation={}", me.getId(), clientId);
        }
    }

    private void countWrite(User me) {
        long minute = clock.millis() / 60_000;
        long[] now = writes.compute(me.getId(), (id, w) -> w == null || w[0] != minute ? new long[] {minute, 1} : new long[] {minute, w[1] + 1});
        if (now[1] > WRITES_PER_MINUTE) {
            log.warn("mojilab.write.refused account={} reason=too_fast", me.getId());
            throw new TooSoonException(MojilabError.TOO_FAST);
        }
    }

    private CreationDto dto(MojilabCreation c) {
        JsonNode recipe = c.getDeletedAt() == null ? json.readTree(c.getRecipe()) : null;
        return new CreationDto(c.getClientId(), c.getKind(), recipe, c.getUpdatedAt(), c.getDeletedAt() != null);
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
