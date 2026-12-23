import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Eye,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { detectMediaTypeFromUrl } from '../services/storageService';
import { ReelItem, UserProfile } from '../types/rise';
import { formatCompactNumber, formatViewsLabel } from '../utils/formatters';
import { Avatar } from './Avatar';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MediaRenderer } from './MediaRenderer';
import { ReelDownloadButton } from './ReelDownloadButton';
import { VerifiedBadge } from './VerifiedBadge';

interface ReelViewerModalProps {
  isOpen: boolean;
  reels: ReelItem[];
  initialReelId: string | null;
  initialIndex?: number;
  currentUser: UserProfile;
  users: UserProfile[];
  onClose: () => void;
  onToggleLike: (reel: ReelItem) => void;
  onDoubleTapLike?: (reel: ReelItem) => void;
  onToggleSave: (reel: ReelItem) => void;
  onOpenComments: (reel: ReelItem) => void;
  onShareReel: (reel: ReelItem) => void;
  onToggleFollow: (user: UserProfile) => void;
  onDeleteReel: (reel: ReelItem) => Promise<void>;
  onOpenUserProfile?: (userId: string) => void;
  onRecordReelView?: (reelId: string) => void;
}

export const ReelViewerModal: React.FC<ReelViewerModalProps> = ({
  isOpen,
  reels,
  initialReelId,
  initialIndex = 0,
  currentUser,
  users,
  onClose,
  onToggleLike,
  onDoubleTapLike,
  onToggleSave,
  onOpenComments,
  onShareReel,
  onToggleFollow,
  onDeleteReel,
  onOpenUserProfile,
  onRecordReelView,
}) => {
  const resolveStartReelId = (): string | null => {
    if (reels.length === 0) return null;
    if (initialReelId && reels.some((r) => r.id === initialReelId)) {
      return initialReelId;
    }
    const clampedIdx = Math.max(0, Math.min(initialIndex, reels.length - 1));
    return reels[clampedIdx]?.id || reels[0]?.id || null;
  };

  const [activeReelId, setActiveReelId] = useState<string | null>(resolveStartReelId);
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [isVoiceMuted, setIsVoiceMuted] = useState(false);
  const [openMenuReelId, setOpenMenuReelId] = useState<string | null>(null);
  const [pendingDeleteReel, setPendingDeleteReel] = useState<ReelItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [heartBurstId, setHeartBurstId] = useState<string | null>(null);

  const lastTapRef = useRef<Record<string, number>>({});
  const tapTimeoutRef = useRef<Record<string, number>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrolledInitialKeyRef = useRef<string>('');
  const recordedReelIdsRef = useRef<Set<string>>(new Set());
  const reelsRef = useRef(reels);
  reelsRef.current = reels;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const timers = tapTimeoutRef.current;
    return () => {
      for (const id of Object.keys(timers)) {
        window.clearTimeout(timers[id]);
      }
    };
  }, []);

  // Track unique view for the active reel in modal
  useEffect(() => {
    if (!isOpen || !activeReelId || !onRecordReelView) return;
    if (!recordedReelIdsRef.current.has(activeReelId)) {
      recordedReelIdsRef.current.add(activeReelId);
      onRecordReelView(activeReelId);
    }
  }, [isOpen, activeReelId, onRecordReelView]);

  // Reset mute to sound ON and jump cleanly only when modal opens or target changes
  useEffect(() => {
    if (!isOpen) {
      scrolledInitialKeyRef.current = '';
      return;
    }
    setIsVoiceMuted(false);
    setPausedMap({});
    setOpenMenuReelId(null);

    const currentReels = reelsRef.current;
    const startId =
      initialReelId && currentReels.some((r) => r.id === initialReelId)
        ? initialReelId
        : currentReels[Math.max(0, Math.min(initialIndex, Math.max(0, currentReels.length - 1)))]?.id || null;
    setActiveReelId(startId);
  }, [isOpen, initialReelId, initialIndex]);

  // Ensure initial scroll jumps straight to the clicked Reel before/on paint
  useLayoutEffect(() => {
    if (!isOpen || reels.length === 0) return;
    const targetId =
      initialReelId && reels.some((r) => r.id === initialReelId)
        ? initialReelId
        : reels[Math.max(0, Math.min(initialIndex, reels.length - 1))]?.id || null;
    if (!targetId) return;

    const openKey = `${targetId}`;
    if (scrolledInitialKeyRef.current === openKey) return;
    const slideEl = slideRefs.current[targetId];
    if (slideEl) {
      slideEl.scrollIntoView({ behavior: 'auto', block: 'start' });
      scrolledInitialKeyRef.current = openKey;
    }
  }, [isOpen, initialReelId, initialIndex, reels]);

  // Close cleanly if all reels in the list are deleted
  useEffect(() => {
    if (!isOpen) return;
    if (reels.length === 0) {
      onCloseRef.current();
      return;
    }
    if (activeReelId && !reels.some((r) => r.id === activeReelId)) {
      setActiveReelId(reels[0].id);
    }
  }, [isOpen, reels, activeReelId]);

  // Observe active slide on vertical scroll
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!isOpen || !root || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestId: string | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.reelId;
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio && id) {
            bestRatio = entry.intersectionRatio;
            bestId = id;
          }
        }
        if (bestId) {
          setActiveReelId(bestId);
        }
      },
      { root, threshold: [0.55, 0.75] }
    );

    for (const reel of reels) {
      const el = slideRefs.current[reel.id];
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [isOpen, reels]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pendingDeleteReel) {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, pendingDeleteReel]);

  if (!isOpen || reels.length === 0) return null;

  const currentIdx = Math.max(
    0,
    reels.findIndex((r) => r.id === activeReelId)
  );

  const scrollToReelAt = (targetIdx: number) => {
    const target = reels[targetIdx];
    if (!target) return;
    setActiveReelId(target.id);
    const el = slideRefs.current[target.id];
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const togglePlay = (id: string) => {
    setPausedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleMediaTap = (reel: ReelItem) => {
    const now = Date.now();
    const last = lastTapRef.current[reel.id] || 0;
    if (now - last < 280) {
      if (tapTimeoutRef.current[reel.id]) {
        window.clearTimeout(tapTimeoutRef.current[reel.id]);
        delete tapTimeoutRef.current[reel.id];
      }
      lastTapRef.current[reel.id] = 0;
      if (onDoubleTapLike) {
        onDoubleTapLike(reel);
      } else if (!reel.isLiked) {
        onToggleLike(reel);
      }
      setHeartBurstId(reel.id);
      window.setTimeout(() => setHeartBurstId(null), 650);
    } else {
      lastTapRef.current[reel.id] = now;
      if (tapTimeoutRef.current[reel.id]) {
        window.clearTimeout(tapTimeoutRef.current[reel.id]);
      }
      tapTimeoutRef.current[reel.id] = window.setTimeout(() => {
        togglePlay(reel.id);
        delete tapTimeoutRef.current[reel.id];
      }, 240);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteReel) return;
    setDeleteError('');
    setIsDeleting(true);
    try {
      await onDeleteReel(pendingDeleteReel);
      setPendingDeleteReel(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete reel.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reel player"
      className="fixed inset-0 z-[65] bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      {/* Top Modal Controls */}
      <div
        className="w-full max-w-[440px] flex items-center justify-between px-4 py-3 sm:px-1 sm:pb-3 shrink-0 z-20"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 text-white">
          <span className="font-display font-bold text-base tracking-tight">Reels</span>
          {reels.length > 1 && (
            <span className="text-xs font-mono text-zinc-400 tabular-nums">
              {currentIdx + 1} / {reels.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {reels.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentIdx <= 0}
                onClick={() => scrollToReelAt(currentIdx - 1)}
                aria-label="Previous reel"
                className="min-h-[36px] min-w-[36px] rounded-full bg-zinc-900/90 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={currentIdx >= reels.length - 1}
                onClick={() => scrollToReelAt(currentIdx + 1)}
                aria-label="Next reel"
                className="min-h-[36px] min-w-[36px] rounded-full bg-zinc-900/90 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close reel viewer"
            className="min-h-[38px] min-w-[38px] rounded-full bg-zinc-900/90 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Vertical Snap Reel Feed */}
      <div
        ref={scrollContainerRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] flex-1 max-h-[86vh] overflow-y-auto snap-y snap-mandatory space-y-4 no-scrollbar"
      >
        {reels.map((reel) => {
          const matchedUser = users.find((u) => u.id === reel.authorId);
          const author: UserProfile = matchedUser || {
            id: reel.authorId,
            username: reel.authorUsername || 'creator',
            displayName: reel.authorDisplayName || 'Creator',
            email: '',
            avatarUrl: reel.authorAvatarUrl,
            avatarColor: reel.authorAvatarColor || '#DC2626',
            bio: '',
            isVerified: reel.authorVerified,
            followersCount: 0,
            followingCount: 0,
            postsCount: 0,
            isFollowing: false,
          };
          const followTarget = matchedUser || author;
          const isPaused = Boolean(pausedMap[reel.id]);
          const isActiveSlide = (activeReelId || reels[0]?.id) === reel.id;
          const resolvedMediaType =
            reel.mediaType || (reel.mediaUrl ? detectMediaTypeFromUrl(reel.mediaUrl) : 'image');

          return (
            <div
              key={reel.id}
              ref={(el) => {
                slideRefs.current[reel.id] = el;
              }}
              data-reel-id={reel.id}
              className="snap-start h-full min-h-[540px] w-full relative sm:rounded-3xl overflow-hidden bg-zinc-950 border-y sm:border border-zinc-800 shadow-2xl flex flex-col justify-end"
            >
              {/* Background Media */}
              <div
                onClick={() => handleMediaTap(reel)}
                className="absolute inset-0 cursor-pointer select-none"
              >
                <MediaRenderer
                  mediaUrl={reel.mediaUrl}
                  mediaType={reel.mediaType}
                  visualVariant={reel.visualVariant}
                  alt={reel.caption}
                  isPlaying={!isPaused && isActiveSlide}
                  isMuted={isVoiceMuted || Boolean(reel.muteOriginalAudio)}
                  cssFilter={reel.cssFilter}
                  aspectMode={reel.aspectMode}
                  playbackSpeed={reel.playbackSpeed}
                />
                {reel.musicUrl && (
                  <ViewerMusicTrackPlayer
                    src={reel.musicUrl}
                    isPlaying={!isPaused && isActiveSlide}
                    isMuted={isVoiceMuted}
                    volume={reel.musicVolume ?? 80}
                    startSec={reel.musicStartSec ?? 0}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/35 pointer-events-none" />
                {heartBurstId === reel.id && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                    <Heart className="w-24 h-24 text-red-500 fill-red-500 drop-shadow-2xl animate-ping" />
                  </div>
                )}
              </div>

              {/* Center Play/Pause Overlay when Paused */}
              {isPaused && reel.mediaType !== 'audio' && (
                <button
                  type="button"
                  onClick={() => handleMediaTap(reel)}
                  aria-label="Resume reel"
                  className="absolute inset-0 z-10 flex items-center justify-center cursor-pointer"
                >
                  <span className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white">
                    <Play className="w-7 h-7 fill-white ml-1" />
                  </span>
                </button>
              )}

              {/* Top Right Sound & Play Controls */}
              <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
                {(resolvedMediaType === 'video' ||
                  resolvedMediaType === 'audio' ||
                  Boolean(reel.musicUrl)) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsVoiceMuted((prev) => !prev);
                    }}
                    aria-label={isVoiceMuted ? 'Unmute reel voice' : 'Mute reel voice'}
                    aria-pressed={!isVoiceMuted}
                    className="min-h-[38px] px-3 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-black/80 transition-colors cursor-pointer"
                  >
                    {isVoiceMuted ? (
                      <>
                        <VolumeX className="w-4 h-4 text-zinc-300" />
                        <span>Muted</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4 text-emerald-400" />
                        <span>Voice On</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlay(reel.id);
                  }}
                  aria-label={isPaused ? 'Play' : 'Pause'}
                  className="min-h-[38px] min-w-[38px] rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/70 transition-colors cursor-pointer"
                >
                  {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>

                {reel.authorId === currentUser.id && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuReelId((prev) => (prev === reel.id ? null : reel.id));
                      }}
                      aria-label="Reel options"
                      className="min-h-[38px] min-w-[38px] rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/70 transition-colors cursor-pointer"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    {openMenuReelId === reel.id && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 mt-1.5 w-36 rounded-xl bg-zinc-900 border border-zinc-700 shadow-xl py-1 z-30"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuReelId(null);
                            setDeleteError('');
                            setPendingDeleteReel(reel);
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-semibold text-red-400 hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete reel</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom Info & Action Rail */}
              <div className="relative z-20 p-4 pb-5 flex items-end justify-between gap-3">
                <div className="flex-1 min-w-0 space-y-2.5 text-white">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenUserProfile?.(author.id);
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                    >
                      <Avatar user={author} size="sm" />
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-semibold truncate group-hover:underline">
                          {author.username}
                        </span>
                        <VerifiedBadge user={author} size="sm" />
                      </div>
                    </button>
                    {author.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => onToggleFollow(followTarget)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                          followTarget.isFollowing
                            ? 'border-white/30 bg-white/15 text-white'
                            : 'border-red-500 bg-red-600 text-white hover:bg-red-700'
                        }`}
                      >
                        {followTarget.isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>

                  <p className="text-sm text-zinc-100 leading-snug line-clamp-2">{reel.caption}</p>

                  <div className="flex items-center gap-2 text-xs text-zinc-300">
                    <span className="flex items-center gap-1 font-semibold text-white/95">
                      <Eye className="w-3.5 h-3.5 text-zinc-300" />
                      {formatViewsLabel(reel.viewsCount || 0)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <Music2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    <span className="truncate">{reel.audioLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono shrink-0">{reel.durationSec}s</span>
                  </div>
                </div>

                <div className="flex flex-col items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleLike(reel)}
                    aria-label="Like reel"
                    className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center text-white cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center hover:bg-black/65 transition-colors">
                      <Heart
                        className={`w-6 h-6 ${
                          reel.isLiked ? 'text-red-500 fill-red-500' : 'text-white'
                        }`}
                      />
                    </span>
                    <span className="text-xs font-semibold tabular-nums">
                      {reel.likesCount.toLocaleString()}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenComments(reel)}
                    aria-label="Comment on reel"
                    className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center text-white cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center hover:bg-black/65 transition-colors">
                      <MessageCircle className="w-6 h-6" />
                    </span>
                    <span className="text-xs font-semibold tabular-nums">{reel.commentsCount}</span>
                  </button>

                  <div
                    title={`${(reel.viewsCount || 0).toLocaleString()} views`}
                    className="flex flex-col items-center gap-1 min-w-[44px] justify-center text-white select-none"
                  >
                    <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center">
                      <Eye className="w-5 h-5 text-zinc-200" />
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums text-zinc-200">
                      {formatCompactNumber(reel.viewsCount || 0)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onShareReel(reel)}
                    aria-label="Share reel"
                    className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center text-white cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center hover:bg-black/65 transition-colors">
                      <Share2 className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-medium">Share</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleSave(reel)}
                    aria-label={reel.isSaved ? 'Unsave reel' : 'Save reel'}
                    className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center text-white cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center hover:bg-black/65 transition-colors">
                      <Bookmark
                        className={`w-5 h-5 ${
                          reel.isSaved ? 'text-red-500 fill-red-500' : 'text-white'
                        }`}
                      />
                    </span>
                    <span className="text-[11px] font-medium">
                      {reel.isSaved ? 'Saved' : 'Save'}
                    </span>
                  </button>

                  <ReelDownloadButton reel={reel} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(pendingDeleteReel)}
        title="Delete this reel?"
        description="This reel will be removed from Reels, Explore, and your profile permanently."
        isDeleting={isDeleting}
        error={deleteError}
        onCancel={() => {
          setPendingDeleteReel(null);
          setDeleteError('');
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};

interface ViewerMusicTrackPlayerProps {
  src: string;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  startSec?: number;
}

function ViewerMusicTrackPlayer({
  src,
  isPlaying,
  isMuted,
  volume,
  startSec = 0,
}: ViewerMusicTrackPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const initializedSrcRef = useRef<string>('');

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = isMuted;
    audio.volume = Math.max(0, Math.min(1, volume / 100));
    const syncKey = `${src}|${startSec}`;
    if (initializedSrcRef.current !== syncKey) {
      initializedSrcRef.current = syncKey;
      try {
        audio.currentTime = startSec;
      } catch {
        // Ignore seek error before metadata loads
      }
    }
    if (isPlaying) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [src, isPlaying, isMuted, volume, startSec]);

  return (
    <audio
      ref={audioRef}
      src={src}
      loop
      preload="auto"
      onLoadedMetadata={() => {
        if (audioRef.current && startSec > 0 && audioRef.current.currentTime < startSec) {
          try {
            audioRef.current.currentTime = startSec;
          } catch {
            // Ignore seek failure
          }
        }
      }}
    />
  );
}
