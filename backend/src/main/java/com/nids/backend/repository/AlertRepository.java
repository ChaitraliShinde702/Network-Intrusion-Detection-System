package com.nids.backend.repository;

import com.nids.backend.model.Alert;
import com.nids.backend.model.DataSource;
import com.nids.backend.model.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;

public interface AlertRepository extends JpaRepository<Alert, Long> {
    // User-scoped queries
    List<Alert> findTop50ByOwnerOrderByTimestampDesc(User owner);
    List<Alert> findTop50ByOwnerAndSourceOrderByTimestampDesc(User owner, DataSource source);
    Page<Alert> findByOwnerAndAlertDateOrderByTimestampDesc(User owner, LocalDate date, Pageable pageable);
    Page<Alert> findByOwnerAndSourceAndAlertDateOrderByTimestampDesc(User owner, DataSource source, LocalDate date, Pageable pageable);

    // Admin god-mode (backwards compat for analytics)
    List<Alert> findTop50ByOrderByTimestampDesc();
    List<Alert> findTop50BySourceOrderByTimestampDesc(DataSource source);
    Page<Alert> findByAlertDateOrderByTimestampDesc(LocalDate date, Pageable pageable);
    Page<Alert> findBySourceAndAlertDateOrderByTimestampDesc(DataSource source, LocalDate date, Pageable pageable);

    void deleteByOwner(User owner);
}
