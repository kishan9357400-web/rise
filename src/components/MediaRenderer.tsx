import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Headphones, RefreshCw, Volume2 } from 'lucide-react';
import { detectMediaTypeFromUrl } from '../services/storageService';
import { EditorialVisualVariant, MediaType, ReelAspectMode } from '../types/rise';
import { RiseLogo } from './RiseLogo';

interface MediaRendererProps {
  mediaUrl?: string;
  mediaType?: MediaType;
  visualVariant?: EditorialVisualVariant;
  alt: string;
  className?: string;
  isPlaying?: boolean;
  isMuted?: boolean;
  videoControls?: boolean;
  loop?: boolean;
  cssFilter?: string;
  aspectMode?: ReelAspectMode;
  playbackSpeed?: number;
  onMediaLoadedMetadata?: (duration: number) => void;
  onMediaTimeUpdate?: (currentTime: number, duration: number) => void;
  onMediaEnded?: () => void;
  onAutoplayMutedFallback?: () => void;
}

const EditorialGraphic: React.FC<{ variant?: EditorialVisualVariant; alt: string }> = ({
  variant = 'kinetic-typography',
  alt,
}) => {
  if (variant === 'monolith-arch') {
    return (
      <div className="w-full h-full bg-zinc-950 text-white relative overflow-hidden flex flex-col justify-between p-6 select-none">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 75% 25%, rgba(220,38,38,0.65), transparent 55%), linear-gradient(135deg, #18181b 25%, #09090b 100%)',
          }}
        />
        <svg viewBox="0 0 400 300" className="absolute inset-0 w-full h-full opacity-80" aria-hidden="true">
          <rect x="40" y="30" width="120" height="240" fill="#18181B" stroke="#27272A" strokeWidth="1.5" />
          <path d="M180 270 V120 C180 70 280 70 280 120 V270 Z" fill="#09090B" stroke="#DC2626" strokeWidth="2" />
          <line x1="20" y1="220" x2="380" y2="90" stroke="#EF4444" strokeWidth="1.5" strokeOpacity="0.65" />
          <circle cx="290" cy="70" r="28" fill="#DC2626" fillOpacity="0.85" />
        </svg>
        <div className="relative z-10 flex items-center justify-between text-[11px] font-mono tracking-wider text-zinc-400">
          <span>SOUTH GALLERY</span>
          <span>STUDY 08</span>
        </div>
        <div className="relative z-10">
          <p className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white max-w-xs">
            Monolith &amp; Shadow Geometry
          </p>
        </div>
      </div>
    );
  }

  if (variant === 'crimson-wave') {
    return (
      <div className="w-full h-full bg-zinc-950 text-white relative overflow-hidden flex flex-col justify-between p-6 select-none">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(220,38,38,0.38)_0%,_rgba(9,9,11,1)_72%)]" />
        <svg viewBox="0 0 360 640" className="absolute inset-0 w-full h-full" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
            <path
              key={idx}
              d={`M -20 ${180 + idx * 42} Q 90 ${120 + idx * 35}, 180 ${210 + idx * 38} T 380 ${190 + idx * 42}`}
              fill="none"
              stroke={idx % 2 === 0 ? '#EF4444' : '#52525B'}
              strokeWidth={idx === 2 ? '3' : '1.5'}
              strokeOpacity={0.85 - idx * 0.08}
            />
          ))}
        </svg>
        <div className="relative z-10 flex items-center justify-between text-xs font-mono text-zinc-400">
          <span>ANALOG TAPE 09</span>
          <span>48 KHZ</span>
        </div>
        <div className="relative z-10 mb-20">
          <p className="font-display text-2xl font-bold tracking-tight">Crimson Harmonic Study</p>
          <p className="text-sm text-zinc-400 mt-1">Sound-reactive exhibition visual</p>
        </div>
      </div>
    );
  }

  if (variant === 'nocturne-grid') {
    return (
      <div className="w-full h-full bg-zinc-950 text-white relative overflow-hidden flex flex-col justify-between p-6 select-none">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-48 h-48 rounded-full border-2 border-red-600/80 flex items-center justify-center">
            <div className="w-32 h-32 rotate-45 border border-white/40 flex items-center justify-center">
              <div className="w-14 h-14 bg-red-600/90" />
            </div>
          </div>
        </div>
        <div className="relative z-10 text-xs font-mono text-zinc-400">PARAMETRIC LOOP · 04</div>
        <div className="relative z-10 mb-20">
          <p className="font-display text-2xl font-bold tracking-tight">Spatial Architecture</p>
          <p className="text-sm text-zinc-400 mt-1">Modular hardware motion frame</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-zinc-950 text-white relative overflow-hidden flex flex-col justify-between p-7 select-none">
      <div
        className="absolute -right-12 -top-12 w-64 h-64 rounded-full blur-3xl opacity-45"
        style={{ background: '#DC2626' }}
      />
      <div className="relative z-10 flex items-center justify-between">
        <RiseLogo size={36} />
        <span className="font-mono text-xs text-zinc-400">ISSUE 04 · 2026</span>
      </div>
      <div className="relative z-10 space-y-2 my-auto">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-500">Rise Editorial</p>
        <h3 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.08] text-white">
          Contrast is hierarchy, not ornament.
        </h3>
      </div>
      <div className="relative z-10 flex items-center justify-between pt-4 border-t border-zinc-800 text-xs text-zinc-400">
        <span>Obsidian / Crimson Spec</span>
        <span>Rise Studio</span>
      </div>
      <span className="sr-only">{alt}</span>
    </div>
  );
};

