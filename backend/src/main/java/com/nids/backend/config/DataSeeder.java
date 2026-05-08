package com.nids.backend.config;

import com.nids.backend.model.DetectionRule;
import com.nids.backend.model.User;
import com.nids.backend.repository.DetectionRuleRepository;
import com.nids.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    private final DetectionRuleRepository ruleRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        // --- Seed default admin account ---
        if (userRepository.findByUsername("admin").isEmpty()) {
            User admin = new User();
            admin.setUsername("admin");
            admin.setPassword(passwordEncoder.encode("admin123"));
            admin.setEmail("admin@nids.ai");
            admin.setOrganization("NIDS Platform");
            admin.setRole("ADMIN");
            admin.setEnabled(true);
            userRepository.save(admin);
            System.out.println("[NIDS] Default admin account created (admin / admin123).");
        }

        // --- Seed detection rules ---
        if (ruleRepository.count() > 0) return;

        DetectionRule sshRule = new DetectionRule();
        sshRule.setName("SSH Brute Force Attempt");
        sshRule.setDescription("Unusual payload size on SSH port detected.");
        sshRule.setProtocol(null);
        sshRule.setPort(22);
        sshRule.setMinLength(500);
        sshRule.setMaxLength(1500);
        sshRule.setSeverity("HIGH");
        sshRule.setEnabled(true);
        ruleRepository.save(sshRule);

        DetectionRule exfilRule = new DetectionRule();
        exfilRule.setName("Data Exfiltration / Oversized Packet");
        exfilRule.setDescription("Packet size exceeds normal MTU limits dramatically.");
        exfilRule.setProtocol(null);
        exfilRule.setPort(null);
        exfilRule.setMinLength(65000);
        exfilRule.setMaxLength(null);
        exfilRule.setSeverity("CRITICAL");
        exfilRule.setEnabled(true);
        ruleRepository.save(exfilRule);

        DetectionRule icmpRule = new DetectionRule();
        icmpRule.setName("ICMP Flood / Ping of Death");
        icmpRule.setDescription("Abnormally large ICMP packet detected.");
        icmpRule.setProtocol("ICMP");
        icmpRule.setPort(null);
        icmpRule.setMinLength(1000);
        icmpRule.setMaxLength(null);
        icmpRule.setSeverity("MEDIUM");
        icmpRule.setEnabled(true);
        ruleRepository.save(icmpRule);

        System.out.println("[NIDS] Seeded 3 default detection rules.");
    }
}
