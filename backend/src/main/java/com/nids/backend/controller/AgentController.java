package com.nids.backend.controller;

import com.nids.backend.model.NetworkPacket;
import com.nids.backend.model.User;
import com.nids.backend.repository.UserRepository;
import com.nids.backend.repository.BlockedIpRepository;
import com.nids.backend.service.AgentPairingService;
import com.nids.backend.service.NidsEngineService;
import org.springframework.security.core.Authentication;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/agent")
@RequiredArgsConstructor
public class AgentController {

    private final UserRepository userRepository;
    private final NidsEngineService nidsEngineService;
    private final AgentPairingService pairingService;
    private final BlockedIpRepository blockedIpRepository;

    @Value("${nids.agent.binaries.dir:/opt/nids/agents}")
    private String binariesDir;

    /**
     * Download the prebuilt agent binary for a specific OS.
     * Expected filenames in {@code nids.agent.binaries.dir}:
     *   nids-agent-windows.exe
     *   nids-agent-macos
     *   nids-agent-linux
     */
    /** Map an OS query value to the canonical binary filename, or null if unrecognised. */
    private static String filenameForOs(String os) {
        String normalized = os == null ? "" : os.toLowerCase();
        switch (normalized) {
            case "windows":
            case "win":
                return "nids-agent-windows.exe";
            case "macos":
            case "mac":
            case "darwin":
                return "nids-agent-macos";
            case "linux":
            case "ubuntu":
            case "debian":
                return "nids-agent-linux";
            default:
                return null;
        }
    }

    @GetMapping("/download")
    public ResponseEntity<Resource> downloadAgent(@RequestParam(name = "os") String os) {
        String filename = filenameForOs(os);
        if (filename == null) {
            return ResponseEntity.badRequest().build();
        }

        File file = new File(binariesDir, filename);
        if (!file.exists() || !file.isFile()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentDispositionFormData("attachment", filename);
        return ResponseEntity.ok()
            .headers(headers)
            .contentLength(file.length())
            .contentType(MediaType.APPLICATION_OCTET_STREAM)
            .body(new FileSystemResource(file));
    }

    /**
     * Version manifest for a given OS — SHA-256 of the prebuilt binary plus its
     * size. The agent computes its own SHA-256 at startup and compares; on
     * mismatch it downloads the new binary via /api/agent/download.
     */
    @GetMapping("/version")
    public ResponseEntity<?> agentVersion(@RequestParam(name = "os") String os) {
        String filename = filenameForOs(os);
        if (filename == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "unknown os"));
        }
        File file = new File(binariesDir, filename);
        if (!file.exists() || !file.isFile()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }
        try {
            byte[] bytes = Files.readAllBytes(file.toPath());
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            String hex = HexFormat.of().formatHex(sha.digest(bytes));
            return ResponseEntity.ok(Map.of(
                "os", os.toLowerCase(),
                "filename", filename,
                "sha256", hex,
                "size", file.length(),
                "lastModified", file.lastModified(),
                "downloadUrl", "/api/agent/download?os=" + os.toLowerCase()
            ));
        } catch (IOException | NoSuchAlgorithmException e) {
            return ResponseEntity.internalServerError().body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * Endpoint for the Python agent to send a single packet or a batch of packets.
     * Uses the X-API-Key header for authentication.
     */
    @PostMapping("/packets")
    public ResponseEntity<?> receivePackets(@RequestHeader("X-API-Key") String apiKey,
                                            @RequestBody List<NetworkPacket> packets) {
        
        Optional<User> userOpt = userRepository.findByApiKey(apiKey);
        
        if (userOpt.isEmpty() || !userOpt.get().isEnabled()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid or disabled API Key.");
        }

        User owner = userOpt.get();

        // Update agent last seen timestamp
        owner.setAgentLastSeen(LocalDateTime.now());
        userRepository.save(owner);

        // Process each packet through the engine
        for (NetworkPacket packet : packets) {
            nidsEngineService.evaluateIncomingPacket(packet, owner);
        }

        List<String> blockedIps = blockedIpRepository.findByOwnerAndActiveTrueOrderByBlockedAtDesc(owner)
            .stream()
            .map(com.nids.backend.model.BlockedIp::getIpAddress)
            .collect(java.util.stream.Collectors.toList());

        return ResponseEntity.ok(Map.of("status", "success", "processed", packets.size(), "blockedIps", blockedIps));
    }

    /**
     * Heartbeat endpoint — agent pings this every 30s so the dashboard
     * knows the agent is alive even when there's no traffic.
     */
    @PostMapping("/heartbeat")
    public ResponseEntity<?> heartbeat(@RequestHeader("X-API-Key") String apiKey) {
        Optional<User> userOpt = userRepository.findByApiKey(apiKey);

        if (userOpt.isEmpty() || !userOpt.get().isEnabled()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid or disabled API Key.");
        }

        User owner = userOpt.get();
        owner.setAgentLastSeen(LocalDateTime.now());
        userRepository.save(owner);

        List<String> blockedIps = blockedIpRepository.findByOwnerAndActiveTrueOrderByBlockedAtDesc(owner)
            .stream()
            .map(com.nids.backend.model.BlockedIp::getIpAddress)
            .collect(java.util.stream.Collectors.toList());

        return ResponseEntity.ok(Map.of("status", "alive", "blockedIps", blockedIps));
    }

    /**
     * Check if the current user's agent is online.
     * Agent is considered "online" if it sent a heartbeat within the last 60 seconds.
     */
    @GetMapping("/status")
    public ResponseEntity<?> agentStatus(@RequestHeader("X-API-Key") String apiKey) {
        Optional<User> userOpt = userRepository.findByApiKey(apiKey);

        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid API Key.");
        }

        User user = userOpt.get();
        boolean online = user.getAgentLastSeen() != null &&
                ChronoUnit.SECONDS.between(user.getAgentLastSeen(), LocalDateTime.now()) < 60;

        return ResponseEntity.ok(Map.of(
            "online", online,
            "lastSeen", user.getAgentLastSeen() != null ? user.getAgentLastSeen().toString() : "never"
        ));
    }

