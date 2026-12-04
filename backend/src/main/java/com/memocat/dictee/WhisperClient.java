package com.memocat.dictee;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * The dictee service of this server (deploy/dictee: OpenAI's Whisper, reached on its private compose
 * network only, at MEMOCAT_DICTEE_URL). It trusts what it gets: who may, the size and the pace are checked
 * before (DicteeService).
 */
@Component
class WhisperClient implements Transcriber {

    /** A minute of sound on one shared processor, with room. */
    private static final Duration TIMEOUT = Duration.ofSeconds(120);

    private final String url;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(3))
            .build();

    WhisperClient(@Value("${memocat.dictee.url:}") String url, ObjectMapper json) {
        this.url = url == null ? "" : url.strip().replaceAll("/+$", "");
        this.json = json;
    }

    @Override
    public boolean enabled() {
        return !url.isEmpty();
    }

    @Override
    public Transcribed transcribe(byte[] sound, String contentType, String langue) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url + "/transcrire?langue=" + URLEncoder.encode(langue, StandardCharsets.UTF_8)))
                .timeout(TIMEOUT)
                .header("Content-Type", contentType)
                .POST(HttpRequest.BodyPublishers.ofByteArray(sound))
                .build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() != 200) {
            return new Transcribed(response.statusCode(), null);
        }
        JsonNode body = json.readTree(response.body());
        JsonNode texte = body.get("texte");
        return new Transcribed(200, texte == null || texte.isNull() ? "" : texte.asText());
    }
}
