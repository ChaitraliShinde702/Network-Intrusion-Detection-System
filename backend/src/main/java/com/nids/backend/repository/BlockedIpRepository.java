package com.nids.backend.repository;

import com.nids.backend.model.BlockedIp;
import com.nids.backend.model.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BlockedIpRepository extends JpaRepository<BlockedIp, Long> {

    // Check if an IP is currently blocked for a specific user
    Optional<BlockedIp> findByIpAddressAndOwnerAndActiveTrue(String ipAddress, User owner);

    // Check if an IP is blocked globally (for admin view)
    List<BlockedIp> findByIpAddressAndActiveTrue(String ipAddress);

    // All blocked IPs for a user
    List<BlockedIp> findByOwnerAndActiveTrueOrderByBlockedAtDesc(User owner);

    // All blocked IPs system-wide (admin)
    List<BlockedIp> findByActiveTrueOrderByBlockedAtDesc();

    // All records (including unblocked) for audit
    List<BlockedIp> findByOwnerOrderByBlockedAtDesc(User owner);

    void deleteByOwner(User owner);

    List<BlockedIp> findAllByOrderByBlockedAtDesc();

    List<BlockedIp> findByActiveTrueAndExpiresAtBefore(java.time.LocalDateTime now);
}
