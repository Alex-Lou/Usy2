package com.memocat.auth;

import com.memocat.repository.TrustedDeviceRepository;
import com.memocat.security.TokenGate;
import jakarta.servlet.AsyncContext;
import jakarta.servlet.AsyncEvent;
import jakarta.servlet.AsyncListener;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The thorns, before anything else (even the login):
 * <ul>
 * <li>trap doors: paths that only robots looking for a weakness try (/wp-admin, /.env,
 * /phpmyadmin, anything .php…), none of them ours. Opening one is written down and bans the
 * address a week at least (see IpBans). It answers a fake page of the endless maze (Maze), or for a
 * « .env », a « config.php », AWS credentials, a fake file holding fake credentials (Honeytokens):
 * whoever then uses one is banned a year;</li>
 * <li>a request of one of our apps, connected (a valid connection token), always passes, and its
 * address becomes ours (IpBans#seenOurs: a VPN's exit, never banned, never shut at the firewall);</li>
 * <li>an address on the world's lists of bad addresses (BadAddresses) is banned at its first API
 * call, unless the request carries a connection token of ours (even run out, still renewable) or
 * a trusted device's key (one of our apps, logged in or logging in again: a list's mistake must
 * never lock us out). Never for the app's public files (the page, its scripts, its icons: anyone
 * may have them), so our app can load and then show its token;</li>
 * <li>a login stopped here, before its password, is told to the console when the name typed is one
 * of ours (IpBans#held): one of us held at the door must show;</li>
 * <li>without a connection token, an address may call the API {@link #ANONYMOUS_PER_MINUTE} times
 * a minute (logins, single-use downloads): past that, refused until the next minute. Our apps,
 * once logged in, always carry their token: never slowed;</li>
 * <li>a banned address gets nothing (or more of the maze), drop by drop: a few bytes every
 * {@link #DRIP_EVERY}, for {@link #DRIP_FOR}. Unless the request comes from one of our devices
 * (its connection token, or a trusted device's key when logging in again): ours always pass.</li>
 * </ul>
 * Dripping holds no server thread (an asynchronous answer), and at most {@link #MAX_HELD} robots
 * are held at once: past that, the answer comes at once, so the thorns can never choke the app.
 * Nothing is ever sent back but these pages: no attack on the visitor's machine.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class Thorns extends OncePerRequestFilter {

    static final Duration DRIP_EVERY = Duration.ofSeconds(5);
    static final Duration DRIP_FOR = Duration.ofMinutes(3);
    static final int MAX_HELD = 48;
    static final int ANONYMOUS_PER_MINUTE = 60;
    /** Sent by our apps when logging in: the device's secret (as in the login's body). */
    static final String DEVICE_HEADER = "X-Memocat-Device";
    static final String FORBIDDEN = "<!doctype html><html><body><h1>403 Forbidden</h1></body></html>\n";
    static final String LOGIN = "/api/auth/login";
    /** Set on one of our logins stopped here and let through: why it was stopped (AuthService asks Ilya). */
    public static final String HELD = "memocat.held";
    /** Logins stopped here and let through for their password, at most, a minute (each costs a bcrypt). */
    static final int LET_THROUGH_PER_MINUTE = 10;
    /** The name in a login's body (JSON): read only on a login refused here, never passed on. */
    private static final Pattern USERNAME = Pattern.compile("\"username\"\\s*:\\s*\"([^\"\\\\]{1,64})\"");
    private static final int MAX_BODY = 4096;

    /** First path segments only robots try. */
    static final Set<String> TRAP_SEGMENTS = Set.of(
            "wp-admin", "wp-login.php", "wp-content", "wp-includes", "wordpress", "xmlrpc.php",
            ".env", ".git", ".svn", ".aws", ".ssh", ".ds_store", ".htaccess", ".htpasswd",
            "phpmyadmin", "pma", "myadmin", "admin", "administrator", "server-status", "actuator",
            "cgi-bin", "boaform", "hnap1", "vendor", "solr", "owa", "autodiscover", "manager",
            "backup", "backups", "config", "shell", "console");
    /** Endings no file of ours has. */
    static final Set<String> TRAP_ENDINGS = Set.of(".php", ".asp", ".aspx", ".jsp", ".cgi", ".sql", ".bak");

    private final IpBans bans;
    private final BadAddresses bad;
    private final TokenGate tokens;
    private final Honeytokens honey;
    private final ThornStats stats;
    private final TrustedDeviceRepository trusted;
    private final Duration dripEvery;
    private final Duration dripFor;
    /** Per public address: the minute and how many token-less API calls in it. */
    private final Map<String, long[]> anonymous = new ConcurrentHashMap<>();
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "thorns");
        t.setDaemon(true);
        return t;
    });
    private final AtomicInteger held = new AtomicInteger();

    @Autowired
    public Thorns(IpBans bans, BadAddresses bad, TokenGate tokens, Honeytokens honey, ThornStats stats,
                  TrustedDeviceRepository trusted) {
        this(bans, bad, tokens, honey, stats, trusted, DRIP_EVERY, DRIP_FOR);
    }

    Thorns(IpBans bans, BadAddresses bad, TokenGate tokens, Honeytokens honey, ThornStats stats,
           TrustedDeviceRepository trusted, Duration dripEvery, Duration dripFor) {
        this.bans = bans;
        this.bad = bad;
        this.tokens = tokens;
        this.honey = honey;
        this.stats = stats;
        this.trusted = trusted;
        this.dripEvery = dripEvery;
        this.dripFor = dripFor;
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response,
                                    @NonNull FilterChain chain) throws ServletException, IOException {
        String path = request.getRequestURI();
        String ip = request.getRemoteAddr();
        if (honey.inAuthorization(request.getHeader("Authorization"))) {
            bans.honeytoken(ClientInfo.from(request), "en-tête Authorization");
            drip(request, response, HttpServletResponse.SC_FORBIDDEN, FORBIDDEN, "text/html");
            return;
        }
        if (isTrap(path)) {
            if (bans.isBanned(ip)) {
                bans.refusedOnce(ip); // wandering in the maze: counted, not written down again
            } else {
                bans.trap(ClientInfo.from(request), path.length() > 100 ? path.substring(0, 100) : path);
            }
            String bait = honey.fileFor(path);
            stats.page();
            drip(request, response, HttpServletResponse.SC_OK, bait != null ? bait : Maze.page(path),
                    bait != null ? "text/plain" : "text/html");
            return;
        }
        if (ours(request)) {
            bans.seenOurs(ip); // one of our devices, connected: its address is ours (a VPN's exit)
            chain.doFilter(request, response);
            return;
        }
        if (bans.isBanned(ip)) {
            if (trustedDevice(request)) {
                chain.doFilter(request, response); // one of our devices, from an address a robot shares
                return;
            }
            HttpServletRequest login = held(request, "adresse bannie");
            if (login != null) {
                chain.doFilter(login, response); // one of ours: her password decides whether Ilya is asked
                return;
            }
            bans.refusedOnce(ip);
            drip(request, response, HttpServletResponse.SC_FORBIDDEN, FORBIDDEN, "text/html");
            return;
        }
        // Never one of our devices, even one whose connection ran out: a list's mistake must never lock us out.
        if (path.startsWith("/api/") && bad.contains(ip) && !renewable(request) && !trustedDevice(request)
                && bans.ban(ClientInfo.from(request), "liste noire mondiale", Duration.ofDays(1), 1) != null) {
            HttpServletRequest login = held(request, "liste noire mondiale");
            if (login != null) {
                chain.doFilter(login, response);
                return;
            }
            drip(request, response, HttpServletResponse.SC_FORBIDDEN, FORBIDDEN, "text/html");
            return;
        }
        if (path.startsWith("/api/") && request.getHeader("Authorization") == null && tooManyAnonymous(ip)) {
            HttpServletRequest login = held(request, "trop d'appels sans connexion");
            if (login != null) {
                chain.doFilter(login, response);
                return;
            }
            response.setStatus(429);
            return;
        }
        chain.doFilter(request, response);
    }

    /**
     * A login stopped here, before its password: the console is told when it was one of ours, and
     * then (a few a minute at most) it goes on to its password, marked {@link #HELD} with why: the
     * request to pass on (its body kept), or null when it ends here.
     */
    private HttpServletRequest held(HttpServletRequest request, String why) {
        byte[] body = loginBody(request);
        String name = body == null ? null : typedName(body);
        if (name == null || !bans.held(ClientInfo.from(request), name, why) || !letThrough()) {
            return null;
        }
        request.setAttribute(HELD, why);
        return new KeptBody(request, body);
    }

    /** A login's body (it is read here: the request then ends here, or goes on with it kept), or null. */
    static byte[] loginBody(HttpServletRequest request) {
        if (!"POST".equals(request.getMethod()) || !LOGIN.equals(request.getRequestURI())) {
            return null;
        }
        try {
            byte[] body = request.getInputStream().readNBytes(MAX_BODY + 1);
            return body.length > MAX_BODY ? null : body;
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    /** The name typed in a login's body, or null. */
    static String typedName(byte[] body) {
        Matcher m = USERNAME.matcher(new String(body, StandardCharsets.UTF_8));
        return m.find() ? m.group(1) : null;
    }

    /** The name typed in a login (its body is read), or null. */
    static String typedName(HttpServletRequest request) {
        byte[] body = loginBody(request);
        return body == null ? null : typedName(body);
    }

    private final AtomicInteger letThrough = new AtomicInteger();
    private volatile long letThroughMinute;

    /** At most {@link #LET_THROUGH_PER_MINUTE} a minute: a robot typing her name cannot make the server work for nothing. */
    private boolean letThrough() {
        long minute = System.currentTimeMillis() / 60_000;
        if (minute != letThroughMinute) {
            letThroughMinute = minute;
            letThrough.set(0);
        }
        return letThrough.incrementAndGet() <= LET_THROUGH_PER_MINUTE;
    }

    /** A request whose body was read here, passed on with it. */
    static final class KeptBody extends jakarta.servlet.http.HttpServletRequestWrapper {
        private final byte[] body;

        KeptBody(HttpServletRequest request, byte[] body) {
            super(request);
            this.body = body;
        }

        @Override
        public jakarta.servlet.ServletInputStream getInputStream() {
            java.io.ByteArrayInputStream in = new java.io.ByteArrayInputStream(body);
            return new jakarta.servlet.ServletInputStream() {
                @Override
                public int read() {
                    return in.read();
                }

                @Override
                public int read(byte[] b, int off, int len) {
                    return in.read(b, off, len);
                }

                @Override
                public boolean isFinished() {
                    return in.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(jakarta.servlet.ReadListener listener) {
                    throw new UnsupportedOperationException();
                }
            };
        }

        @Override
        public java.io.BufferedReader getReader() {
            return new java.io.BufferedReader(new java.io.InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
        }

        @Override
        public int getContentLength() {
            return body.length;
        }

        @Override
        public long getContentLengthLong() {
            return body.length;
        }
    }

    /** The request carries a valid connection token (one of our apps). */
    private boolean ours(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        return header != null && header.startsWith("Bearer ") && tokens.authenticate(header.substring(7)).isPresent();
    }

    /** The request carries a token of ours that ran out but may still be renewed (our app, before it renews). */
    private boolean renewable(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        return header != null && header.startsWith("Bearer ")
                && tokens.renewable(header.substring(7), AuthService.RENEW_WITHIN).isPresent();
    }

    /** The request carries one of our trusted devices' key (our apps send it when logging in again). */
    private boolean trustedDevice(HttpServletRequest request) {
        String secret = request.getHeader(DEVICE_HEADER);
        return secret != null && secret.length() >= 32 && secret.length() <= 100
                && trusted.existsBySecretHash(Devices.hash(secret));
    }

    /** Over {@link #ANONYMOUS_PER_MINUTE} token-less API calls this minute (public addresses only). */
    boolean tooManyAnonymous(String ip) {
        if (!IpBans.isPublic(ip)) {
            return false;
        }
        long minute = System.currentTimeMillis() / 60_000;
        if (anonymous.size() > 10_000) {
            anonymous.entrySet().removeIf(e -> e.getValue()[0] != minute);
        }
        long[] counter = anonymous.compute(ip, (k, c) -> c == null || c[0] != minute ? new long[] {minute, 1} : new long[] {minute, c[1] + 1});
        return counter[1] > ANONYMOUS_PER_MINUTE;
    }

    static boolean isTrap(String path) {
        if (path == null || path.isEmpty()) {
            return false;
        }
        String p = path.toLowerCase(Locale.ROOT);
        int start = p.startsWith("/") ? 1 : 0;
        int slash = p.indexOf('/', start);
        String first = slash < 0 ? p.substring(start) : p.substring(start, slash);
        if (TRAP_SEGMENTS.contains(first) || first.startsWith(".env")) { // .env.local, .env.production…
            return true;
        }
        for (String ending : TRAP_ENDINGS) {
            if (p.endsWith(ending)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Answers {@code body} drop by drop: a little at once (so the robot keeps waiting), then a little
     * every {@link #DRIP_EVERY} until {@link #DRIP_FOR} is over; all at once if too many are held.
     */
    private void drip(HttpServletRequest request, HttpServletResponse response, int status, String body, String type)
            throws IOException {
        response.setStatus(status);
        response.setContentType(type + ";charset=UTF-8");
        int ticks = (int) Math.max(1, dripFor.toMillis() / Math.max(1, dripEvery.toMillis()));
        byte[] bytes = padded(body.getBytes(StandardCharsets.UTF_8), ticks);
        if (held.incrementAndGet() > MAX_HELD || !request.isAsyncSupported()) {
            held.decrementAndGet();
            response.getOutputStream().write(bytes);
            return;
        }
        int chunk = (bytes.length + ticks - 1) / ticks;
        long started = System.nanoTime();
        AtomicBoolean done = new AtomicBoolean();
        AtomicReference<ScheduledFuture<?>> task = new AtomicReference<>();
        AsyncContext context = request.startAsync(request, response);
        context.setTimeout(dripFor.toMillis() + 30_000);
        Runnable release = () -> {
            if (done.compareAndSet(false, true)) {
                ScheduledFuture<?> t = task.get();
                if (t != null) {
                    t.cancel(false);
                }
                held.decrementAndGet();
                stats.held(TimeUnit.NANOSECONDS.toSeconds(System.nanoTime() - started));
            }
        };
        context.addListener(new AsyncListener() {
            @Override
            public void onComplete(AsyncEvent event) {
                release.run();
            }

            @Override
            public void onTimeout(AsyncEvent event) {
                release.run();
            }

            @Override
            public void onError(AsyncEvent event) {
                release.run();
            }

            @Override
            public void onStartAsync(AsyncEvent event) {
                // nothing
            }
        });
        int[] sent = {0};
        task.set(timer.scheduleWithFixedDelay(() -> {
            if (done.get()) {
                return;
            }
            try {
                int end = Math.min(bytes.length, sent[0] + chunk);
                OutputStream out = response.getOutputStream();
                out.write(bytes, sent[0], end - sent[0]);
                out.flush();
                sent[0] = end;
                if (end >= bytes.length) {
                    context.complete();
                    release.run();
                }
            } catch (IOException | RuntimeException gone) {
                // the robot hung up
                try {
                    context.complete();
                } catch (RuntimeException ignored) {
                    // already over
                }
                release.run();
            }
        }, 0, dripEvery.toMillis(), TimeUnit.MILLISECONDS));
    }

    /** At least one byte per tick: blank lines before a short body (harmless in HTML and in a fake file). */
    static byte[] padded(byte[] body, int ticks) {
        if (body.length >= ticks) {
            return body;
        }
        byte[] out = new byte[ticks];
        int pad = ticks - body.length;
        Arrays.fill(out, 0, pad, (byte) '\n');
        System.arraycopy(body, 0, out, pad, body.length);
        return out;
    }
}
