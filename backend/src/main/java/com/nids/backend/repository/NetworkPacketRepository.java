package com.nids.backend.repository;

import com.nids.backend.model.DataSource;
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
    List<NetworkPacket> findTop100ByOwnerAndSourceOrderByTimestampDesc(User owner, DataSource source);
    Page<NetworkPacket> findByOwnerAndPacketDateOrderByTimestampDesc(User owner, LocalDate date, Pageable pageable);
    Page<NetworkPacket> findByOwnerAndSourceAndPacketDateOrderByTimestampDesc(User owner, DataSource source, LocalDate date, Pageable pageable);

    // Admin god-mode
    List<NetworkPacket> findTop100ByOrderByTimestampDesc();
    List<NetworkPacket> findTop100BySourceOrderByTimestampDesc(DataSource source);
    Page<NetworkPacket> findByPacketDateOrderByTimestampDesc(LocalDate date, Pageable pageable);
    Page<NetworkPacket> findBySourceAndPacketDateOrderByTimestampDesc(DataSource source, LocalDate date, Pageable pageable);

    void deleteByOwner(User owner);

    // ── ML pipeline support ──
    // Packets the ML scorer hasn't processed yet.
    List<NetworkPacket> findTop500ByMlScoreIsNullAndSourceOrderByIdAsc(DataSource source);
    // Recently-scored "normal" traffic for the trainer to learn from.
    List<NetworkPacket> findTop2000BySourceAndIsAnomalyFalseOrderByIdDesc(DataSource source);
    // Labelled SYNTHETIC packets (mixed classes) for the offline evaluation harness.
    List<NetworkPacket> findTop2000BySourceOrderByIdDesc(DataSource source);
}
