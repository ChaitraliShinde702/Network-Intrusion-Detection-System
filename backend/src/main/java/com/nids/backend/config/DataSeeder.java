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
            admin.setEmail("admin@nexusshield.com");
            admin.setOrganization("NexusShield Platform");
            admin.setRole("ADMIN");
            admin.setEnabled(true);
            userRepository.save(admin);
            System.out.println("[NexusShield] Default admin account created (admin / admin123).");
        }

        // --- Seed detection rules ---
        if (ruleRepository.count() > 0) return;

        DetectionRule sshRule = new DetectionRule();
        sshRule.setName("SSH Brute Force Attempt");
        sshRule.setDescription("Unusually large payload on SSH port — possible credential stuffing.");
        sshRule.setProtocol(null);
        sshRule.setPort(22);
        // Tightened: normal SSH session traffic peaks around ~1300 bytes during
        // interactive use. Only flag near-MTU packets and downgrade to MEDIUM
        // since a single packet is not conclusive proof of brute force.
        sshRule.setMinLength(1400);
        sshRule.setMaxLength(1500);
        sshRule.setSeverity("MEDIUM");
        sshRule.setRuleAction("ALERT");
        sshRule.setEnabled(true);
        ruleRepository.save(sshRule);

        DetectionRule exfilRule = new DetectionRule();
        exfilRule.setName("Data Exfiltration / Oversized Packet");
        exfilRule.setDescription("Per-packet size check — disabled by default. Modern NICs use TSO/GRO, so a single >65KB capture is almost always offload coalescing, not exfiltration. Real exfil detection should be volume/destination-based (stateful).");
        exfilRule.setProtocol(null);
        exfilRule.setPort(null);
        exfilRule.setMinLength(100000);
        exfilRule.setMaxLength(null);
        exfilRule.setSeverity("CRITICAL");
        exfilRule.setRuleAction("ALERT");
        exfilRule.setEnabled(false);
        ruleRepository.save(exfilRule);

        DetectionRule icmpRule = new DetectionRule();
        icmpRule.setName("ICMP Flood / Ping of Death");
        icmpRule.setDescription("Abnormally large ICMP packet detected (above standard MTU).");
        icmpRule.setProtocol("ICMP");
        icmpRule.setPort(null);
        // 1000 was too low — normal ping with payload hits ~1500. The classic
        // Ping-of-Death exploit used packets > MTU, so a 1500B floor catches
        // crafted oversized ICMP while ignoring everyday traffic.
        icmpRule.setMinLength(1500);
        icmpRule.setMaxLength(null);
        icmpRule.setSeverity("MEDIUM");
        icmpRule.setRuleAction("ALERT");
        icmpRule.setEnabled(true);
        ruleRepository.save(icmpRule);

        DetectionRule ransomwareRule = new DetectionRule();
        ransomwareRule.setName("Metasploit Reverse Shell / Ransomware Payload");
        ransomwareRule.setDescription("Detect connection attempts to suspicious listening port 4444 (Metasploit default reverse shell). Immediate host IPS blocking.");
        ransomwareRule.setProtocol("TCP");
        ransomwareRule.setPort(4444);
        ransomwareRule.setMinLength(null);
        ransomwareRule.setMaxLength(null);
        ransomwareRule.setSeverity("CRITICAL");
        ransomwareRule.setRuleAction("BLOCK_IP");
        ransomwareRule.setBlockDurationSeconds(120);
        ransomwareRule.setEnabled(true);
        ruleRepository.save(ransomwareRule);

        System.out.println("[NexusShield] Seeded 4 default detection rules.");
    }
}
