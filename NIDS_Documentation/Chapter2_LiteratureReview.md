---

<div align="center">

```
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║                      CHAPTER  2                             ║
║                                                              ║
║                  LITERATURE REVIEW                           ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
```

</div>

---

## 2.1 Overview of Existing Research

Network Intrusion Detection Systems have been an active area of research since the late 1980s. The foundational work by Dorothy E. Denning (1987), "An Intrusion-Detection Model," published in the IEEE Transactions on Software Engineering, established the conceptual framework that still underpins modern NIDS. Denning proposed a model based on statistical profiling of user and system behavior, comparing real-time activity against established normal profiles to detect anomalies. This early model introduced the two paradigms that continue to define the field: **anomaly-based detection** and **misuse (signature-based) detection**.

Over the decades, research in NIDS has evolved along several parallel tracks — improving detection accuracy, reducing false positive rates, scaling to handle high-volume modern networks, and integrating machine learning and AI techniques. The following subsections survey the most significant bodies of research relevant to NIDS.AI.

### 2.1.1 Signature-Based Intrusion Detection

Signature-based (or misuse-based) NIDS operate by comparing observed network traffic against a database of known attack signatures — predefined patterns that characterize specific attacks. When a packet or sequence of packets matches a known signature, an alert is triggered.

The most influential open-source implementation in this category is **Snort**, developed by Martin Roesch in 1998 and later maintained by Sourcefire (acquired by Cisco). Snort introduced the concept of a rule-based detection engine with a simple, human-readable rule language that allowed security professionals to write and share detection rules. Research by Roesch (1999) in "Snort: Lightweight Intrusion Detection for Networks" demonstrated that a lightweight, rules-driven approach could achieve practical real-time detection on commodity hardware.

Subsequent work expanded Snort's rule language and detection capabilities. Suricata, developed by the Open Information Security Foundation (OISF) and released in 2010, extended the signature-based model with multi-threading support, hardware acceleration via DPDK and AF_PACKET, and native support for protocol identification and file extraction. Research by Albin and Rowe (2012) compared Snort and Suricata's performance under high-traffic conditions, finding that Suricata's multi-threaded architecture provided significantly better throughput on modern multi-core systems.

**Relevance to NIDS.AI**: NIDS.AI's detection engine draws direct inspiration from the signature/rule-based paradigm. The `DetectionRule` entity defines matching conditions — protocol, destination port, minimum and maximum packet length — that are evaluated against each incoming packet. Like Snort's rule language, NIDS.AI's rules are human-readable and configurable by administrators without modifying source code.

### 2.1.2 Anomaly-Based Intrusion Detection

Anomaly-based detection establishes a baseline model of "normal" network behavior and raises alerts when observed traffic deviates significantly from that baseline. This approach can, in principle, detect novel attacks that have no known signature.

Early statistical approaches modeled normal behavior using techniques such as statistical thresholds, time-series analysis, and Markov models. Lee and Stolfo (1998) proposed using data mining techniques — specifically association rules and frequency analysis — to automatically derive detection rules from audit data, addressing the scalability limitations of manually crafted signatures.

The application of machine learning to anomaly-based NIDS accelerated significantly with the creation of the **KDD Cup 1999** dataset, which provided a labeled benchmark for evaluating intrusion detection algorithms. Studies using this dataset explored a wide range of classifiers including decision trees (C4.5, Random Forest), Support Vector Machines (SVM), k-Nearest Neighbors (k-NN), and neural networks. Tavallaee et al. (2009) identified significant issues with the KDD99 dataset (including redundant records that biased classifier performance) and proposed the **NSL-KDD** dataset as a more reliable benchmark, which has since become a standard in the field.

More recent research has applied deep learning architectures to NIDS. Javaid et al. (2016) demonstrated the use of **deep autoencoders** for unsupervised anomaly detection in network traffic, achieving high detection rates on the NSL-KDD dataset without labeled training data. Kim et al. (2016) applied **Long Short-Term Memory (LSTM)** recurrent neural networks to capture temporal patterns in network traffic sequences, recognizing that many attacks (e.g., port scans, slow DDoS) manifest as patterns over time rather than in individual packets.

**Relevance to NIDS.AI**: NIDS.AI's current implementation uses deterministic rule matching rather than statistical ML models, which keeps the system transparent and explainable — administrators know exactly why an alert was triggered. However, the architecture is well-positioned to incorporate ML-based scoring in future iterations (Section 7.4 discusses this as a future research avenue). The synthetic traffic generator in the Python agent — which produces both normal traffic and three anomaly patterns (SSH brute force, oversized HTTPS packets, ICMP floods) — mirrors the labeled dataset approach used in ML-based NIDS research.

### 2.1.3 Hybrid Detection Approaches

Recognizing that signature-based and anomaly-based approaches each have complementary strengths and weaknesses, researchers have proposed hybrid NIDS that combine both paradigms. Amor et al. (2004) demonstrated a system using Naive Bayes classification for anomaly detection backed by a signature layer, showing that the hybrid approach reduced false positive rates while maintaining sensitivity to novel attacks.

