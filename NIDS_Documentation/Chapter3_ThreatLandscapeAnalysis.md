---

<div align="center">

```
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║                      CHAPTER  3                             ║
║                                                              ║
║             THREAT LANDSCAPE ANALYSIS                        ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
```

</div>

---

## 3.1 Common Cyber Threats

Understanding the threat landscape is foundational to designing an effective intrusion detection system. NIDS.AI was engineered with specific threat categories in mind — each detection rule in the system maps to one or more of the common attack patterns described in this section. The following threats represent the most frequently observed categories of malicious network activity that NIDS.AI is designed to detect, log, and alert upon.

### 3.1.1 Port Scanning

Port scanning is typically the first phase of a network attack. An attacker probes a target host or range of hosts by sending packets to a series of TCP or UDP ports and observing which ports respond, thereby mapping open services. Common scanning techniques include:

- **TCP SYN Scan (Half-Open Scan)**: The attacker sends SYN packets to target ports. An open port responds with SYN-ACK; a closed port responds with RST. Because the connection is never completed, this scan is stealthy and generates minimal log entries on the target.
- **TCP Connect Scan**: A full TCP three-way handshake is completed for each probed port. Easier to detect but widely used.
- **UDP Scan**: Sends UDP packets to target ports. Closed ports respond with ICMP "port unreachable" messages.
- **NULL, FIN, and XMAS Scans**: Send packets with unusual flag combinations to evade simple firewall rules.

Tools such as **Nmap** are the most widely used for port scanning by both attackers (reconnaissance) and defenders (network auditing).

**Detection in NIDS.AI**: A port scan generates a high volume of short TCP or UDP packets directed at sequential or random ports from a single source IP. NIDS.AI can detect this via rules targeting unusually low packet lengths (characteristic of bare SYN packets) combined with TCP protocol matching. Future rule sets could flag repeated connection attempts from a single source IP within a time window.

### 3.1.2 Denial of Service (DoS) and Distributed Denial of Service (DDoS)

DoS and DDoS attacks aim to exhaust the resources of a target system — bandwidth, CPU, memory, or connection tables — rendering it unavailable to legitimate users. Key variants include:

- **Volumetric Attacks**: Flood the target with traffic (UDP floods, ICMP floods, DNS amplification). The goal is to saturate the target's internet connection.
- **Protocol Attacks**: Exploit weaknesses in network protocol implementations. TCP SYN floods exploit the server's connection state table by sending many SYN packets without completing the handshake, filling the server's half-open connection queue.
- **Application Layer Attacks (Layer 7)**: Target specific application services — HTTP GET floods, Slowloris attacks — designed to exhaust web server thread pools with seemingly legitimate requests.

DDoS attacks have grown dramatically in scale: Cloudflare reported mitigating a 71 million requests-per-second HTTP DDoS attack in 2023, the largest on record at the time.

**Detection in NIDS.AI**: ICMP flood attacks — a common volumetric DoS vector — are directly modeled in the synthetic traffic generator (`protocol="ICMP"`, `length=1500`, the maximum standard Ethernet frame payload). The corresponding NIDS.AI detection rule flags oversized ICMP packets as **HIGH** severity. Similarly, oversized TCP/UDP packets or abnormally high packet rates from a single source can be flagged via length-threshold rules.

### 3.1.3 Brute Force Attacks

Brute force attacks attempt to gain unauthorized access to a system by systematically trying all possible passwords or credentials. Network-level brute force attacks are commonly targeted at services exposed on well-known ports:

- **SSH Brute Force (Port 22)**: Automated tools (Hydra, Medusa) attempt thousands of username/password combinations against SSH servers. SSH is a high-value target because successful compromise grants interactive shell access.
- **RDP Brute Force (Port 3389)**: Targeting Windows Remote Desktop Protocol — especially prevalent since the pandemic-driven shift to remote work.
- **FTP Brute Force (Port 21)**: Attempting to compromise file transfer servers for data exfiltration or as staging points.
- **Web Login Brute Force (Port 80/443)**: Credential stuffing against web application login forms using leaked credential databases.

