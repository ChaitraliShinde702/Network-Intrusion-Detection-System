package com.nids.backend.service;

import com.nids.backend.model.Alert;
import com.nids.backend.model.BlockedIp;
import com.nids.backend.model.DataSource;
import com.nids.backend.model.DetectionRule;
import com.nids.backend.model.NetworkPacket;
import com.nids.backend.model.User;
import com.nids.backend.repository.AlertRepository;
import com.nids.backend.repository.BlockedIpRepository;
import com.nids.backend.repository.DetectionRuleRepository;
import com.nids.backend.repository.NetworkPacketRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import jakarta.annotation.PostConstruct;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
@RequiredArgsConstructor
public class NidsEngineService {

    private final NetworkPacketRepository packetRepository;
    private final AlertRepository alertRepository;
    private final DetectionRuleRepository ruleRepository;
    private final BlockedIpRepository blockedIpRepository;
    private final SimpMessagingTemplate messagingTemplate;

    // In-memory cache of active rules — refreshed every 30 seconds
    private List<DetectionRule> cachedRules = new CopyOnWriteArrayList<>();

    // In-memory cache of blocked IPs per user (userId -> Set of blocked IPs)
    // Refreshed from DB periodically to stay in sync
    private final ConcurrentHashMap<Long, Set<String>> blockedIpCache = new ConcurrentHashMap<>();

    @PostConstruct
    public void initCache() {
        refreshRuleCache();
        refreshBlockedIpCache();
    }

    @Scheduled(fixedRate = 30000) // Refresh every 30 seconds
    public void refreshRuleCache() {
        cachedRules = new CopyOnWriteArrayList<>(ruleRepository.findByEnabledTrue());
    }

    @Scheduled(fixedRate = 15000) // Refresh blocked IPs every 15 seconds
    @Transactional(readOnly = true) // Keeps JPA session open for owner access
    public void refreshBlockedIpCache() {
        try {
            List<BlockedIp> allBlocked = blockedIpRepository.findByActiveTrueOrderByBlockedAtDesc();
            ConcurrentHashMap<Long, Set<String>> newCache = new ConcurrentHashMap<>();
            for (BlockedIp blocked : allBlocked) {
                if (blocked.getOwner() != null) {
                    newCache
                        .computeIfAbsent(blocked.getOwner().getId(), k -> ConcurrentHashMap.newKeySet())
                        .add(blocked.getIpAddress());
                }
            }
            // Atomic swap: replace all entries at once
            blockedIpCache.clear();
            blockedIpCache.putAll(newCache);
        } catch (Exception e) {
            System.err.println("[NIDS] Failed to refresh blocked IP cache: " + e.getMessage());
        }
    }

    /**
     * Check if a source IP is currently blocked for a given user.
     * Uses in-memory cache first, falls back to DB if cache might be stale.
     */
    public boolean isIpBlocked(String sourceIp, User owner) {
        // Fast path: check in-memory cache
        Set<String> blocked = blockedIpCache.get(owner.getId());
        if (blocked != null && blocked.contains(sourceIp)) {
            return true;
        }
        // Fallback: check database directly (handles cache miss / race conditions)
        return blockedIpRepository.findByIpAddressAndOwnerAndActiveTrue(sourceIp, owner).isPresent();
    }

    /**
     * Evaluate an incoming packet against all active detection rules.
     * Includes prevention: checks blocked IPs and auto-blocks on CRITICAL.
     * @param packet The network packet to inspect
     * @param owner  The user/client this packet belongs to (multi-tenant)
     */
    @Transactional
    public void evaluateIncomingPacket(NetworkPacket packet, User owner) {
        evaluateIncomingPacket(packet, owner, DataSource.LIVE);
    }

