package com.nids.backend.controller;

import com.nids.backend.model.Alert;
import com.nids.backend.model.DataSource;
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

    /**
     * Parse the optional ?source= query param.
     * Returns null when "all" — meaning no filter (mixed view, typically admin/demo).
     * Defaults to LIVE so real-agent traffic is what users see.
     */
    private DataSource parseSource(String raw) {
        if (raw == null || raw.isBlank()) return DataSource.LIVE;
        if ("all".equalsIgnoreCase(raw)) return null;
        try {
            return DataSource.valueOf(raw.toUpperCase());
        } catch (IllegalArgumentException e) {
            return DataSource.LIVE;
        }
    }

    // --- USER-SCOPED DATA ---
    // Each user only sees their own alerts and packets

    @GetMapping("/alerts")
    public ResponseEntity<?> getRecentAlerts(Authentication auth,
                                             @RequestParam(required = false) String source) {
        User user = getAuthenticatedUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        DataSource ds = parseSource(source);

        // Admin sees all data; regular users see only their own
        if ("ADMIN".equals(user.getRole())) {
            return ResponseEntity.ok(ds == null
                ? alertRepository.findTop50ByOrderByTimestampDesc()
                : alertRepository.findTop50BySourceOrderByTimestampDesc(ds));
        }
        return ResponseEntity.ok(ds == null
            ? alertRepository.findTop50ByOwnerOrderByTimestampDesc(user)
            : alertRepository.findTop50ByOwnerAndSourceOrderByTimestampDesc(user, ds));
    }

    @GetMapping("/alerts/page")
    public ResponseEntity<?> getAlertsPage(Authentication auth,
                                           @RequestParam(required = false) String date,
                                           @RequestParam(required = false) String source,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "10") int size) {
        User user = getAuthenticatedUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        LocalDate filterDate = (date != null && !date.isEmpty()) ? LocalDate.parse(date) : LocalDate.now();
        DataSource ds = parseSource(source);
        PageRequest pr = PageRequest.of(page, size);

        if ("ADMIN".equals(user.getRole())) {
            return ResponseEntity.ok(ds == null
                ? alertRepository.findByAlertDateOrderByTimestampDesc(filterDate, pr)
                : alertRepository.findBySourceAndAlertDateOrderByTimestampDesc(ds, filterDate, pr));
        }
        return ResponseEntity.ok(ds == null
            ? alertRepository.findByOwnerAndAlertDateOrderByTimestampDesc(user, filterDate, pr)
            : alertRepository.findByOwnerAndSourceAndAlertDateOrderByTimestampDesc(user, ds, filterDate, pr));
    }

    @GetMapping("/packets")
    public ResponseEntity<?> getRecentPackets(Authentication auth,
                                              @RequestParam(required = false) String source) {
        User user = getAuthenticatedUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        DataSource ds = parseSource(source);

        if ("ADMIN".equals(user.getRole())) {
            return ResponseEntity.ok(ds == null
                ? packetRepository.findTop100ByOrderByTimestampDesc()
                : packetRepository.findTop100BySourceOrderByTimestampDesc(ds));
        }
        return ResponseEntity.ok(ds == null
            ? packetRepository.findTop100ByOwnerOrderByTimestampDesc(user)
            : packetRepository.findTop100ByOwnerAndSourceOrderByTimestampDesc(user, ds));
    }

    @GetMapping("/packets/page")
    public ResponseEntity<?> getPacketsPage(Authentication auth,
                                            @RequestParam(required = false) String date,
                                            @RequestParam(required = false) String source,
                                            @RequestParam(defaultValue = "0") int page,
                                            @RequestParam(defaultValue = "10") int size) {
        User user = getAuthenticatedUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        LocalDate filterDate = (date != null && !date.isEmpty()) ? LocalDate.parse(date) : LocalDate.now();
        DataSource ds = parseSource(source);
        PageRequest pr = PageRequest.of(page, size);

        if ("ADMIN".equals(user.getRole())) {
            return ResponseEntity.ok(ds == null
                ? packetRepository.findByPacketDateOrderByTimestampDesc(filterDate, pr)
                : packetRepository.findBySourceAndPacketDateOrderByTimestampDesc(ds, filterDate, pr));
        }
        return ResponseEntity.ok(ds == null
            ? packetRepository.findByOwnerAndPacketDateOrderByTimestampDesc(user, filterDate, pr)
            : packetRepository.findByOwnerAndSourceAndPacketDateOrderByTimestampDesc(user, ds, filterDate, pr));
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
