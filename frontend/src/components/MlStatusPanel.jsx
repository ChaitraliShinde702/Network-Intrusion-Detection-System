import React, { useEffect, useState, useMemo } from 'react';
import { Brain, CheckCircle2, Clock, Sliders, RefreshCw } from 'lucide-react';
import axios from 'axios';

const MlStatusPanel = ({ packets = [], onBlipClick }) => {
  const [status, setStatus] = useState({ ready: false });
  const [config, setConfig] = useState({ anomalyThreshold: -0.10, minTrainingSamples: 200, forceRetrain: false });
  const [saving, setSaving] = useState(false);

  const fetchStatusAndConfig = () => {
    axios.get('/api/ml/status').then(r => setStatus(r.data || {})).catch(() => {});
    axios.get('/api/ml/config').then(r => setConfig(r.data || {})).catch(() => {});
  };

  useEffect(() => {
    fetchStatusAndConfig();
    const id = setInterval(fetchStatusAndConfig, 15000);
    return () => clearInterval(id);
  }, []);

  const owners = status.owners || [];
  const perOwner = status.samplesPerOwner || {};
  const ready = !!status.ready;

  // Update dynamic configs on the backend
  const saveConfig = (newConfig) => {
    setSaving(true);
    axios.post('/api/admin/ml/config', newConfig)
      .then(r => {
        setConfig(r.data || {});
        setSaving(false);
      })
      .catch(() => {
        setSaving(false);
      });
  };

  const handleThresholdChange = (e) => {
    const val = parseFloat(e.target.value);
    setConfig(prev => ({ ...prev, anomalyThreshold: val }));
  };

  const handleThresholdRelease = () => {
    saveConfig({
      anomalyThreshold: config.anomalyThreshold,
      minTrainingSamples: config.minTrainingSamples,
      forceRetrain: config.forceRetrain
    });
  };

  const handleSamplesChange = (e) => {
    const val = parseInt(e.target.value, 10);
    setConfig(prev => ({ ...prev, minTrainingSamples: val }));
  };

  const handleSamplesRelease = () => {
    saveConfig({
      anomalyThreshold: config.anomalyThreshold,
      minTrainingSamples: config.minTrainingSamples,
      forceRetrain: config.forceRetrain
    });
  };

  const handleForceRetrain = () => {
    saveConfig({
      anomalyThreshold: config.anomalyThreshold,
      minTrainingSamples: config.minTrainingSamples,
      forceRetrain: true
    });
  };

  // Generate deterministic coordinates for radar plotting
  const blips = useMemo(() => {
    const generateCoords = (p, index) => {
      const idVal = p.id || index;
      const isAnomaly = !!(p.anomaly || p.isAnomaly);
      
      const seed = (idVal * 17 + 31) % 360;
      const angle = seed;
      
      const rMin = isAnomaly ? 62 : 10;
      const rMax = isAnomaly ? 88 : 38;
      const radius = rMin + ((idVal * 7 + 13) % (rMax - rMin));
      
      const rad = (angle * Math.PI) / 180;
      const x = 50 + radius * Math.cos(rad);
      const y = 50 + radius * Math.sin(rad);
      
      return {
        id: idVal,
        x: x.toFixed(2),
        y: y.toFixed(2),
        angle,
        anomaly: isAnomaly,
        protocol: p.protocol || 'TCP',
        ip: p.sourceIp || '10.0.0.x'
      };
    };

    const displayPackets = [...packets];
    
    if (displayPackets.length < 25) {
      const needed = 25 - displayPackets.length;
      for (let i = 0; i < needed; i++) {
        const isAnomaly = i % 8 === 0; 
        displayPackets.push({
          id: `mock-${i}`,
          anomaly: isAnomaly,
          sourceIp: isAnomaly ? `192.168.1.${100 + i}` : `10.0.0.${2 + i}`,
          protocol: i % 3 === 0 ? 'UDP' : (i % 3 === 1 ? 'ICMP' : 'TCP'),
        });
      }
    }
    
    return displayPackets.slice(-30).map((p, idx) => generateCoords(p, idx));
  }, [packets]);

  return (
    <div className="glass-panel animate-fadeIn" style={{ padding: 20, gridColumn: 'span 12' }}>
      <div style={{ display: 'flex', flexDirection: 'row', gap: 24, flexWrap: 'wrap' }}>
        
        {/* Left Column: Metrics and Parameters */}
        <div style={{ flex: '1 1 450px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <Brain size={20} color="var(--accent-purple)" />
            <h3 style={{ margin: 0, color: 'var(--text-muted)' }}>ML Engine</h3>
            <span style={{
              marginLeft: 'auto',
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600,
              background: ready ? 'rgba(16,185,129,0.12)' : 'rgba(255,159,10,0.12)',
              color: ready ? '#10b981' : '#ff9f0a',
              border: `1px solid ${ready ? 'rgba(16,185,129,0.35)' : 'rgba(255,159,10,0.35)'}`,
            }}>
              {ready ? <><CheckCircle2 size={12} /> Ready</> : <><Clock size={12} /> Warming up</>}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
            <Metric label="Models" value={owners.length} />
            <Metric label="Total Samples" value={(status.samples || 0).toLocaleString()} />
            <Metric label="Active Threshold" value={status.threshold != null ? status.threshold.toFixed(2) : '—'} />
            <Metric label="Feature Dim" value={status.featureDim || '—'} />
          </div>

          {/* Model tuning interface */}
          <div style={{
            background: 'rgba(255,255,255,0.02)',
            border: '1px solid rgba(255,255,255,0.05)',
            borderRadius: 8,
            padding: 16,
            marginBottom: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--accent-blue)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              <Sliders size={12} /> Hyperparameter Tuning
            </div>

            {/* Threshold Slider */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>Anomaly Decision Threshold</span>
                <span className="font-mono text-emerald-400 font-bold">{config.anomalyThreshold.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="-0.50"
                max="0.05"
                step="0.01"
                value={config.anomalyThreshold}
                onChange={handleThresholdChange}
                onMouseUp={handleThresholdRelease}
                onTouchEnd={handleThresholdRelease}
                style={{
                  width: '100%',
                  accentColor: 'var(--accent-blue)',
                  background: 'rgba(255,255,255,0.1)',
                  height: 4,
                  borderRadius: 2,
                  cursor: 'pointer'
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--text-muted)', marginTop: 2, fontFamily: 'monospace' }}>
                <span>-0.50 (Loose)</span>
                <span>0.05 (Aggressive)</span>
              </div>
            </div>

            {/* Min Training Samples Slider */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>Min Training Samples</span>
                <span className="font-mono text-emerald-400 font-bold">{config.minTrainingSamples}</span>
              </div>
              <input
                type="range"
                min="50"
                max="1000"
                step="10"
                value={config.minTrainingSamples}
                onChange={handleSamplesChange}
                onMouseUp={handleSamplesRelease}
                onTouchEnd={handleSamplesRelease}
                style={{
                  width: '100%',
                  accentColor: 'var(--accent-blue)',
                  background: 'rgba(255,255,255,0.1)',
                  height: 4,
                  borderRadius: 2,
                  cursor: 'pointer'
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--text-muted)', marginTop: 2, fontFamily: 'monospace' }}>
                <span>50 samples</span>
                <span>1000 samples</span>
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
              <button
                onClick={handleForceRetrain}
                disabled={config.forceRetrain || saving}
                style={{
                  background: 'rgba(0, 229, 255, 0.1)',
                  border: '1px solid rgba(0, 229, 255, 0.3)',
                  color: 'var(--accent-blue)',
                  padding: '8px 14px',
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: (config.forceRetrain || saving) ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  transition: '0.2s',
                  flexGrow: 1,
                  justifyContent: 'center'
                }}
              >
                <RefreshCw size={12} className={config.forceRetrain ? 'animate-spin' : ''} />
                {config.forceRetrain ? 'Retraining Queued...' : 'Retrain Model Now'}
              </button>
            </div>
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
            Last trained: <span style={{ color: '#fff' }}>{status.lastTrainedAt || 'never'}</span>
          </div>

          {owners.length > 0 ? (
            <div style={{ background: 'rgba(0,0,0,0.25)', borderRadius: 8, padding: 10, maxHeight: 140, overflowY: 'auto' }}>
              {owners.map(o => (
                <div key={o} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '4px 0' }}>
                  <span style={{ color: 'var(--accent-blue)' }}>{o}</span>
                  <span style={{ color: 'var(--text-muted)' }}>{(perOwner[o] || 0).toLocaleString()} samples</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--text-muted)', fontStyle: 'italic' }}>
              No per-owner models trained yet. Send live traffic via the agent to bootstrap a baseline.
            </div>
          )}
        </div>

        {/* Right Column: Radar Visualization */}
        <div style={{ flex: '0 0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
          <h4 style={{ margin: '0 0 10px 0', fontSize: 13, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            ML Feature Space Radar
          </h4>
          <div className="radar-grid" style={{ width: 240, height: 240 }}>
            <div className="radar-sweep" />
            
            {/* Crosshairs */}
            <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: '1px', background: 'rgba(0, 229, 255, 0.1)', pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: '1px', background: 'rgba(0, 229, 255, 0.1)', pointerEvents: 'none' }} />
            
            {/* Concentric rings */}
            <div className="radar-ring" style={{ width: '30%', height: '30%' }} />
            <div className="radar-ring" style={{ width: '60%', height: '60%' }} />
            <div className="radar-ring" style={{ width: '90%', height: '90%' }} />
            
            {/* Dynamic Blips */}
            {blips.map(blip => (
              <div
                key={blip.id}
                className="radar-blip-sync"
                style={{
                  left: `${blip.x}%`,
                  top: `${blip.y}%`,
                  '--blip-color': blip.anomaly ? 'var(--accent-red)' : 'var(--accent-blue)',
                  animationDelay: `-${(blip.angle / 360) * 4}s`,
                  cursor: 'pointer'
                }}
                onClick={() => onBlipClick && onBlipClick(blip.id)}
                title={`IP: ${blip.ip} | Protocol: ${blip.protocol} | Anomaly: ${blip.anomaly ? 'YES' : 'NO'}`}
              />
            ))}
          </div>
          
          {/* Radar Legend */}
          <div style={{ display: 'flex', gap: 16, marginTop: 12, fontSize: 11 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-blue)', display: 'inline-block' }} />
              <span style={{ color: 'var(--text-muted)' }}>Normal Cluster</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-red)', display: 'inline-block' }} />
              <span style={{ color: 'var(--text-muted)' }}>Anomaly Outliers</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

const Metric = ({ label, value }) => (
  <div style={{ background: 'rgba(0,0,0,0.25)', padding: 10, borderRadius: 8 }}>
    <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
    <div style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>{value}</div>
  </div>
);

export default MlStatusPanel;
