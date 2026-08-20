package com.pharmatrust.controller;

import com.pharmatrust.dto.auth.*;
import com.pharmatrust.model.User;
import com.pharmatrust.repository.UserRepository;
import com.pharmatrust.security.PharmaAuthDetails;
import com.pharmatrust.service.AuthService;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final UserRepository userRepository;

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest req,
                                                  HttpServletRequest request) {
        AuthResponse resp = authService.register(req, request.getRemoteAddr());
        return ResponseEntity.status(201).body(resp);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest req,
                                               HttpServletRequest request,
                                               HttpServletResponse response) {
        AuthResponse resp = authService.login(req, request.getRemoteAddr());
        if (!resp.isMfaRequired()) {
            // Set HttpOnly refresh token cookie
            Cookie cookie = new Cookie("refreshToken", resp.getAccessToken());
            cookie.setHttpOnly(true);
            cookie.setSecure(request.isSecure());
            cookie.setPath("/api/v1/auth");
            cookie.setMaxAge(7 * 24 * 60 * 60);
            response.addCookie(cookie);
        }
        return ResponseEntity.ok(resp);
    }

    @PostMapping("/logout")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> logout(Authentication auth, HttpServletRequest request) {
        if (auth != null && auth.getDetails() instanceof PharmaAuthDetails details) {
            String jti = details.getClaims().getId();
            authService.logout(jti, details.getUserId().toString(), request.getRemoteAddr());
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/mfa/setup")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<String> setupMfa(Authentication auth) throws Exception {
        UUID userId = (UUID) auth.getPrincipal();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        String uri = authService.setupMfa(user);
        return ResponseEntity.ok(uri);
    }

    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<AuthResponse.UserInfo> me(Authentication auth) {
        UUID userId = (UUID) auth.getPrincipal();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        return ResponseEntity.ok(AuthResponse.UserInfo.builder()
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .role(user.getRole().name())
                .mspId(user.getMspId())
                .organisationName(user.getOrganisation() != null ? user.getOrganisation().getName() : null)
                .mfaEnabled(user.isMfaEnabled())
                .build());
    }
}
