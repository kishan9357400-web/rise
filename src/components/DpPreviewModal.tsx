import React from 'react';
import { Eye, Send, UserCheck, UserPlus, X } from 'lucide-react';
import { useDpPreview } from '../context/DpPreviewContext';
import { UserProfile } from '../types/rise';
import { formatLastSeen, isUserTrulyOnline } from '../utils/formatters';
import { Avatar } from './Avatar';
import { VerifiedBadge, isUserAdmin } from './VerifiedBadge';

interface DpPreviewModalProps {
  currentUser?: UserProfile | null;
  users?: UserProfile[];
  onOpenProfile?: (userId: string) => void;
  onStartMessage?: (userId: string) => void;
  onToggleFollow?: (user: UserProfile) => void;
}

export const DpPreviewModal: React.FC<DpPreviewModalProps> = ({
  currentUser,
  users,
  onOpenProfile,
  onStartMessage,
  onToggleFollow,
}) => {
  const { activeUser, isOpen, closePreview } = useDpPreview();

  if (!isOpen || !activeUser) return null;

  // Prefer live hydrated profile from users list when available
  const liveUser = activeUser.id && users ? users.find((u) => u.id === activeUser.id) : undefined;
  const displayUser = liveUser ? { ...activeUser, ...liveUser } : activeUser;

  const isSelf = Boolean(currentUser && displayUser.id === currentUser.id);
  const isFollowing = Boolean(displayUser.isFollowing);
  const isPrivate = Boolean(displayUser.isPrivate);
  const hasPending = Boolean(displayUser.hasPendingFollowRequest);
  const isTrulyOnline = isUserTrulyOnline(displayUser);
  const presenceLabel = formatLastSeen(displayUser);

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={closePreview}
    >
      <div
        className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-2xl transition-all scale-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar */}
        <div className="px-5 py-3.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Profile Preview
            </span>
          </div>
          <button
            type="button"
            onClick={closePreview}
            aria-label="Close preview"
            className="w-8 h-8 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* DP Preview Hero Area */}
        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div className="relative group">
            <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-full p-1 bg-gradient-to-tr from-red-600 via-red-500 to-zinc-900 shadow-xl overflow-hidden flex items-center justify-center">
              <Avatar
                user={{
                  displayName: displayUser.displayName || displayUser.username || 'Rise Creator',
                  username: displayUser.username || 'creator',
                  avatarUrl: displayUser.avatarUrl,
                  avatarColor: displayUser.avatarColor,
                  isOnline: displayUser.isOnline,
                  lastSeen: displayUser.lastSeen,
                }}
                size="xl"
                disableLongPress
                className="w-full h-full !p-0"
              />
            </div>
            {isTrulyOnline && (
              <span
                aria-label="Online now"
                className="absolute bottom-2 right-2 w-4 h-4 rounded-full bg-emerald-500 ring-4 ring-white dark:ring-zinc-900"
              />
            )}
          </div>

          <div className="space-y-1 max-w-full">
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              <h3 className="font-display text-lg font-extrabold text-zinc-950 dark:text-zinc-50 truncate max-w-[240px]">
                {displayUser.displayName || displayUser.username || 'Rise Creator'}
              </h3>
              <VerifiedBadge user={displayUser as UserProfile} size="sm" />
              {displayUser.badge && isUserAdmin(displayUser as UserProfile) && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-400/40">
                  {displayUser.badge}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
              @{displayUser.username || 'creator'}
              {displayUser.lastSeen !== undefined && (
                <span className={`ml-1.5 ${isTrulyOnline ? 'text-emerald-500 font-semibold' : 'text-zinc-400'}`}>
                  · {presenceLabel}
                </span>
              )}
            </p>
            {displayUser.id && (
              <p className="text-[11px] font-mono text-zinc-400 truncate">
                ID: {displayUser.id.slice(0, 14)}...
              </p>
            )}
          </div>

          {/* Bio snippet */}
          <div className="w-full bg-zinc-50 dark:bg-zinc-950/60 rounded-2xl p-3 border border-zinc-100 dark:border-zinc-800/80 text-left">
            <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-3 leading-relaxed">
              {displayUser.bio?.trim() || (isPrivate ? 'Private account' : 'No bio added yet.')}
            </p>
          </div>

          {/* Counters if available */}
          {(displayUser.followersCount !== undefined || displayUser.followingCount !== undefined) && (
            <div className="w-full grid grid-cols-2 gap-2 py-1 text-center">
              <div className="bg-zinc-50 dark:bg-zinc-950/40 rounded-xl p-2 border border-zinc-100 dark:border-zinc-800">
                <span className="block font-display text-base font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                  {displayUser.followersCount?.toLocaleString() ?? 0}
                </span>
                <span className="text-[11px] text-zinc-400">Followers</span>
              </div>
              <div className="bg-zinc-50 dark:bg-zinc-950/40 rounded-xl p-2 border border-zinc-100 dark:border-zinc-800">
                <span className="block font-display text-base font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                  {displayUser.followingCount?.toLocaleString() ?? 0}
                </span>
                <span className="text-[11px] text-zinc-400">Following</span>
              </div>
            </div>
          )}

          {/* Quick Action Buttons */}
          <div className="w-full space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  closePreview();
                  if (displayUser.id && onOpenProfile) {
                    onOpenProfile(displayUser.id);
                  }
                }}
                className="min-h-[42px] px-3 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View Profile</span>
              </button>

              <button
                type="button"
                disabled={isSelf}
                onClick={() => {
                  closePreview();
                  if (displayUser.id && onStartMessage) {
                    onStartMessage(displayUser.id);
                  }
                }}
                className="min-h-[42px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Message</span>
              </button>
            </div>

            {!isSelf && onToggleFollow && displayUser.id && !isUserAdmin(displayUser as UserProfile) && (
              <button
                type="button"
                onClick={() => {
                  onToggleFollow(displayUser as UserProfile);
                  closePreview();
                }}
                className={`w-full min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isFollowing
                    ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                    : hasPending
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60'
                      : 'bg-red-600 hover:bg-red-700 text-white shadow-sm'
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Following</span>
                  </>
                ) : hasPending ? (
                  <span>Requested</span>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{isPrivate && displayUser.requireFollowApproval !== false ? 'Request to Follow' : 'Follow'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
