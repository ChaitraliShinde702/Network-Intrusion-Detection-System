package com.nids.backend.repository;

import com.nids.backend.model.DetectionRule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DetectionRuleRepository extends JpaRepository<DetectionRule, Long> {
    List<DetectionRule> findByEnabledTrue();
    List<DetectionRule> findAllByOrderByCreatedAtDesc();
}
