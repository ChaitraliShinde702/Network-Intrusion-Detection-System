import React, { useMemo } from 'react';
import { Globe, ShieldAlert } from 'lucide-react';

const COUNTRY_COORDS = {
  US: { name: 'United States', lat: 37.0902, lng: -95.7129, flag: '🇺🇸' },
  RU: { name: 'Russia', lat: 61.5240, lng: 105.3188, flag: '🇷🇺' },
  CN: { name: 'China', lat: 35.8617, lng: 104.1954, flag: '🇨🇳' },
  DE: { name: 'Germany', lat: 51.1657, lng: 10.4515, flag: '🇩🇪' },
  BR: { name: 'Brazil', lat: -14.2350, lng: -51.9253, flag: '🇧🇷' },
  AU: { name: 'Australia', lat: -25.2744, lng: 133.7751, flag: '🇦🇺' },
  NL: { name: 'Netherlands', lat: 52.1326, lng: 5.2913, flag: '🇳🇱' },
  CA: { name: 'Canada', lat: 56.1304, lng: -106.3468, flag: '🇨🇦' },
  GB: { name: 'United Kingdom', lat: 55.3781, lng: -3.4360, flag: '🇬🇧' },
  UA: { name: 'Ukraine', lat: 48.3794, lng: 31.1656, flag: '🇺🇦' },
  IN: { name: 'India', lat: 22.5726, lng: 88.3639, flag: '🇮🇳' }
};

