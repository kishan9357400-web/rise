import React from 'react';

interface RiseLogoProps {
  size?: number;
  className?: string;
}

export const RiseLogo: React.FC<RiseLogoProps> = ({ size = 36, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      aria-label="Rise K Logo"
    >
      <defs>
        <linearGradient id="riseCrimsonGrad" x1="8" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="55%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#7F1D1D" />
        </linearGradient>
        <linearGradient id="riseMatteBlack" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#18181B" />
          <stop offset="100%" stopColor="#09090B" />
        </linearGradient>
      </defs>

      {/* Outer matte black rounded squircle */}
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#riseMatteBlack)" />

      {/* Crimson architectural frame & diagonal accent */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="14"
        stroke="url(#riseCrimsonGrad)"
        strokeWidth="2.5"
      />
      <path
        d="M42 6H50C54.4183 6 58 9.58172 58 14V24L42 6Z"
        fill="url(#riseCrimsonGrad)"
        fillOpacity="0.9"
      />
      <path
        d="M6 42L22 58H14C9.58172 58 6 54.4183 6 50V42Z"
        fill="url(#riseCrimsonGrad)"
        fillOpacity="0.35"
      />

      {/* Prominent centered K */}
      <path
        d="M20 17H27.2V30.4L39.2 17H47.6L34.4 31.2L48.2 47H39.4L29.1 34.8L27.2 36.8V47H20V17Z"
        fill="#FFFFFF"
      />
      {/* Crimson spark notch on K stem */}
      <rect x="20" y="17" width="7.2" height="5.5" fill="#EF4444" />
    </svg>
  );
};