    @Transactional
    public void evaluateIncomingPacket(NetworkPacket packet, User owner, DataSource source) {
        packet.setTimestamp(LocalDateTime.now());
        packet.setPacketDate(LocalDate.now());
        packet.setOwner(owner);
        packet.setSource(source);

        // ═══════════════════════════════════════════════════════════
        // PREVENTION MECHANISM: Drop packets from blocked IPs
        // ═══════════════════════════════════════════════════════════
        if (isIpBlocked(packet.getSourceIp(), owner)) {
            // Increment the blocked packet counter in DB
            blockedIpRepository.findByIpAddressAndOwnerAndActiveTrue(packet.getSourceIp(), owner)
                .ifPresent(blockedEntry -> {
                    blockedEntry.setBlockedPacketCount(blockedEntry.getBlockedPacketCount() + 1);
                    blockedIpRepository.save(blockedEntry);
                });

            // Still save the packet for audit (marked as blocked)
            packet.setAnomaly(true);
            packet.setAttackType("BLOCKED");
            packetRepository.save(packet);

            // Broadcast the dropped packet info for real-time visibility
            messagingTemplate.convertAndSend("/topic/traffic/" + owner.getUsername(), packet);
            System.out.println("[NIDS] ⛔ DROPPED packet from blocked IP: " + packet.getSourceIp());
            return; // ← PACKET DROPPED — do not process further
        }

        // --- DYNAMIC RULE ENGINE (Database-Driven) ---
        boolean isAnomaly = false;
        String attackType = "Normal";
        String severity = "LOW";
        String description = "";

        for (DetectionRule rule : cachedRules) {
            boolean matches = true;

            // Check protocol condition
            if (rule.getProtocol() != null && !rule.getProtocol().isEmpty()) {
                if (!rule.getProtocol().equalsIgnoreCase(packet.getProtocol())) {
                    matches = false;
                }
            }

            // Check port condition
            if (matches && rule.getPort() != null) {
                if (packet.getDestinationPort() != rule.getPort()) {
                    matches = false;
                }
            }

            // Check minimum length condition
            if (matches && rule.getMinLength() != null) {
                if (packet.getLength() < rule.getMinLength()) {
                    matches = false;
                }
            }

            // Check maximum length condition
            if (matches && rule.getMaxLength() != null) {
                if (packet.getLength() > rule.getMaxLength()) {
                    matches = false;
                }
            }

            if (matches) {
                isAnomaly = true;
                attackType = rule.getName();
                severity = rule.getSeverity();
                description = rule.getDescription();
                break; // First matching rule wins
            }
        }

        packet.setAnomaly(isAnomaly);
        packet.setAttackType(attackType);

        packetRepository.save(packet);

        if (isAnomaly) {
            Alert alert = new Alert();
            alert.setDescription(description + " Type: " + attackType);
            alert.setSeverity(severity);
            alert.setSourceIp(packet.getSourceIp());
            alert.setTargetIp(packet.getDestinationIp());
            alert.setTimestamp(LocalDateTime.now());
            alert.setAlertDate(LocalDate.now());
            alert.setOwner(owner);
            alert.setSource(source);

            alertRepository.save(alert);

            // Broadcast the alert to connected frontend clients via WebSocket
            messagingTemplate.convertAndSend("/topic/alerts/" + owner.getUsername(), alert);

            // ═══════════════════════════════════════════════════════════
            // AUTO-BLOCK: Automatically block source IP on CRITICAL alerts
            // ═══════════════════════════════════════════════════════════
            if ("CRITICAL".equals(severity)) {
                autoBlockIp(packet.getSourceIp(), attackType, severity, description, owner, source);
            }
        }

        // Broadcast the live packet for the traffic graph
        messagingTemplate.convertAndSend("/topic/traffic/" + owner.getUsername(), packet);
    }

    /**
     * Auto-block a source IP. Called when a CRITICAL alert fires.
     * Skips if the IP is already blocked for this user.
     */
    private void autoBlockIp(String sourceIp, String attackType, String severity, String description, User owner, DataSource source) {
        // Check if already blocked (avoid duplicates) — uses DB fallback
        if (isIpBlocked(sourceIp, owner)) {
            return;
        }

        BlockedIp blockedIp = new BlockedIp();
        blockedIp.setIpAddress(sourceIp);
        blockedIp.setReason("Auto-blocked: " + description + " (" + attackType + ")");
        blockedIp.setSeverity(severity);
        blockedIp.setAttackType(attackType);
        blockedIp.setActive(true);
        blockedIp.setBlockedPacketCount(0);
        blockedIp.setOwner(owner);
        blockedIp.setSource(source);

        blockedIpRepository.save(blockedIp);

        // Update in-memory cache immediately
        blockedIpCache
            .computeIfAbsent(owner.getId(), k -> ConcurrentHashMap.newKeySet())
            .add(sourceIp);

        System.out.println("[NIDS] 🛡️ AUTO-BLOCKED IP: " + sourceIp + " | Reason: " + attackType);

        // Broadcast the block event to frontend via WebSocket
        Map<String, Object> blockEvent = new HashMap<>();
        blockEvent.put("id", blockedIp.getId());
        blockEvent.put("ipAddress", sourceIp);
        blockEvent.put("reason", blockedIp.getReason());
        blockEvent.put("attackType", attackType);
        blockEvent.put("severity", severity);
        blockEvent.put("blockedAt", blockedIp.getBlockedAt());
        messagingTemplate.convertAndSend("/topic/blocked", (Object) blockEvent);
    }

    /**
     * Manually unblock an IP (called from controller).
     */
    @Transactional
    public boolean unblockIp(Long blockedIpId) {
        return blockedIpRepository.findById(blockedIpId)
            .map(blocked -> {
                blocked.setActive(false);
                blocked.setUnblockedAt(LocalDateTime.now());
                blockedIpRepository.save(blocked);

                // Remove from in-memory cache
                if (blocked.getOwner() != null) {
                    Set<String> userBlocked = blockedIpCache.get(blocked.getOwner().getId());
                    if (userBlocked != null) {
                        userBlocked.remove(blocked.getIpAddress());
                    }
                }

                System.out.println("[NIDS] ✅ UNBLOCKED IP: " + blocked.getIpAddress());
                return true;
            })
            .orElse(false);
    }
}
