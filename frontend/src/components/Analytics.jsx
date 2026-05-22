import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { 
    PieChart as RechartsPie, Pie, Cell, Tooltip as PieTooltip, Legend, 
    BarChart, Bar, XAxis, YAxis, Tooltip as BarTooltip, ResponsiveContainer,
    AreaChart, Area, CartesianGrid 
} from 'recharts';
import { PieChart, Loader2, RefreshCw } from 'lucide-react';

const COLORS = {
    CRITICAL: '#ef4444', 
    HIGH: '#f97316',     
    MEDIUM: '#eab308',   
    LOW: '#3b82f6'       
};

// Local YYYY-MM-DD — backend stores alert_date in container TZ (Asia/Kolkata).
// Do NOT use toISOString() — that returns UTC and skews off-by-one near midnight.
const getLocalDateString = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const Analytics = ({ liveAlerts }) => {

    const [loading, setLoading] = useState(true);
    const [lastRefreshed, setLastRefreshed] = useState(null);
    const [severityData, setSeverityData] = useState([]);
    const [actorsData, setActorsData] = useState([]);
    const [volumeData, setVolumeData] = useState([]);
    const [selectedDate, setSelectedDate] = useState(getLocalDateString());

    const debounceRef = useRef(null);

    const fetchAnalytics = useCallback(async () => {
        setLoading(true);
        try {
            // Fetch top 500 alerts for deep-dive analysis
            const res = await axios.get(`/api/nids/alerts/page?date=${selectedDate}&page=0&size=500`);
            const data = res.data.content;
            
            // 1. Crunch Severity Distribution
            const severityCount = data.reduce((acc, alert) => {
                acc[alert.severity] = (acc[alert.severity] || 0) + 1;
                return acc;
            }, {});
            
            const pieData = Object.keys(severityCount).map(key => ({
                name: key,
                value: severityCount[key]
            }));
            
            // 2. Crunch Top Threat Actors (Source IPs)
            const actorsCount = data.reduce((acc, alert) => {
                acc[alert.sourceIp] = (acc[alert.sourceIp] || 0) + 1;
                return acc;
            }, {});
            
            const barData = Object.keys(actorsCount)
                .map(ip => ({ ip, count: actorsCount[ip] }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 5); // Take top 5
            
            // 3. Crunch Attack Volume over Time
            // Alerts are DESC, so we reverse them for chronological X-Axis
            const chronoData = [...data].reverse();
            
            // Group by Minute
            const timeBuckets = chronoData.reduce((acc, alert) => {
                const date = new Date(alert.timestamp);
                const timeKey = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
                
                if (!acc[timeKey]) {
                    acc[timeKey] = 0;
                }
                acc[timeKey]++;
                return acc;
            }, {});
            
            const areaData = Object.keys(timeBuckets).map(time => ({
                time,
                strikes: timeBuckets[time]
            }));

            setSeverityData(pieData);
            setActorsData(barData);
            setVolumeData(areaData);
            setLastRefreshed(new Date().toLocaleTimeString());
        } catch (error) {
            console.error('Failed to load analytics data', error);
        } finally {
            setLoading(false);
        }
    }, [selectedDate]);

    // Re-fetch on date change AND whenever a new alert arrives via the App-level
    // WebSocket stream (liveAlerts is updated push-style). Debounced so a burst
    // of N alerts only triggers one refetch.
    useEffect(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(fetchAnalytics, 500);
        return () => clearTimeout(debounceRef.current);
    }, [selectedDate, liveAlerts, fetchAnalytics]);

    // Safety-net polling for when WebSocket is briefly disconnected.
    useEffect(() => {
        const id = setInterval(fetchAnalytics, 30000);
        return () => clearInterval(id);
    }, [fetchAnalytics]);

    const CustomTooltip = ({ active, payload, label }) => {
        if (active && payload && payload.length) {
            return (
                <div style={{ background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', padding: '10px', borderRadius: '8px' }}>
                    <p style={{ margin: 0, fontWeight: 'bold' }}>{label || payload[0].name}</p>
                    <p style={{ margin: 0, color: payload[0].color || payload[0].fill }}>
                        Count: {payload[0].value}
                    </p>
                </div>
            );
        }
        return null;
    };

    return (
        <div style={{ padding: '20px', height: '100%', overflowY: 'auto' }} className="animate-fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
                <div>
                    <h2 className="text-gradient" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <PieChart size={28} /> Advanced Analytics
                    </h2>
                    <p style={{ color: 'var(--text-muted)', margin: '5px 0 0 0' }}>
                        Macro-level overview spanning the network events for the selected date.
                    </p>
                </div>
                
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <input 
                        type="date" 
                        value={selectedDate}
                        max={getLocalDateString()}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        style={{ 
                            background: 'rgba(255,255,255,0.05)', 
                            color: '#fff', 
                            border: '1px solid var(--glass-border)', 
                            padding: '8px 12px', 
                            borderRadius: '8px',
                            cursor: 'pointer'
                        }}
                    />
                    
                    {loading ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-blue)' }}>
                            <Loader2 className="animate-spin" size={18} /> Crunching data...
                        </div>
                    ) : (
                        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                            Data updated at {lastRefreshed}
                        </div>
                    )}
                    
                    <button 
                        onClick={fetchAnalytics}
                        disabled={loading}
                        style={{
                            background: 'rgba(255,255,255,0.05)',
                            border: '1px solid var(--glass-border)',
                            color: '#fff',
                            padding: '8px 16px',
                            borderRadius: '8px',
                            cursor: loading ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px'
                        }}
                    >
                        <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
                    </button>
                </div>
            </div>

            <div className="dashboard-grid">
                
                {/* Severity Donut Chart */}
                <div className="glass-panel" style={{ gridColumn: 'span 4', padding: '24px', display: 'flex', flexDirection: 'column' }}>
                    <h3 style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>Severity Distribution</h3>
                    <div style={{ flex: 1, minHeight: '250px' }}>
                        <ResponsiveContainer width="100%" height="100%">
                        <RechartsPie>
                            <Pie
                                data={severityData}
                                innerRadius={70}
                                outerRadius={100}
                                paddingAngle={5}
                                dataKey="value"
                                stroke="none"
                            >
                                {severityData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[entry.name] || COLORS.MEDIUM} />
                                ))}
                            </Pie>
                            <PieTooltip content={<CustomTooltip />} />
                            <Legend verticalAlign="bottom" height={36} iconType="circle" />
                        </RechartsPie>
                    </ResponsiveContainer>
                    </div>
                </div>

                {/* Top Actors Bar Chart */}
                <div className="glass-panel" style={{ gridColumn: 'span 8', padding: '24px', display: 'flex', flexDirection: 'column' }}>
                    <h3 style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>Top 5 Threat Actors</h3>
                    <div style={{ flex: 1, minHeight: '250px' }}>
                        <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={actorsData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                            <XAxis dataKey="ip" stroke="var(--text-muted)" fontSize={12} tickMargin={10} />
                            <YAxis stroke="var(--text-muted)" fontSize={12} allowDecimals={false} />
                            <BarTooltip content={<CustomTooltip />} cursor={{fill: 'rgba(255,255,255,0.02)'}} />
                            <Bar dataKey="count" fill="var(--accent-purple)" radius={[4, 4, 0, 0]} barSize={40} />
                        </BarChart>
                    </ResponsiveContainer>
                    </div>
                </div>

                {/* Attack Volume Area Chart */}
                <div className="glass-panel" style={{ gridColumn: 'span 12', padding: '24px', display: 'flex', flexDirection: 'column' }}>
                    <h3 style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>Attack Volume Timeline</h3>
                    <div style={{ flex: 1, minHeight: '300px' }}>
                        <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={volumeData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorStrikes" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="var(--accent-red)" stopOpacity={0.5}/>
                                    <stop offset="95%" stopColor="var(--accent-red)" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                            <XAxis dataKey="time" stroke="var(--text-muted)" fontSize={12} tickMargin={10} />
                            <YAxis stroke="var(--text-muted)" fontSize={12} allowDecimals={false} />
                            <BarTooltip content={<CustomTooltip />} />
                            <Area type="monotone" dataKey="strikes" stroke="var(--accent-red)" strokeWidth={2} fillOpacity={1} fill="url(#colorStrikes)" />
                        </AreaChart>
                    </ResponsiveContainer>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default Analytics;
