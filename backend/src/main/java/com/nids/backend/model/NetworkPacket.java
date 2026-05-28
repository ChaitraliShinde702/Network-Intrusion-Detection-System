package com.nids.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Data
@Table(name = "network_packet", indexes = {
    @Index(name = "idx_packet_date", columnList = "packet_date"),
    @Index(name = "idx_packet_owner", columnList = "user_id")
})
public class NetworkPacket {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String sourceIp;
    private String destinationIp;
    private int sourcePort;
    private int destinationPort;
    private String protocol;
    private int length;

    // For ML / Alert context later
    private boolean isAnomaly;
    private String attackType; // e.g. "Normal", "DDoS", "PortScan"

    // ── Enriched pre-classification fields (populated by the agent) ──
    // Hyphen-separated TCP flag mnemonic, e.g. "SYN", "SYN-ACK", "PSH-ACK", "RST".
    @Column(name = "tcp_flags", length = 32)
    private String tcpFlags;

    // Layer-4 payload size in bytes (excludes IP/TCP/UDP headers).
    @Column(name = "payload_length")
    private Integer payloadLength;

    // IP TTL — useful for distinguishing local vs distant hops.
    @Column(name = "ttl")
    private Integer ttl;

    // Anomaly score from the ML service (sklearn IsolationForest decision_function).
    // NULL while the packet is awaiting scoring. Lower (more negative) = more anomalous.
    @Column(name = "ml_score")
    private Double mlScore;

    @Column(name = "raw_payload", length = 1024)
    private String rawPayload;

    private Double latitude;
    private Double longitude;

    @Column(name = "country_code", length = 8)
    private String countryCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, length = 16)
    private DataSource source = DataSource.SYNTHETIC;

    private LocalDateTime timestamp;

    @Column(name = "packet_date")
    private LocalDate packetDate;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User owner;

    // Exposed for the ML service to bucket packets by owner without leaking the User graph.
    @JsonProperty("ownerUsername")
    public String getOwnerUsername() {
        return owner != null ? owner.getUsername() : null;
    }
}
