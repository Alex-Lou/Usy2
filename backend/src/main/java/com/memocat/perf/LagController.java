package com.memocat.perf;

import com.memocat.guard.SecurityConsoleService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/** ⏱ The app's freezes: told by our apps (each its own), read by WuOS's console (account n°1 alone). */
@RestController
public class LagController {

    private final LagService lags;
    private final SecurityConsoleService console;

    public LagController(LagService lags, SecurityConsoleService console) {
        this.lags = lags;
        this.console = console;
    }

    @PostMapping("/api/perf/lags")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void report(Principal principal, @RequestBody(required = false) LagService.Report report) {
        lags.report(principal.getName(), report);
    }

    @GetMapping("/api/security/lags")
    public LagService.Summary summary(Principal principal, @RequestParam(required = false) Integer days) {
        console.requireGuardian(principal.getName());
        return lags.summary(days);
    }
}
