package com.memocat.guard;

import com.memocat.auth.IpBans;
import com.memocat.domain.IpBan;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Robots reported to AbuseIPDB, so other servers know them too: an address banned for a trap
 * door, a fake credential or a brute-force try (never « appareil refusé », which may be one of
 * us, nor the world's lists, which already know it). At most once a day per address. Only the
 * address, the kind of attack and a fixed sentence leave the server: never a path, a name or our
 * domain. Off without a key (MEMOCAT_ABUSEIPDB_KEY, never logged); a failure is only logged.
 */
@Component
public class AbuseReports {

    private static final Logger log = LoggerFactory.getLogger(AbuseReports.class);

    static final String API = "https://api.abuseipdb.com/api/v2/report";
    static final Duration ONCE_PER = Duration.ofDays(1);
    private static final Pattern KEY_SHAPE = Pattern.compile("[A-Za-z0-9]{20,200}");

    /** What is said: AbuseIPDB's categories (15 hacking, 18 brute-force, 19 bad web bot, 21 web app attack), a fixed sentence. */
    record Report(String categories, String comment) {
    }

    private final IpBans bans;
    private final String key;
    private final Clock clock;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    /** Sent and not answered yet: never twice at once for one address. */
    private final Set<String> sending = ConcurrentHashMap.newKeySet();

    @Autowired
    public AbuseReports(IpBans bans, @Value("${memocat.guard.abuseipdb-key:}") String key) {
        this(bans, key, Clock.systemUTC());
    }

    AbuseReports(IpBans bans, String key, Clock clock) {
        this.bans = bans;
        this.key = key == null ? "" : key.trim();
        this.clock = clock;
    }

    public boolean enabled() {
        return KEY_SHAPE.matcher(key).matches();
    }

    /** A ban given: reported if it is a robot's (after the ban is saved, without waiting for the answer). */
    @TransactionalEventListener(fallbackExecution = true)
    public void onBan(IpBans.Changed changed) {
        IpBan ban = changed.ban();
        Report report = changed.banned() && enabled() ? reportFor(ban.getReason()) : null;
        if (report == null || recentlyReported(ban, clock.instant()) || !sending.add(ban.getIp())) {
            return;
        }
        String ip = ban.getIp();
        HttpRequest request = HttpRequest.newBuilder(URI.create(API)).timeout(Duration.ofSeconds(30))
                .header("Key", key)
                .header("Accept", "application/json")
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form(ip, report)))
                .build();
        http.sendAsync(request, HttpResponse.BodyHandlers.discarding()).whenComplete((response, error) -> {
            try {
                if (error != null) {
                    log.warn("AbuseIPDB report not sent for {}: {}", ip, error.getClass().getSimpleName());
                } else if (response.statusCode() != 200) {
                    log.warn("AbuseIPDB report for {} answered {}", ip, response.statusCode());
                } else {
                    bans.reported(ip, clock.instant());
                }
            } catch (RuntimeException e) {
                log.warn("AbuseIPDB report for {} not written down: {}", ip, e.getClass().getSimpleName());
            } finally {
                sending.remove(ip);
            }
        });
    }

    /** What to say for a ban given for this reason, or null when it is not reported. */
    static Report reportFor(String reason) {
        if (reason == null) {
            return null;
        }
        if (reason.startsWith("piège")) {
            return new Report("19,21", "Requested a vulnerability-scanner path (honeypot).");
        }
        if (reason.startsWith("faux identifiant")) {
            return new Report("15,21", "Used credentials taken from a honeypot file.");
        }
        if (reason.startsWith("compte-leurre")) {
            return new Report("18,21", "Login attempt on a decoy account.");
        }
        if (reason.contains("échecs en 1 h")) {
            return new Report("18,21", "Repeated failed logins.");
        }
        return null;
    }

    static boolean recentlyReported(IpBan ban, Instant now) {
        return ban.getReportedAt() != null && ban.getReportedAt().isAfter(now.minus(ONCE_PER));
    }

    static String form(String ip, Report report) {
        return encode(Map.of("ip", ip, "categories", report.categories(), "comment", report.comment()));
    }

    private static String encode(Map<String, String> fields) {
        StringBuilder out = new StringBuilder();
        fields.entrySet().stream().sorted(Map.Entry.comparingByKey()).forEach(e -> {
            if (!out.isEmpty()) {
                out.append('&');
            }
            out.append(e.getKey()).append('=').append(URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8));
        });
        return out.toString();
    }
}
