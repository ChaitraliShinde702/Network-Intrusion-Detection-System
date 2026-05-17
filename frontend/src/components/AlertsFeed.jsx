import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { Trash2, AlertTriangle, ShieldCheck, ChevronLeft, ChevronRight, Activity } from 'lucide-react';

// Local YYYY-MM-DD — backend stores alert_date in container TZ (Asia/Kolkata).
// Do NOT use toISOString() — that returns UTC and skews off-by-one near midnight.
const getLocalDateString = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const AlertsFeed = ({ liveAlerts }) => {
    const [alerts, setAlerts] = useState([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [totalElements, setTotalElements] = useState(0);
    const [severityFilter, setSeverityFilter] = useState('ALL');
    const [selectedDate, setSelectedDate] = useState(getLocalDateString());
    const debounceRef = useRef(null);

    const fetchAlerts = useCallback(async (pageNumber) => {
        try {
            const res = await axios.get(`/api/nids/alerts/page?date=${selectedDate}&page=${pageNumber}&size=10`);
            setAlerts(res.data.content);
            setTotalPages(res.data.totalPages);
            setTotalElements(res.data.totalElements);
        } catch (error) {
            console.error('Failed to fetch alerts:', error);
        }
    }, [selectedDate]);

    // Re-fetch on date/page change.
    useEffect(() => {
        fetchAlerts(page);
    }, [page, selectedDate, fetchAlerts]);

    // Push refresh — debounced refetch of the current page whenever new alerts
    // arrive via the App-level WebSocket stream. Only effective while viewing
    // page 0 of today; older pages / past dates stay static (no live churn).
    useEffect(() => {
        if (selectedDate !== getLocalDateString() || page !== 0) return;
        if (!liveAlerts || liveAlerts.length === 0) return;
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => fetchAlerts(0), 500);
        return () => clearTimeout(debounceRef.current);
    }, [liveAlerts, page, selectedDate, fetchAlerts]);

    // Safety-net polling — covers brief WebSocket outages.
    useEffect(() => {
        const id = setInterval(() => fetchAlerts(page), 30000);
        return () => clearInterval(id);
    }, [page, fetchAlerts]);

    const getSeverityBadge = (severity) => {
        let color = '#3b82f6'; // LOW
        if (severity === 'CRITICAL') color = '#ef4444';
        if (severity === 'HIGH') color = '#f97316';
        if (severity === 'MEDIUM') color = '#eab308';
        
        return (
            <span style={{
                backgroundColor: `${color}20`,
                color: color,
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 'bold',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
            }}>
                <Activity size={12} /> {severity}
            </span>
        );
    };

    const clearAlerts = () => {
        // Front-end wipe. Optional: add axios.delete('/api/nids/alerts') if supported
        setAlerts([]);
        setTotalElements(0);
    };

    const filteredAlerts = alerts.filter(a => severityFilter === 'ALL' || a.severity === severityFilter);

    return (
        <div style={{ padding: '20px', height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <div>
                    <h2 className="text-gradient" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <ShieldCheck size={28} /> Threat Intelligence
                    </h2>
                    <p style={{ color: 'var(--text-muted)', margin: '5px 0 0 0' }}>
                        Showing {filteredAlerts.length} out of {totalElements} tracked events
                    </p>
                </div>
                
                <div style={{ display: 'flex', gap: '15px' }}>
                    <input 
                        type="date" 
                        value={selectedDate}
                        max={getLocalDateString()}
                        onChange={(e) => {
                            setSelectedDate(e.target.value);
                            setPage(0);
                        }}
                        style={{ 
                            background: 'rgba(255,255,255,0.05)', 
                            color: '#fff', 
                            border: '1px solid rgba(255,255,255,0.1)', 
                            padding: '8px 12px', 
                            borderRadius: '8px',
                            cursor: 'pointer'
                        }}
                    />
                    <select 
                        value={severityFilter} 
                        onChange={(e) => setSeverityFilter(e.target.value)}
                        style={{ 
                            background: 'rgba(255,255,255,0.05)', 
                            color: '#fff', 
                            border: '1px solid rgba(255,255,255,0.1)', 
                            padding: '8px 12px', 
                            borderRadius: '8px',
                            outline: 'none'
                        }}
                    >
                        <option value="ALL">All Severities</option>
                        <option value="CRITICAL">Critical</option>
                        <option value="HIGH">High</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="LOW">Low</option>
                    </select>

                    <button 
                        onClick={clearAlerts}
                        style={{ 
                            background: 'rgba(239, 68, 68, 0.1)', 
                            color: 'var(--critical)', 
                            border: '1px solid rgba(239, 68, 68, 0.2)', 
                            padding: '8px 12px', 
                            borderRadius: '8px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px'
                        }}
                    >
                        <Trash2 size={16} /> Clear Feed
                    </button>
                </div>
            </div>

            <div className="glass-panel" style={{ flexGrow: 1, overflow: 'auto', padding: 0 }}>
                <table className="glass-table">
                    <thead>
                        <tr>
                            <th>Time</th>
                            <th>Severity</th>
                            <th>Description</th>
                            <th>Source</th>
                            <th>Target</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredAlerts.length > 0 ? filteredAlerts.map(alert => (
                            <tr key={alert.id} className="animate-fade-in">
                                <td style={{ color: 'var(--text-muted)' }}>
                                    {new Date(alert.timestamp).toLocaleTimeString()}
                                </td>
                                <td>{getSeverityBadge(alert.severity)}</td>
                                <td style={{ fontWeight: '500' }}>{alert.description}</td>
                                <td>{alert.sourceIp}</td>
                                <td>{alert.targetIp}</td>
                            </tr>
                        )) : (
                            <tr>
                                <td colSpan={5} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                                    <AlertTriangle size={32} style={{ opacity: 0.5, marginBottom: '10px' }} />
                                    <div>No alerts active or matching filter.</div>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px' }}>
                <button 
                    onClick={() => setPage(p => Math.max(0, p - 1))}
                    disabled={page === 0}
                    style={{ background: 'rgba(255,255,255,0.05)', color: '#fff', border: 'none', padding: '8px 15px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '5px', cursor: page === 0 ? 'not-allowed' : 'pointer' }}
                >
                    <ChevronLeft size={16} /> Previous Page
                </button>
                <div style={{ color: 'var(--text-muted)' }}>
                    Page {page + 1} of {Math.max(1, totalPages)}
                </div>
                <button 
                    onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                    disabled={page >= totalPages - 1}
                    style={{ background: 'rgba(255,255,255,0.05)', color: '#fff', border: 'none', padding: '8px 15px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '5px', cursor: page >= totalPages - 1 ? 'not-allowed' : 'pointer' }}
                >
                    Next Page <ChevronRight size={16} />
                </button>
            </div>
        </div>
    );
};

export default AlertsFeed;
