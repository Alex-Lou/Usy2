package com.memocat.auth;

import jakarta.servlet.AsyncContext;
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
import java.time.Duration;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The thorns, before anything else (even the login):
 * <ul>
 * <li>trap doors: paths that only robots looking for a weakness try (/wp-admin, /.env,
 * /phpmyadmin, anything .php…), none of them ours. Opening one is written down and bans the
 * address a week at least (see IpBans);</li>
 * <li>a banned address gets nothing, slowly: every answer waits {@link #STUCK} before it comes.
 * Waiting holds no server thread (an asynchronous answer), and at most {@link #MAX_STUCK} wait at
 * once: past that, the answer comes at once, so the thorns can never choke the app itself.</li>
 * </ul>
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class Thorns extends OncePerRequestFilter {

    static final Duration STUCK = Duration.ofSeconds(20);
    static final int MAX_STUCK = 64;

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
    private final Duration stuckFor;
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "thorns");
        t.setDaemon(true);
        return t;
    });
    private final AtomicInteger stuck = new AtomicInteger();

    @Autowired
    public Thorns(IpBans bans) {
        this(bans, STUCK);
    }

    Thorns(IpBans bans, Duration stuckFor) {
        this.bans = bans;
        this.stuckFor = stuckFor;
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response,
                                    @NonNull FilterChain chain) throws ServletException, IOException {
        String path = request.getRequestURI();
        if (isTrap(path)) {
            bans.trap(ClientInfo.from(request), path.length() > 100 ? path.substring(0, 100) : path);
            slowly(request, response, HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        String ip = request.getRemoteAddr();
        if (bans.isBanned(ip)) {
            bans.refusedOnce(ip);
            slowly(request, response, HttpServletResponse.SC_FORBIDDEN);
            return;
        }
        chain.doFilter(request, response);
    }

    static boolean isTrap(String path) {
        if (path == null || path.isEmpty()) {
            return false;
        }
        String p = path.toLowerCase(Locale.ROOT);
        int start = p.startsWith("/") ? 1 : 0;
        int slash = p.indexOf('/', start);
        String first = slash < 0 ? p.substring(start) : p.substring(start, slash);
        if (TRAP_SEGMENTS.contains(first)) {
            return true;
        }
        for (String ending : TRAP_ENDINGS) {
            if (p.endsWith(ending)) {
                return true;
            }
        }
        return false;
    }

    /** Answers {@code status}, empty, after {@link #STUCK} (at once if too many already wait). */
    private void slowly(HttpServletRequest request, HttpServletResponse response, int status) {
        if (stuck.incrementAndGet() > MAX_STUCK || !request.isAsyncSupported()) {
            stuck.decrementAndGet();
            response.setStatus(status);
            return;
        }
        AsyncContext context = request.startAsync(request, response);
        context.setTimeout(stuckFor.toMillis() + 10_000);
        timer.schedule(() -> {
            try {
                response.setStatus(status);
                context.complete();
            } catch (RuntimeException gone) {
                // the robot hung up first
            } finally {
                stuck.decrementAndGet();
            }
        }, stuckFor.toMillis(), TimeUnit.MILLISECONDS);
    }
}
