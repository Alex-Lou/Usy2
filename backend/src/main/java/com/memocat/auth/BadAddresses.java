package com.memocat.auth;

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
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

/**
 * The world's lists of bad addresses, fetched every day by the server itself: FireHOL level 1
 * (botnets, Spamhaus DROP/EDROP, DShield's worst, known malware hosts: made to have no false
 * alarms) and abuse.ch's botnet command servers. An address on them is banned at the door (see
 * Thorns), unless it is private or one of ours (IpBans). IPv4 only; nothing leaves the server
 * but the download. A failed download keeps the last good lists.
 */
@Component
public class BadAddresses {

    private static final Logger log = LoggerFactory.getLogger(BadAddresses.class);

    static final List<String> SOURCES = List.of(
            "https://raw.githubusercontent.com/firehol/blocklist-ipsets/master/firehol_level1.netset",
            "https://feodotracker.abuse.ch/downloads/ipblocklist.txt");
    static final int MAX_BYTES = 10 * 1024 * 1024;
    /** No range wider than a /8 (16 million addresses) is ever taken. */
    static final int WIDEST_PREFIX = 8;

    /** Sorted, merged ranges of IPv4 addresses (as unsigned 32-bit numbers). */
    record Ranges(long[] starts, long[] ends) {
        static final Ranges NONE = new Ranges(new long[0], new long[0]);

        int size() {
            return starts.length;
        }

        boolean contains(long address) {
            int i = Arrays.binarySearch(starts, address);
            if (i >= 0) {
                return true;
            }
            int before = -i - 2;
            return before >= 0 && address <= ends[before];
        }
    }

    private final boolean enabled;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15))
            .followRedirects(HttpClient.Redirect.NORMAL).build();
    private volatile Ranges ranges = Ranges.NONE;
    private volatile Instant loadedAt;

    public BadAddresses(@Value("${memocat.guard.blocklists:true}") boolean enabled) {
        this.enabled = enabled;
    }

    public boolean contains(String ip) {
        long address = ipv4(ip);
        return address >= 0 && ranges.contains(address);
    }

    public int size() {
        return ranges.size();
    }

    public Instant loadedAt() {
        return loadedAt;
    }

    /** A minute and a half after start, then every day. */
    @Scheduled(initialDelay = 90_000, fixedDelay = 24 * 3600_000L)
    public void refresh() {
        if (!enabled) {
            return;
        }
        StringBuilder all = new StringBuilder();
        int fetched = 0;
        for (String source : SOURCES) {
            try {
                HttpRequest request = HttpRequest.newBuilder(URI.create(source)).timeout(Duration.ofSeconds(30))
                        .header("User-Agent", "memocat-guard").GET().build();
                HttpResponse<InputStream> response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
                try (InputStream body = response.body()) {
                    if (response.statusCode() != 200) {
                        log.warn("Blocklist {} answered {}", source, response.statusCode());
                        continue;
                    }
                    byte[] bytes = body.readNBytes(MAX_BYTES);
                    all.append(new String(bytes, StandardCharsets.UTF_8)).append('\n');
                    fetched++;
                }
            } catch (Exception e) {
                log.warn("Blocklist {} not fetched: {}", source, e.getMessage());
            }
        }
        if (fetched == 0) {
            return; // keep the last good ones
        }
        Ranges parsed = parse(all.toString());
        ranges = parsed;
        loadedAt = Instant.now();
        log.info("Blocklists: {} ranges from {} source(s)", parsed.size(), fetched);
    }

    /** One address or CIDR range per line ("#" comments); private, reserved and too-wide ranges left out. */
    static Ranges parse(String text) {
        List<long[]> found = new ArrayList<>();
        for (String raw : text.split("\n")) {
            String line = raw.trim();
            int comment = line.indexOf('#');
            if (comment >= 0) {
                line = line.substring(0, comment).trim();
            }
            if (line.isEmpty()) {
                continue;
            }
            int slash = line.indexOf('/');
            long start = ipv4(slash < 0 ? line : line.substring(0, slash));
            if (start < 0) {
                continue;
            }
            int prefix = 32;
            if (slash >= 0) {
                try {
                    prefix = Integer.parseInt(line.substring(slash + 1));
                } catch (NumberFormatException e) {
                    continue;
                }
            }
            if (prefix < WIDEST_PREFIX || prefix > 32) {
                continue;
            }
            long size = 1L << (32 - prefix);
            start = start & ~(size - 1) & 0xFFFFFFFFL;
            long end = start + size - 1;
            if (!IpBans.isPublic(text(start)) || !IpBans.isPublic(text(end))) {
                continue; // never a private or reserved network (a proxy, this machine)
            }
            found.add(new long[] {start, end});
        }
        found.sort(Comparator.comparingLong(r -> r[0]));
        List<long[]> merged = new ArrayList<>();
        for (long[] r : found) {
            long[] last = merged.isEmpty() ? null : merged.get(merged.size() - 1);
            if (last != null && r[0] <= last[1] + 1) {
                last[1] = Math.max(last[1], r[1]);
            } else {
                merged.add(new long[] {r[0], r[1]});
            }
        }
        long[] starts = new long[merged.size()];
        long[] ends = new long[merged.size()];
        for (int i = 0; i < merged.size(); i++) {
            starts[i] = merged.get(i)[0];
            ends[i] = merged.get(i)[1];
        }
        return new Ranges(starts, ends);
    }

    void use(Ranges ranges) {
        this.ranges = ranges;
        this.loadedAt = Instant.now();
    }

    /** An IPv4 address as a number, or -1. */
    static long ipv4(String ip) {
        if (ip == null) {
            return -1;
        }
        String[] parts = ip.trim().split("\\.");
        if (parts.length != 4) {
            return -1;
        }
        long value = 0;
        for (String part : parts) {
            if (part.isEmpty() || part.length() > 3 || !part.chars().allMatch(Character::isDigit)) {
                return -1;
            }
            int n = Integer.parseInt(part);
            if (n > 255) {
                return -1;
            }
            value = (value << 8) | n;
        }
        return value;
    }

    static String text(long address) {
        return ((address >> 24) & 255) + "." + ((address >> 16) & 255) + "." + ((address >> 8) & 255) + "." + (address & 255);
    }
}
