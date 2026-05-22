package com.nids.backend.model;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;
import lombok.Builder;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "users")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false)
    private String username;

    @Column(nullable = false)
    private String password;

    private String email;
    private String organization;

    @Column(nullable = false)
    private String role; // "ADMIN" or "USER"

    @Column(unique = true, nullable = false)
    private String apiKey; // Unique key for Python agent authentication

    private boolean enabled;
    private LocalDateTime createdAt;
    private LocalDateTime agentLastSeen;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        if (apiKey == null || apiKey.isEmpty()) {
            apiKey = UUID.randomUUID().toString().replace("-", "");
        }
        if (role == null || role.isEmpty()) {
            role = "USER";
        }
    }
}