export const MediaRenderer: React.FC<MediaRendererProps> = ({
  mediaUrl,
  mediaType,
  visualVariant,
  alt,
  className = '',
  isPlaying = true,
  isMuted,
  videoControls = false,
  loop = true,
  cssFilter,
  aspectMode = 'cover',
  playbackSpeed = 1,
  onMediaLoadedMetadata,
  onMediaTimeUpdate,
  onMediaEnded,
  onAutoplayMutedFallback,
}) => {
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onAutoplayMutedFallbackRef = useRef(onAutoplayMutedFallback);
  onAutoplayMutedFallbackRef.current = onAutoplayMutedFallback;

  useEffect(() => {
    setFailed(false);
    setRetryKey(0);
  }, [mediaUrl, mediaType]);

  const resolvedType: MediaType =
    mediaType || (mediaUrl ? detectMediaTypeFromUrl(mediaUrl) : 'image');

  const effectiveMuted = isMuted !== undefined ? isMuted : !videoControls;
  const mediaFitClass =
    aspectMode === 'contain'
      ? 'w-full h-full object-contain bg-black'
      : aspectMode === 'square'
        ? 'w-full h-full flex items-center justify-center bg-black'
        : 'w-full h-full object-cover';

  useEffect(() => {
    const video = videoRef.current;
    if (!video || resolvedType !== 'video') return;
    video.muted = effectiveMuted;
    video.playbackRate = playbackSpeed > 0 ? playbackSpeed : 1;
    if (isPlaying) {
      video.play().catch(() => {
        if (!video.muted) {
          video.muted = true;
          onAutoplayMutedFallbackRef.current?.();
          video.play().catch(() => {});
        }
      });
    } else {
      video.pause();
    }
  }, [isPlaying, effectiveMuted, playbackSpeed, resolvedType, mediaUrl, retryKey]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || resolvedType !== 'audio') return;
    audio.muted = effectiveMuted;
    if (isPlaying) {
      audio.play().catch(() => {
        // Ignore browser autoplay rejection until user interacts
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, effectiveMuted, resolvedType, mediaUrl, retryKey]);

  if (mediaUrl && failed) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full h-full bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center gap-3 ${className}`}
      >
        <div className="w-12 h-12 rounded-2xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-500">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-xs">
          <p className="text-sm font-semibold text-white">
            {resolvedType === 'video'
              ? 'Video playback failed'
              : resolvedType === 'audio'
                ? 'Audio playback failed'
                : 'Media failed to load'}
          </p>
          <p className="text-xs text-zinc-400">
            The media URL could not be loaded or played by this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setRetryKey((k) => k + 1);
          }}
          className="min-h-[36px] px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Playback</span>
        </button>
      </div>
    );
  }

  if (mediaUrl && !failed) {
    if (resolvedType === 'audio') {
      return (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-full h-full bg-zinc-950 text-white relative overflow-hidden flex flex-col justify-between p-5 sm:p-6 pointer-events-auto ${className}`}
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(220,38,38,0.38),_transparent_58%)] pointer-events-none" />
          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-red-400">
              <Headphones className="w-4 h-4" />
              <span>Audio Track</span>
            </span>
            <Volume2 className="w-4 h-4 text-zinc-400" />
          </div>

          <div className="relative z-20 my-auto flex flex-col items-center text-center gap-3 py-3 w-full">
            <div className="w-14 h-14 rounded-2xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-500">
              <Volume2 className="w-7 h-7" />
            </div>
            <p className="font-display text-base sm:text-lg font-bold tracking-tight line-clamp-2 max-w-sm">
              {alt || 'Rise Audio'}
            </p>
            <div className="w-full max-w-md pt-1">
              <audio
                key={retryKey}
                ref={audioRef}
                controls
                loop={loop}
                preload="metadata"
                src={mediaUrl}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) onMediaLoadedMetadata?.(d);
                }}
                onTimeUpdate={(e) => {
                  const a = e.currentTarget;
                  if (Number.isFinite(a.duration) && a.duration > 0) {
                    onMediaTimeUpdate?.(a.currentTime, a.duration);
                  }
                }}
                onEnded={() => onMediaEnded?.()}
                onError={() => setFailed(true)}
                className="w-full h-10 rounded-lg"
              >
                Your browser does not support the audio player.
              </audio>
            </div>
          </div>

          <div className="relative z-10 text-[11px] font-mono text-zinc-500 flex items-center justify-between">
            <span>RISE AUDIO</span>
            <span>CLOUDINARY CDN</span>
          </div>
        </div>
      );
    }

    if (resolvedType === 'video') {
      const videoEl = (
        <video
          key={retryKey}
          ref={videoRef}
          src={mediaUrl}
          style={cssFilter && cssFilter !== 'none' ? { filter: cssFilter } : undefined}
          className={
            aspectMode === 'square'
              ? `w-full aspect-square object-cover ${className}`
              : `${mediaFitClass} ${className}`
          }
          autoPlay={isPlaying}
          controls={videoControls}
          loop={loop}
          muted={effectiveMuted}
          playsInline
          preload="auto"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) onMediaLoadedMetadata?.(d);
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (Number.isFinite(v.duration) && v.duration > 0) {
              onMediaTimeUpdate?.(v.currentTime, v.duration);
            }
          }}
          onEnded={() => onMediaEnded?.()}
          onCanPlay={() => {
            const video = videoRef.current;
            if (video && isPlaying) {
              video.muted = effectiveMuted;
              video.playbackRate = playbackSpeed > 0 ? playbackSpeed : 1;
              video.play().catch(() => {
                if (!video.muted) {
                  video.muted = true;
                  onAutoplayMutedFallbackRef.current?.();
                  video.play().catch(() => {});
                }
              });
            }
          }}
          onClick={videoControls ? (e) => e.stopPropagation() : undefined}
          onError={() => setFailed(true)}
        />
      );
      if (aspectMode === 'square') {
        return <div className="w-full h-full bg-black flex items-center justify-center">{videoEl}</div>;
      }
      return videoEl;
    }

    const imgEl = (
      <img
        key={retryKey}
        src={mediaUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={cssFilter && cssFilter !== 'none' ? { filter: cssFilter } : undefined}
        className={
          aspectMode === 'square'
            ? `w-full aspect-square object-cover ${className}`
            : `${mediaFitClass} ${className}`
        }
      />
    );
    if (aspectMode === 'square') {
      return <div className="w-full h-full bg-black flex items-center justify-center">{imgEl}</div>;
    }
    return imgEl;
  }

  return (
    <div className={`w-full h-full ${className}`}>
      <EditorialGraphic variant={visualVariant} alt={alt} />
    </div>
  );
};
