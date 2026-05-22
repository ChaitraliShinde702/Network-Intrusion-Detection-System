import React from 'react';
import { createPortal } from 'react-dom';

export default function HexViewer({ packet, onClose }) {
  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  if (!packet) return null;

  const rawPayload = packet.rawPayload || '';

  // Generate Hex Dump
  const generateHexDump = (str) => {
    if (!str) return [];
    const lines = [];
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      bytes.push(str.charCodeAt(i));
    }

    for (let i = 0; i < bytes.length; i += 16) {
      const chunk = bytes.slice(i, i + 16);
      const offset = i.toString(16).toUpperCase().padStart(4, '0');
      
      const hexParts = [];
      for (let j = 0; j < 16; j++) {
        if (j < chunk.length) {
          hexParts.push(chunk[j].toString(16).toUpperCase().padStart(2, '0'));
        } else {
          hexParts.push('  ');
        }
      }

      let ascii = '';
      for (let j = 0; j < chunk.length; j++) {
        const b = chunk[j];
        if (b >= 32 && b <= 126) {
          ascii += String.fromCharCode(b);
        } else {
          ascii += '.';
        }
      }

      // Format as 8 bytes | space | 8 bytes
      const hexGroup1 = hexParts.slice(0, 8).join(' ');
      const hexGroup2 = hexParts.slice(8, 16).join(' ');

      lines.push({
        offset,
        hex1: hexGroup1,
        hex2: hexGroup2,
        ascii
      });
    }
    return lines;
  };

  const dumpLines = generateHexDump(rawPayload);

  // Signature matching
  const detectSignatures = (payload) => {
    const signatures = [];
    const lower = payload.toLowerCase();
    
    if (lower.includes('select ') || lower.includes('union ') || lower.includes('--') || lower.includes('customer_db')) {
      signatures.push({ name: 'SQL Injection Pattern', color: 'text-red-400 border-red-500/30 bg-red-950/20' });
    }
    if (lower.includes('ssh-2.0') || lower.includes('failed password') || lower.includes('invalid user')) {
      signatures.push({ name: 'SSH Brute Force Signature', color: 'text-amber-400 border-amber-500/30 bg-amber-950/20' });
    }
    if (lower.includes('ping_of_death') || lower.includes('overflow') || lower.includes('flood')) {
      signatures.push({ name: 'ICMP Flood Signature', color: 'text-cyan-400 border-cyan-500/30 bg-cyan-950/20' });
    }
    if (lower.includes('credit_card') || lower.includes('zip archive') || lower.includes('pk\u0003\u0004')) {
      signatures.push({ name: 'Data Exfiltration Warning', color: 'text-purple-400 border-purple-500/30 bg-purple-950/20' });
    }
    return signatures;
  };

  const signatures = detectSignatures(rawPayload);

  return createPortal(
    <div className="modal-backdrop">
      {/* Modal Box */}
      <div className="hud-panel modal-content-panel">
        {/* Header */}
        <div className="modal-title-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" style={{
              width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--accent-green)', boxShadow: '0 0 8px var(--accent-green)'
            }} />
            <h3 style={{
              fontFamily: 'monospace', fontSize: '16px', fontWeight: 'bold', letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text-main)', margin: 0
            }}>
              Packet Payload Inspector
            </h3>
          </div>
          <button 
            onClick={onClose}
            className="modal-close-btn"
          >
            [CLOSE ESC]
          </button>
        </div>

        {/* Metadata summary grid */}
        <div className="hex-info-grid">
          <div className="hex-info-item">
            <span className="hex-info-label">PACKET ID:</span>
            <span className="hex-info-val" style={{ color: 'var(--accent-green)' }}>#{packet.id}</span>
          </div>
          <div className="hex-info-item">
            <span className="hex-info-label">PROTOCOL:</span>
            <span className="hex-info-val" style={{ color: 'var(--accent-blue)', fontWeight: 'bold' }}>{packet.protocol}</span>
          </div>
          <div className="hex-info-item">
            <span className="hex-info-label">LENGTH:</span>
            <span className="hex-info-val">{packet.length} bytes</span>
          </div>
          <div className="hex-info-item">
            <span className="hex-info-label">ANOMALY:</span>
            <span className="hex-info-val" style={{ color: packet.anomaly ? 'var(--accent-red)' : 'var(--accent-green)', fontWeight: 'bold' }}>
              {packet.anomaly ? packet.attackType || 'ANOMALY' : 'NORMAL'}
            </span>
          </div>
          <div className="hex-info-item" style={{ gridColumn: 'span 2' }}>
            <span className="hex-info-label">SOURCE:</span>
            <span className="hex-info-val">{packet.sourceIp}:{packet.sourcePort}</span>
          </div>
          <div className="hex-info-item" style={{ gridColumn: 'span 2' }}>
            <span className="hex-info-label">TARGET:</span>
            <span className="hex-info-val">{packet.destinationIp}:{packet.destinationPort}</span>
          </div>
        </div>

        {/* Payload Inspection Body */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '20px 0 0 0' }}>
          {/* Signatures */}
          {signatures.length > 0 && (
            <div className="hex-detections-row">
              <span style={{ color: 'rgba(255,255,255,0.4)', fontWeight: 'bold' }}>DETECTIONS:</span>
              {signatures.map((sig, idx) => (
                <span 
                  key={idx}
                  className="hex-detection-badge"
                  style={{
                    color: sig.color.includes('red') ? 'var(--accent-red)' : (sig.color.includes('amber') ? '#ffb703' : (sig.color.includes('cyan') ? 'var(--accent-blue)' : 'var(--accent-purple)')),
                    borderColor: sig.color.includes('red') ? 'rgba(255, 51, 102, 0.3)' : (sig.color.includes('amber') ? 'rgba(255, 183, 3, 0.3)' : (sig.color.includes('cyan') ? 'rgba(0, 229, 255, 0.3)' : 'rgba(157, 78, 221, 0.3)')),
                    backgroundColor: sig.color.includes('red') ? 'rgba(255, 51, 102, 0.05)' : (sig.color.includes('amber') ? 'rgba(255, 183, 3, 0.05)' : (sig.color.includes('cyan') ? 'rgba(0, 229, 255, 0.05)' : 'rgba(157, 78, 221, 0.05)'))
                  }}
                >
                  {sig.name}
                </span>
              ))}
            </div>
          )}

          {/* Hex scrollable region */}
          <div className="hex-dump-panel">
            {/* Header Offset Row */}
            <div className="hex-dump-header">
              <div className="hex-dump-offset">OFFSET</div>
              <div className="hex-dump-bytes" style={{ color: 'rgba(255,255,255,0.3)', userSelect: 'none', fontStyle: 'normal' }}>
                <span>00 01 02 03 04 05 06 07</span>
                <span style={{ opacity: 0.15 }}>|</span>
                <span>08 09 0A 0B 0C 0D 0E 0F</span>
              </div>
              <div className="hex-dump-ascii" style={{ color: 'rgba(255,255,255,0.3)', userSelect: 'none' }}>ASCII REPRESENTATION</div>
            </div>

            {/* Dump Rows */}
            {dumpLines.length > 0 ? (
              dumpLines.map((line, idx) => (
                <div key={idx} className="hex-dump-row">
                  {/* Offset */}
                  <div className="hex-dump-offset">
                    {line.offset}
                  </div>
                  {/* Hex columns */}
                  <div className="hex-dump-bytes">
                    <span>{line.hex1}</span>
                    <span style={{ color: 'rgba(255,255,255,0.1)', userSelect: 'none' }}>|</span>
                    <span>{line.hex2}</span>
                  </div>
                  {/* ASCII column */}
                  <div className="hex-dump-ascii">
                    {line.ascii}
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '32px 0', userSelect: 'none', fontStyle: 'italic' }}>
                &lt; NO PAYLOAD DATA PRESENT FOR THIS PACKET &gt;
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer-bar">
          <div>SOC HUD V2.2 — DYNAMIC HEX/ASCII INSPECTOR</div>
          <div>HOVER FOR DATA ROWS • CLICK & DRAG TO COPY</div>
        </div>
      </div>
    </div>,
    document.body
  );
}
