package com.nids.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "blocked_ip", indexes = {
    @Index(name = "idx_blocked_ip_address", columnList = "ip_address"),
    @Index(name = "idx_blocked_ip_owner", columnList = "user_id")
})
public class BlockedIp {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "ip_address", nullable = false)
    private String ipAddress;

    private String reason;         // e.g. "Auto-blocked: Data Exfiltration / Oversized Packet"
    private String severity;       // The severity that triggered the block
    private String attackType;     // The attack type that caused the block

    @Column(nullable = false)
    private boolean active = true; // Can be unblocked (set to false)

    private LocalDateTime blockedAt;
    private LocalDateTime unblockedAt;
    private LocalDateTime expiresAt;

    private int blockedPacketCount; // Counter for how many packets were dropped since block

    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, length = 16)
    private DataSource source = DataSource.SYNTHETIC;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "user_id")
    private User owner;

    @PrePersist
    protected void onCreate() {
        blockedAt = LocalDateTime.now();
    }
}
