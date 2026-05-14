import React, { useContext, useState, useEffect, useCallback } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity, ShieldAlert, AlertTriangle, Cpu, Terminal, Copy, Check, Download, Wifi, WifiOff, MonitorDown, Trash2 } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import axios from 'axios';

const Dashboard = ({ stats, alerts, packets }) => {
  const { user } = useContext(AuthContext);
  const [copied, setCopied] = useState(false);
  const [showAgentSetup, setShowAgentSetup] = useState(false);
  const [agentOnline, setAgentOnline] = useState(false);
  const [agentLastSeen, setAgentLastSeen] = useState(null);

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

            {/* Step 1: Download Agent */}
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '10px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <span style={{
                  background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                  width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 700, fontSize: '12px', color: '#fff', flexShrink: 0
                }}>1</span>
                <h4 style={{ fontSize: '14px', margin: 0 }}>Download the Agent</h4>
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '12px', lineHeight: 1.5 }}>
                Download the standalone <code style={{ color: 'var(--accent-blue)' }}>nids-agent.exe</code> — no Python installation needed.
              </p>
              <a href="/downloads/nids-agent.exe" download style={{
                display: 'inline-flex', alignItems: 'center', gap: '8px',
                background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
                border: 'none', color: '#fff', padding: '10px 20px', borderRadius: '8px',
                cursor: 'pointer', fontWeight: 600, fontSize: '14px', textDecoration: 'none'
              }}>
                <Download size={16} /> Download nids-agent.exe
              </a>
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
                Double-click <code style={{ color: 'var(--accent-blue)' }}>nids-agent.exe</code> to start. It will automatically read the config file and begin streaming data.
              </p>
              <div style={{ background: 'rgba(255,255,255,0.05)', padding: '12px', borderRadius: '8px', fontFamily: 'monospace', fontSize: '13px', color: '#ccc' }}>
                <div style={{ color: 'var(--text-muted)', marginBottom: '4px' }}>📁 Your folder should look like:</div>
                <div style={{ paddingLeft: '12px' }}>
                  <span style={{ color: 'var(--accent-blue)' }}>nids-agent.exe</span><br />
                  <span style={{ color: 'var(--accent-purple)' }}>nids-config.json</span>
                </div>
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
                <code style={{ display: 'block', background: 'rgba(255,255,255,0.05)', padding: '10px', borderRadius: '6px', color: '#fff', fontSize: '13px' }}>
                  nids-agent.exe --url {window.location.origin} --key {user?.apiKey} --synthetic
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
           <span className="kpi-value text-gradient" style={{fontSize: 24, marginTop: 4}}>Rule-Based <br/>(Prep for ML)</span>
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
              <XAxis dataKey="time" stroke="var(--text-muted)" fontSize={12} tickFormatter={(tick) => ''}/>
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

      </div>
    </div>
  );
};

export default Dashboard;
