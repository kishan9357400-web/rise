import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { detectMediaTypeFromUrl } from '../services/storageService';
import { StoryItem, UserProfile } from '../types/rise';
import { canMessageUser } from '../utils/privacy';
import { Avatar } from './Avatar';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MediaRenderer } from './MediaRenderer';
import { VerifiedBadge } from './VerifiedBadge';

interface StoryViewerProps {
  stories: StoryItem[];
  users: UserProfile[];
  currentUserId: string;
  currentUser?: UserProfile;
  initialIndex: number;
  onClose: () => void;
  onMarkViewed: (storyId: string) => void;
  onReplyToStory: (recipientId: string, text: string) => void;
  onDeleteStory: (story: StoryItem) => Promise<void>;
  onOpenUserProfile?: (userId: string) => void;
}

export const StoryViewer: React.FC<StoryViewerProps> = ({
  stories,
  users,
  currentUserId,
  currentUser,
  initialIndex,
  onClose,
  onMarkViewed,
  onReplyToStory,
  onDeleteStory,
  onOpenUserProfile,
}) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isVoiceMuted, setIsVoiceMuted] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sentNotice, setSentNotice] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const safeIndex = Math.min(currentIndex, Math.max(0, stories.length - 1));
  const activeStory = stories[safeIndex];
  const activeStoryId = activeStory?.id;
  const resolvedMediaType = activeStory
    ? activeStory.mediaType ||
      (activeStory.isReelStory
        ? 'video'
        : activeStory.mediaUrl
          ? detectMediaTypeFromUrl(activeStory.mediaUrl)
          : 'image')
    : 'image';
  const isTimedMediaStory = Boolean(
    activeStory?.mediaUrl &&
      (activeStory.isReelStory || resolvedMediaType === 'video' || resolvedMediaType === 'audio')
  );

  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const photoElapsedMsRef = useRef<number>(0);
  const onMarkViewedRef = useRef(onMarkViewed);
  onMarkViewedRef.current = onMarkViewed;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const author = activeStory
    ? users.find((u) => u.id === activeStory.userId) || {
        id: activeStory.userId,
        username: activeStory.username || 'creator',
        displayName: activeStory.displayName || 'Creator',
        avatarUrl: activeStory.avatarUrl,
        avatarColor: activeStory.avatarColor,
        badge: activeStory.badge,
      }
    : undefined;

  useEffect(() => {
    if (activeStoryId) {
      onMarkViewedRef.current(activeStoryId);
    }
  }, [activeStoryId]);

  useEffect(() => {
    photoElapsedMsRef.current = 0;
    setProgress(0);
    setMenuOpen(false);
  }, [safeIndex, activeStoryId]);

  // Photo & editorial visual stories: smooth 7-second timer (paused cleanly without resetting)
  useEffect(() => {
    if (isPaused || menuOpen || confirmDeleteOpen || !activeStoryId || isTimedMediaStory) return;
    const totalMs = 7000;
    let lastTick = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      photoElapsedMsRef.current = Math.min(totalMs, photoElapsedMsRef.current + (now - lastTick));
      lastTick = now;
      const pct = Math.min(100, (photoElapsedMsRef.current / totalMs) * 100);
      setProgress(pct);
    }, 100);
    return () => window.clearInterval(interval);
  }, [isPaused, menuOpen, confirmDeleteOpen, activeStoryId, isTimedMediaStory]);

  useEffect(() => {
    if (progress < 100 || !activeStoryId) return;
    if (safeIndex < stories.length - 1) {
      photoElapsedMsRef.current = 0;
      setProgress(0);
      setCurrentIndex((i) => i + 1);
    } else {
      onCloseRef.current();
    }
  }, [progress, safeIndex, stories.length, activeStoryId]);

  const isMediaPlaying = !isPaused && !menuOpen && !confirmDeleteOpen;
  const activeMusicUrl = activeStory?.musicUrl;
  const activeMusicStartSec = activeStory?.musicStartSec ?? 0;
  const activeMusicVolume = activeStory?.musicVolume ?? 80;

  useEffect(() => {
    const audio = musicAudioRef.current;
    if (!audio || !activeMusicUrl || audio.readyState < 1) return;
    try {
      const dur = audio.duration;
      audio.currentTime = Number.isFinite(dur)
        ? Math.min(activeMusicStartSec, Math.max(0, dur - 0.5))
        : activeMusicStartSec;
    } catch {
      // ignore seek failure
    }
  }, [activeStoryId, activeMusicUrl, activeMusicStartSec]);

  useEffect(() => {
    const audio = musicAudioRef.current;
    if (!audio || !activeMusicUrl) return;
    audio.volume = Math.max(0, Math.min(1, activeMusicVolume / 100));
    audio.muted = isVoiceMuted;
    if (isMediaPlaying && !isVoiceMuted) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [activeMusicUrl, activeMusicVolume, isMediaPlaying, isVoiceMuted]);

  if (!activeStory) return null;

  const isOwner = activeStory.userId === currentUserId;
  const replyPermission =
    !isOwner && currentUser && author
      ? canMessageUser(currentUser, author as UserProfile)
      : { allowed: !isOwner };
  const canReplyToStory = !isOwner && replyPermission.allowed;
  const hasSoundTrack = Boolean(
    activeStory.musicUrl ||
      (activeStory.mediaUrl && (resolvedMediaType === 'video' || resolvedMediaType === 'audio'))
  );

  const handleConfirmDelete = async () => {
    setDeleteError('');
    setIsDeleting(true);
    try {
      const remaining = stories.length - 1;
      await onDeleteStory(activeStory);
      setConfirmDeleteOpen(false);
      if (remaining <= 0) {
        onClose();
      } else if (safeIndex >= remaining) {
        setCurrentIndex(remaining - 1);
      }
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete story.');
    } finally {
      setIsDeleting(false);
    }
  };

  const goPrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((i) => i - 1);
    }
  };

  const goNext = () => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !author) return;
    onReplyToStory(author.id, `Replied to your story: "${replyText.trim()}"`);
    setReplyText('');
    setSentNotice(true);
    window.setTimeout(() => setSentNotice(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-6">
      <div className="relative w-full h-full sm:max-w-[420px] sm:h-[86vh] sm:rounded-3xl overflow-hidden bg-zinc-950 border border-zinc-800 shadow-2xl flex flex-col">
        {/* Story Background Music Audio */}
        {activeStory.musicUrl && (
          <audio
            ref={musicAudioRef}
            src={activeStory.musicUrl}
            loop
            preload="auto"
            onLoadedMetadata={(e) => {
              if (activeMusicStartSec > 0) {
                try {
                  const dur = e.currentTarget.duration;
                  e.currentTarget.currentTime = Number.isFinite(dur)
                    ? Math.min(activeMusicStartSec, Math.max(0, dur - 0.5))
                    : activeMusicStartSec;
                } catch {
                  // ignore seek error
                }
              }
            }}
          />
        )}

        {/* Story Media Background */}
        <div className="absolute inset-0">
          <MediaRenderer
            key={activeStory.id}
            mediaUrl={activeStory.mediaUrl}
            mediaType={resolvedMediaType}
            visualVariant={activeStory.visualVariant}
            cssFilter={activeStory.cssFilter}
            alt={activeStory.caption}
            isPlaying={isMediaPlaying}
            isMuted={isVoiceMuted || Boolean(activeStory.muteOriginalAudio && activeStory.musicUrl)}
            loop={false}
            onMediaTimeUpdate={(currentTime, duration) => {
              if (!isTimedMediaStory || !duration) return;
              setProgress(Math.min(99.5, (currentTime / duration) * 100));
            }}
            onMediaEnded={() => {
              if (!isTimedMediaStory) return;
              setProgress(100);
            }}
            onAutoplayMutedFallback={() => setIsVoiceMuted(true)}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/80 pointer-events-none" />
        </div>

        {/* Progress Bars + Header */}
        <div className="relative z-20 p-4 space-y-3">
          <div className="flex items-center gap-1.5">
            {stories.map((st, idx) => (
              <div key={st.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-red-500 transition-[width] duration-100 ease-linear"
                  style={{
                    width:
                      idx < currentIndex ? '100%' : idx === currentIndex ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                if (author) {
                  onClose();
                  onOpenUserProfile?.(author.id);
                }
              }}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
            >
              <Avatar user={author} size="sm" />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-white group-hover:underline">
                    {author?.username || 'creator'}
                  </span>
                  <VerifiedBadge user={author} size="xs" />
                  <span className="text-xs text-zinc-300">· {activeStory.createdAt}</span>
                  {activeStory.isReelStory && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-600/80 text-[10px] font-semibold text-white tracking-wide uppercase">
                      Reel
                    </span>
                  )}
                </div>
                {author?.badge && (
                  <p className="text-[11px] text-zinc-300">{author.badge}</p>
                )}
              </div>
            </button>

            <div className="flex items-center gap-1">
              {hasSoundTrack && (
                <button
                  type="button"
                  onClick={() => setIsVoiceMuted((m) => !m)}
                  aria-label={isVoiceMuted ? 'Unmute story audio' : 'Mute story audio'}
                  aria-pressed={!isVoiceMuted}
                  className={`min-h-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    isVoiceMuted
                      ? 'bg-zinc-900/75 text-zinc-200 hover:bg-zinc-800/90'
                      : 'bg-white/20 text-white hover:bg-white/30'
                  }`}
                >
                  {isVoiceMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">{isVoiceMuted ? 'Muted' : 'Sound On'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Play story' : 'Pause story'}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white hover:bg-white/15 transition-colors cursor-pointer"
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              {isOwner && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    aria-label="Story options"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>
                  {menuOpen && (
                    <div className="absolute right-0 mt-1 w-36 rounded-xl bg-zinc-900 border border-zinc-700 shadow-xl py-1 z-30">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setDeleteError('');
                          setConfirmDeleteOpen(true);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-red-400 hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete story</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white hover:bg-white/15 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Left / Right Tap Areas */}
        <div className="relative z-10 flex-1 flex items-center justify-between px-2 pointer-events-none">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous story"
            className="h-2/3 w-1/4 flex items-center justify-start pl-1 text-white/0 hover:text-white/80 transition-colors cursor-pointer pointer-events-auto"
          >
            {currentIndex > 0 && <ChevronLeft className="w-7 h-7 drop-shadow" />}
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next story"
            className="h-2/3 w-1/4 flex items-center justify-end pr-1 text-white/0 hover:text-white/80 transition-colors cursor-pointer pointer-events-auto"
          >
            <ChevronRight className="w-7 h-7 drop-shadow" />
          </button>
        </div>

        {/* Caption & Reply Bar */}
        <div className="relative z-20 p-4 space-y-3">
          {activeStory.musicUrl && activeStory.audioLabel && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white/95 max-w-full">
              <Music2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span className="truncate">{activeStory.audioLabel}</span>
            </div>
          )}
          <p className="text-sm text-white/95 font-medium drop-shadow-sm">{activeStory.caption}</p>

          {canReplyToStory && sentNotice && (
            <p className="text-xs font-medium text-emerald-400">Reply sent to @{author?.username}</p>
          )}

          {canReplyToStory && (
            <form onSubmit={handleSendReply} className="flex items-center gap-2">
              <input
                type="text"
                value={replyText}
                onFocus={() => setIsPaused(true)}
                onBlur={() => setIsPaused(false)}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Message ${author?.displayName || 'creator'}...`}
                className="flex-1 h-11 px-4 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-sm text-white placeholder:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
              <button
                type="submit"
                disabled={!replyText.trim()}
                aria-label="Send story reply"
                className="min-h-[44px] min-w-[44px] rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>

      <ConfirmDeleteModal
        isOpen={confirmDeleteOpen}
        title="Delete this story?"
        description="This story will be permanently deleted for everyone."
        isDeleting={isDeleting}
        error={deleteError}
        onCancel={() => {
          setConfirmDeleteOpen(false);
          setDeleteError('');
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
