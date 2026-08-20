package com.pharmatrust.security;

import com.pharmatrust.model.User;
import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
public class JwtService {

    private final PrivateKey privateKey;
    private final PublicKey publicKey;
    private final StringRedisTemplate redis;
    private final long expiryMinutes;

    public JwtService(
            @Value("${app.jwt.expiry-minutes:15}") long expiryMinutes,
            StringRedisTemplate redis) throws Exception {
        this.expiryMinutes = expiryMinutes;
        this.redis = redis;
        // In production these come from Kubernetes Secrets (PEM files)
        // For dev, generate ephemeral key pair
        var kpg = java.security.KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        var kp = kpg.generateKeyPair();
        this.privateKey = kp.getPrivate();
        this.publicKey  = kp.getPublic();
    }

    public String generateToken(User user) {
        String jti = UUID.randomUUID().toString();
        Instant now = Instant.now();
        return Jwts.builder()
                .id(jti)
                .subject(user.getId().toString())
                .claim("email", user.getEmail())
                .claim("role", user.getRole().name())
                .claim("mspId", user.getMspId())
                .claim("orgId", user.getOrganisation() != null ? user.getOrganisation().getId().toString() : null)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(expiryMinutes * 60)))
                .signWith(privateKey, Jwts.SIG.RS256)
                .compact();
    }

    public Claims validateToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(publicKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();

        // Check if JTI is in revocation list
        String jti = claims.getId();
        if (jti != null && Boolean.TRUE.equals(redis.hasKey("session:revoked:" + jti))) {
            throw new JwtException("Token has been revoked");
        }
        return claims;
    }

    public void revokeToken(String jti) {
        redis.opsForValue().set("session:revoked:" + jti, "1", expiryMinutes, TimeUnit.MINUTES);
    }

    public String extractJti(String token) {
        try {
            return Jwts.parser().verifyWith(publicKey).build()
                    .parseSignedClaims(token).getPayload().getId();
        } catch (Exception e) {
            return null;
        }
    }
}
