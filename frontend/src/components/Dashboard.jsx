import React, { useContext, useState, useEffect, useCallback } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity, ShieldAlert, AlertTriangle, Cpu, Terminal, Copy, Check, Download, Wifi, WifiOff, MonitorDown, Trash2 } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import MlStatusPanel from './MlStatusPanel';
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
    icon: '',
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
  const [showAgentSetup, setShowAgentSetup] = useState(false);
  const [agentOnline, setAgentOnline] = useState(false);
  const [agentLastSeen, setAgentLastSeen] = useState(null);
  const [selectedOs, setSelectedOs] = useState(detectOS());
  const [pairCode, setPairCode] = useState('');
  const [pairStatus, setPairStatus] = useState(null); // { type: 'ok' | 'err', message: string }
  const [pairing, setPairing] = useState(false);
  const [mlStatus, setMlStatus] = useState({ ready: false });

  useEffect(() => {
    const refresh = () => {
      axios.get('/api/ml/status').then(r => setMlStatus(r.data)).catch(() => {});
    };
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, []);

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
    } catch (err) {
      const msg = err.response?.data?.error || err.response?.statusText || 'Invalid or expired code.';
      setPairStatus({ type: 'err', message: msg });
    } finally {
      setPairing(false);
    }
  };

  // ─── Poll agent status every 15 seconds ───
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

  // ─── Generate & download the config file ───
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

  // Format packet data for Recharts AreaChart
  const chartData = packets.map(p => ({
    time: new Date(p.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'}),
    size: p.length,
    anomaly: p.anomaly ? 100 : 0 
  }));

  const agentStatusDot = agentOnline ? 'var(--accent-green)' : 'var(--accent-red)';
  const agentStatusText = agentOnline ? 'Agent Online' : 'Agent Offline';

  const handleClearData = async () => {
    if (window.confirm("Are you sure you want to clear all dummy data? This cannot be undone.")) {
        try {
            await axios.delete('/api/nids/data');
            window.location.reload(); // Quick refresh to clear UI state
        } catch (e) {
            console.error("Failed to clear data", e);
        }
    }
  };

  return (
    <div className="animate-fade-in">
      {/* ═══════════════════════════════════════════════════ */}
      {/*          Deploy Agent Modal (Revamped)             */}
      {/* ═══════════════════════════════════════════════════ */}
      {showAgentSetup && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.8)', zIndex: 1000,
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="glass-panel" style={{ width: '640px', padding: '30px', maxHeight: '90vh', overflowY: 'auto' }}>
            <h3 className="text-gradient" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '22px' }}>
              <MonitorDown size={22} /> Deploy NIDS Agent
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.6 }}>
              Install the agent on any machine to capture network traffic and stream it to your dashboard. No Python required.
            </p>

            {/* Agent Status Banner */}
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

            {/* Step 1: Pick OS + Download Agent */}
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

              {/* OS Tabs */}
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

            {/* Step 1b: Pair Device (auto-config alternative to manual config download) */}
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '10px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <span style={{
                  background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                  width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 700, fontSize: '12px', color: '#fff', flexShrink: 0
                }}>1b</span>
                <h4 style={{ fontSize: '14px', margin: 0 }}>Pair the device (recommended — no API key copy-paste)</h4>
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '12px', lineHeight: 1.5 }}>
                On the target machine, run <code style={{ color: 'var(--accent-blue)' }}>
                  {OS_INFO[selectedOs].filename} --register --url {window.location.origin}
                </code>. The agent prints an 8-character code — enter it here and the agent will pull its API key and start automatically.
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

            {/* Step 2: Download Config */}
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

            {/* Step 3: Run */}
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
                Run the agent — it will auto-read <code style={{ color: 'var(--accent-blue)' }}>nids-config.json</code> if placed alongside, or use the CLI args below.
              </p>
              <pre style={{ background: 'rgba(255,255,255,0.05)', padding: '12px', borderRadius: '8px', fontFamily: 'monospace', fontSize: '13px', color: '#ccc', margin: 0, whiteSpace: 'pre-wrap' }}>
{OS_INFO[selectedOs].runCmd(window.location.origin, user?.apiKey || '<API_KEY>')}
              </pre>
              <div style={{ marginTop: '10px', fontFamily: 'monospace', fontSize: '12px', color: 'var(--text-muted)' }}>
                📁 Your folder should contain:{' '}
                <span style={{ color: 'var(--accent-blue)' }}>{OS_INFO[selectedOs].filename}</span>
                {' + '}
                <span style={{ color: 'var(--accent-purple)' }}>nids-config.json</span>
              </div>
            </div>

            {/* Advanced: API Key + Manual CLI */}
            <details style={{ marginBottom: '20px' }}>
              <summary style={{ color: 'var(--text-muted)', fontSize: '13px', cursor: 'pointer', marginBottom: '10px' }}>
                ⚙️ Advanced: Manual CLI / API Key
              </summary>
              <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '8px', marginTop: '8px' }}>
                <h4 style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>Your API Key</h4>
                <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
                  <code style={{ flex: 1, background: 'rgba(255,255,255,0.05)', padding: '10px', borderRadius: '6px', color: 'var(--accent-blue)', wordBreak: 'break-all' }}>
                    {user?.apiKey}
                  </code>
                  <button onClick={copyApiKey} style={{
                    background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', borderRadius: '6px', padding: '0 16px', cursor: 'pointer'
                  }}>
                    {copied ? <Check size={18} color="#10b981" /> : <Copy size={18} />}
                  </button>
                </div>
                <h4 style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>Run with CLI arguments</h4>
                <code style={{ display: 'block', background: 'rgba(255,255,255,0.05)', padding: '10px', borderRadius: '6px', color: '#fff', fontSize: '13px', whiteSpace: 'pre-wrap' }}>
                  {OS_INFO[selectedOs].runCmd(window.location.origin, user?.apiKey || '<API_KEY>')} --synthetic
                </code>
              </div>
            </details>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button onClick={() => setShowAgentSetup(false)} style={{
                background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                border: 'none', color: '#fff', padding: '10px 24px', borderRadius: '8px', cursor: 'pointer', fontWeight: 600
              }}>Close</button>
            </div>
          </div>
        </div>
      )}

      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px'}}>
        <div>
          <h2 className="text-gradient" style={{fontSize: 28, marginBottom: 8}}>System Dashboard</h2>
          <p style={{color: 'var(--text-muted)'}}>Real-time anomaly monitoring and threat intelligence.</p>
        </div>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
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
            {/* Agent Status Indicator */}
            <div className="glass-panel" style={{padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8, margin: 0}}>
                <div style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: agentStatusDot,
                  boxShadow: `0 0 10px ${agentStatusDot}`,
                  animation: agentOnline ? 'pulse 2s infinite' : 'none'
                }}></div>
                <span style={{fontSize: 14, fontWeight: 500}}>{agentStatusText}</span>
            </div>
            <div className="glass-panel" style={{padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8, margin: 0}}>
                <div style={{width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-green)', boxShadow: '0 0 10px var(--accent-green)'}}></div>
                <span style={{fontSize: 14, fontWeight: 500}}>Engine Active</span>
            </div>
        </div>
      </div>

      <div className="dashboard-grid">
        {/* KPIs */}
        <div className="kpi-card glass-panel">
          <span className="kpi-title">Total Packets Scanned</span>
          <span className="kpi-value text-gradient" style={{color: 'white'}}>{stats.totalScanned.toLocaleString()}</span>
          <Activity className="kpi-icon" size={48} color="var(--accent-blue)" />
        </div>
        
        <div className="kpi-card glass-panel">
          <span className="kpi-title">Critical Threats</span>
          <span className="kpi-value text-gradient" style={{color: 'var(--accent-red)'}}>{stats.criticalAlerts}</span>
          <ShieldAlert className="kpi-icon" size={48} color="var(--accent-red)" />
        </div>

        <div className="kpi-card glass-panel">
          <span className="kpi-title">High Threats</span>
          <span className="kpi-value" style={{color: '#ff9900'}}>{stats.highAlerts}</span>
          <AlertTriangle className="kpi-icon" size={48} color="#ff9900" />
        </div>

        <div className="kpi-card glass-panel">
           <span className="kpi-title">Engine Mode</span>
           <span className="kpi-value text-gradient" style={{fontSize: 24, marginTop: 4}}>
             {mlStatus.ready ? <>Rule + ML <br/><span style={{fontSize: 12, color: 'var(--text-muted)'}}>IsolationForest · {mlStatus.samples || 0} samples</span></> : <>Rule-Based <br/>(ML warming up)</>}
           </span>
           <Cpu className="kpi-icon" size={48} color="var(--accent-purple)" />
        </div>

        {/* Chart */}
        <div className="chart-section glass-panel">
          <h3 style={{marginBottom: 16, color: 'var(--text-muted)'}}>Live Traffic Volume (Bytes)</h3>
          <ResponsiveContainer width="100%" height="90%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorSize" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent-blue)" stopOpacity={0.8}/>
                  <stop offset="95%" stopColor="var(--accent-blue)" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <XAxis dataKey="time" stroke="var(--text-muted)" fontSize={11} minTickGap={40} tickMargin={6} />
              <YAxis stroke="var(--text-muted)" fontSize={12} width={50} tickFormatter={(val) => val >= 1000 ? `${(val/1000).toFixed(0)}k` : val} />
              <Tooltip 
                contentStyle={{background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', borderRadius: 8}}
                itemStyle={{color: 'var(--accent-blue)'}}
              />
              <Area type="monotone" dataKey="size" stroke="var(--accent-blue)" fillOpacity={1} fill="url(#colorSize)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Alerts Feed */}
        <div className="alerts-section glass-panel">
          <h3 style={{color: 'var(--text-muted)'}}>Recent Anomalies</h3>
          <div className="alerts-list">
            {alerts.slice(0, 15).map((alert, idx) => (
              <div key={idx} className={`alert-item ${alert.severity}`}>
                <div className="alert-item-header">
                  <span>{new Date(alert.timestamp).toLocaleTimeString()}</span>
                  <span style={{fontWeight: 600, color: alert.severity === 'CRITICAL' ? 'var(--accent-red)' : ''}}>{alert.severity}</span>
                </div>
                <div className="alert-item-title">{alert.description.split("Type:")[1]}</div>
                <div className="alert-item-desc">{alert.description.split("Type:")[0]}</div>
                <div className="alert-item-desc" style={{marginTop: 6, fontSize: 11, background: 'rgba(0,0,0,0.2)', padding: '4px', borderRadius: '4px'}}>
                  {alert.sourceIp} &rarr; {alert.targetIp}
                </div>
              </div>
            ))}
            {alerts.length === 0 && (
                <div style={{textAlign: 'center', color: 'var(--text-muted)', marginTop: 40}}>
                    No anomalies detected. System secure.
                </div>
            )}
          </div>
        </div>

        {/* ML Engine Panel — full-width row */}
        <MlStatusPanel />

      </div>
    </div>
  );
};

export default Dashboard;
