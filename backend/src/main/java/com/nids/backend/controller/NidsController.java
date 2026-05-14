package com.nids.backend.controller;

import com.nids.backend.model.Alert;
import com.nids.backend.model.NetworkPacket;
import com.nids.backend.model.User;
import com.nids.backend.repository.AlertRepository;
import com.nids.backend.repository.NetworkPacketRepository;
import com.nids.backend.repository.UserRepository;
import com.nids.backend.repository.BlockedIpRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/nids")
@RequiredArgsConstructor
public class NidsController {

    private final AlertRepository alertRepository;
    private final NetworkPacketRepository packetRepository;
    private final BlockedIpRepository blockedIpRepository;
    private final UserRepository userRepository;

    /**
     * Resolve the authenticated user from the security context.
     * Returns null if not found (should never happen on authenticated routes).
     */
    private User getAuthenticatedUser(Authentication auth) {
        if (auth == null) return null;
        return userRepository.findByUsername(auth.getName()).orElse(null);
    }

    // --- USER-SCOPED DATA ---
    // Each user only sees their own alerts and packets

    @GetMapping("/alerts")
    public ResponseEntity<?> getRecentAlerts(Authentication auth) {
        User user = getAuthenticatedUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        // Admin sees all data; regular users see only their own
        if ("ADMIN".equals(user.getRole())) {
            return ResponseEntity.ok(alertRepository.findTop50ByOrderByTimestampDesc());
        }
        return ResponseEntity.ok(alertRepository.findTop50ByOwnerOrderByTimestampDesc(user));
    }

    @GetMapping("/alerts/page")
    public ResponseEntity<?> getAlertsPage(Authentication auth,
                                           @RequestParam(required = false) String date,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "10") int size) {
        User user = getAuthenticatedUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        LocalDate filterDate = (date != null && !date.isEmpty()) ? LocalDate.parse(date) : LocalDate.now();

        if ("ADMIN".equals(user.getRole())) {
            return ResponseEntity.ok(alertRepository.findByAlertDateOrderByTimestampDesc(filterDate, PageRequest.of(page, size)));
        }
        return ResponseEntity.ok(alertRepository.findByOwnerAndAlertDateOrderByTimestampDesc(user, filterDate, PageRequest.of(page, size)));
    }

    @GetMapping("/packets")
    public ResponseEntity<?> getRecentPackets(Authentication auth) {
        User user = getAuthenticatedUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        if ("ADMIN".equals(user.getRole())) {
            return ResponseEntity.ok(packetRepository.findTop100ByOrderByTimestampDesc());
        }
        return ResponseEntity.ok(packetRepository.findTop100ByOwnerOrderByTimestampDesc(user));
    }

    @GetMapping("/packets/page")
    public ResponseEntity<?> getPacketsPage(Authentication auth,
                                            @RequestParam(required = false) String date,
                                            @RequestParam(defaultValue = "0") int page,
                                            @RequestParam(defaultValue = "10") int size) {
        User user = getAuthenticatedUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        LocalDate filterDate = (date != null && !date.isEmpty()) ? LocalDate.parse(date) : LocalDate.now();

        if ("ADMIN".equals(user.getRole())) {
            return ResponseEntity.ok(packetRepository.findByPacketDateOrderByTimestampDesc(filterDate, PageRequest.of(page, size)));
        }
        return ResponseEntity.ok(packetRepository.findByOwnerAndPacketDateOrderByTimestampDesc(user, filterDate, PageRequest.of(page, size)));
    }

    @DeleteMapping("/data")
    @Transactional
    public ResponseEntity<?> clearUserData(Authentication auth) {
        User user = getAuthenticatedUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        packetRepository.deleteByOwner(user);
        alertRepository.deleteByOwner(user);
        blockedIpRepository.deleteByOwner(user);

        return ResponseEntity.ok(java.util.Map.of("status", "success", "message", "User data cleared."));
    }
}
