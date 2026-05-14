package com.nids.backend.repository;

import com.nids.backend.model.NetworkPacket;
import com.nids.backend.model.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

import java.time.LocalDate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface NetworkPacketRepository extends JpaRepository<NetworkPacket, Long> {
    // User-scoped queries
    List<NetworkPacket> findTop100ByOwnerOrderByTimestampDesc(User owner);
    Page<NetworkPacket> findByOwnerAndPacketDateOrderByTimestampDesc(User owner, LocalDate date, Pageable pageable);

    // Admin god-mode
    List<NetworkPacket> findTop100ByOrderByTimestampDesc();
    Page<NetworkPacket> findByPacketDateOrderByTimestampDesc(LocalDate date, Pageable pageable);

    void deleteByOwner(User owner);
}
