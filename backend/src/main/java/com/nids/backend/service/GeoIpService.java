package com.nids.backend.service;

import lombok.Data;
import org.springframework.stereotype.Service;

@Service
public class GeoIpService {

    @Data
    public static class GeoInfo {
        private final String countryCode;
        private final double latitude;
        private final double longitude;
    }

    // Default SOC location: Kolkata, India (matching Asia/Kolkata timezone settings)
    private static final GeoInfo SOC_LOCATION = new GeoInfo("IN", 22.5726, 88.3639);

    // Dynamic mock attacker coordinate ranges mapping countries for global map
    private static final GeoInfo[] ATTACKERS = {
        new GeoInfo("US", 37.0902, -95.7129),    // USA
        new GeoInfo("RU", 61.5240, 105.3188),   // Russia
        new GeoInfo("CN", 35.8617, 104.1954),   // China
        new GeoInfo("DE", 51.1657, 10.4515),    // Germany
        new GeoInfo("BR", -14.2350, -51.9253),  // Brazil
        new GeoInfo("AU", -25.2744, 133.7751),  // Australia
        new GeoInfo("NL", 52.1326, 5.2913),     // Netherlands
        new GeoInfo("CA", 56.1304, -106.3468),  // Canada
        new GeoInfo("GB", 55.3781, -3.4360),    // UK
        new GeoInfo("UA", 48.3794, 31.1656)     // Ukraine
    };

    /**
     * Resolve IP address coordinates and country code.
     */
    public GeoInfo resolve(String ipAddress) {
        if (ipAddress == null || ipAddress.isBlank()) {
            return SOC_LOCATION;
        }

        // Map private local LAN blocks to the SOC
        if (ipAddress.startsWith("192.168.") || ipAddress.startsWith("10.") 
                || ipAddress.startsWith("172.16.") || ipAddress.startsWith("127.") 
                || "localhost".equalsIgnoreCase(ipAddress)) {
            return SOC_LOCATION;
        }

        // Geocode external/WAN IPs deterministically based on hash code
        int hash = Math.abs(ipAddress.hashCode());
        int index = hash % ATTACKERS.length;
        return ATTACKERS[index];
    }
}
