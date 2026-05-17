package com.nids.backend.controller;

import com.nids.backend.model.NetworkPacket;
import com.nids.backend.model.User;
import com.nids.backend.repository.UserRepository;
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
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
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

    @Value("${nids.agent.binaries.dir:/opt/nids/agents}")
    private String binariesDir;

    /**
     * Download the prebuilt agent binary for a specific OS.
     * Expected filenames in {@code nids.agent.binaries.dir}:
     *   nids-agent-windows.exe
     *   nids-agent-macos
     *   nids-agent-linux
     */
    @GetMapping("/download")
    public ResponseEntity<Resource> downloadAgent(@RequestParam(name = "os") String os) {
        String normalized = os == null ? "" : os.toLowerCase();
        String filename;
        switch (normalized) {
            case "windows":
            case "win":
                filename = "nids-agent-windows.exe";
                break;
            case "macos":
            case "mac":
            case "darwin":
                filename = "nids-agent-macos";
                break;
            case "linux":
            case "ubuntu":
            case "debian":
                filename = "nids-agent-linux";
                break;
            default:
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

        return ResponseEntity.ok(Map.of("status", "success", "processed", packets.size()));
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

        return ResponseEntity.ok(Map.of("status", "alive"));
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
