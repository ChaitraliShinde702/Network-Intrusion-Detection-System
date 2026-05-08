package com.nids.backend.controller;

import com.nids.backend.model.User;
import com.nids.backend.repository.AlertRepository;
import com.nids.backend.repository.NetworkPacketRepository;
import com.nids.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.data.domain.PageRequest;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final UserRepository userRepository;
    private final AlertRepository alertRepository;
    private final NetworkPacketRepository packetRepository;

    @GetMapping("/users")
    public List<Map<String, Object>> getAllUsers() {
        return userRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::toSafeMap)
                .collect(Collectors.toList());
    }

    @GetMapping("/users/{id}")
    public ResponseEntity<?> getUserById(@PathVariable Long id) {
        return userRepository.findById(id)
                .map(user -> ResponseEntity.ok(toSafeMap(user)))
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/users/{id}")
    public ResponseEntity<?> updateUser(@PathVariable Long id, @RequestBody Map<String, Object> updates) {
        return userRepository.findById(id)
                .map(user -> {
                    if (updates.containsKey("role")) user.setRole((String) updates.get("role"));
                    if (updates.containsKey("enabled")) user.setEnabled((Boolean) updates.get("enabled"));
                    if (updates.containsKey("email")) user.setEmail((String) updates.get("email"));
                    if (updates.containsKey("organization")) user.setOrganization((String) updates.get("organization"));
                    userRepository.save(user);
                    return ResponseEntity.ok(toSafeMap(user));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<?> deleteUser(@PathVariable Long id) {
        if (userRepository.existsById(id)) {
            userRepository.deleteById(id);
            return ResponseEntity.ok().build();
        }
        return ResponseEntity.notFound().build();
    }

    @PatchMapping("/users/{id}/toggle")
    public ResponseEntity<?> toggleUser(@PathVariable Long id) {
        return userRepository.findById(id)
                .map(user -> {
                    user.setEnabled(!user.isEnabled());
                    userRepository.save(user);
                    return ResponseEntity.ok(toSafeMap(user));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    // Never expose password hash to the frontend
    private Map<String, Object> toSafeMap(User user) {
        Map<String, Object> map = new HashMap<>();
        map.put("id", user.getId());
        map.put("username", user.getUsername());
        map.put("email", user.getEmail());
        map.put("organization", user.getOrganization());
        map.put("role", user.getRole());
        map.put("apiKey", user.getApiKey());
        map.put("enabled", user.isEnabled());
        map.put("createdAt", user.getCreatedAt());
        return map;
    }

    // --- GOD-MODE: View any user's NIDS data ---

    @GetMapping("/users/{id}/alerts")
    public ResponseEntity<?> getUserAlerts(@PathVariable Long id,
                                           @RequestParam(required = false) String date,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "10") int size) {
        return userRepository.findById(id)
                .map(user -> {
                    LocalDate filterDate = (date != null && !date.isEmpty()) ? LocalDate.parse(date) : LocalDate.now();
                    return ResponseEntity.ok(alertRepository.findByOwnerAndAlertDateOrderByTimestampDesc(user, filterDate, PageRequest.of(page, size)));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/users/{id}/packets")
    public ResponseEntity<?> getUserPackets(@PathVariable Long id,
                                            @RequestParam(required = false) String date,
                                            @RequestParam(defaultValue = "0") int page,
                                            @RequestParam(defaultValue = "10") int size) {
        return userRepository.findById(id)
                .map(user -> {
                    LocalDate filterDate = (date != null && !date.isEmpty()) ? LocalDate.parse(date) : LocalDate.now();
                    return ResponseEntity.ok(packetRepository.findByOwnerAndPacketDateOrderByTimestampDesc(user, filterDate, PageRequest.of(page, size)));
                })
                .orElse(ResponseEntity.notFound().build());
    }
}
