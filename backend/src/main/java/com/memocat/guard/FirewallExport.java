package com.memocat.guard;

import com.memocat.auth.IpBans;
import com.memocat.domain.IpBan;
import com.memocat.repository.IpBanRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * The robots' bans, written to a file the server's firewall reads (deploy/scripts/firewall-sync.sh):
 * their packets are then dropped before reaching anything. Only sure robots (a trap door, a fake
 * credential, a decoy account, the world's lists), never failed passwords nor a refused device
 * (that may be one of us), and never more than 30 days there (a phone network's shared address
 * must not stay shut for a year: the app keeps refusing it itself). One line per address:
 * « ip until-epoch-seconds ». Written within a minute of a change, and every hour; off without a
 * file (MEMOCAT_GUARD_FIREWALL_FILE); a failure is only logged.
 */
@Component
public class FirewallExport {

    private static final Logger log = LoggerFactory.getLogger(FirewallExport.class);

    static final Duration LONGEST = Duration.ofDays(30);
    static final Duration REWRITE = Duration.ofHours(1);
    private static final List<String> ROBOTS = List.of("piège", "faux identifiant", "compte-leurre", "liste noire mondiale");

    private final IpBanRepository bans;
    private final Path file;
    private final Clock clock;
    private volatile boolean changed = true;
    private volatile Instant writtenAt;
    private volatile boolean failing;

    @Autowired
    public FirewallExport(IpBanRepository bans, @Value("${memocat.guard.firewall-file:}") String file) {
        this(bans, file, Clock.systemUTC());
    }

    FirewallExport(IpBanRepository bans, String file, Clock clock) {
        this.bans = bans;
        this.file = file == null || file.isBlank() ? null : Path.of(file.trim());
        this.clock = clock;
    }

    /** A ban given or lifted: the file is written again at the next minute. */
    @TransactionalEventListener(fallbackExecution = true)
    public void onBan(IpBans.Changed changed) {
        this.changed = true;
    }

    /** Every minute, when something changed (or once an hour, so ended bans leave). */
    @Scheduled(initialDelay = 30_000, fixedDelay = 60_000)
    public void flush() {
        Instant now = clock.instant();
        if (file == null || !(changed || writtenAt == null || writtenAt.isBefore(now.minus(REWRITE)))) {
            return;
        }
        changed = false;
        try {
            Path temporary = file.resolveSibling(file.getFileName() + ".tmp");
            Files.writeString(temporary, lines(bans.findAllByUntilAfter(now), now), StandardCharsets.UTF_8);
            Files.move(temporary, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            writtenAt = now;
            failing = false;
        } catch (IOException | RuntimeException e) {
            changed = true;
            if (!failing) { // said once, not every minute
                log.warn("Firewall file {} not written: {}", file, e.getMessage());
                failing = true;
            }
        }
    }

    /** The file's content: the robots' bans in force, each until its end or 30 days from now. */
    static String lines(List<IpBan> inForce, Instant now) {
        Instant longest = now.plus(LONGEST);
        StringBuilder out = new StringBuilder();
        for (IpBan ban : inForce) {
            if (isRobot(ban.getReason()) && now.isBefore(ban.getUntil())) {
                Instant until = ban.getUntil().isBefore(longest) ? ban.getUntil() : longest;
                out.append(ban.getIp()).append(' ').append(until.getEpochSecond()).append('\n');
            }
        }
        return out.toString();
    }

    static boolean isRobot(String reason) {
        return reason != null && ROBOTS.stream().anyMatch(reason::startsWith);
    }
}
