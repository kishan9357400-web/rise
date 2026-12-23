import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronRight,
  Eye,
  Film,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Play,
  Share2,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { dbService } from '../services/dbService';
import { PostItem, ReelItem, UserProfile } from '../types/rise';
import { formatCompactNumber } from '../utils/formatters';
import { Avatar } from './Avatar';
import { MediaRenderer } from './MediaRenderer';
import { VerifiedBadge } from './VerifiedBadge';

type TimeframeOption = '7d' | '30d' | '90d' | 'all';

interface ProfessionalDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  posts: PostItem[];
  reels: ReelItem[];
  allUsers?: UserProfile[];
  followerIds?: string[] | null;
  onOpenFollowList?: (user: UserProfile, listType: 'followers' | 'following') => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenPost?: (post: PostItem) => void;
  onOpenReel?: (reelsList: ReelItem[], selectedReelId: string, selectedIndex: number) => void;
}

export const ProfessionalDashboardModal: React.FC<ProfessionalDashboardModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  posts,
  reels,
  allUsers = [],
  followerIds: propFollowerIds = null,
  onOpenFollowList,
  onOpenUserProfile,
  onOpenPost,
  onOpenReel,
}) => {
  const [timeframe, setTimeframe] = useState<TimeframeOption>('30d');
  const [localFollowerIds, setLocalFollowerIds] = useState<string[] | null>(null);
  const [fetchedFollowers, setFetchedFollowers] = useState<Record<string, UserProfile>>({});

  const knownUsersRef = useRef<Set<string>>(new Set());
  knownUsersRef.current = new Set([
    ...allUsers.map((u) => u.id),
    ...Object.keys(fetchedFollowers),
  ]);

  useEffect(() => {
    if (!isOpen || !currentUser.id) return;
    const unsubscribe = dbService.subscribeFollowList(
      currentUser.id,
      'followers',
      (ids) => setLocalFollowerIds(ids),
      () => setLocalFollowerIds(null)
    );
    return unsubscribe;
  }, [isOpen, currentUser.id]);

  const effectiveFollowerIds = localFollowerIds ?? propFollowerIds;

  useEffect(() => {
    if (!isOpen || !effectiveFollowerIds || effectiveFollowerIds.length === 0) return;
    const missing = effectiveFollowerIds.filter((id) => !knownUsersRef.current.has(id));
    if (missing.length === 0) return;

    let active = true;
    void dbService.fetchUsersByIds(missing, currentUser.id).then((loaded) => {
      if (!active || loaded.length === 0) return;
      setFetchedFollowers((prev) => {
        const next = { ...prev };
        for (const u of loaded) next[u.id] = u;
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [isOpen, effectiveFollowerIds, currentUser.id]);

  const liveFollowers = useMemo(() => {
    if (!effectiveFollowerIds) return [];
    const map = new Map<string, UserProfile>();
    for (const u of Object.values(fetchedFollowers)) map.set(u.id, u);
    for (const u of allUsers) map.set(u.id, u);
    return effectiveFollowerIds
      .map((id) => map.get(id))
      .filter((u): u is UserProfile => Boolean(u))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [allUsers, effectiveFollowerIds, fetchedFollowers]);

  const liveFollowersCount =
    effectiveFollowerIds !== null ? effectiveFollowerIds.length : currentUser.followersCount;

  const userPosts = useMemo(
    () => posts.filter((p) => p.authorId === currentUser.id),
    [currentUser.id, posts]
  );
  const userReels = useMemo(
    () => reels.filter((r) => r.authorId === currentUser.id),
    [currentUser.id, reels]
  );

  const stats = useMemo(() => {
    const now = Date.now();
    const cutoffMs =
      timeframe === '7d'
        ? now - 7 * 24 * 60 * 60 * 1000
        : timeframe === '30d'
          ? now - 30 * 24 * 60 * 60 * 1000
          : timeframe === '90d'
            ? now - 90 * 24 * 60 * 60 * 1000
            : 0;

    const filteredPosts =
      timeframe === 'all'
        ? userPosts
        : userPosts.filter((p) => (p.createdAtMs || now) >= cutoffMs);
    const filteredReels =
      timeframe === 'all'
        ? userReels
        : userReels.filter((r) => (r.createdAtMs || now) >= cutoffMs);

    const postViews = filteredPosts.reduce((sum, p) => sum + (p.viewsCount || 0), 0);
    const reelViews = filteredReels.reduce((sum, r) => sum + (r.viewsCount || 0), 0);
    const totalViews = postViews + reelViews;

    const postLikes = filteredPosts.reduce((sum, p) => sum + p.likesCount, 0);
    const reelLikes = filteredReels.reduce((sum, r) => sum + r.likesCount, 0);
    const totalLikes = postLikes + reelLikes;

    const postComments = filteredPosts.reduce((sum, p) => sum + p.commentsCount, 0);
    const reelComments = filteredReels.reduce((sum, r) => sum + r.commentsCount, 0);
    const totalComments = postComments + reelComments;

    const postShares = filteredPosts.reduce((sum, p) => sum + (p.sharesCount || 0), 0);
    const reelShares = filteredReels.reduce((sum, r) => sum + (r.sharesCount || 0), 0);
    const totalShares = postShares + reelShares;

    const totalInteractions = totalLikes + totalComments + totalShares;
    const profileVisits = currentUser.profileVisitsCount || 0;

    const topPosts = [...filteredPosts].sort(
      (a, b) =>
        b.viewsCount +
        b.likesCount * 2 +
        b.commentsCount * 3 +
        (b.sharesCount || 0) * 4 -
        (a.viewsCount + a.likesCount * 2 + a.commentsCount * 3 + (a.sharesCount || 0) * 4)
    );

    const topReels = [...filteredReels].sort(
      (a, b) =>
        b.viewsCount +
        b.likesCount * 2 +
        b.commentsCount * 3 +
        (b.sharesCount || 0) * 4 -
        (a.viewsCount + a.likesCount * 2 + a.commentsCount * 3 + (a.sharesCount || 0) * 4)
    );

    return {
      totalViews,
      postViews,
      reelViews,
      totalLikes,
      totalComments,
      totalShares,
      totalInteractions,
      profileVisits,
      topPosts: topPosts.slice(0, 4),
      topReels: topReels.slice(0, 4),
      postsCountInPeriod: filteredPosts.length,
      reelsCountInPeriod: filteredReels.length,
    };
  }, [currentUser.profileVisitsCount, timeframe, userPosts, userReels]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-md flex items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-3xl bg-zinc-50 dark:bg-zinc-950 sm:border border-zinc-200 dark:border-zinc-800 sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-red-600/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50 truncate">
                Professional Dashboard
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                @{currentUser.username} · Live Creator Insights
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Timeframe Switcher */}
            <div className="flex items-center p-0.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/60">
              {(
                [
                  { id: '7d', label: '7d' },
                  { id: '30d', label: '30d' },
                  { id: '90d', label: '90d' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTimeframe(opt.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    timeframe === opt.id
                      ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close dashboard"
              className="w-8 h-8 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Dashboard Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Hero Performance Overview */}
          <section className="rounded-3xl bg-gradient-to-br from-zinc-950 via-zinc-900 to-red-950 text-white p-5 sm:p-7 border border-zinc-800 shadow-xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>
                    Overview (
                    {timeframe === '7d'
                      ? 'Last 7 Days'
                      : timeframe === '30d'
                        ? 'Last 30 Days'
                        : timeframe === '90d'
                          ? 'Last 90 Days'
                          : 'All Time'}
                    )
                  </span>
                </span>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold mt-1 tabular-nums">
                  {liveFollowersCount.toLocaleString()}{' '}
                  <span className="text-sm font-normal text-zinc-300">
                    {liveFollowersCount === 1 ? 'Total Follower' : 'Total Followers'}
                  </span>
                </h3>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-red-400" />
                <span>Live Synced</span>
              </div>
            </div>

            {/* Metrics 4-Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFollowList?.(currentUser, 'followers');
                }}
                className="bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl p-3.5 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1.5 text-xs text-zinc-300">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-red-400" />
                    <span>Followers</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                </div>
                <p className="font-display text-xl font-bold tabular-nums mt-1">
                  {liveFollowersCount.toLocaleString()}
                </p>
                <p className="text-[10px] text-zinc-400 mt-0.5">Tap to view list</p>
              </button>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-zinc-300">
                  <Eye className="w-3.5 h-3.5 text-red-400" />
                  <span>Views</span>
                </div>
                <p className="font-display text-xl font-bold tabular-nums mt-1">
                  {formatCompactNumber(stats.totalViews)}
                </p>
                <p className="text-[10px] text-zinc-400 mt-0.5">
                  {formatCompactNumber(stats.postViews)} posts · {formatCompactNumber(stats.reelViews)} reels
                </p>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-zinc-300">
                  <UserCheck className="w-3.5 h-3.5 text-red-400" />
                  <span>Profile Visits</span>
                </div>
                <p className="font-display text-xl font-bold tabular-nums mt-1">
                  {formatCompactNumber(stats.profileVisits)}
                </p>
                <p className="text-[10px] text-zinc-400 mt-0.5">Recorded visits</p>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-zinc-300">
                  <Heart className="w-3.5 h-3.5 text-red-400" />
                  <span>Interactions</span>
                </div>
                <p className="font-display text-xl font-bold tabular-nums mt-1">
                  {formatCompactNumber(stats.totalInteractions)}
                </p>
                <p className="text-[10px] text-zinc-400 mt-0.5">Likes, Comments &amp; Shares</p>
              </div>
            </div>
          </section>

          {/* Engagement & Content Summary */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                Interaction &amp; Content Breakdown
              </h3>
              <span className="text-[11px] text-zinc-400">
                {stats.postsCountInPeriod} posts · {stats.reelsCountInPeriod} reels
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800 text-center">
                <ImageIcon className="w-4 h-4 text-red-500 mx-auto mb-1" />
                <p className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                  {stats.postViews.toLocaleString()}
                </p>
                <p className="text-[11px] text-zinc-400">Post Views</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800 text-center">
                <Film className="w-4 h-4 text-red-500 mx-auto mb-1" />
                <p className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                  {stats.reelViews.toLocaleString()}
                </p>
                <p className="text-[11px] text-zinc-400">Reel Views</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800 text-center">
                <Heart className="w-4 h-4 text-red-600 mx-auto mb-1 fill-current" />
                <p className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                  {stats.totalLikes.toLocaleString()}
                </p>
                <p className="text-[11px] text-zinc-400">Likes</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800 text-center">
                <MessageCircle className="w-4 h-4 text-sky-500 mx-auto mb-1" />
                <p className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                  {stats.totalComments.toLocaleString()}
                </p>
                <p className="text-[11px] text-zinc-400">Comments</p>
              </div>

              <div className="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800 text-center">
                <Share2 className="w-4 h-4 text-emerald-500 mx-auto mb-1" />
                <p className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50 tabular-nums">
                  {stats.totalShares.toLocaleString()}
                </p>
                <p className="text-[11px] text-zinc-400">Shares</p>
              </div>
            </div>
          </section>

          {/* Live Followers Audience Section */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-red-500" />
                <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Followers ({liveFollowersCount.toLocaleString()})
                </h3>
              </div>
              {onOpenFollowList && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFollowList(currentUser, 'followers');
                  }}
                  className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <span>View all</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {liveFollowers.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center">
                No followers yet. As people follow @{currentUser.username}, they will appear here live.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {liveFollowers.map((follower) => (
                  <button
                    key={follower.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUserProfile?.(follower.id);
                    }}
                    className="w-full py-2.5 px-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <Avatar user={follower} size="sm" showOnline />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate group-hover:underline">
                            {follower.displayName}
                          </span>
                          <VerifiedBadge user={follower} size="xs" />
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          @{follower.username}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-zinc-400 tabular-nums shrink-0">
                      {follower.followersCount.toLocaleString()} followers
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Top-Performing Content */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Top Posts */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Top Posts
                </h4>
                <span className="text-[11px] text-zinc-400">{userPosts.length} total</span>
              </div>

              {stats.topPosts.length === 0 ? (
                <p className="text-xs text-zinc-400 py-6 text-center">
                  Publish posts to see performance rankings.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {stats.topPosts.map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPost?.(post);
                      }}
                      className="w-full flex items-center gap-3 p-2 rounded-2xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors text-left cursor-pointer group"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-950 shrink-0">
                        <MediaRenderer
                          mediaUrl={post.mediaUrl}
                          mediaType={post.mediaType}
                          visualVariant={post.visualVariant}
                          alt={post.caption}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate group-hover:underline">
                          {post.caption || 'Untitled post'}
                        </p>
                        <div className="flex items-center gap-2.5 text-[11px] text-zinc-400 mt-0.5">
                          <span className="flex items-center gap-1">
                            <Eye className="w-3 h-3 text-red-500" />
                            <span>{formatCompactNumber(post.viewsCount || 0)}</span>
                          </span>
                          <span className="flex items-center gap-1">
                            <Heart className="w-3 h-3 text-red-500" />
                            <span>{post.likesCount}</span>
                          </span>
                          <span className="flex items-center gap-1">
                            <MessageCircle className="w-3 h-3 text-sky-500" />
                            <span>{post.commentsCount}</span>
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Top Reels */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Top Reels
                </h4>
                <span className="text-[11px] text-zinc-400">{userReels.length} total</span>
              </div>

              {stats.topReels.length === 0 ? (
                <p className="text-xs text-zinc-400 py-6 text-center">
                  Publish reels to see video rankings.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {stats.topReels.map((reel, idx) => (
                    <button
                      key={reel.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenReel?.(userReels, reel.id, idx);
                      }}
                      className="w-full flex items-center gap-3 p-2 rounded-2xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors text-left cursor-pointer group"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-950 shrink-0 relative">
                        <MediaRenderer
                          mediaUrl={reel.mediaUrl}
                          mediaType={reel.mediaType}
                          visualVariant={reel.visualVariant}
                          cssFilter={reel.cssFilter}
                          aspectMode={reel.aspectMode}
                          alt={reel.caption}
                          isPlaying={false}
                        />
                        <span className="absolute inset-0 bg-black/40 flex items-center justify-center text-white">
                          <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate group-hover:underline">
                          {reel.caption || reel.audioLabel || 'Untitled reel'}
                        </p>
                        <div className="flex items-center gap-2.5 text-[11px] text-zinc-400 mt-0.5">
                          <span className="flex items-center gap-1">
                            <Eye className="w-3 h-3 text-red-500" />
                            <span>{formatCompactNumber(reel.viewsCount || 0)}</span>
                          </span>
                          <span className="flex items-center gap-1">
                            <Heart className="w-3 h-3 text-red-500" />
                            <span>{reel.likesCount}</span>
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
