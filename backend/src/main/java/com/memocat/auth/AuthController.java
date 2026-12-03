package com.memocat.auth;

import com.memocat.auth.dto.ChangePasswordRequest;
import com.memocat.auth.dto.LoginRequest;
import com.memocat.auth.dto.LoginResponse;
import com.memocat.auth.dto.UserDto;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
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

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        return authService.login(request.username(), request.password(), ClientInfo.from(http));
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
