package com.nids.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Data
@Table(name = "alert", indexes = {
    @Index(name = "idx_alert_date", columnList = "alert_date"),
    @Index(name = "idx_alert_owner", columnList = "user_id")
})
public class Alert {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String description;
    private String severity; // "LOW", "MEDIUM", "HIGH", "CRITICAL"
    private String sourceIp;
    private String targetIp;

    @Column(name = "country_code", length = 8)
    private String countryCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, length = 16)
    private DataSource source = DataSource.SYNTHETIC;

    private LocalDateTime timestamp;

    @Column(name = "alert_date")
    private LocalDate alertDate;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User owner;
}
