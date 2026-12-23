import React, { useState } from 'react';

interface RiseLogoProps {
  size?: number;
  className?: string;
  showGlow?: boolean;
}

export const RiseLogo: React.FC<RiseLogoProps> = ({
  size = 36,
  className = '',
  showGlow = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const iconUrl = '/app-icon.jpg';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      {showGlow && (
        <div
          className="absolute inset-0 rounded-[24%] bg-gradient-to-tr from-pink-600/40 via-red-600/40 to-rose-500/30 blur-xl -z-10 animate-pulse pointer-events-none"
          aria-hidden="true"
        />
      )}

      {!imgError ? (
        <img
          src={iconUrl}
          alt="Rise 'k' App Icon"
          className="w-full h-full object-cover rounded-[22%] select-none shadow-md ring-1 ring-white/10"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
        />
      ) : (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full select-none rounded-[22%]"
          aria-label="Rise 'k' Logo"
        >
          <defs>
            {/* Instagram-inspired Black to Crimson to Hot Pink & Magenta Gradient */}
            <linearGradient id="riseFallbackBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#090003" />
              <stop offset="25%" stopColor="#1E000B" />
              <stop offset="55%" stopColor="#BE123C" />
              <stop offset="85%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#FF2E93" />
            </linearGradient>

            {/* 3D Glassmorphic Outer Camera Frame Gradient */}
            <linearGradient id="riseOuterFrameGlow" x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFA4D4" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#FF2E93" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#BE123C" stopOpacity="0.85" />
            </linearGradient>

            {/* Soft outer glow */}
            <filter id="riseGlowFilter" x="4" y="4" width="56" height="56" filterUnits="userSpaceOnUse">
              <feGaussianBlur stdDeviation="1.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Deep Black to Crimson Red to Magenta Base */}
          <rect width="64" height="64" rx="15" fill="url(#riseFallbackBg)" />

          {/* 3D Glassmorphic Rounded Outer Camera Frame with No Inner Circle */}
          <rect
            x="11"
            y="11"
            width="42"
            height="42"
            rx="12"
            stroke="url(#riseOuterFrameGlow)"
            strokeWidth="3.2"
            filter="url(#riseGlowFilter)"
          />

          {/* Calligraphic script lowercase letter 'k' with swirling loops and swashes */}
          <path
            d="M26 18C28 22 28.5 28 26.5 36C25.5 40 24 43 22 45C21.2 45.8 22.5 46.5 23.5 45.8C26 44 29 39.5 31.5 34.5C32.8 32 34 29.5 35.5 27.5C38 24.2 41.5 23.5 42 26C42.4 28 39.5 31.5 35.8 35.2C38.5 39 42 43 45 44C47 44.7 48 43.5 47.5 41.5C47 39.5 44.5 39 42.5 40.5C40 42.4 42.5 46 45 46C48.5 46 50 42 49 38C47.5 32 40 21 34 24C30.5 25.8 28.5 29.5 27.2 33.5C28 26.5 27.5 21 26 18Z"
            fill="#FFF5F8"
            filter="url(#riseGlowFilter)"
          />
        </svg>
      )}
    </div>
  );
};
