package com.nids.backend.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Component
public class JwtTokenProvider {

    /**
     * HMAC signing secret. Supplied via the NIDS_JWT_SECRET environment variable
     * (mapped to nids.jwt.secret). It is intentionally NOT hardcoded: a secret
     * committed to source can be read by anyone with repo/JAR access and used to
     * forge tokens for any user. Must be at least 32 bytes for HS256.
     *
     * If left blank (e.g. local dev), a random key is generated at startup. That
     * key lives only in memory, so existing sessions are invalidated on restart —
     * acceptable for dev, but production MUST set NIDS_JWT_SECRET.
     */
    @Value("${nids.jwt.secret:}")
    private String configuredSecret;

    @Value("${nids.jwt.expiration-ms:86400000}")
    private long jwtExpirationMs;

    private SecretKey jwtSecretKey;

    @PostConstruct
    void init() {
        String secret = configuredSecret == null ? "" : configuredSecret.trim();
        if (secret.isEmpty()) {
            // No secret provided — generate an ephemeral one so we never ship a
            // known/guessable key. Sessions won't survive a restart.
            this.jwtSecretKey = Keys.secretKeyFor(SignatureAlgorithm.HS256);
            System.err.println("[JwtTokenProvider] WARNING: NIDS_JWT_SECRET is not set. "
                    + "Generated a random in-memory signing key — existing sessions will be "
                    + "invalidated on every restart. Set NIDS_JWT_SECRET in production.");
        } else {
            byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
            if (keyBytes.length < 32) {
                throw new IllegalStateException(
                        "NIDS_JWT_SECRET must be at least 32 bytes (256 bits) for HS256; got "
                                + keyBytes.length + " bytes.");
            }
            this.jwtSecretKey = Keys.hmacShaKeyFor(keyBytes);
        }
    }

    public String generateToken(String username) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + jwtExpirationMs);

        return Jwts.builder()
                .setSubject(username)
                .setIssuedAt(now)
                .setExpiration(expiryDate)
                .signWith(jwtSecretKey)
                .compact();
    }

    public String getUsernameFromJWT(String token) {
        return Jwts.parserBuilder().setSigningKey(jwtSecretKey).build()
                .parseClaimsJws(token).getBody().getSubject();
    }

    public boolean validateToken(String authToken) {
        try {
            Jwts.parserBuilder().setSigningKey(jwtSecretKey).build().parseClaimsJws(authToken);
            return true;
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }
}
