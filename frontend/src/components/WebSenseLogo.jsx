import React from 'react';

export default function WebSenseLogo({ size = 38, showText = true, dark = false }) {
  return (
    <div className="inline-flex items-center gap-3 select-none group">
      <svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="WebSense Logo"
        className="shrink-0 drop-shadow-sm"
      >
        {/* Crisp Rounded Hexagon Shield */}
        <path
          d="M22 2.5L38.8 12.2V31.8L22 41.5L5.2 31.8V12.2L22 2.5Z"
          fill={dark ? '#FFFFFF' : '#181D16'}
          stroke="#D4AF37"
          strokeWidth="2"
        />
        {/* Inner Precision Frame */}
        <path
          d="M22 7.5L34.5 14.7V29.3L22 36.5L9.5 29.3V14.7L22 7.5Z"
          stroke={dark ? '#181D16' : '#D4AF37'}
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        {/* Unique "W" UX Pulse Mark */}
        <path
          d="M12.5 17.5L16.8 27.5L22 18.5L27.2 27.5L31.5 17.5"
          stroke={dark ? '#181D16' : '#FFFFFF'}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Sensing Node */}
        <circle cx="22" cy="12.5" r="2.3" fill="#D4AF37" />
      </svg>
      {showText && (
        <div className="leading-none">
          <span className={`font-serif italic text-2xl font-semibold tracking-wide ${dark ? 'text-white' : 'text-[#181D16]'}`}>
            Web<span className={dark ? 'text-[#D4AF37]' : 'text-[#8B6B35]'}>Sense</span>
          </span>
          <span className={`block text-[9px] font-medium uppercase tracking-[0.26em] mt-0.5 ${dark ? 'text-stone-300' : 'text-stone-500'}`}>
            UX Intelligence
          </span>
        </div>
      )}
    </div>
  );
}
