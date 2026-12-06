package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.memocat.domain.MojilabCreation;
import com.memocat.domain.MojilabMarket;
import com.memocat.domain.User;
import com.memocat.mojilab.MojilabService.CreationDto;
import com.memocat.repository.MojilabCreationRepository;
import com.memocat.repository.MojilabMarketRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import com.memocat.web.TooSoonException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * (⇄) Mojilab's common market. Each one deposits there what they want (a frozen copy: changing or
 * removing the creation afterwards changes nothing there); the other takes it, which copies it into
 * their own creations, once (the copy is named from the deposit: taking it again is the same one). A
 * deposit stays after it was taken; only its owner withdraws it, and what was taken stays taken.
 * Another's deposit cannot be withdrawn: « not found ». Logged: who, which one, its kind and size;
 * never what it shows.
 */
@Service
public class MojilabMarketService {

    /** Deposits shown per account at once. */
    static final int MAX = 200;
    static final int PAGE = 30;
    static final int MAX_PAGE = 60;
    static final int WRITES_PER_MINUTE = 60;

    private static final Logger log = LoggerFactory.getLogger(MojilabMarketService.class);

    /**
     * One deposit as the phone shows it: {@code by} the owner's name; {@code clientId}: my creation it
     * came from (mine only); {@code taken}: it is among my creations.
     */
    public record ItemDto(long id, String kind, JsonNode recipe, String by, boolean mine, UUID clientId, boolean taken, Instant depositedAt) {
    }

    /** A page, newest first; {@code cursor}: given back as {@code before} for the next one (null: the end). */
    public record PageDto(List<ItemDto> items, String cursor) {
    }

    private final MojilabMarketRepository market;
    private final MojilabCreationRepository creations;
    private final MojilabService mojilab;
    private final UserRepository users;
    private final ObjectMapper json;
    private final MojilabRecipes recipes;
    private final Clock clock;
    private final Map<Long, long[]> writes = new ConcurrentHashMap<>();

    @Autowired
    public MojilabMarketService(MojilabMarketRepository market, MojilabCreationRepository creations, MojilabService mojilab,
                                UserRepository users, ObjectMapper json) {
        this(market, creations, mojilab, users, json, Clock.systemUTC());
    }

    MojilabMarketService(MojilabMarketRepository market, MojilabCreationRepository creations, MojilabService mojilab,
                         UserRepository users, ObjectMapper json, Clock clock) {
        this.market = market;
        this.creations = creations;
        this.mojilab = mojilab;
        this.users = users;
        this.json = json;
        this.recipes = new MojilabRecipes(json);
        this.clock = clock;
    }

    /** The name of my copy of a deposit: always the same, so it is taken once. */
    static UUID takenId(long marketId) {
        return UUID.nameUUIDFromBytes(("mojilab-market:" + marketId).getBytes(StandardCharsets.UTF_8));
    }

    /** What is at the market, newest first, a page at a time. */
    @Transactional(readOnly = true)
    public PageDto list(String username, String before, Integer limit) {
        User me = user(username);
        int size = Math.max(1, Math.min(MAX_PAGE, limit == null ? PAGE : limit));
        PageRequest page = PageRequest.of(0, size + 1);
        Cursor after = Cursor.parse(before);
        List<MojilabMarket> found = after == null ? market.findShown(page) : market.findShownBefore(after.at(), after.id(), page);
        boolean more = found.size() > size;
        List<MojilabMarket> shown = more ? found.subList(0, size) : found;
        Set<UUID> mineTaken = shown.isEmpty() ? Set.of()
                : creations.findByOwnerIdAndClientIdInAndDeletedAtIsNull(me.getId(), shown.stream().map(m -> takenId(m.getId())).toList())
                        .stream().map(MojilabCreation::getClientId).collect(Collectors.toSet());
        List<ItemDto> items = shown.stream().map(m -> {
            boolean mine = m.getOwner().getId().equals(me.getId());
            return new ItemDto(m.getId(), m.getKind(), json.readTree(m.getRecipe()), m.getOwner().getDisplayName(), mine,
                    mine ? m.getClientId() : null, mineTaken.contains(takenId(m.getId())), m.getDepositedAt());
        }).toList();
        return new PageDto(items, more ? Cursor.of(shown.get(shown.size() - 1)) : null);
    }

