package com.nids.backend.service;

import com.nids.backend.model.DataSource;
import com.nids.backend.model.NetworkPacket;
import com.nids.backend.model.User;
import com.nids.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

import java.util.Random;

@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "nids.simulation.enabled", havingValue = "true", matchIfMissing = false)
public class SimulationService {

    @Autowired
    private NidsEngineService engineService;

    @Autowired
    private UserRepository userRepository;

    private final Random random = new Random();
    private final String[] protocols = {"TCP", "UDP", "ICMP", "HTTP"};

    // Cache the admin user to avoid DB lookups every 2 seconds
    private User adminUser = null;

    private User getAdminUser() {
        if (adminUser == null) {
            adminUser = userRepository.findByUsername("admin").orElse(null);
        }
        return adminUser;
    }

    // Simulate live network traffic every 10 seconds
    @Scheduled(fixedRate = 10000)
    public void generateTraffic() {
        User owner = getAdminUser();
        if (owner == null) return; // Admin not seeded yet

        NetworkPacket packet = new NetworkPacket();

        // Generate random IPs
        packet.setSourceIp("192.168.1." + (random.nextInt(100) + 2));
        packet.setDestinationIp("10.0.0." + (random.nextInt(254) + 1));

        // Normal traffic generation most of the time
        int chance = random.nextInt(100);

        if (chance < 80) {
            // Normal Traffic
            packet.setSourcePort(random.nextInt(60000) + 1024);
            packet.setDestinationPort(random.nextInt(1000) + 1); // standard ports
            packet.setProtocol(protocols[random.nextInt(protocols.length)]);
            packet.setLength(random.nextInt(1500) + 40); // Normal ethernet frame
        } else {
            // Inject Anomaly for Demo (20% chance)
            int anomalyType = random.nextInt(3);
            if (anomalyType == 0) {
                // Trigger Rule 1: SSH Brute force
                packet.setDestinationPort(22);
                packet.setProtocol("TCP");
                packet.setLength(800);
            } else if (anomalyType == 1) {
                // Trigger Rule 2: Exfiltration
                packet.setDestinationPort(443);
                packet.setProtocol("TCP");
                packet.setLength(70000); // Exceeds threshold
            } else {
                // Trigger Rule 3: Ping of Death
                packet.setProtocol("ICMP");
                packet.setDestinationPort(0);
                packet.setLength(1500);
            }
        }

        engineService.evaluateIncomingPacket(packet, owner, DataSource.SYNTHETIC);
    }
}
