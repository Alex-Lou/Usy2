package com.memocat.guard;

import com.memocat.guard.ConsoleDtos.BanDto;
import com.memocat.guard.ConsoleDtos.EventPage;
import com.memocat.guard.ConsoleDtos.Overview;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

/** The security console (WuOS), for account n°1 alone: 403 for any other. */
@RestController
@RequestMapping("/api/security")
public class SecurityConsoleController {

    private final SecurityConsoleService console;

    public SecurityConsoleController(SecurityConsoleService console) {
        this.console = console;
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

    @GetMapping("/bans")
    public List<BanDto> bans(Principal principal) {
        console.requireGuardian(principal.getName());
        return console.bans();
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
