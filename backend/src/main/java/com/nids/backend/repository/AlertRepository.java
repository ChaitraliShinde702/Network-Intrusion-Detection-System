package com.nids.backend.repository;

import com.nids.backend.model.Alert;
import com.nids.backend.model.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;

public interface AlertRepository extends JpaRepository<Alert, Long> {
    // User-scoped queries
    List<Alert> findTop50ByOwnerOrderByTimestampDesc(User owner);
    Page<Alert> findByOwnerAndAlertDateOrderByTimestampDesc(User owner, LocalDate date, Pageable pageable);

    // Admin god-mode (backwards compat for analytics)
    List<Alert> findTop50ByOrderByTimestampDesc();
    Page<Alert> findByAlertDateOrderByTimestampDesc(LocalDate date, Pageable pageable);

    void deleteByOwner(User owner);
}
