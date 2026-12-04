package com.memocat.dictee;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DicteeServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-04T21:00:00Z");
    private static final byte[] SOUND = {1, 2, 3, 4};

    /** A transcriber that answers what it is told, and remembers what it got. */
    static class Fake implements Transcriber {
        boolean enabled = true;
        Transcribed answer = new Transcribed(200, "Bonjour, je serai là à huit heures.");
        IOException failure;
        String type;
        String langue;
        CountDownLatch hold;

        @Override
        public boolean enabled() {
            return enabled;
        }

        @Override
        public Transcribed transcribe(byte[] sound, String contentType, String langue) throws IOException, InterruptedException {
            this.type = contentType;
            this.langue = langue;
            if (hold != null) {
                hold.await(5, TimeUnit.SECONDS);
            }
            if (failure != null) {
                throw failure;
            }
            return answer;
        }
    }

    private final Fake fake = new Fake();
    private final AtomicReference<Instant> now = new AtomicReference<>(NOW);
    private final DicteeService service = new DicteeService(fake, new Clock() {
        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now.get();
        }
    });

    private static InputStream sound() {
        return new ByteArrayInputStream(SOUND);
    }

    private static HttpStatus statusOf(ThrowingCall call) {
        try {
            call.run();
        } catch (DicteeService.Refused e) {
            return e.status();
        } catch (IOException e) {
            throw new AssertionError(e);
        }
        return HttpStatus.OK;
    }

    interface ThrowingCall {
        void run() throws IOException;
    }

    @Test
    void theSoundBecomesTextOggOrMp4WithTheirCodecs() throws IOException {
        assertThat(service.dictate("ilya", "audio/ogg", "fr", sound())).isEqualTo("Bonjour, je serai là à huit heures.");
        assertThat(fake.type).isEqualTo("audio/ogg");
        assertThat(fake.langue).isEqualTo("fr");
        assertThat(service.dictate("ilya", "audio/mp4; codecs=mp4a.40.2", null, sound())).isNotEmpty();
        assertThat(fake.type).as("its codec left out").isEqualTo("audio/mp4");
        assertThat(fake.langue).as("French by default").isEqualTo("fr");
        assertThat(service.dictate("ilya", "Audio/OGG;codecs=opus", "FR", sound())).isNotEmpty();
    }

    @Test
    void nothingHeardIsAnEmptyText() throws IOException {
        fake.answer = new Transcriber.Transcribed(200, "");
        assertThat(service.dictate("anya", "audio/ogg", "fr", sound())).isEmpty();
    }

    @Test
    void otherFormatsTooHeavyEmptyOrOddLanguagesAreRefusedBeforeTheService() {
        assertThat(statusOf(() -> service.dictate("ilya", "audio/wav", "fr", sound()))).isEqualTo(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        assertThat(statusOf(() -> service.dictate("ilya", null, "fr", sound()))).isEqualTo(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "fr",
                new ByteArrayInputStream(new byte[DicteeService.MAX_BYTES + 1])))).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "fr", new ByteArrayInputStream(new byte[0]))))
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "fr1", sound()))).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(fake.type).as("never reached").isNull();
    }

    @Test
    void theServicesRefusalsAndSilenceKeepTheirMeaning() {
        fake.answer = new Transcriber.Transcribed(400, null);
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "xx", sound()))).isEqualTo(HttpStatus.BAD_REQUEST);
        fake.answer = new Transcriber.Transcribed(413, null);
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "fr", sound()))).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
        fake.answer = new Transcriber.Transcribed(415, null);
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "fr", sound()))).isEqualTo(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        fake.answer = new Transcriber.Transcribed(500, null);
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "fr", sound()))).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        fake.failure = new IOException("refused");
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "fr", sound()))).as("unreachable: busy").isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        fake.enabled = false;
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "fr", sound()))).as("not set up").isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
    }

    @Test
    void thirtyAMinutePerAccount() throws IOException {
        for (int i = 0; i < DicteeService.PER_MINUTE; i++) {
            service.dictate("ilya", "audio/ogg", "fr", sound());
        }
        assertThat(statusOf(() -> service.dictate("ilya", "audio/ogg", "fr", sound()))).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(service.dictate("anya", "audio/ogg", "fr", sound())).as("the other account has its own").isNotEmpty();
        now.set(NOW.plusSeconds(61));
        assertThat(service.dictate("ilya", "audio/ogg", "fr", sound())).as("a minute later").isNotEmpty();
    }

    @Test
    void oneAtATimeAFewWaitMoreAreToldBusy() throws Exception {
        fake.hold = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(DicteeService.MAX_WAITING + 1);
        try {
            Future<?>[] queued = new Future<?>[DicteeService.MAX_WAITING + 1];
            for (int i = 0; i < queued.length; i++) {
                String who = "user" + i;
                queued[i] = pool.submit(() -> service.dictate(who, "audio/ogg", "fr", sound()));
            }
            // The one being transcribed and the ones waiting fill the line: the next one is told busy at once.
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
            while (service.inLine() < DicteeService.MAX_WAITING + 1 && System.nanoTime() < deadline) {
                Thread.sleep(10);
            }
            assertThat(service.inLine()).isEqualTo(DicteeService.MAX_WAITING + 1);
            assertThat(statusOf(() -> service.dictate("late", "audio/ogg", "fr", sound()))).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
            fake.hold.countDown();
            for (Future<?> f : queued) {
                assertThat(f.get(5, TimeUnit.SECONDS)).isNotNull();
            }
        } finally {
            pool.shutdownNow();
        }
    }
}
