package com.memocat.link;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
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
import java.util.regex.Pattern;

/**
 * Links known to be dangerous, from the world's lists, fetched every day by the server itself:
 * URLhaus (abuse.ch: links that spread malware, trojans, RATs, now) and OpenPhish (phishing pages).
 * A link shared among us is compared here, never sent anywhere. A listed site root (nothing after
 * the domain) marks the whole site; otherwise the very page. A failed download keeps the last lists.
 * URLhaus needs a free abuse.ch key since October 2026 (it goes in the address): without one, or
 * with a malformed one, that list is skipped. The key is never logged.
 */
@Component
public class BadLinks {

    private static final Logger log = LoggerFactory.getLogger(BadLinks.class);

    record Source(String name, String url, String reason) {
    }

    /** Where the abuse.ch key goes in an address. */
    static final String KEY = "{key}";
    static final List<Source> SOURCES = List.of(
            new Source("URLhaus", "https://urlhaus-api.abuse.ch/v2/files/exports/" + KEY + "/online.csv",
                    "malware connu (URLhaus)"),
            new Source("OpenPhish", "https://openphish.com/feed.txt", "phishing connu (OpenPhish)"));
    static final long MAX_BYTES = 64L * 1024 * 1024;
    private static final Pattern KEY_SHAPE = Pattern.compile("[A-Za-z0-9_-]{8,200}");

    private final boolean enabled;
    private final String abuseChKey;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15))
            .followRedirects(HttpClient.Redirect.NORMAL).build();
    /** Normalised page (host + path + query) → why. */
    private volatile Map<String, String> pages = Map.of();
    /** Whole sites → why. */
    private volatile Map<String, String> sites = Map.of();

    public BadLinks(@Value("${memocat.guard.blocklists:true}") boolean enabled,
                    @Value("${memocat.guard.abusech-key:}") String abuseChKey) {
        this.enabled = enabled;
        this.abuseChKey = abuseChKey == null ? "" : abuseChKey.trim();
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
            String address = address(source, abuseChKey);
            if (address == null) {
                log.info("Link list {} skipped: no valid abuse.ch key (MEMOCAT_ABUSECH_KEY)", source.name());
                continue;
            }
            try {
                HttpRequest request = HttpRequest.newBuilder(URI.create(address)).timeout(Duration.ofSeconds(60))
                        .header("User-Agent", "memocat-guard").GET().build();
                HttpResponse<InputStream> response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
                try (InputStream body = response.body()) {
                    if (response.statusCode() != 200) {
                        log.warn("Link list {} answered {}", source.name(), response.statusCode());
                        continue;
                    }
                    // Line by line (URLhaus is tens of megabytes), never more than MAX_BYTES.
                    BufferedReader lines = new BufferedReader(new InputStreamReader(capped(body), StandardCharsets.UTF_8));
                    for (String line; (line = lines.readLine()) != null; ) {
                        add(line, source.reason(), newPages, newSites);
                    }
                    fetched++;
                }
            } catch (Exception e) {
                log.warn("Link list {} not fetched: {}", source.name(), hide(e.getMessage(), abuseChKey));
            }
        }
        if (fetched > 0) {
            use(newPages, newSites);
            log.info("Dangerous links: {} pages, {} sites from {} list(s)", newPages.size(), newSites.size(), fetched);
        }
    }

    /** The address to download, the key put in where needed; null when it needs one and has none. */
    static String address(Source source, String key) {
        if (!source.url().contains(KEY)) {
            return source.url();
        }
        return key != null && KEY_SHAPE.matcher(key).matches() ? source.url().replace(KEY, key) : null;
    }

    /** A message with the key taken out, for the log. */
    static String hide(String message, String key) {
        return message == null || key == null || key.isEmpty() ? message : message.replace(key, "…");
    }

    private static InputStream capped(InputStream in) {
        return new FilterInputStream(in) {
            private long left = MAX_BYTES;

            @Override
            public int read() throws IOException {
                if (left <= 0) {
                    return -1;
                }
                int b = super.read();
                if (b >= 0) {
                    left--;
                }
                return b;
            }

            @Override
            public int read(byte[] b, int off, int len) throws IOException {
                if (left <= 0) {
                    return -1;
                }
                int n = super.read(b, off, (int) Math.min(len, left));
                if (n > 0) {
                    left -= n;
                }
                return n;
            }
        };
    }

    static void read(String text, String reason, Map<String, String> pages, Map<String, String> sites) {
        for (String line : text.split("\n")) {
            add(line, reason, pages, sites);
        }
    }

    /**
     * One line of a list: a bare link (OpenPhish), or a URLhaus CSV row
     * ("id","date added","url","status",…), whose third cell is the link. "#" lines are comments.
     */
    static void add(String raw, String reason, Map<String, String> pages, Map<String, String> sites) {
        String line = raw.trim();
        if (line.isEmpty() || line.startsWith("#")) {
            return;
        }
        if (line.startsWith("\"")) {
            String[] cells = line.split("\",\"", 4);
            if (cells.length < 4) {
                return;
            }
            line = cells[2];
        }
        String page = normalize(line);
        if (page == null) {
            return;
        }
        if (page.indexOf('/') < 0) {
            sites.putIfAbsent(page, reason);
        } else {
            pages.putIfAbsent(page, reason);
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
