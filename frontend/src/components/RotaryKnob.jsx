import React, { useRef, useEffect } from 'react';

const RotaryKnob = ({
  value = 0,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  onRelease,
  label = '',
  valueFormatter = (val) => val.toFixed(0)
}) => {
  const knobRef = useRef(null);
  const dragStartRef = useRef(null);

  // Compute percentage value from min to max
  const percentage = Math.min(Math.max((value - min) / (max - min), 0), 1);
  // Map to rotation angles from -135deg (min) to +135deg (max)
  const rotationAngle = -135 + percentage * 270;

  // SVG parameters for progress arc
  const radius = 28;
  const strokeWidth = 3;
  const circumference = 2 * Math.PI * radius; // ~175.93
  const arcLength = circumference * 0.75; // 270 deg of arc = ~131.95
  const strokeDashoffset = arcLength * (1 - percentage);

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (dragStartRef.current === null) return;
      const { startY, startValue } = dragStartRef.current;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      
      // Calculate delta (upwards increases value)
      const deltaY = startY - clientY;
      // Sensitivity: drag 150px to go from min to max
      const dragRange = 150;
      const deltaValue = (deltaY / dragRange) * (max - min);
      
      let newValue = startValue + deltaValue;
      // Round to nearest step
      newValue = Math.round(newValue / step) * step;
      // Clamp values
      newValue = Math.max(min, Math.min(max, newValue));
      
      // Prevent floating point errors in JavaScript (e.g. 0.1 + 0.2)
      const decimals = (String(step).split('.')[1] || '').length;
      if (decimals > 0) {
        newValue = parseFloat(newValue.toFixed(decimals));
      }

      if (newValue !== value && onChange) {
        onChange(newValue);
      }
    };

    const handleMouseUp = () => {
      if (dragStartRef.current !== null) {
        dragStartRef.current = null;
        if (onRelease) {
          onRelease();
        }
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleMouseMove, { passive: false });
    window.addEventListener('touchend', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [value, min, max, step, onChange, onRelease]);

  const handleMouseDown = (e) => {
    e.preventDefault();
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    dragStartRef.current = {
      startY: clientY,
      startValue: value
    };
  };

  return (
    <div className="rotary-knob-container">
      <span className="rotary-knob-label">{label}</span>
      <div 
        ref={knobRef}
        className="rotary-knob-wrapper"
        onMouseDown={handleMouseDown}
        onTouchStart={handleMouseDown}
      >
        {/* Glow/Progress Arc SVG */}
        <svg width="64" height="64" className="rotary-knob-svg">
          {/* Background Arc */}
          <path 
            d="M 12.2 51.8 A 28 28 0 1 1 51.8 51.8" 
            fill="none" 
            stroke="rgba(255, 255, 255, 0.05)" 
            strokeWidth={strokeWidth} 
            strokeLinecap="round"
          />
          {/* Progress Arc */}
          <path 
            d="M 12.2 51.8 A 28 28 0 1 1 51.8 51.8" 
            fill="none" 
            stroke="var(--accent-blue)" 
            strokeWidth={strokeWidth} 
            strokeLinecap="round"
            strokeDasharray={arcLength}
            strokeDashoffset={strokeDashoffset}
            style={{
              filter: 'drop-shadow(0 0 4px var(--accent-blue))',
              transition: 'stroke-dashoffset 0.05s ease'
            }}
          />
        </svg>
        
        {/* Rotating Dial */}
        <div 
          className="rotary-knob-dial"
          style={{ transform: `rotate(${rotationAngle}deg)` }}
        >
          <div className="rotary-knob-tick" />
        </div>
      </div>
      <div className="rotary-knob-readout">
        {valueFormatter(value)}
      </div>
    </div>
  );
};

export default RotaryKnob;
