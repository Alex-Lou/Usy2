package com.memocat.dictee;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/** WhisperClient against a stand-in for the dictee service (deploy/dictee/serveur.py). */
class WhisperClientTest {

    private HttpServer server;

    @AfterEach
    void stop() {
        if (server != null) {
            server.stop(0);
        }
    }

    private String serve(int status, String body, AtomicReference<String> seen) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/transcrire", exchange -> {
            byte[] sound = exchange.getRequestBody().readAllBytes();
            seen.set(exchange.getRequestMethod() + " " + exchange.getRequestURI() + " "
                    + exchange.getRequestHeaders().getFirst("Content-Type") + " " + sound.length);
            byte[] out = body.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, out.length);
            try (OutputStream o = exchange.getResponseBody()) {
                o.write(out);
            }
        });
        server.start();
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/";
    }

    @Test
    void sendsTheSoundAndReadsTheText() throws Exception {
        AtomicReference<String> seen = new AtomicReference<>();
        WhisperClient client = new WhisperClient(serve(200, "{\"texte\": \"Bonjour, je serai là à huit heures.\"}", seen), new ObjectMapper());

        Transcriber.Transcribed done = client.transcribe(new byte[] {1, 2, 3}, "audio/ogg", "fr");

        assertThat(client.enabled()).isTrue();
        assertThat(done.status()).isEqualTo(200);
        assertThat(done.texte()).isEqualTo("Bonjour, je serai là à huit heures.");
        assertThat(seen.get()).isEqualTo("POST /transcrire?langue=fr audio/ogg 3");
    }

    @Test
    void theServicesRefusalComesBackAsItsStatus() throws Exception {
        WhisperClient client = new WhisperClient(serve(415, "{\"erreur\": \"son illisible\"}", new AtomicReference<>()), new ObjectMapper());
        assertThat(client.transcribe(new byte[] {1}, "audio/mp4", "fr").status()).isEqualTo(415);
    }

    @Test
    void noAddressNoDictation() {
        assertThat(new WhisperClient("", new ObjectMapper()).enabled()).isFalse();
        assertThat(new WhisperClient(null, new ObjectMapper()).enabled()).isFalse();
    }
}
