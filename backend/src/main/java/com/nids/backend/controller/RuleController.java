package com.nids.backend.controller;

import com.nids.backend.model.DetectionRule;
import com.nids.backend.repository.DetectionRuleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/rules")
@RequiredArgsConstructor
public class RuleController {

    private final DetectionRuleRepository ruleRepository;

    @GetMapping
    public List<DetectionRule> getAllRules() {
        return ruleRepository.findAllByOrderByCreatedAtDesc();
    }

    @PostMapping
    public DetectionRule createRule(@RequestBody DetectionRule rule) {
        rule.setId(null); // Ensure new entity
        return ruleRepository.save(rule);
    }

    @PutMapping("/{id}")
    public ResponseEntity<DetectionRule> updateRule(@PathVariable Long id, @RequestBody DetectionRule updated) {
        return ruleRepository.findById(id)
            .map(existing -> {
                existing.setName(updated.getName());
                existing.setDescription(updated.getDescription());
                existing.setProtocol(updated.getProtocol());
                existing.setPort(updated.getPort());
                existing.setMinLength(updated.getMinLength());
                existing.setMaxLength(updated.getMaxLength());
                existing.setSeverity(updated.getSeverity());
                existing.setEnabled(updated.isEnabled());
                return ResponseEntity.ok(ruleRepository.save(existing));
            })
            .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteRule(@PathVariable Long id) {
        if (ruleRepository.existsById(id)) {
            ruleRepository.deleteById(id);
            return ResponseEntity.ok().build();
        }
        return ResponseEntity.notFound().build();
    }

    @PatchMapping("/{id}/toggle")
    public ResponseEntity<DetectionRule> toggleRule(@PathVariable Long id) {
        return ruleRepository.findById(id)
            .map(rule -> {
                rule.setEnabled(!rule.isEnabled());
                return ResponseEntity.ok(ruleRepository.save(rule));
            })
            .orElse(ResponseEntity.notFound().build());
    }
}
