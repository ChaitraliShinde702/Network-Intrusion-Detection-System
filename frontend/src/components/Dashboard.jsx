import React, { useContext, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity, ShieldAlert, AlertTriangle, Cpu, Terminal, Copy, Check } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';

const Dashboard = ({ stats, alerts, packets }) => {
  const { user } = useContext(AuthContext);
  const [copied, setCopied] = useState(false);
  const [showAgentSetup, setShowAgentSetup] = useState(false);

  const copyApiKey = () => {
    navigator.clipboard.writeText(user?.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  
  // Format packet data for Recharts AreaChart
  const chartData = packets.map(p => ({
    time: new Date(p.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'}),
    size: p.length,
    anomaly: p.anomaly ? 100 : 0 
  }));

  return (
    <div className="animate-fade-in">
      {/* Agent Setup Modal */}
      {showAgentSetup && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.8)', zIndex: 1000,
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="glass-panel" style={{ width: '600px', padding: '30px' }}>
            <h3 className="text-gradient" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Terminal size={20} /> Deploy Python Agent
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '20px', lineHeight: 1.6 }}>
              Deploy the Python agent on your local machine or server to capture real network traffic and stream it to your NIDS dashboard.
            </p>
            
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '8px', marginBottom: '20px' }}>
              <h4 style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>1. Your Unique API Key</h4>
              <div style={{ display: 'flex', gap: '10px' }}>
                <code style={{ flex: 1, background: 'rgba(255,255,255,0.05)', padding: '10px', borderRadius: '6px', color: 'var(--accent-blue)', wordBreak: 'break-all' }}>
                  {user?.apiKey}
                </code>
                <button onClick={copyApiKey} style={{
                  background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', borderRadius: '6px', padding: '0 16px', cursor: 'pointer'
                }}>
                  {copied ? <Check size={18} color="#10b981" /> : <Copy size={18} />}
                </button>
              </div>
            </div>

            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '8px', marginBottom: '24px' }}>
              <h4 style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>2. Start the Agent</h4>
              <code style={{ display: 'block', background: 'rgba(255,255,255,0.05)', padding: '10px', borderRadius: '6px', color: '#fff', fontSize: '13px' }}>
                pip install -r requirements.txt<br/><br/>
                python nids_agent.py --url http://localhost:8080 --key {user?.apiKey}
              </code>
            </div>

            <div style={{ textAlign: 'right' }}>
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
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorSize" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent-blue)" stopOpacity={0.8}/>
                  <stop offset="95%" stopColor="var(--accent-blue)" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <XAxis dataKey="time" stroke="var(--text-muted)" fontSize={12} tickFormatter={(tick) => ''}/>
              <YAxis stroke="var(--text-muted)" fontSize={12} />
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
