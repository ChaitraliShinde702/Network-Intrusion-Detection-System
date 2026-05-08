import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, ShieldAlert, Activity, AlertTriangle, Clock, ChevronLeft, ChevronRight, PieChart } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

const SEVERITY_COLORS = { CRITICAL: '#ef4444', HIGH: '#f97316', MEDIUM: '#eab308', LOW: '#3b82f6' };

const UserDashboard = () => {
    const { userId } = useParams();
    const navigate = useNavigate();
    const [userInfo, setUserInfo] = useState(null);
    const [alerts, setAlerts] = useState([]);
    const [packets, setPackets] = useState([]);
    const [alertPage, setAlertPage] = useState(0);
    const [packetPage, setPacketPage] = useState(0);
    const [alertTotal, setAlertTotal] = useState(0);
    const [packetTotal, setPacketTotal] = useState(0);
    const [activeTab, setActiveTab] = useState('alerts');
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);

    useEffect(() => {
        axios.get(`/api/admin/users/${userId}`).then(res => setUserInfo(res.data)).catch(() => navigate('/admin'));
    }, [userId]);

    useEffect(() => {
        fetchAlerts();
        fetchPackets();
    }, [userId, date, alertPage, packetPage]);

    const fetchAlerts = async () => {
        try {
            const res = await axios.get(`/api/admin/users/${userId}/alerts`, { params: { date, page: alertPage, size: 10 } });
            setAlerts(res.data.content || []);
            setAlertTotal(res.data.totalPages || 0);
        } catch (err) { console.error(err); }
    };

    const fetchPackets = async () => {
        try {
            const res = await axios.get(`/api/admin/users/${userId}/packets`, { params: { date, page: packetPage, size: 10 } });
            setPackets(res.data.content || []);
            setPacketTotal(res.data.totalPages || 0);
        } catch (err) { console.error(err); }
    };

    if (!userInfo) return <div style={{ padding: '40px', color: 'var(--text-muted)' }}>Loading user data...</div>;

    const tabBtnStyle = (active) => ({
        padding: '10px 20px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '13px',
        background: active ? 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))' : 'rgba(255,255,255,0.05)',
        color: active ? '#fff' : 'var(--text-muted)', transition: 'all 0.2s'
    });

    const pageBtnStyle = (disabled) => ({
        padding: '6px 14px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)',
        background: disabled ? 'transparent' : 'rgba(255,255,255,0.05)',
        color: disabled ? 'rgba(255,255,255,0.2)' : '#fff', cursor: disabled ? 'default' : 'pointer', fontSize: '13px'
    });

    return (
        <div style={{ padding: '20px', height: '100%', overflowY: 'auto' }} className="animate-fade-in">

            {/* Back + User Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '30px' }}>
                <button onClick={() => navigate('/admin')} style={{
                    background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                    color: '#fff', padding: '8px 14px', borderRadius: '8px', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px'
                }}>
                    <ArrowLeft size={16} /> Back
                </button>
                <div>
                    <h2 className="text-gradient" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Activity size={24} /> {userInfo.username}'s Dashboard
                    </h2>
                    <p style={{ color: 'var(--text-muted)', margin: '4px 0 0 0', fontSize: '13px' }}>
                        {userInfo.organization || 'No organization'} · {userInfo.email || 'No email'} ·{' '}
                        <span style={{ color: userInfo.role === 'ADMIN' ? 'var(--accent-purple)' : '#3b82f6' }}>{userInfo.role}</span>
                    </p>
                </div>
            </div>

            {/* Stats Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '24px' }}>
                <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
                    <div style={{ fontSize: '28px', fontWeight: 700 }} className="text-gradient">{alerts.length > 0 ? (alertPage * 10 + alerts.length) : 0}+</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '4px' }}>Alerts Today</div>
                </div>
                <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
                    <div style={{ fontSize: '28px', fontWeight: 700, color: '#ef4444' }}>
                        {alerts.filter(a => a.severity === 'CRITICAL').length}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '4px' }}>Critical on Page</div>
                </div>
                <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
                    <div style={{ fontSize: '28px', fontWeight: 700, color: '#10b981' }}>{packets.length > 0 ? (packetPage * 10 + packets.length) : 0}+</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '4px' }}>Packets Today</div>
                </div>
            </div>

            {/* Live Traffic Volume Chart */}
            <div className="glass-panel" style={{ marginBottom: '24px', height: '300px', display: 'flex', flexDirection: 'column' }}>
                <h3 style={{ marginBottom: '16px', fontSize: '16px', color: 'var(--text-muted)' }}>Traffic Volume (Bytes)</h3>
                <div style={{ flexGrow: 1, minHeight: 0 }}>
                    {packets.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={[...packets].reverse().map(p => ({
                                time: new Date(p.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'}),
                                size: p.length,
                                anomaly: p.anomaly ? 100 : 0 
                            }))}>
                                <defs>
                                    <linearGradient id="colorSize" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="var(--accent-blue)" stopOpacity={0.3}/>
                                        <stop offset="95%" stopColor="var(--accent-blue)" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <XAxis dataKey="time" stroke="rgba(255,255,255,0.2)" fontSize={11} tickMargin={10} minTickGap={30} />
                                <YAxis stroke="rgba(255,255,255,0.2)" fontSize={11} width={40} />
                                <Tooltip 
                                    contentStyle={{ background: 'rgba(10, 10, 20, 0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}
                                    itemStyle={{ color: '#fff', fontSize: '13px' }}
                                    labelStyle={{ color: 'var(--text-muted)', fontSize: '12px', marginBottom: '4px' }}
                                />
                                <Area type="monotone" dataKey="size" name="Packet Size (Bytes)" stroke="var(--accent-blue)" strokeWidth={2} fillOpacity={1} fill="url(#colorSize)" isAnimationActive={false} />
                            </AreaChart>
                        </ResponsiveContainer>
                    ) : (
                        <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', flexDirection: 'column', gap: '8px' }}>
                            <PieChart size={32} style={{ opacity: 0.3 }} />
                            <span>No traffic data available for this date</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Tab Switcher + Date Picker */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                    <button style={tabBtnStyle(activeTab === 'alerts')} onClick={() => { setActiveTab('alerts'); setAlertPage(0); }}>
                        <ShieldAlert size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> Alerts
                    </button>
                    <button style={tabBtnStyle(activeTab === 'packets')} onClick={() => { setActiveTab('packets'); setPacketPage(0); }}>
                        <Activity size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> Packets
                    </button>
                </div>
                <input
                    type="date"
                    value={date}
                    onChange={e => { setDate(e.target.value); setAlertPage(0); setPacketPage(0); }}
                    style={{
                        background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                        color: '#fff', padding: '8px 14px', borderRadius: '8px', fontSize: '13px'
                    }}
                />
            </div>

            {/* Alerts Tab */}
            {activeTab === 'alerts' && (
                <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
                    <table className="glass-table">
                        <thead>
                            <tr>
                                <th>Severity</th>
                                <th>Description</th>
                                <th>Source IP</th>
                                <th>Target IP</th>
                                <th>Time</th>
                            </tr>
                        </thead>
                        <tbody>
                            {alerts.length === 0 ? (
                                <tr><td colSpan="5" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                                    <AlertTriangle size={24} style={{ opacity: 0.3, marginBottom: '8px' }} /><br />No alerts for this date.
                                </td></tr>
                            ) : alerts.map((alert, i) => (
                                <tr key={i}>
                                    <td>
                                        <span style={{
                                            background: `${SEVERITY_COLORS[alert.severity]}20`,
                                            color: SEVERITY_COLORS[alert.severity],
                                            border: `1px solid ${SEVERITY_COLORS[alert.severity]}`,
                                            padding: '3px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 600
                                        }}>{alert.severity}</span>
                                    </td>
                                    <td style={{ fontSize: '13px', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{alert.description}</td>
                                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{alert.sourceIp}</td>
                                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{alert.targetIp}</td>
                                    <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                        <Clock size={12} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                                        {alert.timestamp ? new Date(alert.timestamp).toLocaleTimeString() : '—'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', padding: '16px' }}>
                        <button style={pageBtnStyle(alertPage === 0)} disabled={alertPage === 0} onClick={() => setAlertPage(p => p - 1)}>
                            <ChevronLeft size={14} /> Prev
                        </button>
                        <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Page {alertPage + 1} / {Math.max(alertTotal, 1)}</span>
                        <button style={pageBtnStyle(alertPage + 1 >= alertTotal)} disabled={alertPage + 1 >= alertTotal} onClick={() => setAlertPage(p => p + 1)}>
                            Next <ChevronRight size={14} />
                        </button>
                    </div>
                </div>
            )}

            {/* Packets Tab */}
            {activeTab === 'packets' && (
                <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
                    <table className="glass-table">
                        <thead>
                            <tr>
                                <th>Flag</th>
                                <th>Source IP</th>
                                <th>Dest IP</th>
                                <th>Port</th>
                                <th>Protocol</th>
                                <th>Size</th>
                                <th>Time</th>
                            </tr>
                        </thead>
                        <tbody>
                            {packets.length === 0 ? (
                                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                                    No packets for this date.
                                </td></tr>
                            ) : packets.map((pkt, i) => (
                                <tr key={i}>
                                    <td>
                                        <span style={{
                                            padding: '3px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 600,
                                            background: pkt.anomaly ? 'rgba(239,68,68,0.15)' : 'rgba(59,130,246,0.15)',
                                            color: pkt.anomaly ? '#ef4444' : '#3b82f6',
                                            border: `1px solid ${pkt.anomaly ? '#ef4444' : '#3b82f6'}`
                                        }}>
                                            {pkt.anomaly ? pkt.attackType : 'Clean'}
                                        </span>
                                    </td>
                                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{pkt.sourceIp}</td>
                                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{pkt.destinationIp}</td>
                                    <td style={{ color: 'var(--accent-purple)' }}>{pkt.destinationPort}</td>
                                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{pkt.protocol}</td>
                                    <td>{pkt.length?.toLocaleString()} B</td>
                                    <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                        {pkt.timestamp ? new Date(pkt.timestamp).toLocaleTimeString() : '—'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', padding: '16px' }}>
                        <button style={pageBtnStyle(packetPage === 0)} disabled={packetPage === 0} onClick={() => setPacketPage(p => p - 1)}>
                            <ChevronLeft size={14} /> Prev
                        </button>
                        <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Page {packetPage + 1} / {Math.max(packetTotal, 1)}</span>
                        <button style={pageBtnStyle(packetPage + 1 >= packetTotal)} disabled={packetPage + 1 >= packetTotal} onClick={() => setPacketPage(p => p + 1)}>
                            Next <ChevronRight size={14} />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default UserDashboard;