export default function ThreatMap({ alerts = [] }) {
  const width = 600;
  const height = 280;

  // Projection helper: maps (lat, lng) to SVG (x, y)
  const project = (lat, lng) => {
    // Equirectangular projection mapping to SVG frame size
    const x = ((lng + 180) * width) / 360;
    const y = ((90 - lat) * height) / 180;
    return { x: Math.round(x), y: Math.round(y) };
  };

  const soc = project(22.5726, 88.3639); // Kolkata, India SOC Coordinates

  // Get active threat alerts (external source countries)
  const activeAlerts = useMemo(() => {
    // Get unique alerts based on source IP or ID, filtering for valid geodata
    const seen = new Set();
    return alerts
      .filter(a => {
        if (!a.countryCode || a.countryCode === 'IN') return false;
        const key = a.sourceIp || a.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 5);
  }, [alerts]);

  // Background map grids
  const grids = [];
  for (let i = 1; i < 6; i++) {
    grids.push(
      <line 
        key={`v-${i}`}
        x1={(i * width) / 6} 
        y1={0} 
        x2={(i * width) / 6} 
        y2={height} 
        stroke="rgba(255, 255, 255, 0.02)" 
        strokeWidth="1" 
        strokeDasharray="2 4" 
      />
    );
  }
  for (let i = 1; i < 4; i++) {
    grids.push(
      <line 
        key={`h-${i}`}
        x1={0} 
        y1={(i * height) / 4} 
        x2={width} 
        y2={(i * height) / 4} 
        stroke="rgba(255, 255, 255, 0.02)" 
        strokeWidth="1" 
        strokeDasharray="2 4" 
      />
    );
  }

  return (
    <div className="hud-panel animate-fadeIn" style={{ gridColumn: 'span 6', padding: '20px', display: 'flex', flexDirection: 'column', minHeight: '340px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
        <h3 style={{ margin: 0, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Globe size={16} className="animate-pulse text-emerald-400" />
          Cyber Threat Geolocation Map
        </h3>
        <span style={{ fontSize: '11px', color: 'var(--accent-red)', fontFamily: 'monospace', fontWeight: 'bold' }}>
          {activeAlerts.length > 0 ? '🔴 LIVE ATTACK SOURCE RECON' : '🟢 NO EXTERNAL WAN TRACES'}
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, height: '100%', flexGrow: 1 }}>
        {/* Map Canvas Column */}
        <div style={{ flex: '1 1 360px', position: 'relative', background: 'rgba(0,0,0,0.25)', borderRadius: 8, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.03)' }}>
          <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%">
            {/* Background grids */}
            {grids}

            {/* Stylized continent polygons */}
            {/* North America */}
            <polygon points="60,60 140,40 200,70 185,120 150,130 120,130 90,150 70,110" fill="rgba(16, 185, 129, 0.03)" stroke="rgba(16, 185, 129, 0.08)" strokeWidth="1" />
            
            {/* South America */}
            <polygon points="140,150 180,160 210,190 190,240 165,270 150,240 135,190" fill="rgba(16, 185, 129, 0.03)" stroke="rgba(16, 185, 129, 0.08)" strokeWidth="1" />
            
            {/* Eurasia */}
            <polygon points="260,40 360,30 540,40 570,90 520,150 440,165 400,180 370,165 340,195 310,175 285,150 270,100" fill="rgba(16, 185, 129, 0.03)" stroke="rgba(16, 185, 129, 0.08)" strokeWidth="1" />
            
            {/* Africa */}
            <polygon points="285,155 340,150 365,180 380,210 355,270 325,270 285,210" fill="rgba(16, 185, 129, 0.03)" stroke="rgba(16, 185, 129, 0.08)" strokeWidth="1" />
            
            {/* Australia */}
            <polygon points="495,210 540,215 560,250 525,270 490,250" fill="rgba(16, 185, 129, 0.03)" stroke="rgba(16, 185, 129, 0.08)" strokeWidth="1" />
            
            {/* Greenland */}
            <polygon points="200,20 240,25 225,50 185,45" fill="rgba(16, 185, 129, 0.03)" stroke="rgba(16, 185, 129, 0.08)" strokeWidth="1" />

            {/* India SOC Target Pin */}
            <g>
              <circle cx={soc.x} cy={soc.y} r="8" fill="none" stroke="var(--accent-green)" strokeWidth="1.5" className="animate-ping" style={{ transformOrigin: `${soc.x}px ${soc.y}px`, animationDuration: '3s' }} />
              <circle cx={soc.x} cy={soc.y} r="4" fill="var(--accent-green)" />
              <text x={soc.x + 8} y={soc.y - 4} fill="#fff" fontSize="9" fontFamily="monospace" fontWeight="bold">SOC (IN)</text>
            </g>

            {/* Threat paths and attacker sources */}
            {activeAlerts.map((alert, idx) => {
              const info = COUNTRY_COORDS[alert.countryCode];
              if (!info) return null;

              const src = project(info.lat, info.lng);
              const pathId = `threat-path-${idx}`;
              
              // Generate curved quadratic bezier curve
              const ctrlX = (src.x + soc.x) / 2;
              const ctrlY = Math.min(src.y, soc.y) - 40;
              const pathD = `M ${src.x} ${src.y} Q ${ctrlX} ${ctrlY} ${soc.x} ${soc.y}`;

              return (
                <g key={alert.id || idx}>
                  {/* Attacker Node Pin */}
                  <circle cx={src.x} cy={src.y} r="3.5" fill="var(--accent-red)" />
                  <circle cx={src.x} cy={src.y} r="7" fill="none" stroke="var(--accent-red)" strokeWidth="1" className="animate-ping" style={{ transformOrigin: `${src.x}px ${src.y}px`, animationDuration: '2s' }} />
                  
                  {/* Translucent tracer path line */}
                  <path 
                    d={pathD}
                    fill="none" 
                    stroke="var(--accent-red)" 
                    strokeWidth="1.5" 
                    strokeDasharray="4 4"
                    opacity="0.5"
                  />

                  {/* Flowing animated cyber ping dot */}
                  <circle r="3" fill="var(--accent-red)">
                    <animateMotion dur="1.8s" repeatCount="indefinite" path={pathD} />
                  </circle>

                  {/* Attacker country label */}
                  <text x={src.x + 6} y={src.y - 4} fill="var(--accent-red)" fontSize="8" fontFamily="monospace" fontWeight="bold">
                    {alert.countryCode}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Live Attack Feed Sidebar Panel */}
        <div style={{ flex: '0 0 160px', display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Threat Feed
          </span>
          {activeAlerts.length > 0 ? (
            activeAlerts.map((alert, idx) => {
              const info = COUNTRY_COORDS[alert.countryCode] || { name: 'Unknown', flag: '🏳️' };
              return (
                <div 
                  key={alert.id || idx}
                  style={{
                    background: 'rgba(255, 51, 102, 0.04)',
                    border: '1px solid rgba(255, 51, 102, 0.12)',
                    borderRadius: 6,
                    padding: '6px 8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
                    <span style={{ fontWeight: 'bold', color: '#fff' }}>
                      {info.flag} {alert.countryCode}
                    </span>
                    <span style={{ fontSize: 9, color: 'var(--accent-red)', fontWeight: 'bold' }}>
                      {alert.severity}
                    </span>
                  </div>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    {alert.description || 'Intrusion alert'}
                  </span>
                </div>
              );
            })
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 140, color: 'var(--text-muted)', fontSize: 11, fontStyle: 'italic', border: '1px dashed rgba(255,255,255,0.05)', borderRadius: 6 }}>
              <ShieldAlert size={20} style={{ marginBottom: 6, opacity: 0.5 }} />
              No external threats
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
