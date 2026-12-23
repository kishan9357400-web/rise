import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CircleDot,
  Copy,
  Film,
  Image as ImageIcon,
  Loader2,
  Search,
  Send,
  X,
} from 'lucide-react';
import { PostItem, ReelItem, UserProfile } from '../types/rise';
import { Avatar } from './Avatar';
import { MediaRenderer } from './MediaRenderer';
import { VerifiedBadge, isUserAdmin } from './VerifiedBadge';

export type ShareTarget =
  | { kind: 'post'; item: PostItem }
  | { kind: 'reel'; item: ReelItem };

interface ShareModalProps {
  isOpen: boolean;
  target: ShareTarget | null;
  currentUser: UserProfile;
  users: UserProfile[];
  onClose: () => void;
  onShareToStory: (target: ShareTarget, note?: string) => Promise<void>;
  onShareToChat: (target: ShareTarget, friend: UserProfile, note?: string) => Promise<void>;
  onOpenChatWithUser?: (userId: string) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  target,
  currentUser,
  users,
  onClose,
  onShareToStory,
  onShareToChat,
  onOpenChatWithUser,
}) => {
  const [note, setNote] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [storyStatus, setStoryStatus] = useState<'idle' | 'posting' | 'posted'>('idle');
  const [sendingToIds, setSendingToIds] = useState<Set<string>>(new Set());
  const [sentToIds, setSentToIds] = useState<Set<string>>(new Set());
  const [lastSentUserId, setLastSentUserId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setNote('');
      setSearchQuery('');
      setStoryStatus('idle');
      setSendingToIds(new Set());
      setSentToIds(new Set());
      setLastSentUserId(null);
      setCopiedLink(false);
      setError('');
    }
  }, [isOpen, target?.kind, target?.item.id]);

  const friends = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users
      .filter((u) => {
        if (u.id === currentUser.id) return false;
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(Boolean(b.isFollowing)) - Number(Boolean(a.isFollowing)));
  }, [currentUser.id, searchQuery, users]);

  if (!isOpen || !target) return null;

  const isReel = target.kind === 'reel';
  const item = target.item;

  const handlePostToStory = async () => {
    if (storyStatus !== 'idle') return;
    setError('');
    setStoryStatus('posting');
    try {
      await onShareToStory(target, note.trim() || undefined);
      setStoryStatus('posted');
    } catch (err) {
      setStoryStatus('idle');
      setError(err instanceof Error ? err.message : 'Unable to share to your story.');
    }
  };

  const handleSendToFriend = async (friend: UserProfile) => {
    if (sendingToIds.has(friend.id) || sentToIds.has(friend.id)) return;
    setError('');
    setSendingToIds((prev) => new Set(prev).add(friend.id));
    try {
      await onShareToChat(target, friend, note.trim() || undefined);
      setSentToIds((prev) => new Set(prev).add(friend.id));
      setLastSentUserId(friend.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to send to @${friend.username}.`);
    } finally {
      setSendingToIds((prev) => {
        const next = new Set(prev);
        next.delete(friend.id);
        return next;
      });
    }
  };

  const handleCopyLink = () => {
    const param = isReel ? `reel=${item.id}` : `post=${item.id}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(`${window.location.origin}/?${param}`).catch(() => {});
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2
              id="share-modal-title"
              className="font-display font-bold text-lg text-zinc-950 dark:text-zinc-50"
            >
              Share {isReel ? 'Reel' : 'Post'}
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[34px] px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share menu"
              className="min-h-[38px] min-w-[38px] rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{error}</span>
            </div>
          )}

          {/* Target Preview */}
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <div className="w-14 h-14 rounded-xl overflow-hidden bg-zinc-900 shrink-0 relative">
              <MediaRenderer
                mediaUrl={item.mediaUrl}
                mediaType={item.mediaType}
                visualVariant={item.visualVariant}
                cssFilter={item.cssFilter}
                alt={item.caption}
                isPlaying={false}
                isMuted
              />
              <span className="absolute bottom-1 right-1 w-5 h-5 rounded-md bg-black/65 text-white flex items-center justify-center">
                {isReel ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                @{item.authorUsername}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-0.5">
                {item.caption}
              </p>
            </div>
          </div>

          {/* Optional Note */}
          <div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={140}
              placeholder="Write a note (optional)..."
              className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          {/* Action 1: Post to Your Story */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-3.5 flex items-center justify-between gap-3 bg-white dark:bg-zinc-900">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-red-600/15 text-red-600 flex items-center justify-center shrink-0">
                <CircleDot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                  Add to your Story
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  Share this {isReel ? 'reel' : 'post'} with your followers for 24h
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={storyStatus !== 'idle'}
              onClick={() => void handlePostToStory()}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-default ${
                storyStatus === 'posted'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-red-600 hover:bg-red-700 text-white disabled:opacity-70'
              }`}
            >
              {storyStatus === 'posting' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {storyStatus === 'posted' && <Check className="w-3.5 h-3.5" />}
              <span>
                {storyStatus === 'posting'
                  ? 'Sharing...'
                  : storyStatus === 'posted'
                    ? 'Added'
                    : 'Add to Story'}
              </span>
            </button>
          </div>

          {/* Action 2: Send to a Friend in Chat */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Send to a friend in chat
              </p>
              {lastSentUserId && onOpenChatWithUser && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = lastSentUserId;
                    onClose();
                    onOpenChatWithUser(targetId);
                  }}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                >
                  Open chat
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search friends by name or @username..."
                className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>

            {friends.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-6">
                No matching creators found to message yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {friends.map((friend) => {
                  const isSending = sendingToIds.has(friend.id);
                  const isSent = sentToIds.has(friend.id);
                  return (
                    <div
                      key={friend.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-100 dark:border-zinc-800"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar user={friend} size="sm" showOnline />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                              {friend.displayName}
                            </span>
                            <VerifiedBadge user={friend} size="xs" />
                            {friend.badge && isUserAdmin(friend) && (
                              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                                · {friend.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            @{friend.username}
                            {friend.isFollowing ? ' · Following' : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isSending || isSent}
                        onClick={() => void handleSendToFriend(friend)}
                        className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-default ${
                          isSent
                            ? 'bg-emerald-600 text-white'
                            : 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-red-600 dark:hover:bg-red-600 dark:hover:text-white disabled:opacity-60'
                        }`}
                      >
                        {isSending ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isSent ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>{isSending ? 'Sending...' : isSent ? 'Sent' : 'Send'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