    // ───────────── Device pairing (auto-config) ─────────────
    //
    // Flow:
    //   1. Agent generates a short user-facing code + a device secret, calls /pair/init.
    //   2. Agent shows the code to the user and polls /pair/poll?code&secret.
    //   3. User logs into the dashboard and POSTs /pair/claim with the code.
    //   4. Next poll from the agent returns the user's API key, agent saves it locally.
    //
    // The device secret is shared between agent and server only — never sent to
    // the dashboard — so a third party who sees the user-facing code over the
    // user's shoulder cannot steal the API key.

    @PostMapping("/pair/init")
    public ResponseEntity<?> pairInit(@RequestBody Map<String, String> body) {
        String code = body.get("code");
        String secret = body.get("deviceSecret");
        if (code == null || code.isBlank() || secret == null || secret.isBlank()) {
            return ResponseEntity.badRequest().body("code and deviceSecret are required");
        }
        pairingService.init(code.toUpperCase(), secret,
                body.getOrDefault("hostname", "unknown"),
                body.getOrDefault("os", "unknown"));
        return ResponseEntity.ok(Map.of("status", "pending"));
    }

    @GetMapping("/pair/poll")
    public ResponseEntity<?> pairPoll(@RequestParam String code, @RequestParam String secret) {
        return pairingService.get(code.toUpperCase())
            .map(p -> {
                if (!p.deviceSecret.equals(secret)) {
                    return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body((Object) "secret mismatch");
                }
                if (p.apiKey == null) {
                    return ResponseEntity.ok((Object) Map.of("status", "pending"));
                }
                // One-shot: remove the entry once the agent picks it up.
                String key = p.apiKey;
                String username = p.username;
                pairingService.remove(code.toUpperCase());
                return ResponseEntity.ok((Object) Map.of(
                    "status", "claimed",
                    "apiKey", key,
                    "username", username
                ));
            })
            .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).body((Object) "no such code"));
    }

    @PostMapping("/pair/claim")
    public ResponseEntity<?> pairClaim(@RequestBody Map<String, String> body, Authentication auth) {
        if (auth == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        String code = body.get("code");
        if (code == null || code.isBlank()) {
            return ResponseEntity.badRequest().body("code is required");
        }
        Optional<User> userOpt = userRepository.findByUsername(auth.getName());
        if (userOpt.isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        User user = userOpt.get();

        return pairingService.claim(code.toUpperCase(), user.getApiKey(), user.getUsername())
            .map(p -> ResponseEntity.ok(Map.of(
                "status", "claimed",
                "hostname", p.hostname,
                "os", p.os
            )))
            .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Invalid or expired code")));
    }
}
