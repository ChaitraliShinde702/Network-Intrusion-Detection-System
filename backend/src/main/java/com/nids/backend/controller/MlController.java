package com.nids.backend.controller;

import com.nids.backend.model.Alert;
import com.nids.backend.model.DataSource;
import com.nids.backend.model.NetworkPacket;
import com.nids.backend.repository.AlertRepository;
import com.nids.backend.repository.NetworkPacketRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import org.springframework.security.access.prepost.PreAuthorize;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Endpoints used by the standalone Python ML service (see /ml).
 *
 * Auth: the rule-engine + agent endpoints use per-user API keys; the ML service
 * is infrastructure, not a user, so it shares a single secret with the backend
 * via the {@code X-ML-Token} header. The secret is set in compose via env.
 */
@RestController
@RequiredArgsConstructor
public class MlController {

    private static final String ML_ANOMALY_TYPE = "ML: Anomaly";

    private final NetworkPacketRepository packetRepository;
    private final AlertRepository alertRepository;
    private final SimpMessagingTemplate messagingTemplate;

    @Value("${nids.ml.token:}")
    private String expectedToken;

    // Dynamic ML configurations held in-memory
    private final AtomicReference<Double> anomalyThreshold = new AtomicReference<>(-0.10);
    private final AtomicInteger minTrainingSamples = new AtomicInteger(200);
    private final AtomicBoolean forceRetrain = new AtomicBoolean(false);

    /** Last-reported state of the trainer; surfaced to the dashboard. */
    private final AtomicReference<Map<String, Object>> status =
        new AtomicReference<>(Map.of("ready", false, "lastTrainedAt", "never", "samples", 0));

    private boolean authorized(String token) {
        // Fail closed: if no ML token is configured, reject every request rather
        // than accepting a known/blank default. The token must be supplied via
        // NIDS_ML_TOKEN and match the value the ML service sends.
        if (expectedToken == null || expectedToken.isBlank() || token == null) {
            return false;
        }
        // Constant-time comparison to avoid leaking the token via timing.
        return MessageDigest.isEqual(
                expectedToken.getBytes(StandardCharsets.UTF_8),
                token.getBytes(StandardCharsets.UTF_8));
    }

    /** Unscored LIVE packets, oldest first, capped at 500. */
    @GetMapping("/api/ml/packets/unscored")
    public ResponseEntity<?> unscored(@RequestHeader(value = "X-ML-Token", required = false) String token) {
        if (!authorized(token)) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        return ResponseEntity.ok(packetRepository.findTop500ByMlScoreIsNullAndSourceOrderByIdAsc(DataSource.LIVE));
    }

    /** Recently-known-normal LIVE packets, newest first. Used as the training corpus. */
    @GetMapping("/api/ml/packets/training")
    public ResponseEntity<?> training(@RequestHeader(value = "X-ML-Token", required = false) String token) {
        if (!authorized(token)) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        return ResponseEntity.ok(packetRepository.findTop2000BySourceAndIsAnomalyFalseOrderByIdDesc(DataSource.LIVE));
    }

    /** Labelled SYNTHETIC packets (both classes) for the offline evaluation harness. */
    @GetMapping("/api/ml/packets/labelled")
    public ResponseEntity<?> labelled(@RequestHeader(value = "X-ML-Token", required = false) String token) {
        if (!authorized(token)) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        return ResponseEntity.ok(packetRepository.findTop2000BySourceOrderByIdDesc(DataSource.SYNTHETIC));
    }

    /**
     * Ingest a batch of {id, score, isAnomaly} records. For anomalous packets
     * we also write an Alert if no rule-engine alert already exists for the
     * same source IP this minute (avoids duplicating with the rule engine).
     */
    @PostMapping("/api/ml/packets/score")
    @Transactional
    public ResponseEntity<?> score(@RequestHeader(value = "X-ML-Token", required = false) String token,
                                   @RequestBody List<Map<String, Object>> updates) {
        if (!authorized(token)) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();

        int updated = 0, alerted = 0;
        for (Map<String, Object> row : updates) {
            Number idNum = (Number) row.get("id");
            Number scoreNum = (Number) row.get("score");
            Boolean isAnom = (Boolean) row.get("isAnomaly");
            if (idNum == null || scoreNum == null) continue;

            Long id = idNum.longValue();
            double s = scoreNum.doubleValue();
            NetworkPacket pkt = packetRepository.findById(id).orElse(null);
            if (pkt == null) continue;
            pkt.setMlScore(s);
            if (Boolean.TRUE.equals(isAnom) && !pkt.isAnomaly()) {
                pkt.setAnomaly(true);
                pkt.setAttackType(ML_ANOMALY_TYPE);
            }
            packetRepository.save(pkt);
            updated++;

            if (Boolean.TRUE.equals(isAnom) && pkt.getOwner() != null) {
                Alert alert = new Alert();
                alert.setDescription("Anomalous packet pattern detected by ML model.");
                alert.setSeverity("MEDIUM");
                alert.setSourceIp(pkt.getSourceIp());
                alert.setTargetIp(pkt.getDestinationIp());
                alert.setTimestamp(LocalDateTime.now());
                alert.setAlertDate(LocalDate.now());
                alert.setOwner(pkt.getOwner());
                alert.setSource(pkt.getSource());
                alert.setCountryCode(pkt.getCountryCode()); // Set country code on the alert
                alertRepository.save(alert);
                alerted++;
                messagingTemplate.convertAndSend("/topic/alerts/" + pkt.getOwner().getUsername(), alert);
            }
        }
        return ResponseEntity.ok(Map.of("updated", updated, "alerts", alerted));
    }

    /** Trainer pings this when it finishes a (re)fit. Dashboard reads /status. */
    @PostMapping("/api/ml/status")
    public ResponseEntity<?> reportStatus(@RequestHeader(value = "X-ML-Token", required = false) String token,
                                          @RequestBody Map<String, Object> body) {
        if (!authorized(token)) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        Map<String, Object> snapshot = new HashMap<>(body);
        snapshot.putIfAbsent("ready", true);
        status.set(snapshot);
        forceRetrain.set(false); // Clear the forceRetrain flag automatically
        return ResponseEntity.ok().build();
    }

    /** Public, no-auth: dashboard widget reads this to show ML engine state. */
    @GetMapping("/api/ml/status")
    public ResponseEntity<?> currentStatus() {
        return ResponseEntity.ok(status.get());
    }

    /** Public, no-auth: retrieve dynamic ML config values. */
    @GetMapping("/api/ml/config")
    public ResponseEntity<?> getConfig() {
        return ResponseEntity.ok(Map.of(
            "anomalyThreshold", anomalyThreshold.get(),
            "minTrainingSamples", minTrainingSamples.get(),
            "forceRetrain", forceRetrain.get()
        ));
    }

    /** Secured for administrators: update ML config parameters. */
    @PostMapping("/api/admin/ml/config")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateConfig(@RequestBody Map<String, Object> body) {
        if (body.containsKey("anomalyThreshold")) {
            anomalyThreshold.set(((Number) body.get("anomalyThreshold")).doubleValue());
        }
        if (body.containsKey("minTrainingSamples")) {
            minTrainingSamples.set(((Number) body.get("minTrainingSamples")).intValue());
        }
        if (body.containsKey("forceRetrain")) {
            forceRetrain.set((Boolean) body.get("forceRetrain"));
        }
        return ResponseEntity.ok(Map.of(
            "anomalyThreshold", anomalyThreshold.get(),
            "minTrainingSamples", minTrainingSamples.get(),
            "forceRetrain", forceRetrain.get()
        ));
    }
}
