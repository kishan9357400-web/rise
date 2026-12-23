import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Eye,
  Film,
  Heart,
  MessageCircle,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { PostItem, ReelItem, UserProfile } from '../types/rise';
import { formatCompactNumber, formatViewsLabel } from '../utils/formatters';
import { Avatar } from './Avatar';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MediaRenderer } from './MediaRenderer';
import { VerifiedBadge, isUserAdmin } from './VerifiedBadge';

interface ExploreViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  posts: PostItem[];
  reels: ReelItem[];
  onToggleLikePost: (post: PostItem) => void;
  onToggleSavePost: (post: PostItem) => void;
  onOpenPostComments: (post: PostItem) => void;
  onToggleLikeReel: (reel: ReelItem) => void;
  onToggleSaveReel: (reel: ReelItem) => void;
  onOpenReelComments: (reel: ReelItem) => void;
  onSharePost?: (post: PostItem) => void;
  onShareReel?: (reel: ReelItem) => void;
  onToggleFollow: (user: UserProfile) => void;
  onDeletePost: (post: PostItem) => Promise<void>;
  onDeleteReel: (reel: ReelItem) => Promise<void>;
  onRecordPostView?: (postId: string) => void;
  onOpenUserProfile?: (userId: string) => void;
}

type ExploreFilter = 'all' | 'posts' | 'reels';

type SelectedMedia =
  | { kind: 'post'; item: PostItem }
  | { kind: 'reel'; item: ReelItem };

