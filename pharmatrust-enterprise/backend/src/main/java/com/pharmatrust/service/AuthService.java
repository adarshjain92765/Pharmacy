package com.pharmatrust.service;

import com.pharmatrust.dto.auth.*;
import com.pharmatrust.model.*;
import com.pharmatrust.repository.*;
import com.pharmatrust.security.JwtService;
import dev.samstevens.totp.code.*;
import dev.samstevens.totp.secret.DefaultSecretGenerator;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final OrganisationRepository orgRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuditService auditService;
    private final EncryptionService encryptionService;
    private final StringRedisTemplate redis;

    private static final int MAX_LOGIN_ATTEMPTS = 5;
    private static final long BLOCK_DURATION_MINUTES = 15;
    private static final long ATTEMPT_WINDOW_MINUTES = 10;

    @Transactional
    public AuthResponse register(RegisterRequest req, String ipAddress) {
        if (userRepository.existsByEmail(req.getEmail().toLowerCase())) {
            throw new IllegalArgumentException("Email already registered");
        }

        // Create or find organisation
        Organisation org = null;
        if (req.getOrganisationName() != null && !req.getOrganisationName().isBlank()) {
            org = Organisation.builder()
                    .name(req.getOrganisationName())
                    .type(mapRoleToOrgType(req.getRole()))
                    .mspId(generateMspId(req.getOrganisationName()))
                    .status(Organisation.OrgStatus.PENDING)
                    .region(req.getRegion())
                    .licenseNo(req.getLicenseNo())
                    .build();
            org = orgRepository.save(org);
        }

        User user = User.builder()
                .name(req.getName())
                .email(req.getEmail().toLowerCase())
                .passwordHash(passwordEncoder.encode(req.getPassword()))
                .role(req.getRole())
                .organisation(org)
                .mspId(org != null ? org.getMspId() : null)
                .isActive(true)
                .build();

        user = userRepository.save(user);
        auditService.log(user.getId(), user.getRole().name(), "USER_REGISTER",
                "USER", user.getId().toString(), "SUCCESS", ipAddress, null);

        String token = jwtService.generateToken(user);
        return buildAuthResponse(user, token);
    }

    @Transactional
    public AuthResponse login(LoginRequest req, String ipAddress) {
        checkIpBlock(ipAddress);

        User user = userRepository.findByEmail(req.getEmail().toLowerCase())
                .orElseThrow(() -> {
                    recordFailedAttempt(ipAddress);
                    return new IllegalArgumentException("Invalid credentials");
                });

        if (!user.isActive()) {
            throw new IllegalStateException("Account is suspended");
        }

        if (!passwordEncoder.matches(req.getPassword(), user.getPasswordHash())) {
            recordFailedAttempt(ipAddress);
            auditService.log(user.getId(), user.getRole().name(), "LOGIN_FAILED",
                    "USER", user.getId().toString(), "FAILED", ipAddress, null);
            throw new IllegalArgumentException("Invalid credentials");
        }

        // MFA check
        if (user.isMfaEnabled()) {
            if (req.getTotpCode() == null || req.getTotpCode().isBlank()) {
                return AuthResponse.builder().mfaRequired(true).build();
            }
            verifyTotp(user, req.getTotpCode());
        }

        // Clear failed attempts
        redis.delete("login:fail:" + ipAddress);

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);

        String token = jwtService.generateToken(user);
        auditService.log(user.getId(), user.getRole().name(), "LOGIN_SUCCESS",
                "USER", user.getId().toString(), "SUCCESS", ipAddress, null);

        return buildAuthResponse(user, token);
    }

    public void logout(String jti, String userId, String ipAddress) {
        if (jti != null) {
            jwtService.revokeToken(jti);
        }
        auditService.log(null, null, "LOGOUT", "USER", userId, "SUCCESS", ipAddress, null);
    }

    // ─── MFA ────────────────────────────────────────────────────────
    @Transactional
    public String setupMfa(User user) throws Exception {
        String secret = new DefaultSecretGenerator().generate();
        byte[] encrypted = encryptionService.encrypt(secret.getBytes());
        user.setTotpSecretEnc(encrypted);
        user.setMfaEnabled(true);
        userRepository.save(user);
        return "otpauth://totp/PharmaTrust:" + user.getEmail() + "?secret=" + secret + "&issuer=PharmaTrust";
    }

    // ─── HELPERS ────────────────────────────────────────────────────
    private void checkIpBlock(String ip) {
        if (Boolean.TRUE.equals(redis.hasKey("login:block:" + ip))) {
            throw new IllegalStateException("Too many failed attempts. Try again in 15 minutes.");
        }
    }

    private void recordFailedAttempt(String ip) {
        Long count = redis.opsForValue().increment("login:fail:" + ip);
        redis.expire("login:fail:" + ip, ATTEMPT_WINDOW_MINUTES, TimeUnit.MINUTES);
        if (count != null && count >= MAX_LOGIN_ATTEMPTS) {
            redis.opsForValue().set("login:block:" + ip, "1", BLOCK_DURATION_MINUTES, TimeUnit.MINUTES);
            redis.delete("login:fail:" + ip);
        }
    }

    private void verifyTotp(User user, String code) {
        try {
            byte[] decrypted = encryptionService.decrypt(user.getTotpSecretEnc());
            String secret = new String(decrypted);
            DefaultCodeGenerator gen = new DefaultCodeGenerator();
            DefaultCodeVerifier verifier = new DefaultCodeVerifier(gen, new SystemTimeProvider());
            verifier.setAllowedTimePeriodDiscrepancy(1);
            if (!verifier.isValidCode(secret, code)) {
                throw new IllegalArgumentException("Invalid MFA code");
            }
        } catch (Exception e) {
            throw new IllegalArgumentException("MFA verification failed: " + e.getMessage());
        }
    }

    private AuthResponse buildAuthResponse(User user, String token) {
        return AuthResponse.builder()
                .accessToken(token)
                .tokenType("Bearer")
                .expiresIn(15 * 60L)
                .mfaRequired(false)
                .user(AuthResponse.UserInfo.builder()
                        .id(user.getId())
                        .name(user.getName())
                        .email(user.getEmail())
                        .role(user.getRole().name())
                        .mspId(user.getMspId())
                        .organisationName(user.getOrganisation() != null ? user.getOrganisation().getName() : null)
                        .mfaEnabled(user.isMfaEnabled())
                        .build())
                .build();
    }

    private Organisation.OrgType mapRoleToOrgType(User.Role role) {
        return switch (role) {
            case MANUFACTURER     -> Organisation.OrgType.MANUFACTURER;
            case CF_AGENT         -> Organisation.OrgType.CF_AGENT;
            case DISTRIBUTOR      -> Organisation.OrgType.DISTRIBUTOR;
            case MEDICAL_STORE    -> Organisation.OrgType.MEDICAL_STORE;
            case DRUG_INSPECTOR   -> Organisation.OrgType.INSPECTOR_BODY;
            case GOVERNMENT_ADMIN -> Organisation.OrgType.GOVERNMENT;
            default               -> Organisation.OrgType.MANUFACTURER;
        };
    }

    private String generateMspId(String orgName) {
        return orgName.replaceAll("[^a-zA-Z0-9]", "") + "MSP";
    }
}
