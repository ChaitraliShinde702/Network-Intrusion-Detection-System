---

<div align="center">

```
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║                      CHAPTER  4                             ║
║                                                              ║
║        SECURITY CONTROLS AND TECHNOLOGIES                    ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
```

</div>

---

## 4.1 Network Security

Network security encompasses all the policies, procedures, hardware, and software mechanisms deployed to protect the integrity, confidentiality, and availability of a computer network and its data. It is the foundational layer of any organizational security program and directly corresponds to the domain in which NIDS.AI operates.

### 4.1.1 Defense in Depth

The cornerstone philosophy of network security is **Defense in Depth** — the principle that no single security control is sufficient, and that multiple overlapping layers of protection must be deployed so that a failure in one layer does not result in a complete security breach. The layers typically include:

- **Perimeter Security**: Firewalls, border routers, and demilitarized zones (DMZ) that control traffic entering and leaving the network.
- **Network Segmentation**: Dividing the network into subnets (VLANs) to limit lateral movement in the event of a compromise.
- **Traffic Monitoring and Inspection**: IDS/IPS systems, deep packet inspection, and flow analysis tools.
- **Endpoint Security**: Antivirus, EDR (Endpoint Detection and Response) agents on individual hosts.
- **Application Security**: WAFs (Web Application Firewalls), secure coding practices, input validation.
- **Identity and Access Management**: Authentication, authorization, and audit logging.
- **Data Protection**: Encryption at rest and in transit, DLP (Data Loss Prevention) tools.

NIDS.AI occupies the **Traffic Monitoring and Inspection** layer of this defense-in-depth model. It does not replace firewalls or endpoint security tools — rather, it complements them by providing real-time visibility into the traffic that traverses the network, regardless of whether that traffic passed through the perimeter or originated internally.

### 4.1.2 Firewalls

A firewall is a network security device — hardware or software — that monitors and controls incoming and outgoing network traffic based on predefined security rules. Firewalls are the first line of perimeter defense.

**Types of Firewalls**:

- **Packet Filtering Firewalls**: Inspect individual packets and filter based on source/destination IP, port, and protocol. Fast but stateless — cannot detect attacks that span multiple packets.
- **Stateful Inspection Firewalls**: Track the state of active connections and make filtering decisions based on connection context (e.g., allowing return traffic for an established connection). More intelligent than packet filters.
- **Next-Generation Firewalls (NGFW)**: Combine stateful inspection with deep packet inspection, application awareness, user identity tracking, and integrated IPS capabilities. Examples: Palo Alto Networks NGFW, Cisco Firepower.
- **Web Application Firewalls (WAF)**: Specifically protect web applications by inspecting HTTP/HTTPS traffic for known attack patterns (OWASP Top 10). Examples: ModSecurity, AWS WAF.

**Relationship to NIDS.AI**: Firewalls are preventive controls — they block traffic that matches known-bad patterns before it reaches its destination. NIDS.AI is a detective control — it analyzes traffic that has already been allowed onto the network (whether by passing through a firewall or originating internally) and alerts on anomalous patterns. The two are complementary: a firewall reduces the volume of obviously malicious traffic, while NIDS.AI detects the subtle, low-and-slow attacks that firewalls miss.

### 4.1.3 Intrusion Prevention Systems (IPS)

An **Intrusion Prevention System (IPS)** extends the NIDS concept by adding the ability to actively block or modify traffic in response to detected threats, rather than only alerting. IPS systems are typically deployed inline — meaning all traffic passes through the IPS, which can drop packets, reset connections, or modify traffic in real time.

**IDS vs IPS Comparison**:

| Aspect | IDS (NIDS.AI) | IPS |
|---|---|---|
| Deployment | Out-of-band (passive monitoring) | Inline (active traffic path) |
| Response | Alert generation | Alert + Active block/drop |
| Performance impact | Minimal | Can introduce latency |
| Risk of false positives | Alerts only | Can block legitimate traffic |
| Complexity | Lower | Higher |

NIDS.AI is implemented as a pure IDS — it detects and alerts without blocking. This is appropriate for the current development stage, as inline IPS deployment requires careful tuning to avoid false-positive-driven outages. The alert-driven architecture allows security analysts to review detections and respond appropriately, reducing the risk of operational disruption from incorrectly blocked traffic.

