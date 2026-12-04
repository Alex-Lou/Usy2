package com.memocat.guard;

import com.memocat.auth.SecurityJournal;
import com.memocat.guard.ConsoleDtos.Count;
import com.memocat.guard.ConsoleDtos.Overview;
import com.memocat.guard.ConsoleDtos.ReportDto;
import com.memocat.guard.SecurityReport.Mail;
import com.memocat.guard.SecurityReport.Report;
import com.memocat.web.ContentValidationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * The security mails: the report every morning at 8 (the couple's time zone), and an alert when
 * something grave happens (a password changed, « tout déconnecter », one of our accounts locked, an
 * address banned, the server restarted). Alerts are gathered: one mail at most every {@link #GAP}, {@link #DAILY_CAP} a
 * day at most, so a storm of robots never floods the inbox.
 */
@Component
public class SecurityAlerts {

    static final Duration GAP = Duration.ofMinutes(10);
    static final int DAILY_CAP = 30;
    /** A report asked by hand: once a minute at most. */
    static final Duration ON_DEMAND = Duration.ofMinutes(1);

    private final SecurityMail mail;
    private final SecurityConsoleService console;
    private final ZoneId zone;
    private final Clock clock;

    private final Set<SecurityReport.Alert> pending = new LinkedHashSet<>();
    /** Someone waits to come in: the next flush does not wait for the gap. */
    private boolean urgent;
    private Instant lastAlert;
    private Instant lastOnDemand;
    private LocalDate day;
    private int sentToday;

    @Autowired
    public SecurityAlerts(SecurityMail mail, SecurityConsoleService console,
                          @Value("${memocat.timezone:Atlantic/Canary}") String zone) {
        this(mail, console, ZoneId.of(zone), Clock.systemUTC());
    }

    SecurityAlerts(SecurityMail mail, SecurityConsoleService console, ZoneId zone, Clock clock) {
        this.mail = mail;
        this.console = console;
        this.zone = zone;
        this.clock = clock;
    }

    /** The server (re)started: an update, or something to look at. Also proves the mail arrives. */
    @EventListener(ApplicationReadyEvent.class)
    public void onStart() {
        if (mail.enabled()) {
            synchronized (this) {
                pending.add(SecurityReport.startAlert(clock.instant(), zone));
            }
        }
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void onRecorded(SecurityJournal.Recorded recorded) {
        if (!mail.enabled()) {
            return;
        }
        SecurityReport.Alert alert = SecurityReport.alertOf(console.toDto(recorded.event()), zone);
        if (alert != null) {
            synchronized (this) {
                if (pending.size() < 50) {
                    pending.add(alert);
                }
                urgent |= alert.urgent();
            }
        }
    }

    /** Every minute: the alerts gathered, if the last mail is old enough, or at once when someone waits to come in. */
    @Scheduled(initialDelay = 60_000, fixedDelay = 60_000)
    public void flush() {
        List<SecurityReport.Alert> lines;
        Instant now = clock.instant();
        synchronized (this) {
            LocalDate today = LocalDate.ofInstant(now, zone);
            if (!today.equals(day)) {
                day = today;
                sentToday = 0;
            }
            if (pending.isEmpty() || sentToday >= DAILY_CAP
                    || (!urgent && lastAlert != null && now.isBefore(lastAlert.plus(GAP)))) {
                return;
            }
            lines = new ArrayList<>(pending);
            pending.clear();
            urgent = false;
            lastAlert = now;
            sentToday++;
        }
        Mail alert = SecurityReport.alert(lines, zone, now);
        mail.send(alert.subject(), alert.text(), alert.html());
    }

    @Scheduled(cron = "0 0 8 * * *", zone = "${memocat.timezone:Atlantic/Canary}")
    public void morning() {
        sendReport();
    }

    /** The report of the last 24 hours, now. @return false if mail is off or it did not go. */
    public boolean sendReport() {
        if (!mail.enabled()) {
            return false;
        }
        Instant now = clock.instant();
        Mail report = SecurityReport.daily(console.overview(), console.since(now.minus(Duration.ofDays(1))),
                console.bans(), zone, now);
        return mail.send(report.subject(), report.text(), report.html());
    }

    /** The report to read in the console (Memo Dash): the morning mail's words, over 24h (default) or 7d. */
    public ReportDto read(String period) {
        String p = period == null || period.isBlank() ? "24h" : period;
        Duration length = switch (p) {
            case "24h" -> Duration.ofDays(1);
            case "7d" -> Duration.ofDays(7);
            default -> throw new ContentValidationException("period must be one of 24h, 7d");
        };
        Instant now = clock.instant();
        Instant since = now.minus(length);
        Overview o = console.overview();
        SecurityReport.Totals t = console.totals(since);
        Report r = SecurityReport.report(p, o, t, console.since(since), console.bans(), zone, now);
        List<Count> counts = List.of(new Count("Réussies", t.success(), "ok"), new Count("Refusées", t.refused(), "refused"),
                new Count("Bloquées", t.blocked(), "blocked"));
        return new ReportDto(p, since, r.subject(), o.state(), o.summary(), r.figures(), counts, r.sections(), r.footer());
    }

    /** The report asked by hand (the console): once a minute at most. */
    public boolean sendReportOnDemand() {
        Instant now = clock.instant();
        synchronized (this) {
            if (lastOnDemand != null && now.isBefore(lastOnDemand.plus(ON_DEMAND))) {
                return false;
            }
            lastOnDemand = now;
        }
        return sendReport();
    }

    public boolean mailEnabled() {
        return mail.enabled();
    }

    synchronized List<SecurityReport.Alert> pending() {
        return List.copyOf(pending);
    }
}
