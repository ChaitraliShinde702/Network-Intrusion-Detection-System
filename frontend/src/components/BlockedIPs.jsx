import React, { useState, useEffect, useContext } from 'react';
import { Shield, ShieldOff, Ban, Unlock, RefreshCw, AlertTriangle, TrendingDown } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import axios from 'axios';

const BlockedIPs = () => {
  const { isAdmin } = useContext(AuthContext);
  const [blockedIps, setBlockedIps] = useState([]);
  const [history, setHistory] = useState([]);
  const [stats, setStats] = useState({ activeBlocks: 0, totalBlocked: 0, totalDroppedPackets: 0 });
  const [showHistory, setShowHistory] = useState(false);
  const [loading, setLoading] = useState(true);
  const [unblocking, setUnblocking] = useState(null);

  const fetchData = async () => {
    try {
      const [blockedRes, statsRes] = await Promise.all([
        axios.get('/api/prevention/blocked'),
        axios.get('/api/prevention/stats'),
      ]);
      setBlockedIps(blockedRes.data);
      setStats(statsRes.data);
    } catch (err) {
      console.error('Failed to fetch prevention data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async () => {
    try {
      const res = await axios.get('/api/prevention/blocked/history');
      setHistory(res.data);
    } catch (err) {
      console.error('Failed to fetch block history:', err);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000); // Refresh every 10s
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (showHistory) fetchHistory();
  }, [showHistory]);

  const handleUnblock = async (id, ipAddress) => {
    if (!window.confirm(`Are you sure you want to unblock ${ipAddress}? Future packets from this IP will be allowed through.`)) return;
    setUnblocking(id);
    try {
      await axios.patch(`/api/prevention/blocked/${id}/unblock`);
      await fetchData();
      if (showHistory) await fetchHistory();
    } catch (err) {
      console.error('Failed to unblock IP:', err);
      alert('Failed to unblock IP. Please try again.');
    } finally {
      setUnblocking(null);
    }
  };

  const formatTime = (ts) => {
    if (!ts) return '—';
    return new Date(ts).toLocaleString([], {
      month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  };

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h2 className="text-gradient" style={{ fontSize: 28, marginBottom: 8, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Shield size={28} /> Prevention Center
          </h2>
          <p style={{ color: 'var(--text-muted)' }}>
            Automated IP blocking for critical threats. Blocked IPs have their packets dropped immediately.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button
            onClick={() => { setShowHistory(!showHistory); }}
            style={{
              background: showHistory ? 'rgba(0, 229, 255, 0.15)' : 'rgba(255,255,255,0.05)',
              border: `1px solid ${showHistory ? 'rgba(0, 229, 255, 0.3)' : 'var(--glass-border)'}`,
              color: showHistory ? 'var(--accent-blue)' : 'var(--text-muted)',
              padding: '8px 16px', borderRadius: '8px', cursor: 'pointer',
              fontWeight: 500, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px',
            }}
          >
            {showHistory ? 'Active Blocks' : 'View History'}
          </button>
          <button
            onClick={() => { setLoading(true); fetchData(); }}
            style={{
              background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)',
              color: 'var(--text-muted)', padding: '8px 12px', borderRadius: '8px', cursor: 'pointer',
              display: 'flex', alignItems: 'center',
            }}
          >
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', marginBottom: '28px' }}>
        <div className="glass-panel" style={{ padding: '24px', position: 'relative', overflow: 'hidden' }}>
          <div style={{
            position: 'absolute', top: '-10px', right: '-10px', width: '80px', height: '80px',
            borderRadius: '50%', background: 'rgba(255, 51, 102, 0.06)',
          }} />
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>
            Active Blocks
          </div>
          <div style={{ fontSize: '36px', fontWeight: 700, color: '#ff3366' }}>
            {stats.activeBlocks}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Ban size={12} /> IPs currently blocked
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '24px', position: 'relative', overflow: 'hidden' }}>
          <div style={{
            position: 'absolute', top: '-10px', right: '-10px', width: '80px', height: '80px',
            borderRadius: '50%', background: 'rgba(157, 78, 221, 0.06)',
          }} />
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>
            Packets Dropped
          </div>
          <div style={{ fontSize: '36px', fontWeight: 700 }} className="text-gradient">
            {stats.totalDroppedPackets.toLocaleString()}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <TrendingDown size={12} /> Malicious packets prevented
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '24px', position: 'relative', overflow: 'hidden' }}>
          <div style={{
            position: 'absolute', top: '-10px', right: '-10px', width: '80px', height: '80px',
            borderRadius: '50%', background: 'rgba(0, 229, 255, 0.06)',
          }} />
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>
            Total Events
          </div>
          <div style={{ fontSize: '36px', fontWeight: 700, color: 'var(--accent-blue)' }}>
            {stats.totalBlocked}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <AlertTriangle size={12} /> Lifetime block events
          </div>
        </div>
      </div>

      {/* Blocked IPs Table */}
      <div className="glass-panel" style={{ padding: '24px' }}>
        <h3 style={{ color: 'var(--text-muted)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          {showHistory ? (
            <><ShieldOff size={18} /> Block History (All Records)</>
          ) : (
            <><Ban size={18} style={{ color: '#ff3366' }} /> Currently Blocked IPs</>
          )}
        </h3>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
            Loading prevention data...
          </div>
        ) : (
          <>
            <table className="glass-table">
              <thead>
                <tr>
                  <th>IP Address</th>
                  <th>Attack Type</th>
                  <th>Severity</th>
                  <th>Reason</th>
                  <th>Blocked At</th>
                  <th>Packets Dropped</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(showHistory ? history : blockedIps).map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{
                          width: '8px', height: '8px', borderRadius: '50%',
                          background: entry.active ? '#ff3366' : 'var(--text-muted)',
                          boxShadow: entry.active ? '0 0 8px rgba(255, 51, 102, 0.5)' : 'none',
                        }} />
                        <code style={{ color: '#fff', fontSize: '14px', fontWeight: 600 }}>
                          {entry.ipAddress}
                        </code>
                      </div>
                    </td>
                    <td>
                      <span style={{
                        fontSize: '12px', fontWeight: 600,
                        color: '#ff3366',
                        background: 'rgba(255, 51, 102, 0.1)',
                        padding: '3px 10px', borderRadius: '4px',
                      }}>
                        {entry.attackType}
                      </span>
                    </td>
                    <td>
                      <span style={{
                        fontSize: '12px', fontWeight: 700,
                        color: entry.severity === 'CRITICAL' ? '#ff3366' : '#ff9900',
                      }}>
                        {entry.severity}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '13px', color: 'var(--text-muted)', maxWidth: '250px', display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {entry.reason}
                      </span>
                    </td>
                    <td style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                      {formatTime(entry.blockedAt)}
                    </td>
                    <td>
                      <span style={{
                        fontWeight: 700, fontSize: '16px',
                        color: entry.blockedPacketCount > 0 ? '#ff3366' : 'var(--text-muted)',
                      }}>
                        {entry.blockedPacketCount.toLocaleString()}
                      </span>
                    </td>
                    <td>
                      {entry.active ? (
                        <span style={{
                          fontSize: '11px', fontWeight: 700,
                          color: '#ff3366', background: 'rgba(255,51,102,0.1)',
                          padding: '3px 10px', borderRadius: '12px',
                          border: '1px solid rgba(255,51,102,0.2)',
                          textTransform: 'uppercase', letterSpacing: '0.5px',
                        }}>
                          Blocked
                        </span>
                      ) : (
                        <span style={{
                          fontSize: '11px', fontWeight: 600,
                          color: 'var(--accent-green)', background: 'rgba(0,255,157,0.1)',
                          padding: '3px 10px', borderRadius: '12px',
                          border: '1px solid rgba(0,255,157,0.2)',
                          textTransform: 'uppercase', letterSpacing: '0.5px',
                        }}>
                          Unblocked
                        </span>
                      )}
                    </td>
                    <td>
                      {entry.active ? (
                        <button
                          onClick={() => handleUnblock(entry.id, entry.ipAddress)}
                          disabled={unblocking === entry.id}
                          style={{
                            background: 'rgba(0, 255, 157, 0.1)',
                            border: '1px solid rgba(0, 255, 157, 0.3)',
                            color: 'var(--accent-green)',
                            padding: '6px 14px', borderRadius: '6px', cursor: 'pointer',
                            fontWeight: 600, fontSize: '12px',
                            display: 'flex', alignItems: 'center', gap: '6px',
                            opacity: unblocking === entry.id ? 0.5 : 1,
                            transition: 'all 0.2s',
                          }}
                        >
                          <Unlock size={14} />
                          {unblocking === entry.id ? 'Unblocking...' : 'Unblock'}
                        </button>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {formatTime(entry.unblockedAt)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {(showHistory ? history : blockedIps).length === 0 && (
              <div style={{
                textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)',
              }}>
                <Shield size={48} style={{ opacity: 0.2, marginBottom: '12px' }} />
                <p style={{ fontSize: '16px', marginBottom: '4px' }}>
                  {showHistory ? 'No block events recorded yet.' : 'No IPs currently blocked.'}
                </p>
                <p style={{ fontSize: '13px' }}>
                  IPs are automatically blocked when a CRITICAL alert is triggered.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default BlockedIPs;
