package com.nids.backend.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;

@Entity
@Data
@Table(name = "detection_rule")
public class DetectionRule {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    private String description;

    // Matching conditions (null = match any)
    private String protocol;       // e.g. "ICMP", "TCP", null for any
    private Integer port;          // target port, null for any
    private Integer minLength;     // minimum packet size
    private Integer maxLength;     // maximum packet size

    @Column(nullable = false)
    private String severity;       // CRITICAL, HIGH, MEDIUM, LOW

    @Column(name = "rule_action", nullable = false)
    private String ruleAction = "ALERT"; // ALERT, DROP, BLOCK_IP

    @Column(name = "block_duration_seconds")
    private Integer blockDurationSeconds = 0;

    @Column(name = "rate_limit_count")
    private Integer rateLimitCount;

    @Column(name = "rate_limit_window_seconds")
    private Integer rateLimitWindowSeconds;

    @Column(nullable = false)
    private boolean enabled = true;

    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }
}
