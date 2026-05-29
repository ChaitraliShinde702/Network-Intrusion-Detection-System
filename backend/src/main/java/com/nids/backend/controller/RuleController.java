package com.nids.backend.controller;

import com.nids.backend.model.DetectionRule;
import com.nids.backend.model.NetworkPacket;
import com.nids.backend.repository.DetectionRuleRepository;
import com.nids.backend.repository.NetworkPacketRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/rules")
@RequiredArgsConstructor
// Detection rules are global platform configuration. Only admins may view or
// modify them — previously any authenticated user could create/edit/delete/toggle
// rules and thereby disable detection for everyone.
@PreAuthorize("hasRole('ADMIN')")
public class RuleController {

    private final DetectionRuleRepository ruleRepository;
    private final NetworkPacketRepository packetRepository;

    @GetMapping
    public List<DetectionRule> getAllRules() {
        return ruleRepository.findAllByOrderByCreatedAtDesc();
    }

    @PostMapping
    public DetectionRule createRule(@RequestBody DetectionRule rule) {
        rule.setId(null); // Ensure new entity
        return ruleRepository.save(rule);
    }

    @PutMapping("/{id}")
    public ResponseEntity<DetectionRule> updateRule(@PathVariable Long id, @RequestBody DetectionRule updated) {
        return ruleRepository.findById(id)
            .map(existing -> {
                existing.setName(updated.getName());
                existing.setDescription(updated.getDescription());
                existing.setProtocol(updated.getProtocol());
                existing.setPort(updated.getPort());
                existing.setMinLength(updated.getMinLength());
                existing.setMaxLength(updated.getMaxLength());
                existing.setSeverity(updated.getSeverity());
                existing.setRuleAction(updated.getRuleAction());
                existing.setBlockDurationSeconds(updated.getBlockDurationSeconds());
                existing.setRateLimitCount(updated.getRateLimitCount());
                existing.setRateLimitWindowSeconds(updated.getRateLimitWindowSeconds());
                existing.setEnabled(updated.isEnabled());
                return ResponseEntity.ok(ruleRepository.save(existing));
            })
            .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteRule(@PathVariable Long id) {
        if (ruleRepository.existsById(id)) {
            ruleRepository.deleteById(id);
            return ResponseEntity.ok().build();
        }
        return ResponseEntity.notFound().build();
    }

    @PatchMapping("/{id}/toggle")
    public ResponseEntity<DetectionRule> toggleRule(@PathVariable Long id) {
        return ruleRepository.findById(id)
            .map(rule -> {
                rule.setEnabled(!rule.isEnabled());
                return ResponseEntity.ok(ruleRepository.save(rule));
            })
            .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/simulate")
    public ResponseEntity<?> simulateRule(@RequestBody DetectionRule draftRule) {
        // Fetch last 500 packets from db
        List<NetworkPacket> packets = packetRepository.findAll(
            PageRequest.of(0, 500, Sort.by(Sort.Direction.DESC, "id"))
        ).getContent();

        int totalPackets = packets.size();
        int matchedCount = 0;
        int anomalyPreSimulation = 0;
        int anomalyPostSimulation = 0;

        List<NetworkPacket> matchedPackets = new java.util.ArrayList<>();
        Map<String, List<Long>> simTimestamps = new HashMap<>();

        for (NetworkPacket packet : packets) {
            if (packet.isAnomaly()) {
                anomalyPreSimulation++;
            }

            boolean matches = true;

            // Check protocol condition
            if (draftRule.getProtocol() != null && !draftRule.getProtocol().isEmpty()) {
                if (!draftRule.getProtocol().equalsIgnoreCase(packet.getProtocol())) {
                    matches = false;
                }
            }

            // Check port condition
            if (matches && draftRule.getPort() != null) {
                if (packet.getDestinationPort() != draftRule.getPort()) {
                    matches = false;
                }
            }

            // Check minimum length condition
            if (matches && draftRule.getMinLength() != null) {
                if (packet.getLength() < draftRule.getMinLength()) {
                    matches = false;
                }
            }

            // Check maximum length condition
            if (matches && draftRule.getMaxLength() != null) {
                if (packet.getLength() > draftRule.getMaxLength()) {
                    matches = false;
                }
            }

            // Check rate limiting if configured
            if (matches && draftRule.getRateLimitCount() != null && draftRule.getRateLimitWindowSeconds() != null) {
                long packetTime = packet.getTimestamp() != null ? 
                    packet.getTimestamp().atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli() : 
                    System.currentTimeMillis();
                String key = packet.getSourceIp();
                List<Long> times = simTimestamps.computeIfAbsent(key, k -> new java.util.ArrayList<>());
                times.add(packetTime);
                long windowMs = draftRule.getRateLimitWindowSeconds() * 1000L;
                times.removeIf(t -> t < (packetTime - windowMs));
                if (times.size() <= draftRule.getRateLimitCount()) {
                    matches = false;
                }
            }

            if (matches) {
                matchedCount++;
                anomalyPostSimulation++;
                matchedPackets.add(packet);
            } else if (packet.isAnomaly()) {
                anomalyPostSimulation++;
            }
        }

        double matchedPercentage = totalPackets > 0 ? ((double) matchedCount / totalPackets) * 100.0 : 0.0;
        double potentialDropRate = totalPackets > 0 ? ((double) matchedCount / totalPackets) * 100.0 : 0.0;

        Map<String, Object> response = new HashMap<>();
        response.put("totalPackets", totalPackets);
        response.put("matchedCount", matchedCount);
        response.put("matchedPercentage", matchedPercentage);
        response.put("potentialDropRate", potentialDropRate);
        response.put("anomalyPreSimulation", anomalyPreSimulation);
        response.put("anomalyPostSimulation", anomalyPostSimulation);

        // Also return a few matched packets as a summary (first 5)
        List<NetworkPacket> sampleMatches = matchedPackets.stream()
            .limit(5)
            .collect(Collectors.toList());

        response.put("sampleMatches", sampleMatches);

        return ResponseEntity.ok(response);
    }
}
