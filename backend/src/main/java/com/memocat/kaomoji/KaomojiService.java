package com.memocat.kaomoji;

import com.memocat.domain.KaomojiOurs;
import com.memocat.domain.User;
import com.memocat.repository.KaomojiOursRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * (◕ᴗ◕) « ★ Les nôtres »: the kaomoji made in MemoChat's workshop, shared by both. Each is kept once,
 * with its colour and its way of living; both see all of them, each removes their own.
 */
@Service
public class KaomojiService {

    /** As many as the drawer shows comfortably. */
    static final int MAX = 200;
    /** In characters as stored, and in signs as seen. */
    static final int MAX_CHARS = 64;
    static final int MAX_SIGNS = 40;
    /** Its way of living: "" is « Cligne » of before, "auto" read from what it shows (frontend kaomojiAnatomy.ts). */
    public static final Set<String> LIVES = Set.of("", "auto", "blink", "wink", "bounce", "sway", "dance", "beat", "float", "tremble", "spin", "hop",
            "run", "wave", "cry", "sparkle", "sleep", "blush", "chew", "laugh", "hug", "kiss", "melt", "flex", "think", "peek");
    /** Its way out of the screen (frontend kaomojiExits.ts); none given: the one that goes with how it lives. */
    public static final Set<String> EXITS = Set.of("none", "draw", "traverse", "flip", "kiss", "hug", "hearts", "night", "disco", "rain", "shake",
            "confetti", "peek", "hello", "wand", "paws", "fall", "bow", "flex", "jolt", "munch", "fly", "think");
    /** No line breaks nor invisible controls: one line of signs. */
    private static final Pattern CONTROL = Pattern.compile("[\\p{Cc}\\p{Zl}\\p{Zp}]");

    public record OursDto(Long id, String kaomoji, int hue, String life, String exit, boolean rainbow, String by, boolean mine, Instant createdAt) {
    }

    private final KaomojiOursRepository ours;
    private final UserRepository users;
    private final Clock clock;

    @Autowired
    public KaomojiService(KaomojiOursRepository ours, UserRepository users) {
        this(ours, users, Clock.systemUTC());
    }

    KaomojiService(KaomojiOursRepository ours, UserRepository users, Clock clock) {
        this.ours = ours;
        this.users = users;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<OursDto> list(String username) {
        User me = user(username);
        return ours.findAllByOrderByCreatedAtDescIdDesc().stream().map(k -> dto(k, me)).toList();
    }

    /** As before the workshop v2: no way out of its own, one colour. */
    public OursDto add(String username, String kaomoji, Integer hue, String life) {
        return add(username, kaomoji, hue, life, null, false);
    }

    @Transactional
    public OursDto add(String username, String kaomoji, Integer hue, String life, String exit, Boolean rainbow) {
        User me = user(username);
        String text = kaomoji == null ? "" : kaomoji.strip();
        if (text.isEmpty()) {
            throw new ContentValidationException(KaomojiError.EMPTY);
        }
        if (text.length() > MAX_CHARS || text.codePointCount(0, text.length()) > MAX_SIGNS || CONTROL.matcher(text).find()) {
            throw new ContentValidationException(KaomojiError.TOO_LONG, MAX_SIGNS);
        }
        if (hue == null || hue < 0 || hue > 359) {
            throw new ContentValidationException(KaomojiError.HUE_INVALID);
        }
        String way = life == null ? "" : life;
        if (!LIVES.contains(way)) {
            throw new ContentValidationException(KaomojiError.LIFE_UNKNOWN);
        }
        if (exit != null && !EXITS.contains(exit)) {
            throw new ContentValidationException(KaomojiError.EXIT_UNKNOWN);
        }
        if (ours.existsByKaomoji(text)) {
            throw new ConflictException(KaomojiError.ALREADY);
        }
        if (ours.count() >= MAX) {
            throw new ConflictException(KaomojiError.TOO_MANY, MAX);
        }
        return dto(ours.save(new KaomojiOurs(text, hue, way, exit, Boolean.TRUE.equals(rainbow), me, clock.instant())), me);
    }

    /** Each removes their own. */
    @Transactional
    public void remove(String username, Long id) {
        User me = user(username);
        KaomojiOurs k = ours.findById(id).orElseThrow(() -> new ResourceNotFoundException(KaomojiError.NOT_FOUND));
        if (!k.getCreatedBy().getId().equals(me.getId())) {
            throw new ForbiddenException(KaomojiError.NOT_YOURS);
        }
        ours.delete(k);
    }

    private static OursDto dto(KaomojiOurs k, User me) {
        return new OursDto(k.getId(), k.getKaomoji(), k.getHue(), k.getLife(), k.getExitWay(), k.isRainbow(), k.getCreatedBy().getDisplayName(),
                k.getCreatedBy().getId().equals(me.getId()), k.getCreatedAt());
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