More recent hybrid systems integrate threat intelligence feeds with local anomaly detection. Sommer and Paxson (2010), in their influential paper "Outside the Closed World: On Using Machine Learning for Network Intrusion Detection," offered an important cautionary analysis of the gap between academic ML-based NIDS research and practical deployment. They identified key challenges: high false positive rates in real deployments (where base rates of attacks are very low), the difficulty of maintaining accurate baseline models in dynamic networks, and the opacity of ML-based decisions (which complicates incident response).

**Relevance to NIDS.AI**: Sommer and Paxson's critique directly informed NIDS.AI's design decision to prioritize a **transparent, rule-based engine** over a black-box ML model. Every alert generated by NIDS.AI includes the matched rule name, severity, and description — giving the security analyst immediate, actionable context without needing to interpret model outputs.

### 2.1.4 Real-Time NIDS and Streaming Architectures

Traditional NIDS architectures processed packet captures (PCAP files) in batch mode — a significant limitation for time-sensitive security operations. Research into streaming architectures for NIDS has grown alongside the broader industry shift toward real-time data processing platforms such as Apache Kafka, Apache Flink, and Apache Spark Streaming.

Sperotto et al. (2010) explored flow-based intrusion detection using NetFlow data streamed from network infrastructure, demonstrating that flow-level analysis (aggregating individual packets into sessions) provided significant performance improvements for large-scale networks while maintaining detection effectiveness. Bhuyan et al. (2014) surveyed network anomaly detection techniques and highlighted the emerging importance of online (stream-based) learning algorithms that update their models continuously as new data arrives.

The integration of WebSocket technology into security dashboards represents a specific application of real-time streaming to the human-computer interface layer of NIDS. Unlike REST-based polling — where the client periodically queries the server for new data — WebSocket connections maintain persistent bidirectional channels, enabling the server to push alerts to the dashboard immediately upon detection.

**Relevance to NIDS.AI**: The WebSocket-based architecture is a central design feature of NIDS.AI. The Spring Boot backend uses STOMP over SockJS to broadcast alerts and live traffic data to connected React dashboard clients in real time. This design aligns with current best practices in streaming security architectures and ensures that the human response time is bounded only by network latency, not by polling intervals.

### 2.1.5 Multi-Tenant Security Monitoring

As cloud computing and Software-as-a-Service (SaaS) models have matured, there has been growing interest in multi-tenant security monitoring platforms — systems that serve multiple independent client organizations from a shared infrastructure while maintaining strict data isolation.

Research by Modi et al. (2013) in "A Survey of Intrusion Detection Techniques in Cloud" highlighted the unique challenges of cloud-based NIDS: virtual machine (VM) mobility, shared physical infrastructure, and the difficulty of monitoring encrypted east-west traffic within cloud data centers. Proposed solutions include hypervisor-level monitoring, network function virtualization (NFV) based traffic mirroring, and cloud-native NIDS agents deployed as containers.

Commercial NIDS platforms such as AlienVault OSSIM and IBM QRadar have implemented multi-tenancy through hierarchical access control models, where a top-level administrator manages multiple sub-organizations, each with its own isolated data scope.

**Relevance to NIDS.AI**: NIDS.AI implements multi-tenancy through a **owner-scoped data model** — every `NetworkPacket`, `Alert`, and associated entity in the database carries a foreign key reference to the owning `User`. API key authentication ensures that each deployed Python agent reports traffic only to the correct tenant account. The Admin Panel provides centralized user management, allowing an administrator to create accounts, assign API keys, and monitor per-user activity — matching the architecture described in multi-tenant security monitoring literature.

---

## 2.2 Identification of Research Gaps

Despite decades of research and a rich ecosystem of open-source and commercial NIDS tools, several significant gaps remain in existing solutions — gaps that NIDS.AI directly addresses.

### 2.2.1 Gap 1: Lack of Accessible, Full-Stack NIDS for SMEs

**Existing State**: Commercial NIDS solutions (Darktrace, Cisco Stealthwatch, Palo Alto Cortex XDR) are powerful but prohibitively expensive for small and medium enterprises, often requiring dedicated hardware appliances, multi-year licensing contracts, and specialist staff for operation and maintenance. Open-source tools like Snort and Suricata are free but require significant configuration expertise and lack integrated web-based management interfaces.

**Gap**: There is a shortage of NIDS solutions that combine real-time detection, a modern web dashboard, and multi-tenant management in an accessible, open-source package that can be deployed on commodity infrastructure without specialist hardware.

**NIDS.AI's Contribution**: By building on freely available technologies (Python, Java Spring Boot, React, MySQL), NIDS.AI delivers a complete, deployable NIDS platform with a professional web interface, real-time alerting, and multi-tenant support — accessible to organizations that cannot afford commercial solutions.

### 2.2.2 Gap 2: Static, Non-Configurable Detection Rules in Lightweight Tools

**Existing State**: While enterprise NIDS solutions allow rule customization, many lightweight NIDS tools targeted at smaller deployments implement fixed, hardcoded detection logic. Modifying detection behavior requires source code changes and redeployment.

**Gap**: Lightweight NIDS tools rarely offer a live, graphical rules management interface that allows non-developer security professionals to create and modify detection logic at runtime.

