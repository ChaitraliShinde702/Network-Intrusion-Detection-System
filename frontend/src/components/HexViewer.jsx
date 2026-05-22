import React from 'react';

export default function HexViewer({ packet, onClose }) {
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      {/* Modal Box */}
      <div className="relative w-full max-w-4xl border border-emerald-500/30 bg-slate-900/95 rounded-xl shadow-2xl shadow-emerald-500/10 overflow-hidden backdrop-blur-md">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/40">
          <div className="flex items-center space-x-3">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <h3 className="font-mono text-lg font-semibold tracking-wider text-slate-100 uppercase">
              Packet Payload Inspector
            </h3>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 font-mono text-sm border border-slate-700 hover:border-slate-500 px-3 py-1 rounded transition duration-200"
          >
            [CLOSE ESC]
          </button>
        </div>

        {/* Metadata summary grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-6 border-b border-slate-800 bg-slate-950/20 font-mono text-xs text-slate-400">
          <div>
            <span className="text-slate-500 font-bold">PACKET ID:</span> <span className="text-emerald-400 font-semibold">#{packet.id}</span>
          </div>
          <div>
            <span className="text-slate-500 font-bold">PROTOCOL:</span> <span className="text-slate-300 font-bold">{packet.protocol}</span>
          </div>
          <div>
            <span className="text-slate-500 font-bold">LENGTH:</span> <span className="text-slate-300">{packet.length} bytes</span>
          </div>
          <div>
            <span className="text-slate-500 font-bold">ANOMALY STATE:</span>{' '}
            <span className={packet.anomaly ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
              {packet.anomaly ? packet.attackType || 'ANOMALY' : 'NORMAL'}
            </span>
          </div>
          <div className="col-span-2">
            <span className="text-slate-500 font-bold">SOURCE IP:</span> <span className="text-slate-200 font-semibold">{packet.sourceIp}:{packet.sourcePort}</span>
          </div>
          <div className="col-span-2">
            <span className="text-slate-500 font-bold">TARGET IP:</span> <span className="text-slate-200 font-semibold">{packet.destinationIp}:{packet.destinationPort}</span>
          </div>
        </div>

        {/* Payload Inspection Body */}
        <div className="p-6 space-y-4">
          {/* Signatures */}
          {signatures.length > 0 && (
            <div className="flex flex-wrap gap-2 items-center">
              <span className="text-xs font-mono text-slate-500 font-bold">DETECTIONS:</span>
              {signatures.map((sig, idx) => (
                <span 
                  key={idx}
                  className={`text-[10px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 border rounded-full ${sig.color}`}
                >
                  {sig.name}
                </span>
              ))}
            </div>
          )}

          {/* Hex scrollable region */}
          <div className="border border-slate-800 rounded-lg bg-slate-950/70 p-4 font-mono text-[11px] leading-relaxed overflow-x-auto select-all max-h-[380px] scrollbar-thin">
            {/* Header Offset Row */}
            <div className="flex text-slate-500 border-b border-slate-800 pb-2 mb-2 select-none font-bold">
              <div className="w-12 flex-shrink-0">OFFSET</div>
              <div className="w-[380px] flex-shrink-0 text-center tracking-widest">
                00 01 02 03 04 05 06 07  08 09 0A 0B 0C 0D 0E 0F
              </div>
              <div className="flex-grow pl-6">ASCII REPRESENTATION</div>
            </div>

            {/* Dump Rows */}
            {dumpLines.length > 0 ? (
              dumpLines.map((line, idx) => (
                <div key={idx} className="flex group hover:bg-slate-900/60 py-0.5 px-1 rounded transition duration-150">
                  {/* Offset */}
                  <div className="w-12 text-slate-500 group-hover:text-slate-400 select-none">
                    {line.offset}
                  </div>
                  {/* Hex columns */}
                  <div className="w-[380px] flex-shrink-0 text-emerald-400 font-medium tracking-wider flex justify-between font-mono">
                    <span className="hover:text-emerald-200">{line.hex1}</span>
                    <span className="text-slate-700 select-none">|</span>
                    <span className="hover:text-emerald-200">{line.hex2}</span>
                  </div>
                  {/* ASCII column */}
                  <div className="flex-grow pl-6 text-slate-300 font-semibold group-hover:text-emerald-100 break-all font-mono">
                    {line.ascii}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center text-slate-600 py-8 select-none">
                &lt; NO PAYLOAD DATA PRESENT FOR THIS PACKET &gt;
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-800 bg-slate-950/30 text-[10px] font-mono text-slate-500">
          <div>SOC HUD V2.2 — DYNAMIC HEX/ASCII INSPECTOR</div>
          <div>HOVER FOR DATA ROWS • CLICK & DRAG TO COPY</div>
        </div>
      </div>
    </div>
  );
}