### 4.1.4 Network Segmentation and VLANs

Network segmentation divides a flat network into isolated segments (subnets or VLANs), so that a compromised host cannot directly communicate with all other hosts on the network. Segmentation is a critical control against lateral movement — a key phase in both APT operations and ransomware propagation.

**Microsegmentation** — a more granular approach enabled by software-defined networking (SDN) and network virtualization — applies security policies at the individual workload level, allowing precise control over which services can communicate with which other services.

**Relevance to NIDS.AI**: In a segmented network, deploying NIDS.AI agents at each network segment boundary provides per-segment visibility. Traffic between segments that bypasses expected paths — e.g., a workstation VLAN directly accessing a database VLAN without going through an application server — would be detectable as an anomaly. The multi-tenant architecture of NIDS.AI naturally supports this by allowing different API keys to be assigned to agents monitoring different network segments.

### 4.1.5 VPNs and Encrypted Tunnels

Virtual Private Networks (VPNs) encrypt traffic between endpoints, protecting data confidentiality in transit. While VPNs are an important security control for remote access and inter-site connectivity, they present a challenge for network monitoring tools: encrypted traffic cannot be inspected for malicious content without decryption.

**Impact on NIDS**: Most NIDS tools, including NIDS.AI in its current form, cannot inspect the contents of encrypted tunnels. However, traffic metadata — source/destination IPs, ports, timing, and volume — remains visible even for encrypted connections and can still be used for behavioral anomaly detection. An unusually large volume of encrypted traffic to an external IP at an unusual time, for instance, may indicate data exfiltration even if the content cannot be read.

---

## 4.2 Endpoint Security

While NIDS.AI focuses on network-level monitoring, endpoint security controls are an essential complementary layer. Endpoint security protects individual devices — workstations, servers, mobile devices — that connect to the network.

### 4.2.1 Antivirus and Anti-Malware

Traditional antivirus software uses signature-based detection to identify known malware by matching file hashes or byte sequences against a database of known malicious patterns. Modern antivirus products have evolved into comprehensive endpoint protection platforms (EPP) that incorporate:

- **Behavioral detection**: Monitoring process behavior (file system activity, registry changes, network connections) for malicious patterns.
- **Sandboxing**: Executing suspicious files in an isolated virtual environment to observe behavior before allowing them to run on the host.
- **Cloud-based threat intelligence**: Real-time lookups against cloud-hosted threat databases for the latest malware signatures.

**Relationship to NIDS.AI**: Endpoint security tools focus on threats that have already reached and infected a host. NIDS.AI detects threats at the network level — before they reach the endpoint, or after the endpoint has been compromised and is generating anomalous network traffic (e.g., C2 beaconing). Together, network and endpoint monitoring provide complete visibility across the attack lifecycle.

### 4.2.2 Endpoint Detection and Response (EDR)

EDR solutions provide continuous monitoring of endpoint activity, recording process executions, file modifications, network connections, and registry changes. This telemetry is streamed to a central analysis platform where it can be correlated with threat intelligence and analyzed for indicators of compromise (IOCs).

Leading EDR platforms include CrowdStrike Falcon, Microsoft Defender for Endpoint, and SentinelOne. These platforms use machine learning models trained on millions of endpoint telemetry data points to detect novel malware behavior with high accuracy.

**Architectural Parallel to NIDS.AI**: EDR platforms and NIDS.AI share several architectural similarities. Both deploy lightweight agents on the monitored asset (an EDR sensor on the endpoint; the NIDS.AI Python agent on the network tap host). Both stream telemetry to a central backend for analysis and storage. Both use a combination of rule-based signatures and behavioral analytics to classify activity as normal or anomalous. And both provide centralized dashboards for security teams to review alerts and investigate incidents. This architectural parallel demonstrates that NIDS.AI's design is aligned with industry-standard security tooling patterns.

### 4.2.3 Host-Based Intrusion Detection Systems (HIDS)

A Host-Based IDS (HIDS) monitors the activity of a single host — file system integrity, log files, running processes, and network connections — for signs of intrusion. Popular open-source HIDS tools include OSSEC and Wazuh.

**NIDS vs HIDS**:

