import React, { useContext, useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ComposedChart, Line, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity, ShieldAlert, AlertTriangle, Cpu, Terminal, Copy, Check, Download, Wifi, WifiOff, MonitorDown, Trash2, Volume2, VolumeX, Eye, EyeOff, Radio, Play } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import MlStatusPanel from './MlStatusPanel';
import HexViewer from './HexViewer';
import ThreatMap from './ThreatMap';
import axios from 'axios';

// ─── OS detection helpers ─────────────────────────────────────
const detectOS = () => {
  const ua = (navigator.userAgent || '').toLowerCase();
  const platform = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
  if (platform.includes('mac') || ua.includes('mac os')) return 'macos';
  if (platform.includes('win') || ua.includes('windows')) return 'windows';
  if (platform.includes('linux') || ua.includes('linux')) return 'linux';
  return 'linux';
};

const OS_INFO = {
  windows: {
    label: 'Windows',
    filename: 'nids-agent-windows.exe',
    runCmd: (origin, key) => `nids-agent-windows.exe --url ${origin} --key ${key}`,
    install: 'Double-click the downloaded file (or run it from PowerShell). Place nids-config.json in the same folder for auto-config.',
    icon: '🪟',
  },
  macos: {
    label: 'macOS',
    filename: 'nids-agent-macos',
    runCmd: (origin, key) => `chmod +x ./nids-agent-macos\nsudo ./nids-agent-macos --url ${origin} --key ${key}`,
    install: 'Make it executable and run with sudo (raw-socket capture requires root). If Gatekeeper blocks it: System Settings → Privacy & Security → "Open Anyway".',
    icon: '🍎',
  },
  linux: {
    label: 'Linux (Ubuntu/Debian)',
    filename: 'nids-agent-linux',
    runCmd: (origin, key) => `chmod +x ./nids-agent-linux\nsudo ./nids-agent-linux --url ${origin} --key ${key}`,
    install: 'Make executable and run with sudo. If sniffing fails, install libpcap: sudo apt-get install libpcap-dev',
    icon: '🐧',
  },
};

