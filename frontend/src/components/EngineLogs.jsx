import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Database, ChevronLeft, ChevronRight, Play, Pause } from 'lucide-react';
import HexViewer from './HexViewer';

const EngineLogs = ({ livePackets }) => {
    // Helper to get YYYY-MM-DD matching the backend UTC timezone
    const getLocalDateString = () => {
        return new Date().toISOString().split('T')[0];
    };

    const [packets, setPackets] = useState([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [totalElements, setTotalElements] = useState(0);
    const [selectedDate, setSelectedDate] = useState(getLocalDateString());
    const [isLive, setIsLive] = useState(true);

    const [selectedPacket, setSelectedPacket] = useState(null);

    const fetchPackets = async (pageNumber) => {
        try {
            const res = await axios.get(`/api/nids/packets/page?date=${selectedDate}&page=${pageNumber}&size=10`);
            setPackets(res.data.content);
            setTotalPages(res.data.totalPages);
            setTotalElements(res.data.totalElements);
        } catch (error) {
            console.error("Failed to fetch packets", error);
        }
    };

    useEffect(() => {
        fetchPackets(page);
    }, [page, selectedDate]);

    // Handle incoming live websocket packets
    useEffect(() => {
        const today = getLocalDateString();
        
        // If not actively streaming "live" or not viewing today's tab, ignore socket events for this view
        if (!isLive || selectedDate !== today || livePackets.length === 0) return;
        
        if (page === 0) {
            const latestPacket = livePackets[livePackets.length - 1]; // Assume last is newest
            if (!latestPacket) return;

            setPackets(prev => {
                // Prevent duplicate keys
                if (prev.length > 0 && prev[0].id === latestPacket.id) return prev;
                
                const updated = [latestPacket, ...prev];
                if (updated.length > 10) updated.pop();
                return updated;
            });
            setTotalElements(prev => prev + 1);
        }
    }, [livePackets, page, selectedDate, isLive]);

    const getStatusStyle = (isAnomaly) => {
        if (isAnomaly) return { background: 'rgba(239, 68, 68, 0.2)', color: '#ef4444', border: '1px solid #ef4444', padding: '4px 8px', borderRadius: '4px', fontSize: '12px' };
        return { background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', border: '1px solid #3b82f6', padding: '4px 8px', borderRadius: '4px', fontSize: '12px' };
    };

    return (
        <div style={{ padding: '20px', height: '100%', display: 'flex', flexDirection: 'column' }} className="animate-fade-in">
            <div className="glass-panel" style={{ padding: '24px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                
                {/* Header Row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <div>
                        <h2 className="text-gradient" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <Database size={28} /> Raw Engine Logs
                        </h2>
                        <p style={{ color: 'var(--text-muted)', margin: '5px 0 0 0' }}>
                            Firehose stream of uncompressed TCP/UDP packet inspection.
                        </p>
                    </div>
                    
                    <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                        
                        <button 
                            onClick={() => setIsLive(!isLive)}
                            style={{
                                background: isLive ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                                color: isLive ? '#ef4444' : '#10b981',
                                border: `1px solid ${isLive ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
                                padding: '8px 16px',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px'
                            }}
                        >
                            {isLive ? <Pause size={16} /> : <Play size={16} />}
                            {isLive ? "Pause Stream" : "Resume Stream"}
                        </button>

                        <input 
                            type="date" 
                            value={selectedDate}
                            max={new Date().toISOString().split('T')[0]}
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
                    </div>
                </div>

                {/* Table Context */}
                <div style={{ flex: 1, overflowY: 'auto', marginBottom: '20px' }}>
                    <table className="glass-table">
                        <thead>
                            <tr>
                                <th>Timestamp</th>
                                <th>Source IP</th>
                                <th>Target IP</th>
                                <th>Port</th>
                                <th>Protocol</th>
                                <th>Payload (Bytes)</th>
                                <th>Engine Flag</th>
                            </tr>
                        </thead>
                        <tbody>
                            {packets.length === 0 ? (
                                <tr>
                                    <td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px' }}>
                                        No packets captured for this date block.
                                    </td>
                                </tr>
                            ) : packets.map((p, idx) => (
                                <tr 
                                    key={p.id || idx} 
                                    onClick={() => setSelectedPacket(p)}
                                    style={{ cursor: 'pointer' }}
                                    title="Click to inspect raw payload hex/ASCII dump"
                                >
                                    <td style={{ color: 'var(--text-muted)' }}>{new Date(p.timestamp).toLocaleTimeString()}</td>
                                    <td style={{ fontFamily: 'monospace' }}>{p.sourceIp}</td>
                                    <td style={{ fontFamily: 'monospace' }}>{p.destinationIp}</td>
                                    <td style={{ color: 'var(--accent-purple)' }}>{p.destinationPort}</td>
                                    <td>{p.protocol}</td>
                                    <td>{p.length}</td>
                                    <td>
                                        <span style={getStatusStyle(p.anomaly)}>
                                            {p.anomaly ? p.attackType || "Anomaly" : "Clean"}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Controls */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--glass-border)', paddingTop: '20px' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '14px' }}>
                        Showing Page {page + 1} of {totalPages === 0 ? 1 : totalPages} <br/>
                        <span style={{ fontSize: '12px' }}>Total Logs Extracted: {totalElements}</span>
                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                        <button 
                            disabled={page === 0} 
                            onClick={() => setPage(page - 1)}
                            style={{ 
                                background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)', color: '#fff', 
                                padding: '8px 16px', borderRadius: '8px', cursor: page === 0 ? 'not-allowed' : 'pointer', opacity: page === 0 ? 0.5 : 1, display: 'flex', alignItems: 'center'
                            }}>
                            <ChevronLeft size={16} /> Prev
                        </button>
                        
                        <button 
                            disabled={page >= totalPages - 1} 
                            onClick={() => setPage(page + 1)}
                            style={{ 
                                background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)', color: '#fff', 
                                padding: '8px 16px', borderRadius: '8px', cursor: page >= totalPages - 1 ? 'not-allowed' : 'pointer', opacity: page >= totalPages - 1 ? 0.5 : 1, display: 'flex', alignItems: 'center'
                            }}>
                            Next <ChevronRight size={16} />
                        </button>
                    </div>
                </div>

            </div>
            {selectedPacket && (
                <HexViewer packet={selectedPacket} onClose={() => setSelectedPacket(null)} />
            )}
        </div>
    );
};

export default EngineLogs;
