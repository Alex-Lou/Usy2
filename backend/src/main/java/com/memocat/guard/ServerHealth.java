package com.memocat.guard;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.security.Principal;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * 🩺 How the server is doing, for account n°1 (Réglages › Lenteurs): since when it runs, how often it
 * started in the last 24 hours (deployments and restarts after a crash), its memory. Each start is
 * written down (table server_start, 30 days).
 */
@RestController
public class ServerHealth {

    public record Health(Instant startedAt, long upSeconds, int startsLast24h, List<Instant> lastStarts,
                         long heapUsedMb, long heapMaxMb, long otherMb) {
    }

    private final JdbcTemplate jdbc;
    private final SecurityConsoleService console;

    public ServerHealth(JdbcTemplate jdbc, SecurityConsoleService console) {
        this.jdbc = jdbc;
        this.console = console;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void started() {
        jdbc.update("insert into server_start (at) values (?)", Timestamp.from(Instant.now()));
    }

    @Scheduled(cron = "0 50 4 * * *")
    public void forgetOld() {
        jdbc.update("delete from server_start where at < ?", Timestamp.from(Instant.now().minus(Duration.ofDays(30))));
    }

    @GetMapping("/api/security/health")
    public Health health(Principal principal) {
        console.requireGuardian(principal.getName());
        Instant started = Instant.ofEpochMilli(ManagementFactory.getRuntimeMXBean().getStartTime());
        Instant since = Instant.now().minus(Duration.ofDays(1));
        List<Instant> starts = jdbc.query("select at from server_start where at >= ? order by at desc limit 20",
                (rs, i) -> rs.getTimestamp(1).toInstant(), Timestamp.from(since));
        MemoryMXBean memory = ManagementFactory.getMemoryMXBean();
        long mb = 1024 * 1024;
        return new Health(started, Duration.between(started, Instant.now()).toSeconds(), starts.size(), starts,
                memory.getHeapMemoryUsage().getUsed() / mb, memory.getHeapMemoryUsage().getMax() / mb,
                memory.getNonHeapMemoryUsage().getUsed() / mb);
    }
}