| Aspect | NIDS (NIDS.AI) | HIDS |
|---|---|---|
| Monitoring scope | Network traffic across multiple hosts | Single host's internal activity |
| Detection capability | Network-level attacks (scans, floods, C2) | File tampering, privilege escalation, log manipulation |
| Deployment | Network tap or agent on a gateway host | Agent installed on each monitored host |
| Encrypted traffic | Cannot inspect payload content | Can monitor post-decryption application activity |
| Performance impact on host | None (passive monitoring) | Minor CPU/memory overhead per agent |

A comprehensive security architecture typically deploys both NIDS and HIDS, using the SIEM layer to correlate alerts from both sources for a complete picture of attacker activity.

---

## 4.3 Identity and Access Management (IAM)

Identity and Access Management (IAM) encompasses the processes and technologies used to ensure that the right individuals have access to the right resources at the right times, and that unauthorized access is prevented.

### 4.3.1 Authentication Mechanisms

**Authentication** verifies the identity of a user or system attempting to access a resource. NIDS.AI implements two distinct authentication mechanisms:

**JWT-Based Authentication (User Login)**:
When a user submits credentials to `/api/auth/login`, the `AuthController` validates the username and password against the `User` table (using BCrypt hash comparison via Spring Security's `AuthenticationManager`). On successful authentication, a **JSON Web Token (JWT)** is returned to the client. The JWT is a signed, self-contained token that encodes the user's identity and roles, with an expiration timestamp.

On subsequent requests, the client includes the JWT in the `Authorization: Bearer <token>` header. The `JwtAuthenticationFilter` intercepts every request, validates the token's signature using the server's secret key, and extracts the user's identity and roles — establishing the security context for that request without requiring a database lookup.

JWT advantages for NIDS.AI:
- **Stateless**: The server does not need to maintain session state, enabling horizontal scaling.
- **Self-contained**: The token carries all necessary authentication information.
- **Expiring**: Tokens automatically become invalid after a defined period, limiting the window of exploitation if a token is stolen.

**API Key Authentication (Agent Communication)**:
The Python agent authenticates to the backend using an `X-API-Key` header. The `AgentController` looks up the provided key in the `User` table via `userRepository.findByApiKey(apiKey)`. This approach is appropriate for machine-to-machine communication where interactive login is not feasible. Each user account is assigned a unique, randomly generated API key through the Admin Panel.

### 4.3.2 Role-Based Access Control (RBAC)

**Authorization** determines what an authenticated user is permitted to do. NIDS.AI implements **Role-Based Access Control (RBAC)** with two roles:

- **ROLE_USER**: Standard user. Can view their own dashboard, alerts, packets, and analytics. Cannot access other users' data or modify system configuration.
- **ROLE_ADMIN**: Administrator. Has all USER permissions plus access to the Admin Panel (user management), Rules Engine (detection rule CRUD), and per-user dashboards for all registered users.

RBAC is enforced at two layers:

1. **Spring Security URL-level authorization**: The `SecurityConfig` restricts `/api/admin/**` endpoints to `ROLE_ADMIN` only.
2. **Method-level authorization**: The `@EnableMethodSecurity` annotation activates Spring's `@PreAuthorize` support, allowing fine-grained access control at the controller method level.
3. **Frontend route guarding**: The React `AppLayout` component conditionally renders admin navigation links and routes based on the `isAdmin` flag from `AuthContext`, preventing non-admin users from even seeing admin functionality in the UI.

### 4.3.3 Principle of Least Privilege

The **Principle of Least Privilege (PoLP)** states that every user, process, or system component should be granted only the minimum permissions required to perform its function.

NIDS.AI applies this principle in several ways:
- Regular users can only query their own data — the `NidsController` scopes all queries to the authenticated user's account via the `owner` field.
- The Python agent's API key grants only the ability to submit packet data — it has no read access to alerts, user management, or configuration.
- The database user (`aditi` in the current configuration) should be granted only the permissions required by the application — `SELECT`, `INSERT`, `UPDATE` on the NIDS database tables — rather than full administrative rights.

### 4.3.4 Multi-Factor Authentication (MFA)

Multi-Factor Authentication requires users to provide two or more verification factors from different categories: something they know (password), something they have (TOTP authenticator app, hardware token), or something they are (biometric). MFA dramatically reduces the risk of account compromise from stolen credentials.

**Current State in NIDS.AI**: The current implementation uses single-factor authentication (username/password). For a production deployment — particularly one handling sensitive network security data — MFA should be implemented. Spring Security supports TOTP-based MFA integration and this is identified as a priority enhancement in Section 7.4.

---

## 4.4 Data Protection

Data protection encompasses the mechanisms and policies used to safeguard data from unauthorized access, corruption, or loss — both at rest (stored in databases, file systems) and in transit (moving across networks).

### 4.4.1 Encryption at Rest

Data stored in NIDS.AI's MySQL database includes network packet records, security alerts, and user account information. Protecting this data at rest prevents exposure in the event of physical storage media theft or unauthorized database access.

**Database-Level Encryption**: MySQL supports **Transparent Data Encryption (TDE)** for InnoDB tablespaces, encrypting data files on disk using AES-256. This protects against physical disk theft.

**Application-Level Encryption**: Sensitive fields (e.g., API keys, passwords) can be encrypted at the application layer before storage, providing an additional layer of protection even against users with legitimate database access. NIDS.AI currently hashes passwords using BCrypt — a strong, salted hashing algorithm — but stores API keys in plaintext. Production deployments should encrypt API keys at rest.

**Field-Level Encryption**: For the most sensitive fields (e.g., source/destination IP addresses of monitored traffic, which could expose private network topology), field-level encryption using AES-GCM ensures that even a compromised database user cannot read sensitive data without the application-layer encryption key.

### 4.4.2 Encryption in Transit

All data transmitted between NIDS.AI components should be encrypted in transit using TLS (Transport Layer Security):

- **Frontend ↔ Backend**: The React frontend communicates with the Spring Boot backend via HTTPS. In the current development setup, HTTP is used on `localhost:8080`. Production deployment must configure TLS certificates (e.g., via Let's Encrypt) and enforce HTTPS-only connections.
- **Agent ↔ Backend**: The Python agent sends packet data over HTTP in the current configuration. Production deployment must use HTTPS to prevent interception of network topology data (source/destination IPs, ports) that could aid an attacker in reconnaissance.
- **Backend ↔ Database**: MySQL connections should use SSL/TLS to protect data in transit between the application server and database server.

### 4.4.3 Data Retention and Minimization

Security monitoring systems accumulate large volumes of data over time. Data retention policies must balance the need for historical data for forensic analysis and compliance reporting against storage costs and privacy obligations.

**NIDS.AI Data Model**:
- `NetworkPacket` records carry a `packetDate` field (indexed by date) enabling efficient date-range queries and archival.
- `Alert` records carry an `alertDate` field for the same purpose.
- In production, automated retention policies should archive packets older than a configurable window (e.g., 90 days) to cold storage and delete them from the active database after a defined period (e.g., 1 year).

**Data Minimization**: NIDS.AI records packet metadata only (source/destination IP, port, protocol, length) — not packet payload content. This design respects the principle of data minimization: capturing only what is necessary for security monitoring purposes, reducing privacy risk and storage requirements.

### 4.4.4 Backup and Recovery

Security monitoring data is valuable for forensic analysis following an incident. Regular backups of the NIDS.AI database ensure that historical alert and packet data is not lost due to hardware failure or ransomware.

Recommended backup strategy for NIDS.AI:
- Daily automated MySQL dumps using `mysqldump`, stored in an offsite or cloud storage location.
- Point-in-time recovery capability using MySQL binary logging.
- Regular restore testing to verify backup integrity.

---

## 4.5 Security Information and Event Management (SIEM)

A **Security Information and Event Management (SIEM)** system aggregates, correlates, and analyzes security event data from across an organization's IT infrastructure — firewalls, IDS/IPS, endpoint security tools, authentication systems, application logs — to provide a unified view of the security posture and enable rapid detection of and response to security incidents.

### 4.5.1 Core SIEM Capabilities

Modern SIEM platforms provide the following core capabilities:

**Log Aggregation and Normalization**: SIEM systems collect logs from diverse sources — each with its own format — and normalize them into a common schema for unified analysis. This is one of the most significant engineering challenges in SIEM deployment: parsing and normalizing thousands of log formats from hundreds of device types.

**Real-Time Correlation**: SIEM correlation engines apply rules that look for patterns across multiple events — for example, detecting that a failed login attempt followed by a successful login from the same IP within 60 seconds constitutes a potential brute force success, even if each event in isolation appears benign.

**Alerting and Incident Management**: When correlation rules match, SIEM platforms generate alerts and create incident tickets. Modern platforms integrate with ticketing systems (ServiceNow, Jira) and communication platforms (Slack, PagerDuty) for automated notification.

**Threat Intelligence Integration**: SIEM platforms ingest threat intelligence feeds (STIX/TAXII format) to enrich events with context — flagging connections to known malicious IP addresses, domains, or file hashes.

**Compliance Reporting**: SIEM platforms provide pre-built compliance reports for frameworks like PCI DSS, HIPAA, SOC 2, and ISO 27001, mapping security events to specific control requirements.

**User and Entity Behavior Analytics (UEBA)**: ML-based UEBA modules build behavioral baselines for users and systems, detecting anomalous behavior that doesn't match known attack signatures — such as a user downloading an unusually large volume of files at 3 AM.

### 4.5.2 NIDS.AI as a Lightweight SIEM

While NIDS.AI is not a full-featured SIEM, it implements several core SIEM capabilities within the specific domain of network traffic monitoring:

| SIEM Capability | NIDS.AI Implementation |
|---|---|
| **Log Aggregation** | Python agent captures packets from the network and streams them to the centralized backend |
| **Normalization** | Packet data is normalized into a consistent JSON schema (`sourceIp`, `destinationIp`, `protocol`, `length`, etc.) |
| **Real-Time Correlation** | The `NidsEngineService` evaluates each packet against all active detection rules in real time |
| **Alerting** | Alerts are generated for rule matches and broadcast via WebSocket to connected dashboard clients |
| **Incident Logging** | All alerts are persisted to the `alert` table with timestamps, severity, source IP, target IP, and description |
| **Analytics** | The Analytics dashboard provides charts and visualizations of alert distribution, severity breakdown, and traffic trends |
| **Multi-Tenancy** | Per-user data isolation mirrors SIEM's organizational data separation capabilities |
| **Role-Based Access** | RBAC with USER and ADMIN roles mirrors SIEM's operator/analyst/administrator role model |

### 4.5.3 Integration Path: NIDS.AI as a SIEM Data Source

NIDS.AI is architected to serve as a data source for a broader SIEM deployment. The Spring Boot backend's REST API exposes alert and packet data that can be consumed by SIEM log shippers:

- **Elastic Stack Integration**: A Logstash pipeline could poll `/api/nids/alerts` periodically and index alerts into Elasticsearch, where they can be visualized in Kibana alongside logs from other security tools.
- **Splunk Integration**: A Splunk HTTP Event Collector (HEC) endpoint could receive NIDS.AI alerts forwarded by a webhook or a Splunk forwarder reading the database.
- **Wazuh Integration**: Wazuh's active response framework could be configured to trigger automated responses (e.g., blocking a source IP on the firewall via an iptables rule) when NIDS.AI generates a CRITICAL-severity alert.

This integration path transforms NIDS.AI from a standalone tool into a component of a broader security operations architecture — demonstrating the modular, composable design philosophy that underpins enterprise security operations centers (SOCs).

### 4.5.4 Commercial SIEM vs Open-Source Alternatives

| Platform | Type | Key Strength | Limitation |
|---|---|---|---|
| **IBM QRadar** | Commercial | Mature, deep correlation engine | Very high cost, complex deployment |
| **Microsoft Sentinel** | Commercial (Cloud) | Native Azure integration, ML-based | Azure dependency, consumption pricing |
| **Splunk Enterprise Security** | Commercial | Powerful search language (SPL), vast integrations | Extremely expensive at scale |
| **Elastic SIEM (ELK Stack)** | Open-Source | Free, flexible, large community | Requires significant tuning and expertise |
| **Wazuh** | Open-Source | Full SIEM + HIDS + XDR, actively maintained | Learning curve, limited ML capabilities |
| **NIDS.AI** | Open-Source | Purpose-built for network traffic, real-time dashboard, multi-tenant | Network-layer only, no log aggregation beyond packet data |

NIDS.AI occupies a niche between basic open-source tools and full SIEM platforms — providing a focused, deployable solution for network traffic security monitoring that can grow into a broader security stack.

---

*End of Chapter 4*
