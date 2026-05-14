package com.nids.backend.controller;

import com.nids.backend.model.NetworkPacket;
import com.nids.backend.model.User;
import com.nids.backend.repository.UserRepository;
import com.nids.backend.service.NidsEngineService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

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
}
