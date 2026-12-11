package com.memocat.chat;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Single-use links to download files picked in the media gallery as a ZIP (or a single
 * file, opened or saved in the Android apps): the browser follows a plain link (no
 * Authorization header), so the logged-in user first gets a random token for these files,
 * valid a few minutes. Not used up on the first download: the phone's browser opens the link,
 * then its download manager asks for it again (Xiaomi: « Échec », « download.jpg »).
 * Kept in memory: a restart just voids them.
 */
@Component
public class MediaDownloadTokens {

    static final Duration VALID_FOR = Duration.ofMinutes(5);

    private record Entry(List<Long> assetIds, Instant expiresAt) {
    }

    private final Map<String, Entry> tokens = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final Clock clock;

    public MediaDownloadTokens() {
        this(Clock.systemUTC());
    }

    MediaDownloadTokens(Clock clock) {
        this.clock = clock;
    }

    public String issue(List<Long> assetIds) {
        Instant now = clock.instant();
        tokens.values().removeIf(e -> now.isAfter(e.expiresAt())); // forget the stale ones
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.put(token, new Entry(List.copyOf(assetIds), now.plus(VALID_FOR)));
        return token;
    }

    /** The files the token was issued for, while it is valid (it can be used again until then). */
    public Optional<List<Long>> redeem(String token) {
        Entry e = token == null ? null : tokens.get(token);
        return e == null || clock.instant().isAfter(e.expiresAt()) ? Optional.empty() : Optional.of(e.assetIds());
    }
}