export const ExploreView: React.FC<ExploreViewProps> = ({
  currentUser,
  users,
  posts,
  reels,
  onToggleLikePost,
  onToggleSavePost,
  onOpenPostComments,
  onToggleLikeReel,
  onToggleSaveReel,
  onOpenReelComments,
  onSharePost,
  onShareReel,
  onToggleFollow,
  onDeletePost,
  onDeleteReel,
  onRecordPostView,
  onOpenUserProfile,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ExploreFilter>('all');
  const [selected, setSelected] = useState<SelectedMedia | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const normalizedQuery = query.trim().toLowerCase();

  const matchingUsers = useMemo(() => {
    if (!normalizedQuery) return [];
    return users.filter(
      (u) =>
        u.id !== currentUser.id &&
        (u.displayName.toLowerCase().includes(normalizedQuery) ||
          u.username.toLowerCase().includes(normalizedQuery) ||
          (u.badge && u.badge.toLowerCase().includes(normalizedQuery)))
    );
  }, [currentUser.id, normalizedQuery, users]);

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const viewerIsAdmin = isUserAdmin(currentUser);

  const combinedItems = useMemo(() => {
    const canViewAuthor = (authorId: string) => {
      if (authorId === currentUser.id || viewerIsAdmin) return true;
      const author = userMap.get(authorId);
      if (!author) return true;
      if (!author.isPrivate) return true;
      return Boolean(author.isFollowing);
    };

    const postEntries = posts
      .filter((p) => {
        if (!canViewAuthor(p.authorId)) return false;
        if (filter === 'reels') return false;
        if (!normalizedQuery) return true;
        const author = userMap.get(p.authorId);
        return (
          p.caption.toLowerCase().includes(normalizedQuery) ||
          (p.location && p.location.toLowerCase().includes(normalizedQuery)) ||
          Boolean(author?.username.toLowerCase().includes(normalizedQuery)) ||
          Boolean(p.authorUsername?.toLowerCase().includes(normalizedQuery)) ||
          Boolean(author?.displayName.toLowerCase().includes(normalizedQuery))
        );
      })
      .map((item) => ({ kind: 'post' as const, item }));

    const reelEntries = reels
      .filter((r) => {
        if (!canViewAuthor(r.authorId)) return false;
        if (filter === 'posts') return false;
        if (!normalizedQuery) return true;
        const author = userMap.get(r.authorId);
        return (
          r.caption.toLowerCase().includes(normalizedQuery) ||
          r.audioLabel.toLowerCase().includes(normalizedQuery) ||
          Boolean(author?.username.toLowerCase().includes(normalizedQuery)) ||
          Boolean(r.authorUsername?.toLowerCase().includes(normalizedQuery)) ||
          Boolean(author?.displayName.toLowerCase().includes(normalizedQuery))
        );
      })
      .map((item) => ({ kind: 'reel' as const, item }));

    return [...postEntries, ...reelEntries];
  }, [currentUser.id, filter, normalizedQuery, posts, reels, userMap, viewerIsAdmin]);

  const liveSelected = useMemo(() => {
    if (!selected) return null;
    if (selected.kind === 'post') {
      const updated = posts.find((p) => p.id === selected.item.id);
      return updated ? { kind: 'post' as const, item: updated } : null;
    }
    const updated = reels.find((r) => r.id === selected.item.id);
    return updated ? { kind: 'reel' as const, item: updated } : null;
  }, [posts, reels, selected]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search creators, locations, posts, or reels..."
            className="w-full h-11 pl-10 pr-10 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 self-start sm:self-auto">
          {(['all', 'posts', 'reels'] as ExploreFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Matching Users Row when searching */}
      {matchingUsers.length > 0 && (
        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3">
          <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
            People
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {matchingUsers.map((creator) => (
              <div
                key={creator.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-100 dark:border-zinc-800"
              >
                <button
                  type="button"
                  onClick={() => onOpenUserProfile?.(creator.id)}
                  className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                >
                  <Avatar user={creator} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate group-hover:underline">
                        {creator.displayName}
                      </span>
                      <VerifiedBadge user={creator} size="xs" />
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1 truncate">
                      <span className="truncate">@{creator.username}</span>
                      <VerifiedBadge user={creator} size="xs" />
                      {creator.badge && isUserAdmin(creator) ? (
                        <span className="truncate">· {creator.badge}</span>
                      ) : null}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFollow(creator)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    creator.isFollowing
                      ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                      : 'bg-red-600 text-white hover:bg-red-700'
                  }`}
                >
                  {creator.isFollowing ? 'Following' : 'Follow'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Explore Media Grid */}
      {combinedItems.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-12 text-center">
          <p className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">
            No matching media found
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Try searching another creator, location, or create new posts and reels.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-3">
          {combinedItems.map((entry) => {
            const isReel = entry.kind === 'reel';
            return (
              <button
                key={`${entry.kind}_${entry.item.id}`}
                type="button"
                onClick={() => {
                  setSelected(entry);
                  if (entry.kind === 'post') {
                    onRecordPostView?.(entry.item.id);
                  }
                }}
                className="group relative aspect-square rounded-xl sm:rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200/70 dark:border-zinc-800 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                <MediaRenderer
                  mediaUrl={entry.item.mediaUrl}
                  mediaType={entry.item.mediaType}
                  visualVariant={entry.item.visualVariant}
                  cssFilter={entry.item.cssFilter}
                  alt={entry.item.caption}
                  className="group-hover:scale-105 transition-transform duration-300"
                />

                {isReel && (
                  <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-lg bg-black/60 backdrop-blur-sm text-white flex items-center justify-center">
                    <Film className="w-4 h-4" />
                  </span>
                )}

                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3.5 sm:gap-4 text-white text-xs sm:text-sm font-semibold px-2">
                  <span className="flex items-center gap-1 tabular-nums">
                    <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-300" />
                    {formatCompactNumber(entry.item.viewsCount || 0)}
                  </span>
                  <span className="flex items-center gap-1 tabular-nums">
                    <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                    {formatCompactNumber(entry.item.likesCount)}
                  </span>
                  <span className="flex items-center gap-1 tabular-nums">
                    <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                    {entry.item.commentsCount}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Media Detail Preview Modal */}
      {liveSelected && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-2xl max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:col-span-7 bg-zinc-950 aspect-square md:aspect-auto md:min-h-[420px] relative">
              <MediaRenderer
                mediaUrl={liveSelected.item.mediaUrl}
                mediaType={liveSelected.item.mediaType}
                visualVariant={liveSelected.item.visualVariant}
                cssFilter={liveSelected.item.cssFilter}
                aspectMode={liveSelected.kind === 'reel' ? liveSelected.item.aspectMode : undefined}
                playbackSpeed={
                  liveSelected.kind === 'reel' ? liveSelected.item.playbackSpeed : undefined
                }
                alt={liveSelected.item.caption}
                videoControls
              />
            </div>

            <div className="md:col-span-5 flex flex-col justify-between p-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                  {(() => {
                    const author = users.find((u) => u.id === liveSelected.item.authorId) || {
                      displayName: liveSelected.item.authorDisplayName || 'Creator',
                      username: liveSelected.item.authorUsername || 'creator',
                      avatarUrl: liveSelected.item.authorAvatarUrl,
                      avatarColor: liveSelected.item.authorAvatarColor,
                      badge: liveSelected.kind === 'post' ? liveSelected.item.authorBadge : undefined,
                      isVerified: liveSelected.item.authorVerified,
                    };
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(null);
                          onOpenUserProfile?.(liveSelected.item.authorId);
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                      >
                        <Avatar user={author} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate group-hover:underline">
                              {author.username}
                            </p>
                            <VerifiedBadge user={author} size="xs" />
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {liveSelected.kind === 'reel'
                              ? liveSelected.item.audioLabel
                              : liveSelected.item.location || liveSelected.item.createdAt}
                          </p>
                        </div>
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    aria-label="Close preview"
                    className="min-h-[38px] min-w-[38px] rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                  {liveSelected.item.caption}
                </p>

                <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                  <Eye className="w-3.5 h-3.5 text-zinc-400" />
                  <span>{formatViewsLabel(liveSelected.item.viewsCount || 0)}</span>
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      liveSelected.kind === 'post'
                        ? onToggleLikePost(liveSelected.item)
                        : onToggleLikeReel(liveSelected.item)
                    }
                    className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 cursor-pointer"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        liveSelected.item.isLiked ? 'text-red-600 fill-red-600' : ''
                      }`}
                    />
                    <span className="tabular-nums">
                      {liveSelected.item.likesCount.toLocaleString()}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      liveSelected.kind === 'post'
                        ? onOpenPostComments(liveSelected.item)
                        : onOpenReelComments(liveSelected.item)
                    }
                    className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span className="tabular-nums">{liveSelected.item.commentsCount}</span>
                  </button>

                  {(onSharePost || onShareReel) && (
                    <button
                      type="button"
                      onClick={() =>
                        liveSelected.kind === 'post'
                          ? onSharePost?.(liveSelected.item)
                          : onShareReel?.(liveSelected.item)
                      }
                      aria-label="Share media"
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-900 dark:text-zinc-100 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {liveSelected.item.authorId === currentUser.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError('');
                        setConfirmDeleteOpen(true);
                      }}
                      aria-label={liveSelected.kind === 'post' ? 'Delete post' : 'Delete reel'}
                      className="min-h-[40px] px-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/70 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      liveSelected.kind === 'post'
                        ? onToggleSavePost(liveSelected.item)
                        : onToggleSaveReel(liveSelected.item)
                    }
                    aria-label="Save media"
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-900 dark:text-zinc-100 cursor-pointer"
                  >
                    <Bookmark
                      className={`w-4 h-4 ${
                        liveSelected.item.isSaved ? 'text-red-600 fill-red-600' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={confirmDeleteOpen && Boolean(liveSelected)}
        title={liveSelected?.kind === 'reel' ? 'Delete this reel?' : 'Delete this post?'}
        description="This action cannot be undone and will remove it permanently."
        isDeleting={isDeleting}
        error={deleteError}
        onCancel={() => {
          setConfirmDeleteOpen(false);
          setDeleteError('');
        }}
        onConfirm={async () => {
          if (!liveSelected) return;
          setDeleteError('');
          setIsDeleting(true);
          try {
            if (liveSelected.kind === 'post') {
              await onDeletePost(liveSelected.item);
            } else {
              await onDeleteReel(liveSelected.item);
            }
            setConfirmDeleteOpen(false);
            setSelected(null);
          } catch (err) {
            setDeleteError(err instanceof Error ? err.message : 'Unable to delete item.');
          } finally {
            setIsDeleting(false);
          }
        }}
      />
    </div>
  );
};