**Detection in NIDS.AI**: SSH brute force is one of the three built-in anomaly patterns in NIDS.AI's synthetic traffic generator and is captured by the default detection rule: `protocol="TCP"`, `port=22`, `minLength=700`. Multiple high-volume TCP connections to port 22 with substantial payloads are a reliable indicator of automated SSH login attempts. The alert is classified as **CRITICAL** severity — the highest level — reflecting the serious risk of successful compromise.

### 3.1.4 Man-in-the-Middle (MitM) Attacks

MitM attacks involve an attacker secretly intercepting and potentially altering communications between two parties who believe they are communicating directly with each other. Common network-level MitM techniques include:

- **ARP Poisoning**: The attacker sends forged ARP (Address Resolution Protocol) replies to associate their MAC address with a legitimate IP address on the local network, redirecting traffic through their machine.
- **DNS Spoofing**: Corrupt DNS cache entries redirect users from legitimate domains to attacker-controlled servers.
- **SSL Stripping**: Downgrade HTTPS connections to HTTP, exposing credentials and sensitive data in plaintext.
- **BGP Hijacking**: At the internet routing level, attackers announce false BGP routes to redirect large volumes of traffic.

**Detection in NIDS.AI**: ARP poisoning generates unusual ARP traffic patterns that can be detected by monitoring for ARP replies not preceded by ARP requests, or for multiple ARP replies mapping the same IP to different MACs. While NIDS.AI's current rule engine operates at the IP layer (Layer 3 and above), future rule extensions could incorporate Layer 2 ARP monitoring through the Scapy agent, which is fully capable of capturing ARP packets.

### 3.1.5 Malware Command-and-Control (C2) Communication

Once malware infects a host, it typically establishes communication with a Command-and-Control (C2) server operated by the attacker. C2 channels are used to receive instructions (execute commands, exfiltrate data, deploy additional payloads) and report back results. Common C2 communication patterns include:

- **HTTP/HTTPS Beaconing**: Malware sends periodic HTTP requests to C2 servers, often mimicking legitimate browser traffic. The regularity of the beacon interval is a detection indicator.
- **DNS Tunneling**: Data is encoded in DNS queries and responses to exfiltrate information through firewalls that permit DNS traffic.
- **IRC and Custom Protocol C2**: Older malware families used IRC channels; modern malware increasingly uses encrypted custom protocols over non-standard ports.
- **Domain Generation Algorithms (DGAs)**: Malware generates a large number of pseudo-random domain names and attempts to connect to them, making blocklist-based detection impractical.

**Detection in NIDS.AI**: C2 beaconing to unusual ports or with unusual packet sizes can be captured by NIDS.AI rules targeting specific port/protocol/length combinations. Connections to port 443 (HTTPS) with abnormally large payloads — indicative of data exfiltration over encrypted channels — are modeled as the second anomaly type in the synthetic generator (`protocol="TCP"`, `port=443`, `length=70000`) and flagged as **HIGH** severity.

### 3.1.6 SQL Injection and Web Application Attacks

While primarily an application-layer threat, SQL injection and related web attacks (XSS, CSRF, command injection) often generate detectable network signatures. SQL injection payloads, for instance, are often significantly longer than normal API requests due to the embedded SQL syntax.

**Detection in NIDS.AI**: Though NIDS.AI operates primarily at the network packet level rather than the application payload level, unusually large HTTP/HTTPS request payloads — potentially indicative of injection attacks — can be flagged via packet length rules. Future versions incorporating deep packet inspection (DPI) capabilities could parse HTTP payloads for injection patterns.

---

## 3.2 Advanced Persistent Threats (APTs)

Advanced Persistent Threats represent the most sophisticated category of cyber attack. Unlike opportunistic attacks that seek quick financial gain, APTs are characterized by:

- **Advanced techniques**: Zero-day exploits, custom malware, living-off-the-land (LotL) techniques using legitimate system tools.
- **Persistence**: Attackers establish long-term footholds in target networks, often remaining undetected for months or years.
- **Specific targets**: APTs target specific high-value organizations — government agencies, defense contractors, critical infrastructure operators, financial institutions — for strategic intelligence gathering, sabotage, or financial theft.
- **Resourced actors**: APT groups are typically nation-state sponsored or well-funded criminal organizations with dedicated teams of specialists.

### 3.2.1 APT Kill Chain

The **Cyber Kill Chain**, developed by Lockheed Martin (Hutchins et al., 2011), models APT attacks as a sequence of stages:

1. **Reconnaissance**: Gathering information about the target — employee names, email formats, network topology, exposed services. Passive reconnaissance uses publicly available information (OSINT); active reconnaissance involves direct probing (port scanning, vulnerability scanning).
2. **Weaponization**: Creating an exploit payload — typically a malicious document, a drive-by download script, or a watering hole attack — tailored to a vulnerability discovered during reconnaissance.
3. **Delivery**: Transmitting the weaponized payload to the target — via spear phishing email, compromised supply chain software, or a malicious USB device.
4. **Exploitation**: The payload exploits a vulnerability in the target system to execute attacker-controlled code.
5. **Installation**: The attacker installs a persistent backdoor or Remote Access Trojan (RAT) to maintain access even if the initial exploit vector is patched.
6. **Command and Control (C2)**: The installed malware establishes an outbound connection to the attacker's C2 infrastructure.
7. **Actions on Objectives**: The attacker executes their primary goal — data exfiltration, lateral movement, ransomware deployment, or sabotage.

**Detection Opportunities for NIDS.AI**: NIDS.AI is most effective at detecting the **Reconnaissance**, **C2**, and **Actions on Objectives** stages of the kill chain:

- **Reconnaissance**: Port scanning and vulnerability probing generate detectable network traffic patterns (unusually large numbers of connection attempts across port ranges from a single source).
- **C2**: Beaconing behavior, connections to unusual ports, DNS tunneling, and large outbound data transfers are all detectable via packet-level analysis.
- **Actions on Objectives**: Data exfiltration often manifests as unusually large outbound packets or sustained high-volume connections to external IPs — detectable via NIDS.AI's maximum packet length rules.

### 3.2.2 Notable APT Groups and Campaigns Relevant to NIDS

Several high-profile APT campaigns illustrate the network-level indicators that NIDS systems are designed to detect:

**APT1 (Comment Crew / Unit 61398)** — A Chinese state-sponsored group documented by Mandiant (2013). APT1 operations involved extensive spear phishing, custom malware families (WEBC2, BISCUIT), and C2 communication over TCP ports 80 and 443 using custom protocols that mimicked HTTP. NIDS rules targeting unusual packet sizes and connection patterns to standard web ports — like those in NIDS.AI — would have generated alerts on this C2 traffic.

**WannaCry Ransomware (2017)** — Exploited the EternalBlue vulnerability (MS17-010) in SMBv1 over TCP port 445 to propagate laterally through networks. The worm component performed rapid network scanning and generated enormous volumes of TCP traffic to port 445 across entire subnets. A NIDS.AI rule targeting `protocol="TCP"`, `port=445` with high packet volumes would have detected this propagation pattern.

**SolarWinds / Sunburst (2020)** — A highly sophisticated supply chain attack attributed to Russian APT group Cozy Bear. The Sunburst backdoor communicated with C2 infrastructure using HTTPS with DGA-generated subdomains, specifically designed to evade signature-based detection. This campaign highlights the limitations of rule-based NIDS against the most advanced APTs and underscores the value of ML-based behavioral analytics as a complement to rule engines.

---

## 3.3 Threat Actor Profiling

Understanding who launches attacks — and why — is essential for prioritizing detection rules and response procedures. Threat actors are typically categorized along two dimensions: **motivation** and **capability**.

### 3.3.1 Nation-State Actors

