package com.memocat.push;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.memocat.push.dto.PushPayload;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/** Against a stand-in for Google's sign-in and Firebase's send endpoints, on localhost. */
class FcmSenderTest {

    private static final String PROJECT = "memocat-test";
    private static final String EMAIL = "push@memocat-test.iam.gserviceaccount.com";

    private final ObjectMapper json = new ObjectMapper();
    private final AtomicInteger signIns = new AtomicInteger();
    private final List<JsonNode> sent = new ArrayList<>();
    private final List<String> assertions = new ArrayList<>();
    private KeyPair keys;
    private HttpServer server;
    private URI base;
    private int signInStatus = 200;

    @BeforeEach
    void start() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        keys = generator.generateKeyPair();
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/token", this::signIn);
        server.createContext("/v1/projects/" + PROJECT + "/messages:send", this::send);
        server.start();
        base = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private void signIn(HttpExchange exchange) throws IOException {
        signIns.incrementAndGet();
        String form = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        for (String pair : form.split("&")) {
            String[] kv = pair.split("=", 2);
            if (kv[0].equals("assertion")) assertions.add(URLDecoder.decode(kv[1], StandardCharsets.UTF_8));
        }
        reply(exchange, signInStatus, signInStatus == 200
                ? "{\"access_token\":\"access-1\",\"expires_in\":3600,\"token_type\":\"Bearer\"}"
                : "{\"error\":\"invalid_grant\"}");
    }

    private void send(HttpExchange exchange) throws IOException {
        if (!"Bearer access-1".equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
            reply(exchange, 401, "{\"error\":{\"status\":\"UNAUTHENTICATED\"}}");
            return;
        }
        JsonNode body = json.readTree(exchange.getRequestBody());
        sent.add(body);
        switch (body.path("message").path("token").asText()) {
            case "uninstalled" -> reply(exchange, 404, "{\"error\":{\"code\":404,\"status\":\"NOT_FOUND\",\"details\":"
                    + "[{\"@type\":\"type.googleapis.com/google.firebase.fcm.v1.FcmError\",\"errorCode\":\"UNREGISTERED\"}]}}");
            case "broken" -> reply(exchange, 400, "{\"error\":{\"code\":400,\"status\":\"INVALID_ARGUMENT\"}}");
            default -> reply(exchange, 200, "{\"name\":\"projects/" + PROJECT + "/messages/1\"}");
        }
    }

    private static void reply(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }

    private FcmSender sender() {
        return new FcmSender(new FcmSender.Credentials(PROJECT, EMAIL, keys.getPrivate(), base.resolve("/token")),
                base, json, Clock.systemUTC());
    }

    private static final PushPayload MESSAGE = new PushPayload("Lou", "On se voit ce soir ?", "/messages?m=42", "chat");

    @Test
    void deliversTheNotificationAndSignsInOnlyOnce() throws Exception {
        FcmSender fcm = sender();

        assertThat(fcm.send("phone-1", MESSAGE, true)).isEqualTo(WebPushSender.Outcome.DELIVERED);
        assertThat(fcm.send("phone-1", MESSAGE, true)).isEqualTo(WebPushSender.Outcome.DELIVERED);

        assertThat(signIns.get()).isEqualTo(1); // the access token is kept
        JsonNode message = sent.get(0).path("message");
        assertThat(message.path("token").asText()).isEqualTo("phone-1");
        assertThat(message.path("notification").path("title").asText()).isEqualTo("Lou");
        assertThat(message.path("notification").path("body").asText()).isEqualTo("On se voit ce soir ?");
        assertThat(message.path("data").path("url").asText()).isEqualTo("/messages?m=42");
        assertThat(message.path("data").path("tag").asText()).isEqualTo("chat");
        assertThat(message.path("android").path("priority").asText()).isEqualTo("HIGH");
        assertThat(message.path("android").path("notification").path("channel_id").asText()).isEqualTo(FcmSender.CHANNEL);
        assertThat(message.path("android").path("notification").path("tag").asText()).isEqualTo("chat");
    }