const Dashboard = ({ stats, alerts, packets }) => {
  const { user } = useContext(AuthContext);
  const [copied, setCopied] = useState(false);
  const [selectedPacket, setSelectedPacket] = useState(null);

  const handleNodeClick = useCallback((nodeName, ipAddress) => {
    const found = packets.find(p => p.sourceIp === ipAddress || p.destinationIp === ipAddress);
    if (found) {
      setSelectedPacket(found);
    } else {
      const mockPayloads = {
        '147.28.1.1': 'GET /index.php?id=1%20UNION%20SELECT%20null,username,password%20FROM%20users HTTP/1.1\r\nHost: target.com\r\nUser-Agent: sqlmap/1.4.12\r\nAccept: */*\r\n\r\n',
        '192.168.10.10': 'HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nServer: Apache/2.4.41 (Ubuntu)\r\nContent-Length: 124\r\n\r\n<html><head><title>Secure Portal</title></head><body><h1>Welcome to NIDS Web Interface</h1></body></html>',
        '192.168.20.5': 'SELECT customer_id, first_name, last_name, credit_card FROM customer_db.payments WHERE amount > 1000;\r\n-- Response: 4 rows returned (0.01s)\r\n',
        'VLAN 10': 'ARP Request: Who has 192.168.1.1? Tell 192.168.1.15\r\nIP protocol 6 (TCP) flags SYN on port 443\r\n',
        'ASA Gateway': 'TCP 192.168.1.5:49152 -> 8.8.8.8:53 (DNS Query: security.nids.ai)\r\nUDP length 42 bytes\r\n',
        '192.168.1.1': 'SSH-2.0-OpenSSH_8.2p1 Ubuntu-4ubuntu0.5\r\nConnection from 192.168.1.150 port 54322\r\nFailed password for root from 192.168.1.150 port 54322 ssh2\r\n'
      };
      
      const nodePayload = mockPayloads[ipAddress] || mockPayloads[nodeName] || `SYSTEM NODE LOG [${nodeName}]\nIP Address: ${ipAddress}\nStatus: Active sniffer monitoring.\nTelemetry: 0 anomalies detected.`;
      
      setSelectedPacket({
        id: `mock-${nodeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Math.floor(Math.random() * 1000)}`,
        protocol: ipAddress === '192.168.20.5' ? 'SQL' : (ipAddress === '192.168.10.10' ? 'HTTP' : 'TCP'),
        length: nodePayload.length,
        anomaly: nodeName.toLowerCase().includes('attacker') || nodeName.toLowerCase().includes('wan'),
        attackType: nodeName.toLowerCase().includes('attacker') || nodeName.toLowerCase().includes('wan') ? 'SQL Injection' : 'Normal Traffic',
        sourceIp: ipAddress,
        sourcePort: 49152,
        destinationIp: '192.168.1.1',
        destinationPort: ipAddress === '192.168.20.5' ? 3306 : 80,
        rawPayload: nodePayload
      });
    }
  }, [packets]);
  const [showAgentSetup, setShowAgentSetup] = useState(false);
  const [agentOnline, setAgentOnline] = useState(false);
  const [agentLastSeen, setAgentLastSeen] = useState(null);
  const [selectedOs, setSelectedOs] = useState(detectOS());
  const [pairCode, setPairCode] = useState('');
  const [pairStatus, setPairStatus] = useState(null); // { type: 'ok' | 'err', message: string }
  const [pairing, setPairing] = useState(false);
  const [mlStatus, setMlStatus] = useState({ ready: false });

  // Immersive UI custom states
  const [scanlinesActive, setScanlinesActive] = useState(() => {
    const saved = localStorage.getItem('nids_scanlines');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [soundActive, setSoundActive] = useState(() => {
    const saved = localStorage.getItem('nids_sound');
    return saved !== null ? JSON.parse(saved) : true;
  });

  const [consoleInput, setConsoleInput] = useState('');
  const [consoleLines, setConsoleLines] = useState([
    { time: new Date().toLocaleTimeString(), text: "Initializing NexusShield Core Diagnostic Shell...", type: "system" },
    { time: new Date().toLocaleTimeString(), text: "Status: Connection established to secure WebSocket feed.", type: "system" },
    { time: new Date().toLocaleTimeString(), text: "Type 'help' to review available command line options.", type: "system" }
  ]);
  const consoleBodyRef = useRef(null);
  const lastAlertIdRef = useRef(null);
  const [hasRecentThreat, setHasRecentThreat] = useState(false);

  useEffect(() => {
    localStorage.setItem('nids_scanlines', JSON.stringify(scanlinesActive));
  }, [scanlinesActive]);

  useEffect(() => {
    localStorage.setItem('nids_sound', JSON.stringify(soundActive));
  }, [soundActive]);

  useEffect(() => {
    if (consoleBodyRef.current) {
      consoleBodyRef.current.scrollTop = consoleBodyRef.current.scrollHeight;
    }
  }, [consoleLines]);

  useEffect(() => {
    if (!showAgentSetup) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowAgentSetup(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showAgentSetup]);

  // Dynamic status check for the ML model
  useEffect(() => {
    const refresh = () => {
      axios.get('/api/ml/status').then(r => setMlStatus(r.data)).catch(() => {});
    };
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, []);

  // Web Audio synth threat alarms
  const playThreatSound = useCallback((severity) => {
    if (!soundActive) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      
      if (severity === 'CRITICAL') {
        // High-pitched warning sweep
        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(980, now);
        osc1.frequency.exponentialRampToValueAtTime(110, now + 0.4);
        
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(490, now);
        osc2.frequency.exponentialRampToValueAtTime(55, now + 0.4);
        
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
        
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.5);
        osc2.stop(now + 0.5);
      } else if (severity === 'HIGH') {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(260, now + 0.3);
        
        gain.gain.setValueAtTime(0.10, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.start(now);
        osc.stop(now + 0.4);
      } else if (severity === 'SUCCESS') {
        // Positive upward cyber chime
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(700, now + 0.2);
        
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.start(now);
        osc.stop(now + 0.3);
      }
    } catch (e) {
      console.error("Audio Context initialization blocked by browser policy.", e);
    }
  }, [soundActive]);

  // Hook alerts stream to populate interactive console and play synthesized sound alerts
  useEffect(() => {
    if (alerts && alerts.length > 0) {
      const latest = alerts[0];
      if (latest.id !== lastAlertIdRef.current) {
        lastAlertIdRef.current = latest.id;
        playThreatSound(latest.severity);
        
        const timeStr = new Date(latest.timestamp).toLocaleTimeString();
        const msg = `[THREAT ALERT] ${latest.severity}: ${latest.description} | Route: ${latest.sourceIp} -> ${latest.targetIp}`;
        
        setConsoleLines(prev => [...prev, {
          time: timeStr,
          text: msg,
          type: latest.severity === 'CRITICAL' ? 'system-err' : 'system-warn'
        }].slice(-50));
      }
    }
  }, [alerts, playThreatSound]);

  // Track if any alert happened recently (within 12 seconds) to animate topology flashes
  useEffect(() => {
    if (alerts && alerts.length > 0) {
      const latest = alerts[0];
      const diff = Date.now() - new Date(latest.timestamp).getTime();
      if (diff < 12000) {
        setHasRecentThreat(true);
        const timer = setTimeout(() => setHasRecentThreat(false), 12000 - diff);
        return () => clearTimeout(timer);
      }
    }
    setHasRecentThreat(false);
  }, [alerts]);

  const submitPairCode = async (e) => {
    e?.preventDefault?.();
    const code = pairCode.trim().toUpperCase();
    if (!code) return;
    setPairing(true);
    setPairStatus(null);
    try {
      const res = await axios.post('/api/agent/pair/claim', { code });
      setPairStatus({
        type: 'ok',
        message: `Paired ${res.data.hostname || 'device'} (${res.data.os || 'unknown OS'}). The agent will start automatically.`
      });
      setPairCode('');
      playThreatSound('SUCCESS');
    } catch (err) {
      const msg = err.response?.data?.error || err.response?.statusText || 'Invalid or expired code.';
      setPairStatus({ type: 'err', message: msg });
    } finally {
      setPairing(false);
    }
  };

  // Poll agent status every 15 seconds
  const checkAgentStatus = useCallback(() => {
    if (!user?.apiKey) return;
    axios.get('/api/agent/status', { headers: { 'X-API-Key': user.apiKey } })
      .then(res => {
        setAgentOnline(res.data.online);
        setAgentLastSeen(res.data.lastSeen);
      })
      .catch(() => setAgentOnline(false));
  }, [user?.apiKey]);

  useEffect(() => {
    checkAgentStatus();
    const interval = setInterval(checkAgentStatus, 15000);
    return () => clearInterval(interval);
  }, [checkAgentStatus]);

  const copyApiKey = () => {
    navigator.clipboard.writeText(user?.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadConfig = () => {
    const config = {
      serverUrl: window.location.origin,
      apiKey: user?.apiKey,
      synthetic: true
    };
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nids-config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalPackets = packets.length;
  const totalBytes = packets.reduce((acc, p) => acc + (p.length || 0), 0);
  const anomaliesCount = packets.filter(p => p.anomaly).length;
  const anomalyRatio = totalPackets > 0 ? ((anomaliesCount / totalPackets) * 100).toFixed(1) : '0.0';
  const avgPacketSize = totalPackets > 0 ? Math.round(totalBytes / totalPackets) : 0;

  let durationSeconds = 0;
  if (totalPackets > 1) {
    const firstTime = new Date(packets[0].timestamp).getTime();
    const lastTime = new Date(packets[packets.length - 1].timestamp).getTime();
    durationSeconds = Math.max((lastTime - firstTime) / 1000, 1);
  } else {
    durationSeconds = 1;
  }

  const pps = durationSeconds > 0 ? (totalPackets / durationSeconds).toFixed(1) : '0.0';
  const bandwidthBytesPerSec = durationSeconds > 0 ? totalBytes / durationSeconds : 0;
  let bandwidthStr = '0 B/s';
  if (bandwidthBytesPerSec >= 1024 * 1024) {
    bandwidthStr = `${(bandwidthBytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
  } else if (bandwidthBytesPerSec >= 1024) {
    bandwidthStr = `${(bandwidthBytesPerSec / 1024).toFixed(1)} KB/s`;
  } else {
    bandwidthStr = `${Math.round(bandwidthBytesPerSec)} B/s`;
  }

  const chartData = packets.map(p => ({
    time: new Date(p.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'}),
    normal: p.anomaly ? 0 : p.length,
    anomaly: p.anomaly ? p.length : 0
  }));


  const handleClearData = async () => {
    if (window.confirm("Are you sure you want to clear all dummy data? This cannot be undone.")) {
        try {
            await axios.delete('/api/nids/data');
            window.location.reload();
        } catch (e) {
            console.error("Failed to clear data", e);
        }
    }
  };

  // Diagnostic terminal command handler
  const handleConsoleSubmit = async (e) => {
    e.preventDefault();
    const rawInput = consoleInput.trim();
    if (!rawInput) return;

    const timeStr = new Date().toLocaleTimeString();
    setConsoleLines(prev => [...prev, { time: timeStr, text: `nids@client-shell:~# ${rawInput}`, type: 'input-cmd' }]);
    setConsoleInput('');

    const args = rawInput.split(' ');
    const command = args[0].toLowerCase();

    switch (command) {
      case 'help':
      case '?':
        setConsoleLines(prev => [...prev, 
          { time: timeStr, text: "Available CLI Commands:\n  help             - Show this help list\n  clear            - Clear terminal output\n  status           - View system status telemetry\n  packets          - Print last 5 captured network packets\n  alerts           - Print last 5 security threat alerts\n  unblock <id>     - Release manual/automatic block on IP address ID", type: "system" }
        ]);
        break;
      case 'clear':
        setConsoleLines([]);
        break;
      case 'status':
        setConsoleLines(prev => [...prev, 
          { time: timeStr, text: `--- Telemetry Stats ---\n  Security Core : ACTIVE\n  Tenant ID     : ${user?.username}\n  Agent Link    : ${agentOnline ? 'ONLINE' : 'OFFLINE'}\n  ML Model      : ${mlStatus.ready ? 'ONLINE (IsolationForest)' : 'WARMING UP'}\n  Crit Threats  : ${stats.criticalAlerts}\n  High Threats  : ${stats.highAlerts}`, type: "system" }
        ]);
        break;
      case 'packets':
        if (!packets || packets.length === 0) {
          setConsoleLines(prev => [...prev, { time: timeStr, text: "No packets scanned yet.", type: "system-warn" }]);
        } else {
          const list = packets.slice(-5).map(p => `  [PACKET] ${p.sourceIp} -> ${p.destinationIp} | ${p.protocol} | ${p.length} Bytes | Anomaly: ${p.anomaly}`);
          setConsoleLines(prev => [...prev, { time: timeStr, text: `Last 5 Packets:\n${list.join('\n')}`, type: "system" }]);
        }
        break;
      case 'alerts':
        if (!alerts || alerts.length === 0) {
          setConsoleLines(prev => [...prev, { time: timeStr, text: "No threat alerts logged.", type: "system-warn" }]);
        } else {
          const list = alerts.slice(0, 5).map(a => `  [ALERT] [${a.severity}] ${a.description} (Route: ${a.sourceIp} -> ${a.targetIp})`);
          setConsoleLines(prev => [...prev, { time: timeStr, text: `Recent 5 Alerts:\n${list.join('\n')}`, type: "system-warn" }]);
        }
        break;
      case 'unblock':
        const blockId = args[1];
        if (!blockId) {
          setConsoleLines(prev => [...prev, { time: timeStr, text: "Error: Please specify the record ID to unblock. Usage: unblock <id>", type: "system-err" }]);
          break;
        }
        try {
          const res = await axios.patch(`/api/prevention/blocked/${blockId}/unblock`);
          setConsoleLines(prev => [...prev, { time: timeStr, text: `[SUCCESS] ${res.data.message || 'IP unblocked.'}`, type: "system" }]);
          playThreatSound('SUCCESS');
        } catch (err) {
          const msg = err.response?.data?.error || err.response?.statusText || 'Record ID not found or forbidden.';
          setConsoleLines(prev => [...prev, { time: timeStr, text: `[ERROR] Failed to unblock ID ${blockId}: ${msg}`, type: "system-err" }]);
        }
        break;
      default:
        setConsoleLines(prev => [...prev, { time: timeStr, text: `bash: ${command}: command not recognized. Type 'help' for instructions.`, type: "system-err" }]);
    }
  };

  const agentStatusDot = agentOnline ? 'var(--accent-green)' : 'var(--accent-red)';
  const agentStatusText = agentOnline ? 'Agent Online' : 'Agent Offline';

  return (
    <div className="animate-fade-in" style={{ position: 'relative' }}>
      {/* ─── Immersive CRT Scanline Filter ─── */}
      {scanlinesActive && <div className="scanlines-overlay" />}

      {/* ─── Deploy Agent Modal (Unchanged Pairing Logic) ─── */}
      {showAgentSetup && createPortal(
        <div className="modal-backdrop">
          <div className="hud-panel modal-content-panel" style={{ maxWidth: '640px', padding: '30px', maxHeight: '90vh', overflowY: 'auto' }}>
            <h3 className="text-gradient" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '22px' }}>
              <MonitorDown size={22} /> Deploy NIDS Agent
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.6 }}>
              Install the agent on any machine to capture network traffic and stream it to your dashboard. No Python required.
            </p>

            <div style={{
              display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px',
              borderRadius: '8px', marginBottom: '20px',
              background: agentOnline ? 'rgba(16, 185, 129, 0.1)' : 'rgba(255, 59, 48, 0.1)',
              border: `1px solid ${agentOnline ? 'rgba(16, 185, 129, 0.3)' : 'rgba(255, 59, 48, 0.3)'}`
            }}>
              {agentOnline ? <Wifi size={18} color="#10b981" /> : <WifiOff size={18} color="#ff3b30" />}
              <span style={{ fontWeight: 600, color: agentOnline ? '#10b981' : '#ff3b30' }}>
                {agentOnline ? 'Agent is connected and running' : 'No agent detected'}
              </span>
              {agentLastSeen && agentLastSeen !== 'never' && (
                <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Last seen: {new Date(agentLastSeen).toLocaleTimeString()}
                </span>
              )}
            </div>

            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '10px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <span style={{
                  background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                  width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 700, fontSize: '12px', color: '#fff', flexShrink: 0
                }}>1</span>
                <h4 style={{ fontSize: '14px', margin: 0 }}>
                  Download the Agent — detected: <span style={{ color: 'var(--accent-blue)' }}>{OS_INFO[detectOS()].label}</span>
                </h4>
              </div>

              <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
                {Object.entries(OS_INFO).map(([key, info]) => (
                  <button key={key} onClick={() => setSelectedOs(key)} style={{
                    background: selectedOs === key ? 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))' : 'rgba(255,255,255,0.05)',
                    border: selectedOs === key ? 'none' : '1px solid rgba(255,255,255,0.1)',
                    color: '#fff', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 500
                  }}>
                    {info.icon} {info.label}
                  </button>
                ))}
              </div>

              <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '12px', lineHeight: 1.5 }}>
                {OS_INFO[selectedOs].install}
              </p>
              <a href={`/api/agent/download?os=${selectedOs}`} download={OS_INFO[selectedOs].filename} style={{
                display: 'inline-flex', alignItems: 'center', gap: '8px',
                background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                border: 'none', color: '#fff', padding: '10px 20px', borderRadius: '8px',
                cursor: 'pointer', fontWeight: 600, fontSize: '14px', textDecoration: 'none'
              }}>
                <Download size={16} /> Download {OS_INFO[selectedOs].filename}
              </a>
            </div>

            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '10px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <span style={{
                  background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                  width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 700, fontSize: '12px', color: '#fff', flexShrink: 0
                }}>1b</span>
                <h4 style={{ fontSize: '14px', margin: 0 }}>Pair the device (recommended)</h4>
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '12px', lineHeight: 1.5 }}>
                On the target machine, run <code style={{ color: 'var(--accent-blue)' }}>
                  {OS_INFO[selectedOs].filename} --register --url {window.location.origin}
                </code>. The agent prints an 8-character code — enter it here.
              </p>
              <form onSubmit={submitPairCode} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <input
                  value={pairCode}
                  onChange={(e) => setPairCode(e.target.value.toUpperCase())}
                  placeholder="PAIRING CODE"
                  maxLength={8}
                  spellCheck={false}
                  style={{
                    flex: 1, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                    color: '#fff', padding: '10px 14px', borderRadius: '8px',
                    fontFamily: 'monospace', fontSize: '16px', letterSpacing: '0.15em', textAlign: 'center'
                  }}
                />
                <button type="submit" disabled={pairing || pairCode.trim().length < 4} style={{
                  background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                  border: 'none', color: '#fff', padding: '10px 20px', borderRadius: '8px',
                  cursor: pairing ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: '14px',
                  opacity: pairing || pairCode.trim().length < 4 ? 0.5 : 1
                }}>
                  {pairing ? 'Pairing…' : 'Pair'}
                </button>
              </form>
              {pairStatus && (
                <div style={{
                  marginTop: '10px', padding: '8px 12px', borderRadius: '6px', fontSize: '13px',
                  background: pairStatus.type === 'ok' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                  color: pairStatus.type === 'ok' ? '#10b981' : '#ef4444',
                  border: `1px solid ${pairStatus.type === 'ok' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                }}>
                  {pairStatus.message}
                </div>
              )}
            </div>

            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '10px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <span style={{
                  background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                  width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 700, fontSize: '12px', color: '#fff', flexShrink: 0
                }}>2</span>
                <h4 style={{ fontSize: '14px', margin: 0 }}>Download Your Config</h4>
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '12px', lineHeight: 1.5 }}>
                This config file contains your unique API key and server URL. Place it in the <strong>same folder</strong> as the agent.
              </p>
              <button onClick={downloadConfig} style={{
                display: 'inline-flex', alignItems: 'center', gap: '8px',
                background: 'rgba(157, 78, 221, 0.15)', border: '1px solid rgba(157, 78, 221, 0.3)',
                color: 'var(--accent-purple)', padding: '10px 20px', borderRadius: '8px',
                cursor: 'pointer', fontWeight: 600, fontSize: '14px'
              }}>
                <Download size={16} /> Download nids-config.json
              </button>
            </div>

            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '10px', marginBottom: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <span style={{
                  background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                  width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 700, fontSize: '12px', color: '#fff', flexShrink: 0
                }}>3</span>
                <h4 style={{ fontSize: '14px', margin: 0 }}>Run the Agent</h4>
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '12px', lineHeight: 1.5 }}>
                Run the agent — it will auto-read <code style={{ color: 'var(--accent-blue)' }}>nids-config.json</code>.
              </p>
              <pre style={{ background: 'rgba(255,255,255,0.05)', padding: '12px', borderRadius: '8px', fontFamily: 'monospace', fontSize: '13px', color: '#ccc', margin: 0, whiteSpace: 'pre-wrap' }}>
{OS_INFO[selectedOs].runCmd(window.location.origin, user?.apiKey || '<API_KEY>')}
              </pre>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button onClick={() => setShowAgentSetup(false)} style={{
                background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                border: 'none', color: '#fff', padding: '10px 24px', borderRadius: '8px', cursor: 'pointer', fontWeight: 600
              }}>Close</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ─── Immersive Dashboard Header & HUD controls ─── */}
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px'}}>
        <div>
          <h2 className="text-gradient" style={{fontSize: 28, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 12}}>
             Command Center Dashboard
          </h2>
          <p style={{color: 'var(--text-muted)'}}>Real-time cyber telemetry analysis and neural classification.</p>
        </div>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
            {/* Immersive HUD controls */}
            <button onClick={() => setScanlinesActive(!scanlinesActive)} style={{
                background: scanlinesActive ? 'rgba(0, 229, 255, 0.15)' : 'rgba(255,255,255,0.05)',
                border: `1px solid ${scanlinesActive ? 'rgba(0, 229, 255, 0.4)' : 'rgba(255,255,255,0.1)'}`,
                color: scanlinesActive ? 'var(--accent-blue)' : 'var(--text-muted)',
                width: '38px', height: '38px', borderRadius: '8px', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
            }} title="Toggle CRT Scanline HUD overlay">
                {scanlinesActive ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>

            <button onClick={() => setSoundActive(!soundActive)} style={{
                background: soundActive ? 'rgba(157, 78, 221, 0.15)' : 'rgba(255,255,255,0.05)',
                border: `1px solid ${soundActive ? 'rgba(157, 78, 221, 0.4)' : 'rgba(255,255,255,0.1)'}`,
                color: soundActive ? 'var(--accent-purple)' : 'var(--text-muted)',
                width: '38px', height: '38px', borderRadius: '8px', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
            }} title="Toggle Audio Alarms">
                {soundActive ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>

            <button onClick={() => setShowAgentSetup(true)} style={{
                background: 'rgba(157, 78, 221, 0.1)', border: '1px solid rgba(157, 78, 221, 0.3)',
                color: 'var(--accent-purple)', padding: '8px 16px', borderRadius: '8px',
                display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 500, fontSize: '14px'
            }}>
                <Terminal size={16} /> Deploy Agent
            </button>
            <button onClick={handleClearData} style={{
                background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)',
                color: 'var(--accent-red)', padding: '8px 16px', borderRadius: '8px',
                display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 500, fontSize: '14px'
            }}>
                <Trash2 size={16} /> Clear Data
            </button>
            
            <div className="hud-panel" style={{padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8, margin: 0}}>
                <div style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: agentStatusDot,
                  boxShadow: `0 0 10px ${agentStatusDot}`,
                  animation: agentOnline ? 'pulse 2s infinite' : 'none'
                }}></div>
                <span style={{fontSize: 14, fontWeight: 500}}>{agentStatusText}</span>
            </div>
        </div>
      </div>

      <div className="dashboard-grid">
        {/* ─── KPIs ─── */}
        <div className="kpi-card hud-panel">
          <span className="kpi-title">Total Packets Scanned</span>
          <span className="kpi-value text-gradient" style={{color: 'white'}}>{stats.totalScanned.toLocaleString()}</span>
          <Activity className="kpi-icon" size={48} color="var(--accent-blue)" />
        </div>
        
        <div className="kpi-card hud-panel">
          <span className="kpi-title">Critical Threats</span>
          <span className="kpi-value" style={{color: 'var(--accent-red)', textShadow: '0 0 10px rgba(255,51,102,0.4)'}}>{stats.criticalAlerts}</span>
          <ShieldAlert className="kpi-icon" size={48} color="var(--accent-red)" />
        </div>

        <div className="kpi-card hud-panel">
          <span className="kpi-title">High Threats</span>
          <span className="kpi-value" style={{color: '#ff9900'}}>{stats.highAlerts}</span>
          <AlertTriangle className="kpi-icon" size={48} color="#ff9900" />
        </div>

        <div className="kpi-card hud-panel">
           <span className="kpi-title">Classifier Mode</span>
           <span className="kpi-value text-gradient" style={{fontSize: 24, marginTop: 4}}>
             {mlStatus.ready ? <>Rule + ML <br/><span style={{fontSize: 12, color: 'var(--text-muted)'}}>IsolationForest · {mlStatus.samples || 0} samples</span></> : <>Rule-Based <br/>(ML warming up)</>}
           </span>
           <Cpu className="kpi-icon" size={48} color="var(--accent-purple)" />
        </div>

        {/* ─── CENTRAL AREA: Animated Network Topology Map ─── */}
        <div className="hud-panel" style={{ gridColumn: 'span 6', padding: '20px', minHeight: '340px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h3 style={{ margin: 0, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Radio size={16} className="animate-pulse" style={{ color: hasRecentThreat ? 'var(--accent-red)' : 'var(--accent-green)' }} />
              Live SVG Network Topology
            </h3>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
              {hasRecentThreat ? '⚠️ THREAT INTRUSION IDENTIFIED' : '🛡️ SYSTEM SECURE'}
            </span>
          </div>

          <svg viewBox="0 0 600 300" className="topology-svg" width="100%" height="280">
            {/* SVG Motion Paths */}
            <defs>
              <path id="path-attacker-fw" d="M 520 150 L 400 150" />
              <path id="path-fw-sw" d="M 400 150 L 280 150" />
              <path id="path-sw-dmz" d="M 280 150 L 280 60" />
              <path id="path-sw-db" d="M 280 150 L 280 240" />
              <path id="path-sw-lan" d="M 280 150 L 160 150" />
            </defs>

            {/* Connection Lines (Dash Arrays) */}
            <path d="M 520 150 L 400 150" fill="none" stroke={hasRecentThreat ? "var(--accent-red)" : "rgba(0, 229, 255, 0.4)"} strokeWidth={2} className="link-line" />
            <path d="M 400 150 L 280 150" fill="none" stroke={hasRecentThreat ? "var(--accent-red)" : "rgba(255, 255, 255, 0.15)"} strokeWidth={2} className="link-line" />
            <path d="M 280 150 L 280 60" fill="none" stroke="rgba(255, 255, 255, 0.15)" strokeWidth={1.5} className="link-line" />
            <path d="M 280 150 L 280 240" fill="none" stroke="rgba(255, 255, 255, 0.15)" strokeWidth={1.5} className="link-line" />
            <path d="M 280 150 L 160 150" fill="none" stroke="rgba(255, 255, 255, 0.15)" strokeWidth={1.5} className="link-line" />

            {/* Network Packet Flow Animations (Motion Circles) */}
            <circle r="4" fill={hasRecentThreat ? "var(--accent-red)" : "var(--accent-green)"}>
              <animateMotion dur="2.5s" repeatCount="indefinite">
                <mpath href="#path-attacker-fw" />
              </animateMotion>
            </circle>
            <circle r="3.5" fill={hasRecentThreat ? "var(--accent-red)" : "var(--accent-blue)"}>
              <animateMotion dur="2s" repeatCount="indefinite" begin="0.5s">
                <mpath href="#path-fw-sw" />
              </animateMotion>
            </circle>
            <circle r="3" fill="var(--accent-blue)">
              <animateMotion dur="3s" repeatCount="indefinite" begin="1s">
                <mpath href="#path-sw-dmz" />
              </animateMotion>
            </circle>
            <circle r="3" fill="var(--accent-blue)">
              <animateMotion dur="3.5s" repeatCount="indefinite" begin="0.2s">
                <mpath href="#path-sw-db" />
              </animateMotion>
            </circle>
            <circle r="3" fill="var(--accent-blue)">
              <animateMotion dur="2.8s" repeatCount="indefinite" begin="1.5s">
                <mpath href="#path-sw-lan" />
              </animateMotion>
            </circle>

            {/* NODES REPRESENTATION */}
            {/* External/Attacker Node */}
            <g className="node-group" style={{ '--glow-color': hasRecentThreat ? 'var(--accent-red)' : 'var(--accent-green)', cursor: 'pointer' }} onClick={() => handleNodeClick('WAN / Agent', '147.28.1.1')}>
              <circle cx={520} cy={150} r={18} fill="rgba(10, 15, 28, 0.95)" stroke={hasRecentThreat ? 'var(--accent-red)' : 'rgba(255, 255, 255, 0.2)'} strokeWidth={2} className="node-circle" />
              <foreignObject x={506} y={136} width={28} height={28}>
                <div style={{ color: hasRecentThreat ? 'var(--accent-red)' : 'var(--text-muted)' }}>
                  {hasRecentThreat ? <AlertTriangle size={20} /> : <Wifi size={20} />}
                </div>
              </foreignObject>
              <text x={520} y={185} className="node-label">WAN / Agent</text>
              <text x={520} y={198} className="node-ip">147.28.1.1</text>
            </g>

            {/* Firewall Node */}
            <g className="node-group" style={{ '--glow-color': hasRecentThreat ? 'var(--accent-red)' : 'var(--accent-blue)', cursor: 'pointer' }} onClick={() => handleNodeClick('Firewall Core', 'ASA Gateway')}>
              <circle cx={400} cy={150} r={18} fill="rgba(10, 15, 28, 0.95)" stroke={hasRecentThreat ? 'var(--accent-red)' : 'var(--accent-blue)'} strokeWidth={2} className="node-circle" />
              <foreignObject x={386} y={136} width={28} height={28}>
                <div style={{ color: hasRecentThreat ? 'var(--accent-red)' : 'var(--accent-blue)' }}>
                  <ShieldAlert size={20} />
                </div>
              </foreignObject>
              <text x={400} y={185} className="node-label">Firewall Core</text>
              <text x={400} y={198} className="node-ip">ASA Gateway</text>
            </g>

            {/* Core Switch Node */}
            <g className="node-group" style={{ '--glow-color': 'var(--accent-blue)', cursor: 'pointer' }} onClick={() => handleNodeClick('Switch L3', '192.168.1.1')}>
              <circle cx={280} cy={150} r={18} fill="rgba(10, 15, 28, 0.95)" stroke="rgba(255, 255, 255, 0.2)" strokeWidth={2} className="node-circle" />
              <foreignObject x={266} y={136} width={28} height={28}>
                <div style={{ color: 'var(--accent-blue)' }}>
                  <Activity size={20} />
                </div>
              </foreignObject>
              <text x={280} y={185} className="node-label">Switch L3</text>
              <text x={280} y={198} className="node-ip">192.168.1.1</text>
            </g>

            {/* DMZ Server Node */}
            <g className="node-group" style={{ '--glow-color': 'var(--accent-purple)', cursor: 'pointer' }} onClick={() => handleNodeClick('Web DMZ', '192.168.10.10')}>
              <circle cx={280} cy={60} r={16} fill="rgba(10, 15, 28, 0.95)" stroke="rgba(255, 255, 255, 0.2)" strokeWidth={2} className="node-circle" />
              <foreignObject x={266} y={46} width={28} height={28}>
                <div style={{ color: 'var(--accent-purple)' }}>
                  <Cpu size={20} />
                </div>
              </foreignObject>
              <text x={280} y={92} className="node-label">Web DMZ</text>
              <text x={280} y={104} className="node-ip">192.168.10.10</text>
            </g>

            {/* Database Node */}
            <g className="node-group" style={{ '--glow-color': 'var(--accent-purple)', cursor: 'pointer' }} onClick={() => handleNodeClick('SQL DB', '192.168.20.5')}>
              <circle cx={280} cy={240} r={16} fill="rgba(10, 15, 28, 0.95)" stroke="rgba(255, 255, 255, 0.2)" strokeWidth={2} className="node-circle" />
              <foreignObject x={266} y={226} width={28} height={28}>
                <div style={{ color: 'var(--accent-purple)' }}>
                  <Download size={20} />
                </div>
              </foreignObject>
              <text x={280} y={272} className="node-label">SQL DB</text>
              <text x={280} y={284} className="node-ip">192.168.20.5</text>
            </g>

            {/* Internal LAN Client Node */}
            <g className="node-group" style={{ '--glow-color': 'var(--accent-blue)', cursor: 'pointer' }} onClick={() => handleNodeClick('Internal LAN', 'VLAN 10')}>
              <circle cx={160} cy={150} r={16} fill="rgba(10, 15, 28, 0.95)" stroke="rgba(255, 255, 255, 0.2)" strokeWidth={2} className="node-circle" />
              <foreignObject x={146} y={136} width={28} height={28}>
                <div style={{ color: 'var(--accent-blue)' }}>
                  <MonitorDown size={20} />
                </div>
              </foreignObject>
              <text x={160} y={185} className="node-label">Internal LAN</text>
              <text x={160} y={198} className="node-ip">VLAN 10</text>
            </g>
          </svg>
        </div>

        {/* ─── Geolocation Cyber Threat Map ─── */}
        <ThreatMap alerts={alerts} />

        {/* ─── BOTTOM ROW: Traffic Volume Chart ─── */}
        <div className="chart-section hud-panel" style={{ gridColumn: 'span 8', height: '370px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', color: 'var(--text-main)', fontWeight: 600 }}>Live Traffic Oscilloscope</h3>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Real-time packet ingestion telemetry</span>
            </div>
            
            {/* Telemetry Header Grid */}
            <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '9px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Ingest Rate</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-blue)' }}>{pps} <span style={{ fontSize: '9px', fontWeight: 500 }}>PPS</span></div>
              </div>
              <div style={{ width: '1px', height: '20px', background: 'var(--glass-border)' }} />
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '9px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Bandwidth</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-blue)' }}>{bandwidthStr}</div>
              </div>
              <div style={{ width: '1px', height: '20px', background: 'var(--glass-border)' }} />
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '9px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Avg Size</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-purple)' }}>{avgPacketSize} <span style={{ fontSize: '9px', fontWeight: 500 }}>B</span></div>
              </div>
              <div style={{ width: '1px', height: '20px', background: 'var(--glass-border)' }} />
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '9px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Anomaly Ratio</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-red)', textShadow: '0 0 8px rgba(255, 51, 102, 0.4)' }}>{anomalyRatio}%</div>
              </div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height="80%">
            <ComposedChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                {/* SVG neon glow filters */}
                <filter id="glow-blue" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="glow-red" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <XAxis dataKey="time" stroke="var(--text-muted)" fontSize={10} minTickGap={40} tickMargin={6} />
              <YAxis stroke="var(--text-muted)" fontSize={11} width={45} tickFormatter={(val) => val >= 1000 ? `${(val/1000).toFixed(0)}k` : val} />
              <Tooltip 
                contentStyle={{background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', borderRadius: 8}}
                labelStyle={{color: 'var(--text-muted)'}}
              />
              {/* ECG-style continuous normal traffic wave */}
              <Line type="monotone" dataKey="normal" stroke="var(--accent-blue)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 0, fill: 'var(--accent-blue)' }} filter="url(#glow-blue)" name="Normal Traffic" isAnimationActive={false} />
              {/* Thin, glowing vertical bar spikes representing anomaly intrusions */}
              <Bar dataKey="anomaly" fill="var(--accent-red)" barSize={3} radius={[2, 2, 0, 0]} filter="url(#glow-red)" name="Anomaly Spikes" isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* ─── RIGHT AREA: Interactive Diagnostics CLI Shell ─── */}
        <div className="retro-console hud-panel" style={{ gridColumn: 'span 4', height: '360px' }}>
          <div className="console-header">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
               <Terminal size={14} /> Diagnostic Shell v1.4.0
            </span>
            <span style={{ color: 'var(--accent-green)' }}>ONLINE</span>
          </div>
          <div className="console-body" ref={consoleBodyRef}>
            {consoleLines.map((line, idx) => (
              <div key={idx} className={`console-line ${line.type || ''}`}>
                <span style={{ color: 'rgba(255,255,255,0.2)', marginRight: 6 }}>[{line.time}]</span>
                {line.text}
              </div>
            ))}
          </div>
          <form onSubmit={handleConsoleSubmit} className="console-input-row">
            <span className="console-prompt">nids@client-shell:~#</span>
            <input
              className="console-input"
              value={consoleInput}
              onChange={(e) => setConsoleInput(e.target.value)}
              placeholder="type 'help'..."
              spellCheck={false}
              autoComplete="off"
            />
          </form>
        </div>

        {/* ─── ML Engine Status & Parameter Configuration Panel ─── */}
        <MlStatusPanel packets={packets} onBlipClick={(blipId) => {
          const packet = packets.find(p => p.id === blipId || String(p.id) === String(blipId));
          if (packet) setSelectedPacket(packet);
        }} />

      </div>
      {selectedPacket && (
        <HexViewer packet={selectedPacket} onClose={() => setSelectedPacket(null)} />
      )}
    </div>
  );
};

export default Dashboard;

