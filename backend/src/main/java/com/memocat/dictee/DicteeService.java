package com.memocat.dictee;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

/**
 * The WuOS keyboard's dictation: the sound of a logged-in account, turned into text on this server
 * (deploy/dictee, OpenAI's Whisper « small »), never by an outside service. Checked here: what it is
 * (Ogg/Opus or MP4/AAC, {@value #MAX_BYTES} bytes at most; the minute is checked by the service), the
 * pace ({@value #PER_MINUTE} a minute per account), and one at a time: the server has two shared
 * processors and MemoCat must not suffer, so a few wait their turn and more are told « occupé ».
 * Neither the sound nor the text is written down, only its size and the time it took.
 */
@Service
public class DicteeService {

    private static final Logger log = LoggerFactory.getLogger(DicteeService.class);

    static final int MAX_BYTES = 2 * 1024 * 1024;
    static final int PER_MINUTE = 30;
    /** Waiting for their turn behind the one being transcribed, at most. */
    static final int MAX_WAITING = 3;
    static final Duration WAIT = Duration.ofSeconds(30);
    static final Set<String> TYPES = Set.of("audio/ogg", "audio/mp4");
    private static final Pattern LANGUE = Pattern.compile("[a-z]{2}");

    /** A refusal, with its HTTP status and what the keyboard shows. */
    public static class Refused extends RuntimeException {
        private final HttpStatus status;

        Refused(HttpStatus status, String message) {
            super(message);
            this.status = status;
        }

        public HttpStatus status() {
            return status;
        }
    }

    private final Transcriber transcriber;
    private final Clock clock;
    private final Semaphore turn = new Semaphore(1, true);
    private final AtomicInteger inLine = new AtomicInteger();
    private final Map<String, Deque<Instant>> recent = new HashMap<>();

    @Autowired
    public DicteeService(Transcriber transcriber) {
        this(transcriber, Clock.systemUTC());
    }

    DicteeService(Transcriber transcriber, Clock clock) {
        this.transcriber = transcriber;
        this.clock = clock;
    }

    /** The text of the sound read from {@code sound}; a {@link Refused} says why not. */
    public String dictate(String username, String contentType, String langue, InputStream sound) throws IOException {
        String type = contentType == null ? "" : contentType.split(";", 2)[0].strip().toLowerCase(Locale.ROOT);
        if (!TYPES.contains(type)) {
            throw new Refused(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Format refusé : audio/ogg ou audio/mp4.");
        }
        String lang = langue == null ? "fr" : langue.strip().toLowerCase(Locale.ROOT);
        if (!LANGUE.matcher(lang).matches()) {
            throw new Refused(HttpStatus.BAD_REQUEST, "Langue inconnue.");
        }
        byte[] bytes = sound.readNBytes(MAX_BYTES + 1);
        if (bytes.length > MAX_BYTES) {
            throw new Refused(HttpStatus.PAYLOAD_TOO_LARGE, "Trop long : une minute au plus.");
        }
        if (bytes.length == 0) {
            throw new Refused(HttpStatus.BAD_REQUEST, "Aucun son.");
        }
        if (!transcriber.enabled()) {
            throw new Refused(HttpStatus.SERVICE_UNAVAILABLE, "Dictée indisponible sur ce serveur.");
        }
        tooSoon(username);
        if (inLine.incrementAndGet() > 1 + MAX_WAITING) {
            inLine.decrementAndGet();
            throw busy();
        }
        try {
            if (!turn.tryAcquire(WAIT.toMillis(), TimeUnit.MILLISECONDS)) {
                throw busy();
            }
            try {
                long started = System.nanoTime();
                Transcriber.Transcribed done = transcriber.transcribe(bytes, type, lang);
                long ms = (System.nanoTime() - started) / 1_000_000;
                return switch (done.status()) {
                    case 200 -> {
                        log.info("Dictée : {} Ko en {} ms", bytes.length / 1024, ms);
                        yield done.texte();
                    }
                    case 400 -> throw new Refused(HttpStatus.BAD_REQUEST, "Langue inconnue.");
                    case 413 -> throw new Refused(HttpStatus.PAYLOAD_TOO_LARGE, "Trop long : une minute au plus.");
                    case 415 -> throw new Refused(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Son illisible.");
                    default -> {
                        log.warn("Dictée : le service a répondu {}", done.status());
                        throw busy();
                    }
                };
            } finally {
                turn.release();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw busy();
        } catch (IOException e) {
            log.warn("Dictée : service injoignable ({})", e.getClass().getSimpleName());
            throw busy();
        } finally {
            inLine.decrementAndGet();
        }
    }

    /** How many are in line now (the one being transcribed and the ones waiting). */
    int inLine() {
        return inLine.get();
    }

    /** {@value #PER_MINUTE} a minute per account, on a sliding minute. */
    private void tooSoon(String username) {
        Instant now = clock.instant();
        synchronized (recent) {
            Deque<Instant> times = recent.computeIfAbsent(username, k -> new ArrayDeque<>());
            while (!times.isEmpty() && times.peekFirst().isBefore(now.minus(Duration.ofMinutes(1)))) {
                times.pollFirst();
            }
            if (times.size() >= PER_MINUTE) {
                throw new Refused(HttpStatus.TOO_MANY_REQUESTS, "Trop de dictées : attends un peu.");
            }
            times.addLast(now);
        }
    }

    private static Refused busy() {
        return new Refused(HttpStatus.SERVICE_UNAVAILABLE, "Serveur occupé, réessaie.");
    }
}
