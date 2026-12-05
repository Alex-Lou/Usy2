package com.memocat.auth;

import com.memocat.auth.dto.ChangePasswordRequest;
import com.memocat.auth.dto.DeviceDtos.AdoptRequest;
import com.memocat.auth.dto.DeviceDtos.AdoptResponse;
import com.memocat.auth.dto.DeviceDtos.TrapAnswer;
import com.memocat.auth.dto.DeviceDtos.WaitRequest;
import com.memocat.auth.dto.DeviceDtos.WaitResponse;
import com.memocat.auth.dto.LoginRequest;
import com.memocat.auth.dto.LoginResponse;
import com.memocat.auth.dto.UserDto;
import com.memocat.web.ContentValidationException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    /** 200 with the connection on a trusted device; 202 with a number to show on any other (see Devices). */
    @PostMapping("/login")
    public ResponseEntity<Object> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        Object held = http.getAttribute(Thorns.HELD); // stopped at the door, let through for her password (auth/Thorns)
        AuthService.LoginOutcome outcome = authService.login(request.username(), request.password(), request.key(),
                request.name(), ClientInfo.from(http), held instanceof String why ? why : null);
        return outcome.pending() != null
                ? ResponseEntity.status(HttpStatus.ACCEPTED).body(outcome.pending())
                : ResponseEntity.ok(outcome.login());
    }

    /** The new device asks, every few seconds, whether it was let in. */
    @PostMapping("/device-requests/wait")
    public WaitResponse waitForApproval(@Valid @RequestBody WaitRequest request, HttpServletRequest http) {
        return authService.waitForApproval(request.secret(), ClientInfo.from(http));
    }

    /** A device logged in from before trusted devices: trusted from now on. */
    @PostMapping("/device/adopt")
    public AdoptResponse adopt(Principal principal, @Valid @RequestBody AdoptRequest request, HttpServletRequest http) {
        return authService.adopt(principal.getName(), http.getHeader("Authorization"), request.app(),
                ClientInfo.from(http));
    }

    /** The trap's questions: every answer written down, none ever right. */
    @PostMapping("/challenge")
    public void challenge(@Valid @RequestBody TrapAnswer request, HttpServletRequest http) {
        authService.trapAnswer(request.username(), request.question(), request.answer(), ClientInfo.from(http));
        throw new ContentValidationException("Réponse incorrecte.");
    }

    /**
     * A trusted device renews its connection by itself: its token (even run out, see
     * AuthService#renew) in Authorization, its secret in X-Memocat-Device. 401: the password then.
     */
    @PostMapping("/renew")
    public LoginResponse renew(HttpServletRequest http) {
        String authorization = http.getHeader("Authorization");
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            throw new BadCredentialsException("Connexion expirée");
        }
        return authService.renew(authorization.substring(7), http.getHeader(Thorns.DEVICE_HEADER));
    }

    @PostMapping("/logout-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logoutAll(Principal principal, HttpServletRequest http) {
        authService.logoutEverywhere(principal.getName(), ClientInfo.from(http));
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(Principal principal, @Valid @RequestBody ChangePasswordRequest request,
                               HttpServletRequest http) {
        authService.changePassword(principal.getName(), request.currentPassword(), request.newPassword(),
                ClientInfo.from(http));
    }

    @GetMapping("/me")
    public UserDto me(Principal principal) {
        return authService.currentUser(principal.getName());
    }
}