**Profile**: Governments and military organizations that conduct cyber operations for intelligence gathering, strategic disruption, or economic espionage. They possess the highest capability levels — access to zero-day exploits, large teams of specialists, and nearly unlimited operational time.

**Motivations**: Espionage, sabotage of critical infrastructure, theft of intellectual property, election interference, financial sanctions evasion.

**Relevant TTPs (Tactics, Techniques, and Procedures)**:
- Living-off-the-land (LotL): Using legitimate Windows tools (PowerShell, WMI, certutil) for malicious purposes to avoid triggering signature-based detections.
- Custom implants that communicate over standard ports (80, 443) using legitimate protocols.
- Long dwell times — months or years inside target networks before executing objectives.

**NIDS.AI Relevance**: Nation-state actors deliberately avoid the obvious network signatures (port scans, known malware hashes) that basic NIDS rules catch. However, even advanced actors generate some network anomalies — unusual outbound connections, abnormal data volumes, or connections to newly registered domains — that behavioral analytics can surface. NIDS.AI's architecture supports adding such behavioral rules as the rule library matures.

### 3.3.2 Cybercriminal Organizations

**Profile**: Organized groups motivated by financial gain. They range from sophisticated criminal enterprises (FIN7, Lazarus Group's financially motivated operations) to loosely affiliated ransomware-as-a-service (RaaS) operators.

**Motivations**: Financial theft, ransomware payments, business email compromise (BEC), cryptocurrency theft, selling stolen data.

**Relevant TTPs**:
- Ransomware deployment preceded by network reconnaissance and lateral movement.
- Mass credential stuffing against web applications.
- Exploitation of publicly known vulnerabilities (often within days of CVE publication).
- Data exfiltration before encryption — "double extortion."

**NIDS.AI Relevance**: Many cybercriminal TTPs generate detectable network signatures — lateral movement over SMB, brute force against RDP and SSH, large data transfers before ransomware detonation. NIDS.AI's SSH brute force detection rule directly addresses one of the most common initial access techniques used by ransomware groups.

### 3.3.3 Hacktivists

**Profile**: Individuals or loosely affiliated groups motivated by political, social, or ideological causes. Groups such as Anonymous and its affiliated collectives have historically targeted government websites, financial institutions, and organizations whose policies they oppose.

**Motivations**: Political protest, ideological disruption, raising public awareness of specific issues.

**Relevant TTPs**:
- DDoS attacks against web properties.
- Web defacement.
- Doxing (publishing stolen personal information).

**NIDS.AI Relevance**: DDoS attacks — a primary hacktivist technique — generate the most obvious network-level signatures: extreme volumetric traffic from many sources. NIDS.AI's ICMP and large-packet detection rules are directly applicable.

### 3.3.4 Insider Threats

**Profile**: Employees, contractors, or business partners who misuse their legitimate access to organizational systems — either maliciously (data theft, sabotage) or accidentally (misconfiguration, falling victim to social engineering).

**Motivations**: Financial gain, revenge, ideology, or negligence.

**Relevant TTPs**:
- Unauthorized data access and exfiltration via internal file shares.
- Privilege escalation to access restricted systems.
- Installing unauthorized software or remote access tools.

**NIDS.AI Relevance**: Because the NIDS.AI agent captures internal network traffic (not just perimeter traffic), it can detect unusual lateral movement patterns — e.g., a workstation connecting to servers it has never previously accessed, or unusually large file transfers to external cloud storage services. The multi-tenant architecture also means that access to each organization's security data is strictly controlled, reducing the risk of a privileged NIDS.AI user accessing another organization's data.

### 3.3.5 Script Kiddies

**Profile**: Low-skill actors who use pre-built exploit tools and scripts without deep understanding of the underlying techniques. They typically target low-hanging fruit — unpatched systems, weak passwords, default credentials.

**Motivations**: Curiosity, notoriety, minor financial gain.

**Relevant TTPs**:
- Automated scanning using tools like Shodan, Masscan, Nmap.
- Running known exploit code from public repositories.
- Credential stuffing with leaked password lists.

**NIDS.AI Relevance**: Script kiddies generate some of the most obvious network signatures — high-volume port scans, automated brute force attempts, and exploitation of well-known vulnerabilities. NIDS.AI's detection rules are highly effective against this threat category.

---

## 3.4 Vulnerability Assessment

A vulnerability assessment identifies and evaluates weaknesses in a system's security posture. In the context of NIDS.AI, vulnerability assessment operates at two levels: the vulnerabilities in the **monitored network** that NIDS.AI helps detect, and the vulnerabilities within **NIDS.AI itself** that must be addressed to ensure the system is trustworthy.

### 3.4.1 Common Vulnerability Categories in Monitored Networks

**Unpatched Software**: The most prevalent source of exploitable vulnerabilities. Organizations that fail to apply security patches promptly leave known vulnerabilities open to exploitation. The NIDS.AI detection engine can be configured with rules that flag network activity characteristic of attempts to exploit specific CVEs — for instance, rules targeting SMB port 445 with specific packet size ranges associated with EternalBlue exploitation.

**Misconfigured Services**: Services exposed to the network with default credentials, unnecessary open ports, or overly permissive firewall rules. NIDS.AI's traffic monitoring provides ongoing visibility into which services are being accessed and from where, helping administrators identify misconfigured or unnecessarily exposed services.

**Weak Authentication**: Services using weak or default passwords are primary targets for brute force attacks. NIDS.AI's SSH and service-specific brute force detection rules directly address the network symptoms of these attacks.

**Unencrypted Data Transmission**: Services transmitting sensitive data in plaintext (FTP, Telnet, HTTP) are vulnerable to interception. While NIDS.AI does not decrypt traffic, it can flag connections to known plaintext protocol ports (21, 23, 80) that should be using encrypted alternatives.

**Third-Party and Supply Chain Vulnerabilities**: As demonstrated by the SolarWinds attack, software supply chain vulnerabilities represent a significant and difficult-to-detect risk. NIDS.AI's behavioral anomaly detection — monitoring for unusual C2 communication patterns — is more likely to detect supply chain compromises than signature-based approaches.

### 3.4.2 NIDS.AI's Own Security Posture

During the development of NIDS.AI, several security considerations were identified and addressed within the system itself:

**Authentication and Authorization**: NIDS.AI implements JWT-based authentication for all API endpoints. Admin-only routes (user management, rules engine) are protected by Spring Security's `@PreAuthorize("hasRole('ADMIN')")` annotation. The agent-to-backend communication uses API key authentication via the `X-API-Key` header, preventing unauthorized agents from injecting fabricated traffic data.

**Password Security**: All user passwords are hashed using BCrypt before storage in the database. BCrypt's adaptive cost factor makes brute force attacks against the password database computationally expensive even if the database is compromised.

**SQL Injection Prevention**: The Spring Data JPA repository layer uses parameterized queries exclusively — user-supplied input is never interpolated directly into SQL statements, preventing SQL injection attacks.

**Input Validation**: The `AgentController` accepts only structured JSON packet data; unstructured input is rejected by Jackson's JSON deserialization layer. The `NidsEngineService` performs null-safe comparisons on all rule conditions, preventing null pointer exceptions on malformed input.

**Identified Security Gaps**: The current implementation has several known security gaps that would need to be addressed before production deployment:
- Database credentials are stored in plaintext in `application.properties` — these should be externalized to environment variables or a secrets management service (e.g., HashiCorp Vault).
- CSRF protection is disabled — while this is acceptable for a stateless JWT-based API, the frontend should implement CSRF token handling if session-based authentication is ever introduced.
- The WebSocket endpoint (`/ws-nids`) is currently accessible without authentication — in production, WebSocket connections should also be JWT-verified.
- `spring.jpa.hibernate.ddl-auto=update` is set in production — this should be changed to `validate` or `none`, with schema changes managed through a migration tool such as Flyway or Liquibase.

---

*End of Chapter 3*