    @Test
    void signsInWithAJwtSignedByTheServiceAccountKey() throws Exception {
        sender().send("phone-1", MESSAGE, true);

        String[] jwt = assertions.get(0).split("\\.");
        Signature rsa = Signature.getInstance("SHA256withRSA");
        rsa.initVerify(keys.getPublic());
        rsa.update((jwt[0] + "." + jwt[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(rsa.verify(Base64.getUrlDecoder().decode(jwt[2]))).isTrue();
        JsonNode claims = json.readTree(Base64.getUrlDecoder().decode(jwt[1]));
        assertThat(claims.path("iss").asText()).isEqualTo(EMAIL);
        assertThat(claims.path("aud").asText()).isEqualTo(base.resolve("/token").toString());
        assertThat(claims.path("scope").asText()).isEqualTo("https://www.googleapis.com/auth/firebase.messaging");
        assertThat(claims.path("exp").asLong() - claims.path("iat").asLong()).isEqualTo(3600);
    }

    @Test
    void anUninstalledAppIsGoneAndOtherErrorsAreFailures() {
        FcmSender fcm = sender();

        assertThat(fcm.send("uninstalled", MESSAGE, true)).isEqualTo(WebPushSender.Outcome.GONE);
        assertThat(fcm.send("broken", MESSAGE, true)).isEqualTo(WebPushSender.Outcome.FAILED);
    }

    @Test
    void aMessageForWuOSBandsIsDataOnlyAndUrgentOnlyWhenAsked() {
        assertThat(sender().sendData("phone-1", java.util.Map.of("type", "message", "title", "Lou"), java.time.Duration.ofDays(1), false))
                .isEqualTo(WebPushSender.Outcome.DELIVERED);

        JsonNode message = sent.get(0).path("message");
        assertThat(message.has("notification")).isFalse(); // MemoChat shows it (or WuOS), not Android
        assertThat(message.path("data").path("type").asText()).isEqualTo("message");
        assertThat(message.path("android").path("priority").asText()).isEqualTo("NORMAL");
        assertThat(message.path("android").path("ttl").asText()).isEqualTo("86400s");
    }

    @Test
    void anIncomingCallIsDataOnlyUrgentAndShortLived() {
        assertThat(sender().sendData("phone-1", java.util.Map.of("type", "call", "callId", "7"), java.time.Duration.ofSeconds(45)))
                .isEqualTo(WebPushSender.Outcome.DELIVERED);

        JsonNode message = sent.get(0).path("message");
        assertThat(message.path("token").asText()).isEqualTo("phone-1");
        assertThat(message.has("notification")).isFalse(); // the app's own code shows it, not Android
        assertThat(message.path("android").has("notification")).isFalse();
        assertThat(message.path("data").path("type").asText()).isEqualTo("call");
        assertThat(message.path("data").path("callId").asText()).isEqualTo("7");
        assertThat(message.path("android").path("priority").asText()).isEqualTo("HIGH");
        assertThat(message.path("android").path("ttl").asText()).isEqualTo("45s");
    }

    @Test
    void notUrgentIsNormalPriority() {
        sender().send("phone-1", MESSAGE, false);

        assertThat(sent.get(0).path("message").path("android").path("priority").asText()).isEqualTo("NORMAL");
    }

    @Test
    void aRefusedSignInIsAFailureNotACrash() {
        signInStatus = 400;

        assertThat(sender().send("phone-1", MESSAGE, true)).isEqualTo(WebPushSender.Outcome.FAILED);
        assertThat(sent).isEmpty();
    }

    @Test
    void theKeyComesBase64EncodedFromTheConfigurationAndIsOptional() throws Exception {
        String pem = "-----BEGIN PRIVATE KEY-----\n"
                + Base64.getMimeEncoder(64, "\n".getBytes(StandardCharsets.US_ASCII)).encodeToString(keys.getPrivate().getEncoded())
                + "\n-----END PRIVATE KEY-----\n";
        String key = json.writeValueAsString(Map.of("type", "service_account", "project_id", PROJECT,
                "client_email", EMAIL, "private_key", pem, "token_uri", "https://oauth2.googleapis.com/token"));

        assertThat(new FcmSender(Base64.getEncoder().encodeToString(key.getBytes(StandardCharsets.UTF_8)), json).isEnabled()).isTrue();
        assertThat(new FcmSender("", json).isEnabled()).isFalse();
        assertThat(new FcmSender("not base64 at all", json).isEnabled()).isFalse();
        assertThat(new FcmSender(Base64.getEncoder().encodeToString("{}".getBytes(StandardCharsets.UTF_8)), json).isEnabled()).isFalse();
        assertThat(new FcmSender("", json).send("phone-1", MESSAGE, true)).isEqualTo(WebPushSender.Outcome.FAILED);
    }
}
