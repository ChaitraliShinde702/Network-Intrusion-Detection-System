import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldAlert, X, Ban } from 'lucide-react';

const TOAST_DURATION = 8000; // Auto-dismiss after 8 seconds

const CriticalAlertToast = ({ notifications, onDismiss }) => {
  // Play a warning beep when a new critical alert arrives
  const lastCountRef = useRef(0);

  useEffect(() => {
    if (notifications.length > lastCountRef.current) {
      try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        // Double-beep pattern
        [0, 150].forEach(delay => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.frequency.value = 880;
          osc.type = 'square';
          gain.gain.value = 0.08;
          osc.start(audioCtx.currentTime + delay / 1000);
          osc.stop(audioCtx.currentTime + delay / 1000 + 0.1);
        });
      } catch (e) {
        // Audio context not available — fail silently
      }
    }
    lastCountRef.current = notifications.length;
  }, [notifications.length]);

  if (notifications.length === 0) return null;

  return (
    <div style={{
      position: 'fixed',
      top: '24px',
      right: '24px',
      zIndex: 9999,
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      maxHeight: '100vh',
      overflow: 'hidden',
      pointerEvents: 'none',
    }}>
      {notifications.map((notif) => (
        <div
          key={notif.id}
          className="critical-toast"
          style={{ pointerEvents: 'auto' }}
        >
          {/* Animated top border */}
          <div className="critical-toast-timer" />

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
            {/* Icon */}
            <div style={{
              background: 'rgba(255, 51, 102, 0.15)',
              borderRadius: '12px',
              padding: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              {notif.type === 'block' ? (
                <Ban size={22} color="#ff3366" />
              ) : (
                <ShieldAlert size={22} color="#ff3366" />
              )}
            </div>

            {/* Content */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
              }}>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '1.5px',
                  color: '#ff3366',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}>
                  <span style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background: '#ff3366',
                    display: 'inline-block',
                    animation: 'criticalPulse 1s infinite',
                  }} />
                  {notif.type === 'block' ? '⛔ IP AUTO-BLOCKED' : '🚨 CRITICAL ALERT'}
                </span>
                <button
                  onClick={() => onDismiss(notif.id)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'flex',
                    borderRadius: '4px',
                    transition: 'color 0.2s',
                  }}
                  onMouseEnter={e => e.target.style.color = '#fff'}
                  onMouseLeave={e => e.target.style.color = 'var(--text-muted)'}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{
                fontWeight: 600,
                fontSize: '14px',
                color: '#fff',
                marginBottom: '4px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}>
                {notif.title}
              </div>

              <div style={{
                fontSize: '12px',
                color: 'var(--text-muted)',
                lineHeight: 1.4,
              }}>
                {notif.description}
              </div>

              {notif.sourceIp && (
                <div style={{
                  marginTop: '8px',
                  display: 'flex',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}>
                  <span style={{
                    fontSize: '11px',
                    background: 'rgba(255, 51, 102, 0.1)',
                    border: '1px solid rgba(255, 51, 102, 0.2)',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    color: '#ff6688',
                  }}>
                    {notif.sourceIp} → {notif.targetIp}
                  </span>
                  <span style={{
                    fontSize: '11px',
                    background: 'rgba(255,255,255,0.05)',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    color: 'var(--text-muted)',
                  }}>
                    {new Date(notif.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default CriticalAlertToast;
