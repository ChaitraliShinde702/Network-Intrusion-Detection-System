package com.nids.backend.controller;

import com.nids.backend.model.NetworkPacket;
import com.nids.backend.model.User;
import com.nids.backend.repository.UserRepository;
import com.nids.backend.service.NidsEngineService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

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

        // Process each packet through the engine
        for (NetworkPacket packet : packets) {
            nidsEngineService.evaluateIncomingPacket(packet, owner);
        }

        return ResponseEntity.ok(Map.of("status", "success", "processed", packets.size()));
    }
}