    /** One of my creations deposited (again: the same deposit, this recipe, back on top). */
    @Transactional
    public ItemDto deposit(String username, UUID clientId, JsonNode recipe) {
        User me = user(username);
        countWrite(me);
        MojilabRecipes.Checked checked = recipes.check(recipe);
        Instant now = clock.instant();
        MojilabMarket m = market.findByOwnerIdAndClientId(me.getId(), clientId).orElse(null);
        if ((m == null || m.getWithdrawnAt() != null) && market.countByOwnerIdAndWithdrawnAtIsNull(me.getId()) >= MAX) {
            throw new ConflictException(MojilabError.MARKET_FULL, MAX);
        }
        if (m == null) {
            try {
                m = market.saveAndFlush(new MojilabMarket(me, clientId, checked.kind(), checked.json(), MojilabRecipes.VERSION, now));
            } catch (DataIntegrityViolationException e) {
                throw new ConflictException(MojilabError.SAVED_TWICE); // deposited at the same moment from two places
            }
        } else {
            m.deposit(checked.kind(), checked.json(), MojilabRecipes.VERSION, now);
        }
        log.info("mojilab.market.deposited account={} deposit={} kind={} bytes={}", me.getId(), m.getId(), checked.kind(), checked.json().length());
        return new ItemDto(m.getId(), m.getKind(), json.readTree(m.getRecipe()), me.getDisplayName(), true, clientId, false, m.getDepositedAt());
    }

    /** My deposit withdrawn (again: nothing more). Another's: « not found ». */
    @Transactional
    public void withdraw(String username, long id) {
        User me = user(username);
        countWrite(me);
        MojilabMarket m = market.findById(id).filter(x -> x.getOwner().getId().equals(me.getId()))
                .orElseThrow(() -> new ResourceNotFoundException(MojilabError.NOT_FOUND));
        if (m.getWithdrawnAt() == null) {
            m.withdraw(clock.instant());
            log.info("mojilab.market.withdrawn account={} deposit={}", me.getId(), id);
        }
    }

    /** The other's deposit, copied into my creations (once: the same copy each time). */
    @Transactional
    public CreationDto take(String username, long id) {
        User me = user(username);
        MojilabMarket m = market.findById(id).filter(x -> x.getWithdrawnAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException(MojilabError.NOT_FOUND));
        if (m.getOwner().getId().equals(me.getId())) {
            throw new ConflictException(MojilabError.MARKET_MINE);
        }
        CreationDto copy = mojilab.put(username, takenId(id), json.readTree(m.getRecipe())); // counted, checked, limited there
        log.info("mojilab.market.taken account={} deposit={}", me.getId(), id);
        return copy;
    }

    private void countWrite(User me) {
        long minute = clock.millis() / 60_000;
        long[] now = writes.compute(me.getId(), (k, w) -> w == null || w[0] != minute ? new long[] {minute, 1} : new long[] {minute, w[1] + 1});
        if (now[1] > WRITES_PER_MINUTE) {
            log.warn("mojilab.market.refused account={} reason=too_fast", me.getId());
            throw new TooSoonException(MojilabError.TOO_FAST);
        }
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }

    /** Where a page ends: its last one's deposit time and id (« 2026-12-06T13:00:00Z~42 »). */
    record Cursor(Instant at, long id) {
        static String of(MojilabMarket m) {
            return m.getDepositedAt() + "~" + m.getId();
        }

        static Cursor parse(String s) {
            if (s == null || s.isBlank()) {
                return null;
            }
            int sep = s.lastIndexOf('~');
            try {
                return new Cursor(Instant.parse(s.substring(0, sep)), Long.parseLong(s.substring(sep + 1)));
            } catch (RuntimeException e) {
                throw new ContentValidationException(MojilabError.CURSOR_INVALID);
            }
        }
    }
}
