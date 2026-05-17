package com.nids.backend.service;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory device-pairing registry. An unattended agent calls {@code init()}
 * with a short user-facing code; the dashboard user calls {@code claim()} with
 * the same code while authenticated, binding their account's API key to that
 * pairing; the agent then polls and receives the key.
 *
 * Entries live for {@link #TTL_MILLIS}. Suitable for personal/edu deployments;
 * for multi-host production swap the map for Redis with the same interface.
 */
@Service
public class AgentPairingService {

    private static final long TTL_MILLIS = 10 * 60 * 1000L; // 10 minutes

    public static class Pairing {
        public final String code;
        public final String deviceSecret; // shared between agent + this server, never sent to dashboard
        public final String hostname;
        public final String os;
        public final long expiresAtEpochMs;
        public volatile String apiKey;    // set on claim
        public volatile String username;  // set on claim

        Pairing(String code, String deviceSecret, String hostname, String os, long expiresAtEpochMs) {
            this.code = code;
            this.deviceSecret = deviceSecret;
            this.hostname = hostname;
            this.os = os;
            this.expiresAtEpochMs = expiresAtEpochMs;
        }
    }

    private final ConcurrentHashMap<String, Pairing> pairings = new ConcurrentHashMap<>();

    public Pairing init(String code, String deviceSecret, String hostname, String os) {
        purgeExpired();
        Pairing p = new Pairing(code, deviceSecret, hostname, os,
                Instant.now().toEpochMilli() + TTL_MILLIS);
        pairings.put(code, p);
        return p;
    }

    public Optional<Pairing> get(String code) {
        purgeExpired();
        return Optional.ofNullable(pairings.get(code));
    }

    /** Returns the now-claimed Pairing, or empty if the code does not exist / expired. */
    public Optional<Pairing> claim(String code, String apiKey, String username) {
        purgeExpired();
        Pairing p = pairings.get(code);
        if (p == null) return Optional.empty();
        p.apiKey = apiKey;
        p.username = username;
        return Optional.of(p);
    }

    public void remove(String code) {
        pairings.remove(code);
    }

    private void purgeExpired() {
        long now = Instant.now().toEpochMilli();
        pairings.entrySet().removeIf(e -> e.getValue().expiresAtEpochMs < now);
    }
}
