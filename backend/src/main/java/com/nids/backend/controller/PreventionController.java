package com.nids.backend.controller;

import com.nids.backend.model.BlockedIp;
import com.nids.backend.model.User;
import com.nids.backend.repository.BlockedIpRepository;
import com.nids.backend.repository.UserRepository;
import com.nids.backend.service.NidsEngineService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/prevention")
@RequiredArgsConstructor
public class PreventionController {

    private final BlockedIpRepository blockedIpRepository;
    private final UserRepository userRepository;
    private final NidsEngineService nidsEngineService;

    /**
     * Get all currently blocked IPs for the authenticated user.
     * Admins see all blocked IPs across all users.
     */
    @GetMapping("/blocked")
    public ResponseEntity<?> getBlockedIps(Authentication auth) {
        User user = getUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        List<BlockedIp> blocked;
        if ("ADMIN".equals(user.getRole())) {
            blocked = blockedIpRepository.findByActiveTrueOrderByBlockedAtDesc();
        } else {
            blocked = blockedIpRepository.findByOwnerAndActiveTrueOrderByBlockedAtDesc(user);
        }

        return ResponseEntity.ok(blocked.stream().map(this::toMap).collect(Collectors.toList()));
    }

    /**
     * Get the full audit history (active + unblocked) of blocked IPs.
     */
    @GetMapping("/blocked/history")
    public ResponseEntity<?> getBlockHistory(Authentication auth) {
        User user = getUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        List<BlockedIp> history;
        if ("ADMIN".equals(user.getRole())) {
            history = blockedIpRepository.findAllByOrderByBlockedAtDesc();
        } else {
            history = blockedIpRepository.findByOwnerOrderByBlockedAtDesc(user);
        }

        return ResponseEntity.ok(history.stream().map(this::toMap).collect(Collectors.toList()));
    }

    /**
     * Unblock an IP address by its BlockedIp record ID.
     */
    @PatchMapping("/blocked/{id}/unblock")
    public ResponseEntity<?> unblockIp(@PathVariable Long id, Authentication auth) {
        User user = getUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        // Only admins or the owning user can unblock
        BlockedIp blocked = blockedIpRepository.findById(id).orElse(null);
        if (blocked == null) return ResponseEntity.notFound().build();

        if (!"ADMIN".equals(user.getRole()) && !blocked.getOwner().getId().equals(user.getId())) {
            return ResponseEntity.status(403).body("{\"message\": \"Access denied\"}");
        }

        boolean success = nidsEngineService.unblockIp(id);
        if (success) {
            return ResponseEntity.ok(Map.of("message", "IP " + blocked.getIpAddress() + " has been unblocked.", "ipAddress", blocked.getIpAddress()));
        }
        return ResponseEntity.badRequest().body("{\"message\": \"Failed to unblock IP.\"}");
    }

    /**
     * Get prevention stats (summary counts).
     */
    @GetMapping("/stats")
    public ResponseEntity<?> getPreventionStats(Authentication auth) {
        User user = getUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        List<BlockedIp> activeBlocks;
        List<BlockedIp> allBlocks;
        if ("ADMIN".equals(user.getRole())) {
            activeBlocks = blockedIpRepository.findByActiveTrueOrderByBlockedAtDesc();
            allBlocks = blockedIpRepository.findAllByOrderByBlockedAtDesc();
        } else {
            activeBlocks = blockedIpRepository.findByOwnerAndActiveTrueOrderByBlockedAtDesc(user);
            allBlocks = blockedIpRepository.findByOwnerOrderByBlockedAtDesc(user);
        }

        int totalDropped = activeBlocks.stream().mapToInt(BlockedIp::getBlockedPacketCount).sum();

        Map<String, Object> stats = new HashMap<>();
        stats.put("activeBlocks", activeBlocks.size());
        stats.put("totalBlocked", allBlocks.size());
        stats.put("totalDroppedPackets", totalDropped);

        return ResponseEntity.ok(stats);
    }

    // --- Admin: View blocked IPs for a specific user ---

    @GetMapping("/users/{userId}/blocked")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getUserBlockedIps(@PathVariable Long userId) {
        return userRepository.findById(userId)
            .map(u -> ResponseEntity.ok(
                blockedIpRepository.findByOwnerOrderByBlockedAtDesc(u).stream()
                    .map(this::toMap)
                    .collect(Collectors.toList())
            ))
            .orElse(ResponseEntity.notFound().build());
    }

    // --- Helpers ---

    private User getUser(Authentication auth) {
        if (auth == null) return null;
        return userRepository.findByUsername(auth.getName()).orElse(null);
    }

    private Map<String, Object> toMap(BlockedIp b) {
        Map<String, Object> map = new HashMap<>();
        map.put("id", b.getId());
        map.put("ipAddress", b.getIpAddress());
        map.put("reason", b.getReason());
        map.put("severity", b.getSeverity());
        map.put("attackType", b.getAttackType());
        map.put("active", b.isActive());
        map.put("blockedAt", b.getBlockedAt());
        map.put("unblockedAt", b.getUnblockedAt());
        map.put("blockedPacketCount", b.getBlockedPacketCount());
        return map;
    }
}
