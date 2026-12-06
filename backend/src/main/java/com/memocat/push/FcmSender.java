package com.memocat.push;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;
import com.memocat.push.dto.PushPayload;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;

/**
 * Delivers one notification to one MemoChat app through Firebase Cloud Messaging
 * (HTTP v1 API). Signs in as the Firebase project's service account: a short JWT
 * signed with its private key buys an access token, kept until it nearly expires.
 * Off when no credentials are configured. Logs never include the app's token nor
 * the payload.
 */
@Component
public class FcmSender {

    private static final Logger log = LoggerFactory.getLogger(FcmSender.class);

    /** The channel the app creates for MemoCat's notifications (see nativePush.ts). */
    static final String CHANNEL = "memochat";
    private static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
    private static final Duration TIMEOUT = Duration.ofSeconds(10);
    private static final Duration TOKEN_LIFETIME = Duration.ofHours(1);
    private static final Duration TOKEN_MARGIN = Duration.ofMinutes(5);
    private static final String TTL = "86400s"; // keep undelivered notifications one day, as for Web Push

    /** The service account's essentials (from the JSON key Firebase hands out). */
    record Credentials(String projectId, String clientEmail, PrivateKey privateKey, URI tokenUri) {

        static Credentials fromJson(JsonNode key) throws GeneralSecurityException {
            String pem = key.path("private_key").asText("")
                    .replace("-----BEGIN PRIVATE KEY-----", "")
                    .replace("-----END PRIVATE KEY-----", "")
                    .replaceAll("\\s", "");
            PrivateKey privateKey = KeyFactory.getInstance("RSA")
                    .generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(pem)));
            String projectId = key.path("project_id").asText("");
            String clientEmail = key.path("client_email").asText("");
            if (projectId.isBlank() || clientEmail.isBlank()) {
                throw new GeneralSecurityException("project_id or client_email missing");
            }
            return new Credentials(projectId, clientEmail, privateKey,
                    URI.create(key.path("token_uri").asText("https://oauth2.googleapis.com/token")));
        }
    }

    private final Credentials credentials; // null: off
    private final URI sendUri;
    private final ObjectMapper json;
    private final Clock clock;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(TIMEOUT)
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();
    private String accessToken;
    private Instant accessTokenExpiry = Instant.EPOCH;

    @Autowired
    public FcmSender(@Value("${memocat.push.fcm-credentials:}") String credentialsBase64, ObjectMapper json) {
        this(read(credentialsBase64, json), URI.create("https://fcm.googleapis.com"), json, Clock.systemUTC());
    }

    FcmSender(Credentials credentials, URI fcmBase, ObjectMapper json, Clock clock) {
        this.credentials = credentials;
        this.json = json;
        this.clock = clock;
        this.sendUri = credentials == null ? null
                : fcmBase.resolve("/v1/projects/" + credentials.projectId() + "/messages:send");
    }

    /** The service account key, base64-encoded (MEMOCAT_FCM_CREDENTIALS_B64); empty or unreadable: off. */
    private static Credentials read(String base64, ObjectMapper json) {
        if (base64 == null || base64.isBlank()) {
            log.info("MemoChat app notifications off: no Firebase key (MEMOCAT_FCM_CREDENTIALS_B64)");
            return null;
        }
        try {
            Credentials credentials = Credentials.fromJson(json.readTree(Base64.getDecoder().decode(base64.trim())));
            log.info("MemoChat app notifications on (Firebase project {})", credentials.projectId());
            return credentials;
        } catch (JacksonException | GeneralSecurityException | IllegalArgumentException e) {
            log.error("MemoChat app notifications off: unreadable Firebase key ({})", e.getClass().getSimpleName());
            return null;
        }
    }

    public boolean isEnabled() {
        return credentials != null;
    }

    /** One notification to one app; same outcomes as Web Push (GONE: uninstalled, drop it). */
    public WebPushSender.Outcome send(String appToken, PushPayload payload, boolean urgent) {
        return post(message(appToken, payload, urgent));
    }

    /**
     * Data for the app's own code, nothing shown by Android (MemoChat's incoming call, see
     * CallMessagingService there), always urgent, kept no longer than {@code ttl}: a call reaching a
     * phone too late must not ring.
     */
    public WebPushSender.Outcome sendData(String appToken, Map<String, String> data, Duration ttl) {
        return post(dataMessage(appToken, data, ttl, true));
    }

    /**
     * Data for the app's own code, nothing shown by Android, urgent or not (MemoChat shows the
     * message itself, or hands it to WuOS's bands: see CallMessagingService there).
     */
    public WebPushSender.Outcome sendData(String appToken, Map<String, String> data, Duration ttl, boolean urgent) {
        return post(dataMessage(appToken, data, ttl, urgent));
    }

    ObjectNode dataMessage(String appToken, Map<String, String> data, Duration ttl, boolean urgent) {
        ObjectNode root = json.createObjectNode();
        ObjectNode message = root.putObject("message");
        message.put("token", appToken);
        ObjectNode fields = message.putObject("data");
        data.forEach(fields::put);
        ObjectNode android = message.putObject("android");
        android.put("priority", urgent ? "HIGH" : "NORMAL");
        android.put("ttl", ttl.toSeconds() + "s");
        return root;
    }

    private WebPushSender.Outcome post(ObjectNode body) {
        if (!isEnabled()) {
            return WebPushSender.Outcome.FAILED;
        }
        try {
            String bearer = accessToken();
            if (bearer == null) {
                return WebPushSender.Outcome.FAILED;
            }
            HttpRequest request = HttpRequest.newBuilder(sendUri)
                    .timeout(TIMEOUT)
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + bearer)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(body)))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            if (status >= 200 && status < 300) {
                return WebPushSender.Outcome.DELIVERED;
            }
            String error = errorCode(response.body());
            if (status == 404 || "UNREGISTERED".equals(error)) {
                log.info("Firebase answered {} {}: app uninstalled, dropped", status, error);
                return WebPushSender.Outcome.GONE;
            }
            if (status == 401) {
                forgetAccessToken(); // signed in again on the next one
            }
            log.warn("Firebase answered {} {}", status, error);
            return WebPushSender.Outcome.FAILED;
        } catch (IOException | JacksonException e) {
            log.warn("Firebase unreachable: {}", e.getClass().getSimpleName());
            return WebPushSender.Outcome.FAILED;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return WebPushSender.Outcome.FAILED;
        }
    }

    /**
     * Shown by Android itself when the app is in the background or closed: the title and
     * text, in the app's channel, replacing an earlier one with the same tag (as on the web).
     * The address to open travels in "data" (the app opens it when tapped).
     */
    private ObjectNode message(String appToken, PushPayload payload, boolean urgent) {
        ObjectNode root = json.createObjectNode();
        ObjectNode message = root.putObject("message");
        message.put("token", appToken);
        message.putObject("notification").put("title", payload.title()).put("body", payload.body());
        ObjectNode data = message.putObject("data");
        if (payload.url() != null) data.put("url", payload.url());
        if (payload.tag() != null) data.put("tag", payload.tag());
        ObjectNode android = message.putObject("android");
        android.put("priority", urgent ? "HIGH" : "NORMAL");
        android.put("ttl", TTL);
        ObjectNode shown = android.putObject("notification");
        shown.put("channel_id", CHANNEL);
        if (payload.tag() != null) shown.put("tag", payload.tag());
        return root;
    }

    /** A valid access token, signing in again when it is missing or about to expire; null if that fails. */
    private synchronized String accessToken() throws IOException, InterruptedException {
        Instant now = clock.instant();
        if (accessToken != null && now.isBefore(accessTokenExpiry.minus(TOKEN_MARGIN))) {
            return accessToken;
        }
        String form = "grant_type=" + URLEncoder.encode("urn:ietf:params:oauth:grant-type:jwt-bearer", StandardCharsets.UTF_8)
                + "&assertion=" + URLEncoder.encode(signedAssertion(now), StandardCharsets.UTF_8);
        HttpRequest request = HttpRequest.newBuilder(credentials.tokenUri())
                .timeout(TIMEOUT)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form))
                .build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            log.warn("Firebase sign-in refused: {} {}", response.statusCode(), errorCode(response.body()));
            return null;
        }
        JsonNode body = json.readTree(response.body());
        accessToken = body.path("access_token").asText(null);
        accessTokenExpiry = now.plusSeconds(body.path("expires_in").asLong(TOKEN_LIFETIME.toSeconds()));
        return accessToken;
    }

    private synchronized void forgetAccessToken() {
        accessToken = null;
    }

    /** The service account's proof of identity (RFC 7523): a JWT signed RS256 with its key. */
    private String signedAssertion(Instant now) {
        try {
            ObjectNode claims = json.createObjectNode()
                    .put("iss", credentials.clientEmail())
                    .put("scope", SCOPE)
                    .put("aud", credentials.tokenUri().toString())
                    .put("iat", now.getEpochSecond())
                    .put("exp", now.plus(TOKEN_LIFETIME).getEpochSecond());
            String unsigned = WebPushCrypto.b64url("{\"alg\":\"RS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8))
                    + "." + WebPushCrypto.b64url(json.writeValueAsBytes(claims));
            Signature rsa = Signature.getInstance("SHA256withRSA");
            rsa.initSign(credentials.privateKey());
            rsa.update(unsigned.getBytes(StandardCharsets.US_ASCII));
            return unsigned + "." + WebPushCrypto.b64url(rsa.sign());
        } catch (GeneralSecurityException | JacksonException e) {
            throw new IllegalStateException("Cannot sign the Firebase assertion", e);
        }
    }

    /** "UNREGISTERED", "INVALID_ARGUMENT"… from a Firebase/Google error body, for the log. */
    private String errorCode(String body) {
        try {
            JsonNode error = json.readTree(body).path("error");
            for (JsonNode detail : error.path("details")) {
                if (detail.hasNonNull("errorCode")) return detail.get("errorCode").asText();
            }
            return error.isTextual() ? error.asText() : error.path("status").asText("");
        } catch (RuntimeException e) { // a JSON error (unchecked in Jackson 3) or anything else
            return "";
        }
    }
}
