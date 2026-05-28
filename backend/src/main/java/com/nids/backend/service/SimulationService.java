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

    private final String[] externalIps = {
        "185.220.101.5", // US
        "95.213.14.22",  // RU
        "218.85.132.4",  // CN
        "80.82.77.33",   // NL
        "179.43.147.2",  // BR
        "103.28.162.5"   // AU
    };

    // Simulate live network traffic every 10 seconds
    @Scheduled(fixedRate = 10000)
    public void generateTraffic() {
        User owner = getAdminUser();
        if (owner == null) return; // Admin not seeded yet

        NetworkPacket packet = new NetworkPacket();
        packet.setDestinationIp("10.0.0." + (random.nextInt(254) + 1));

        int chance = random.nextInt(100);

        if (chance < 70) {
            // Normal Traffic - Local LAN source
            packet.setSourceIp("192.168.1." + (random.nextInt(100) + 2));
            packet.setSourcePort(random.nextInt(60000) + 1024);
            packet.setDestinationPort(random.nextInt(1000) + 1);
            packet.setProtocol(protocols[random.nextInt(protocols.length)]);
            packet.setLength(random.nextInt(1500) + 40);

            // Populate normal payload
            if ("HTTP".equals(packet.getProtocol())) {
                packet.setRawPayload("GET /index.html HTTP/1.1\r\nHost: local-server\r\nUser-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36\r\nAccept: text/html,application/xhtml+xml\r\n\r\n");
            } else if ("TCP".equals(packet.getProtocol())) {
                packet.setRawPayload("SELECT name, email FROM members WHERE status = 'active' LIMIT 5;");
            } else if ("UDP".equals(packet.getProtocol())) {
                packet.setRawPayload("\u0000\u0001\u0001\u0000\u0000\u0001\u0000\u0000\u0000\u0000\u0000\u0000\u0003www\u0006google\u0003com\u0000\u0000\u0001\u0000\u0001");
            } else {
                packet.setRawPayload("\u0008\u0000\u00f7\u00ff\u0000\u0000\u0000\u0000Ping Telemetry Ping Telemetry Ping Telemetry Ping Telemetry");
            }
        } else {
            // Inject Anomaly for Demo (30% chance) - External WAN source
            packet.setSourceIp(externalIps[random.nextInt(externalIps.length)]);
            int anomalyType = random.nextInt(3);

            if (anomalyType == 0) {
                // Trigger Rule 1: SSH Brute force
                packet.setSourcePort(random.nextInt(60000) + 1024);
                packet.setDestinationPort(22);
                packet.setProtocol("TCP");
                packet.setLength(800);
                packet.setRawPayload("SSH-2.0-OpenSSH_8.2p1\r\nFailed password for root from " + packet.getSourceIp() + " port 49216 ssh2\r\nInvalid user administrator\r\nInput_userauth_request: invalid user administrator [preauth]");
            } else if (anomalyType == 1) {
                // Trigger Rule 2: Exfiltration
                packet.setSourcePort(443);
                packet.setDestinationPort(443);
                packet.setProtocol("TCP");
                packet.setLength(70000); // Exceeds threshold
                packet.setRawPayload("SELECT * FROM customer_db.credit_cards; -- EXPORT DUMP TO HOST\n" + 
                    "PK\u0003\u0004\u0014\u0000\u0008\u0000\u0008\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000" +
                    "Binary ZIP Archive containing SQL dump: credit_card_number, expiration_date, cvv_hash, user_api_keys");
            } else {
                // Trigger Rule 3: Ping of Death
                packet.setProtocol("ICMP");
                packet.setDestinationPort(0);
                packet.setLength(1500);
                packet.setRawPayload("\u0008\u0000\u00f7\u00ff\u0000\u0000\u0000\u0000" + "PING_OF_DEATH_FLOOD_ATTACK_HEX_OVERFLOW_".repeat(30));
            }
        }

        engineService.evaluateIncomingPacket(packet, owner, DataSource.SYNTHETIC);
    }
}
