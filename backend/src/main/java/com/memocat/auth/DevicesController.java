package com.memocat.auth;

import com.memocat.auth.dto.DeviceDtos.ApproveRequest;
import com.memocat.auth.dto.DeviceDtos.ApproveResponse;
import com.memocat.security.TokenGate;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/** « Mes appareils » and the requests to decide (see {@link Devices}). */
@RestController
@RequestMapping("/api/devices")
public class DevicesController {

    private final Devices devices;
    private final TokenGate tokenGate;

    public DevicesController(Devices devices, TokenGate tokenGate) {
        this.devices = devices;
        this.tokenGate = tokenGate;
    }

    @GetMapping
    public Devices.View list(Principal principal, HttpServletRequest http) {
        return devices.list(principal.getName(), tokenGate.deviceOf(http.getHeader("Authorization")));
    }

    @PostMapping("/requests/{id}/approve")
    public ApproveResponse approve(Principal principal, @PathVariable long id, @Valid @RequestBody ApproveRequest request) {
        Devices.Decision decision = devices.approve(principal.getName(), id, request.code());
        return new ApproveResponse(decision == Devices.Decision.APPROVED ? "approved" : "wrong-number");
    }

    /** « Ce n'est pas moi » : refused, and its address banned for 7 days. */
    @PostMapping("/requests/{id}/refuse")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void refuse(Principal principal, @PathVariable long id) {
        devices.refuse(principal.getName(), id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(Principal principal, @PathVariable long id) {
        devices.remove(principal.getName(), id);
    }
}
