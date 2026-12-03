package com.memocat.link;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Links known to be dangerous, from the world's lists, fetched every day by the server itself:
 * URLhaus (abuse.ch: links that spread malware, trojans, RATs, now) and OpenPhish (phishing pages).
 * A link shared among us is compared here, never sent anywhere. A listed site root (nothing after
 * the domain) marks the whole site; otherwise the very page. A failed download keeps the last lists.
 */
@Component
public class BadLinks {

    private static final Logger log = LoggerFactory.getLogger(BadLinks.class);

    record Source(String url, String reason) {
    }

    static final List<Source> SOURCES = List.of(
            new Source("https://urlhaus.abuse.ch/downloads/text_online/", "malware connu (URLhaus)"),
            new Source("https://openphish.com/feed.txt", "phishing connu (OpenPhish)"));
    static final int MAX_BYTES = 20 * 1024 * 1024;

    private final boolean enabled;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15))
            .followRedirects(HttpClient.Redirect.NORMAL).build();
    /** Normalised page (host + path + query) → why. */
    private volatile Map<String, String> pages = Map.of();
    /** Whole sites → why. */
    private volatile Map<String, String> sites = Map.of();

    public BadLinks(@Value("${memocat.guard.blocklists:true}") boolean enabled) {
        this.enabled = enabled;
    }

    /** @return why this link is dangerous, or null. */
    public String reason(String url) {
        String page = normalize(url);
        if (page == null) {
            return null;
        }
        String why = pages.get(page);
        if (why != null) {
            return why;
        }
        int slash = page.indexOf('/');
        String host = slash < 0 ? page : page.substring(0, slash);
        for (String h = host; h.contains("."); h = h.substring(h.indexOf('.') + 1)) {
            why = sites.get(h);
            if (why != null) {
                return why;
            }
        }
        return null;
    }

    public int size() {
        return pages.size() + sites.size();
    }

    /** Two minutes after start, then every 12 hours (the phishing lists move fast). */
    @Scheduled(initialDelay = 120_000, fixedDelay = 12 * 3600_000L)
    public void refresh() {
        if (!enabled) {
            return;
        }
        Map<String, String> newPages = new HashMap<>();
        Map<String, String> newSites = new HashMap<>();
        int fetched = 0;
        for (Source source : SOURCES) {
            try {
                HttpRequest request = HttpRequest.newBuilder(URI.create(source.url())).timeout(Duration.ofSeconds(60))
                        .header("User-Agent", "memocat-guard").GET().build();
                HttpResponse<InputStream> response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
                try (InputStream body = response.body()) {
                    if (response.statusCode() != 200) {
                        log.warn("Link list {} answered {}", source.url(), response.statusCode());
                        continue;
                    }
                    read(new String(body.readNBytes(MAX_BYTES), StandardCharsets.UTF_8), source.reason(), newPages, newSites);
                    fetched++;
                }
            } catch (Exception e) {
                log.warn("Link list {} not fetched: {}", source.url(), e.getMessage());
            }
        }
        if (fetched > 0) {
            use(newPages, newSites);
            log.info("Dangerous links: {} pages, {} sites from {} list(s)", newPages.size(), newSites.size(), fetched);
        }
    }

    static void read(String text, String reason, Map<String, String> pages, Map<String, String> sites) {
        for (String raw : text.split("\n")) {
            String line = raw.trim();
            if (line.isEmpty() || line.startsWith("#")) {
                continue;
            }
            String page = normalize(line);
            if (page == null) {
                continue;
            }
            if (page.indexOf('/') < 0) {
                sites.putIfAbsent(page, reason);
            } else {
                pages.putIfAbsent(page, reason);
            }
        }
    }

    void use(Map<String, String> pages, Map<String, String> sites) {
        this.pages = Map.copyOf(pages);
        this.sites = Map.copyOf(sites);
    }

    /** host (lower case, no "www.", no default port) + path (no trailing "/") + query; no scheme, no fragment. */
    static String normalize(String url) {
        if (url == null) {
            return null;
        }
        try {
            URI uri = URI.create(url.trim().contains("://") ? url.trim() : "http://" + url.trim());
            String host = uri.getHost();
            if (host == null) {
                return null;
            }
            host = host.toLowerCase(Locale.ROOT);
            if (host.startsWith("www.")) {
                host = host.substring(4);
            }
            int port = uri.getPort();
            String path = uri.getRawPath() == null ? "" : uri.getRawPath();
            while (path.endsWith("/")) {
                path = path.substring(0, path.length() - 1);
            }
            String query = uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery();
            return host + (port > 0 && port != 80 && port != 443 ? ":" + port : "") + path + query;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
