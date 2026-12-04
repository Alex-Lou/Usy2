package com.memocat.guard;

import com.memocat.guard.ConsoleDtos.BanDto;
import com.memocat.guard.ConsoleDtos.EventPage;
import com.memocat.guard.ConsoleDtos.Overview;
import com.memocat.guard.ConsoleDtos.ReportDto;
import com.memocat.guard.ConsoleDtos.Stops;
import com.memocat.web.ConflictException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;
import java.util.Map;

/** The security console (WuOS), for account n°1 alone: 403 for any other. */
@RestController
@RequestMapping("/api/security")
public class SecurityConsoleController {

    private final SecurityConsoleService console;
    private final SecurityAlerts alerts;

    public SecurityConsoleController(SecurityConsoleService console, SecurityAlerts alerts) {
        this.console = console;
        this.alerts = alerts;
    }

    @GetMapping("/overview")
    public Overview overview(Principal principal) {
        console.requireGuardian(principal.getName());
        return console.overview();
    }

    @GetMapping("/events")
    public EventPage events(Principal principal,
                            @RequestParam(required = false) Long before,
                            @RequestParam(required = false) Integer limit,
                            @RequestParam(required = false) String severity) {
        console.requireGuardian(principal.getName());
        return console.events(before, limit, severity);
    }

    /** Where they stopped in the maze: ?period=1h | 24h (default) | 7d. */
    @GetMapping("/stops")
    public Stops stops(Principal principal, @RequestParam(required = false) String period) {
        console.requireGuardian(principal.getName());
        return console.stops(period);
    }

    @GetMapping("/bans")
    public List<BanDto> bans(Principal principal) {
        console.requireGuardian(principal.getName());
        return console.bans();
    }

    /** The report to read (Memo Dash): ?period=24h (default) | 7d, the words of the morning mail. */
    @GetMapping("/report")
    public ReportDto readReport(Principal principal, @RequestParam(required = false) String period) {
        console.requireGuardian(principal.getName());
        return alerts.read(period);
    }

    /** The daily report, now (once a minute at most): to check the mail arrives. */
    @PostMapping("/report")
    public Map<String, Boolean> report(Principal principal) {
        console.requireGuardian(principal.getName());
        if (!alerts.mailEnabled()) {
            throw new ConflictException("Le mail n'est pas réglé sur le serveur (MEMOCAT_REPORT_TO).");
        }
        return Map.of("sent", alerts.sendReportOnDemand());
    }

    @DeleteMapping("/bans/{ip:.+}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void lift(Principal principal, @PathVariable String ip) {
        console.requireGuardian(principal.getName());
        if (!console.lift(ip)) {
            throw new ResourceNotFoundException("No ban in force for this address");
        }
    }
}