**NIDS.AI's Contribution**: The Rules Engine — backed by a MySQL `detection_rule` table and an in-memory cache refreshed every 30 seconds — allows administrators to define new rules, adjust thresholds, and disable outdated rules through the web dashboard with immediate effect. This capability bridges the gap between enterprise-grade configurability and the simplicity of lightweight tools.

### 2.2.3 Gap 3: Poor Real-Time User Experience in Open-Source Dashboards

**Existing State**: Many open-source NIDS dashboards (e.g., BASE for Snort, Kibana-based ELK stack configurations) are built around periodic batch ingestion and page-refresh workflows. Alerts may be delayed by minutes depending on log ingestion schedules.

**Gap**: Real-time, push-based alert delivery to web dashboards is uncommon in open-source NIDS stacks, despite being technically straightforward with modern WebSocket frameworks.

**NIDS.AI's Contribution**: NIDS.AI's STOMP/WebSocket architecture delivers alerts to all connected dashboard clients within milliseconds of detection, providing an alert experience comparable to commercial SIEM platforms at zero licensing cost.

### 2.2.4 Gap 4: Limited Per-User Analytics and Accountability

**Existing State**: Most NIDS platforms provide aggregate analytics across the entire monitored network. It is difficult to isolate the traffic and alert history of a specific user account, department, or client in a shared deployment.

**Gap**: Granular, per-entity analytics that allow administrators to view the security posture of individual users or organizations within a shared NIDS deployment are rarely available in open-source tooling.

**NIDS.AI's Contribution**: The Admin Panel's User Dashboard view provides per-user traffic analytics, alert history, and severity breakdowns. Administrators can navigate to any registered user's individual dashboard to review their network activity — a capability particularly valuable for MSSPs managing multiple client accounts.

---

## 2.3 Relevance to Research Focus

The research conducted in developing NIDS.AI is primarily situated within the **Artificial Intelligence in Cybersecurity** research focus area. While the current system implements deterministic rule-based detection rather than ML-based classification, the project is deeply informed by AI/ML research in the following ways:

### 2.3.1 Rule-Based Reasoning as a Foundation for AI Integration

Rule-based systems represent one of the earliest paradigms in Artificial Intelligence — the production rule systems and expert systems of the 1970s and 1980s (e.g., MYCIN, DENDRAL) demonstrated that encoding domain expertise as structured IF-THEN rules could produce expert-level decision-making in narrow domains. NIDS.AI's detection engine follows this paradigm: each `DetectionRule` encodes the knowledge of a security expert — "if a TCP packet is sent to port 22 with a payload larger than 700 bytes, this may indicate an SSH brute force attack" — in a structured, machine-evaluable form.

This rule-based foundation is explicitly designed to be **AI-extensible**. The `NidsEngineService.evaluateIncomingPacket()` method currently applies rule matching; in a future iteration, this method could be augmented with an ML-based scoring layer that assigns anomaly probability scores to packets that don't match any explicit rule, providing zero-day detection capability.

### 2.3.2 Synthetic Data Generation for AI Training

A persistent challenge in applying machine learning to NIDS is obtaining sufficient labeled training data. Real network captures contain sensitive information and are rarely shared publicly. NIDS.AI's Python agent includes a **synthetic traffic generator** that produces labeled packet streams — 80% normal traffic and 20% anomalous traffic across three attack categories (SSH brute force, oversized HTTPS, ICMP flood). This synthetic dataset generator directly mirrors the approach used in academic NIDS research (e.g., the CICIDS2017 and UNSW-NB15 dataset generation methodologies) and provides a foundation for training ML-based classifiers in future work.

### 2.3.3 Alignment with AI Security Research Themes

NIDS.AI addresses several active AI security research themes:

- **Explainability**: Unlike black-box ML classifiers, NIDS.AI's rule-based engine provides complete transparency — every alert carries a human-readable explanation of why it was triggered (matched rule name, severity, description). This aligns with the growing research emphasis on Explainable AI (XAI) in security contexts.
- **Real-Time Inference**: The backend rule engine evaluates each packet in-memory against a cached rule set, achieving near-instantaneous classification — a requirement for practical real-time security monitoring that ML-based systems must also satisfy.
- **Multi-Tenancy in AI Systems**: The per-user data isolation model ensures that any future ML model trained on one tenant's traffic cannot inadvertently leak information about another tenant's network — an important privacy consideration in federated and multi-tenant AI deployments.

### 2.3.4 Connection to SIEM and AI-Driven Security Operations

Security Information and Event Management (SIEM) platforms represent the convergence of NIDS, log management, and AI-driven analytics. Modern SIEM solutions (IBM QRadar, Microsoft Sentinel, Splunk SIEM) use ML algorithms for user and entity behavior analytics (UEBA), automated threat correlation, and risk scoring. NIDS.AI can be understood as a purpose-built, lightweight SIEM focused specifically on network traffic — its alert feed, analytics dashboard, and rule engine mirror the core components of enterprise SIEM platforms, providing a practical implementation context for understanding how AI-driven security operations work at the architectural level.

---

*End of Chapter 2*
