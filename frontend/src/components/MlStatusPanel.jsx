import React, { useEffect, useState } from 'react';
import { Brain, CheckCircle2, Clock } from 'lucide-react';
import axios from 'axios';

const MlStatusPanel = () => {
  const [status, setStatus] = useState({ ready: false });

  useEffect(() => {
    const refresh = () => {
      axios.get('/api/ml/status').then(r => setStatus(r.data || {})).catch(() => {});
    };
    refresh();
    const id = setInterval(refresh, 15000);
    return () => clearInterval(id);
  }, []);

  const owners = status.owners || [];
  const perOwner = status.samplesPerOwner || {};
  const ready = !!status.ready;

  return (
    <div className="glass-panel" style={{ padding: 20, gridColumn: 'span 2' }}>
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

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 14 }}>
        <Metric label="Models" value={owners.length} />
        <Metric label="Total Samples" value={(status.samples || 0).toLocaleString()} />
        <Metric label="Threshold" value={status.threshold != null ? status.threshold.toFixed(2) : '—'} />
      </div>

      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
        Last trained: <span style={{ color: '#fff' }}>{status.lastTrainedAt || 'never'}</span>
        {status.featureDim ? <> &middot; feature dim {status.featureDim}</> : null}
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
  );
};

const Metric = ({ label, value }) => (
  <div style={{ background: 'rgba(0,0,0,0.25)', padding: 10, borderRadius: 8 }}>
    <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
    <div style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>{value}</div>
  </div>
);

export default MlStatusPanel;
