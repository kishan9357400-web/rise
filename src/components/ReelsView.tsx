import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Download,
  Eye,
  Film,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Plus,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { detectMediaTypeFromUrl } from '../services/storageService';
import { ReelItem, UserProfile } from '../types/rise';
import { downloadCleanReel } from '../utils/downloadMedia';
import { formatCompactNumber, formatViewsLabel } from '../utils/formatters';
import { Avatar } from './Avatar';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MediaRenderer } from './MediaRenderer';
import { VerifiedBadge } from './VerifiedBadge';

interface ReelsViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  reels: ReelItem[];
  onToggleLike: (reel: ReelItem) => void;
  onDoubleTapLike?: (reel: ReelItem) => void;
  onToggleSave: (reel: ReelItem) => void;
  onOpenComments: (reel: ReelItem) => void;
  onShareReel: (reel: ReelItem) => void;
  onToggleFollow: (user: UserProfile) => void;
  onOpenCreateReel: () => void;
  onDeleteReel: (reel: ReelItem) => Promise<void>;
  onOpenUserProfile?: (userId: string) => void;
  onRecordReelView?: (reelId: string) => void;
}

export const ReelsView: React.FC<ReelsViewProps> = ({
  currentUser,
  users,
  reels,
  onToggleLike,
  onDoubleTapLike,
  onToggleSave,
  onOpenComments,
  onShareReel,
  onToggleFollow,
  onOpenCreateReel,
  onDeleteReel,
  onOpenUserProfile,
  onRecordReelView,
}) => {
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [isVoiceMuted, setIsVoiceMuted] = useState(false);
  const [activeReelId, setActiveReelId] = useState<string | null>(() => reels[0]?.id || null);
  const [openMenuReelId, setOpenMenuReelId] = useState<string | null>(null);
  const [pendingDeleteReel, setPendingDeleteReel] = useState<ReelItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [heartBurstId, setHeartBurstId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadedId, setDownloadedId] = useState<string | null>(null);
  const lastTapRef = useRef<Record<string, number>>({});
  const tapTimeoutRef = useRef<Record<string, number>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const recordedReelIdsRef = useRef<Set<string>>(new Set());

  const handleDownloadReel = async (reel: ReelItem) => {
    if (downloadingId) return;
    setDownloadingId(reel.id);
    try {
      await downloadCleanReel(reel);
      setDownloadedId(reel.id);
      setTimeout(() => {
        setDownloadedId((prev) => (prev === reel.id ? null : prev));
      }, 2500);
    } catch (err) {
      console.warn('Failed to download clean reel:', err);
    } finally {
      setDownloadingId((prev) => (prev === reel.id ? null : prev));
    }
  };

  useEffect(() => {
    const timers = tapTimeoutRef.current;
    return () => {
      for (const id of Object.keys(timers)) {
        window.clearTimeout(timers[id]);
      }
    };
  }, []);

  useEffect(() => {
    if (reels.length === 0) {
      setActiveReelId(null);
      return;
    }
    if (!activeReelId || !reels.some((r) => r.id === activeReelId)) {
      setActiveReelId(reels[0].id);
    }
  }, [reels, activeReelId]);

  // Track unique view for the currently active reel
  useEffect(() => {
    if (!activeReelId || !onRecordReelView) return;
    if (!recordedReelIdsRef.current.has(activeReelId)) {
      recordedReelIdsRef.current.add(activeReelId);
      onRecordReelView(activeReelId);
    }
  }, [activeReelId, onRecordReelView]);

  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || reels.length === 0) return;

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
  }, [reels]);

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

  const toggleMute = () => {
    setIsVoiceMuted((prev) => !prev);
  };

  return (
    <div className="max-w-3xl mx-auto px-0 sm:px-6 py-2 sm:py-6">
      {/* Reels Top Utility Header */}
      <div className="px-4 sm:px-0 mb-3 flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Reels
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Scroll vertically for short-form creator clips
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreateReel}
          className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Reel</span>
        </button>
      </div>

      {reels.length === 0 ? (
        <div className="mx-4 sm:mx-0 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center mx-auto">
            <Film className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold">No Reels yet</h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Publish your first vertical Reel to Firestore.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCreateReel}
            className="min-h-[42px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
          >
            Create Reel
          </button>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          className="h-[calc(100vh-195px)] sm:h-[78vh] overflow-y-auto snap-y snap-mandatory space-y-5 no-scrollbar"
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
                className="snap-start h-full w-full max-w-[420px] mx-auto relative sm:rounded-3xl overflow-hidden bg-zinc-950 border-y sm:border border-zinc-800 shadow-xl flex flex-col justify-end"
              >
                {/* Reel Background Media */}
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
                    <ReelMusicTrackPlayer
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

                {/* Center Play/Pause Indicator */}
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

                {/* Top Right Play/Pause & Mute/Unmute Controls */}
                <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
                  {(resolvedMediaType === 'video' ||
                    resolvedMediaType === 'audio' ||
                    Boolean(reel.musicUrl)) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMute();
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

                {/* Bottom Content Overlay */}
                <div className="relative z-20 p-4 pb-5 flex items-end justify-between gap-3">
                  {/* Left Info */}
                  <div className="flex-1 min-w-0 space-y-2.5 text-white">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile?.(author.id)}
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

                  {/* Right Vertical Action Rail */}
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
                          className={`w-5 h-5 ${reel.isSaved ? 'text-red-500 fill-red-500' : 'text-white'}`}
                        />
                      </span>
                      <span className="text-[11px] font-medium">
                        {reel.isSaved ? 'Saved' : 'Save'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDownloadReel(reel)}
                      disabled={downloadingId === reel.id}
                      aria-label="Download reel"
                      className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center text-white cursor-pointer group"
                    >
                      <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center hover:bg-black/65 transition-colors">
                        {downloadingId === reel.id ? (
                          <Loader2 className="w-5 h-5 animate-spin text-red-400" />
                        ) : downloadedId === reel.id ? (
                          <Check className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <Download className="w-5 h-5 group-hover:scale-110 transition-transform" />
                        )}
                      </span>
                      <span className="text-[11px] font-medium">
                        {downloadingId === reel.id
                          ? 'Saving...'
                          : downloadedId === reel.id
                            ? 'Saved'
                            : 'Download'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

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

interface ReelMusicTrackPlayerProps {
  src: string;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  startSec?: number;
}

function ReelMusicTrackPlayer({
  src,
  isPlaying,
  isMuted,
  volume,
  startSec = 0,
}: ReelMusicTrackPlayerProps) {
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
