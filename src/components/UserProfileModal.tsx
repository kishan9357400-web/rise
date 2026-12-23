import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Eye,
  Film,
  Grid3X3,
  Heart,
  Lock,
  MessageCircle,
  Play,
  Send,
  Share2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { dbService } from '../services/dbService';
import { PostItem, ReelItem, UserProfile, VerificationTick } from '../types/rise';
import { formatCompactNumber, formatViewsLabel } from '../utils/formatters';
import { canMessageUser } from '../utils/privacy';
import { Avatar } from './Avatar';
import { MediaRenderer } from './MediaRenderer';
import {
  BlueTickIcon,
  SilverTickIcon,
  VerifiedBadge,
  getUserVerificationTick,
  isUserAdmin,
} from './VerifiedBadge';

interface UserProfileModalProps {
  currentUser: UserProfile;
  targetUser: UserProfile;
  posts: PostItem[];
  reels: ReelItem[];
  onClose: () => void;
  onToggleFollow: (user: UserProfile) => void;
  onRequestFollow?: (user: UserProfile) => void;
  onCancelFollowRequest?: (user: UserProfile) => void;
  onOpenFollowList?: (user: UserProfile, listType: 'followers' | 'following') => void;
  onStartConversation: (userId: string) => void;
  onSetVerificationTick: (user: UserProfile, tick: VerificationTick) => Promise<void>;
  blueTickBusy?: boolean;
  blueTickError?: string;
  onToggleLikePost: (post: PostItem) => void;
  onToggleSavePost: (post: PostItem) => void;
  onOpenPostComments: (post: PostItem) => void;
  onSharePost?: (post: PostItem) => void;
  onRecordPostView?: (postId: string) => void;
  onOpenReel?: (reelsList: ReelItem[], selectedReelId: string, selectedIndex: number) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  currentUser,
  targetUser,
  posts,
  reels,
  onClose,
  onToggleFollow,
  onRequestFollow,
  onCancelFollowRequest,
  onOpenFollowList,
  onStartConversation,
  onSetVerificationTick,
  blueTickBusy = false,
  blueTickError = '',
  onToggleLikePost,
  onToggleSavePost,
  onOpenPostComments,
  onSharePost,
  onRecordPostView,
  onOpenReel,
}) => {
  const [activeTab, setActiveTab] = useState<'posts' | 'reels'>('posts');
  const [previewPostId, setPreviewPostId] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser.id && targetUser.id && currentUser.id !== targetUser.id) {
      void dbService.recordProfileVisit(currentUser.id, targetUser.id);
    }
  }, [currentUser.id, targetUser.id]);

  const userPosts = useMemo(
    () => posts.filter((p) => p.authorId === targetUser.id),
    [posts, targetUser.id]
  );
  const userReels = useMemo(
    () => reels.filter((r) => r.authorId === targetUser.id),
    [reels, targetUser.id]
  );
  const previewPost = useMemo(
    () => posts.find((p) => p.id === previewPostId) || null,
    [posts, previewPostId]
  );

  const viewerIsAdmin = isUserAdmin(currentUser);
  const targetIsAdmin = isUserAdmin(targetUser);
  const targetTick = getUserVerificationTick(targetUser);
  const dmPermission = canMessageUser(currentUser, targetUser);

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-3xl bg-zinc-50 dark:bg-zinc-950 sm:border border-zinc-200 dark:border-zinc-800 sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50 truncate">
                @{targetUser.username}
              </span>
              <VerifiedBadge user={targetUser} size="sm" />
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="min-h-[38px] min-w-[38px] rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Profile Header Card */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start gap-5">
              <Avatar user={targetUser} size="xl" showOnline className="self-start" />

              <div className="flex-1 min-w-0 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50">
                        {targetUser.displayName}
                      </h2>
                      <VerifiedBadge user={targetUser} size="lg" />
                      {targetUser.badge && targetIsAdmin && (
                        <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold tracking-wide bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-400/40">
                          {targetUser.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
                      <span>@{targetUser.username}</span>
                      {targetUser.isPrivate && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                          <Lock className="w-3 h-3" />
                          <span>Private</span>
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {!isUserAdmin(targetUser) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (targetUser.isFollowing) {
                            onToggleFollow(targetUser);
                          } else if (targetUser.hasPendingFollowRequest) {
                            onCancelFollowRequest?.(targetUser);
                          } else if (targetUser.isPrivate && targetUser.requireFollowApproval !== false) {
                            onRequestFollow?.(targetUser);
                          } else {
                            onToggleFollow(targetUser);
                          }
                        }}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                          targetUser.isFollowing
                            ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                            : targetUser.hasPendingFollowRequest
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60'
                              : 'bg-red-600 text-white hover:bg-red-700 shadow-sm'
                        }`}
                      >
                        {targetUser.isFollowing ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Following</span>
                          </>
                        ) : targetUser.hasPendingFollowRequest ? (
                          <span>Requested</span>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>
                              {targetUser.isPrivate && targetUser.requireFollowApproval !== false
                                ? 'Request to Follow'
                                : 'Follow'}
                            </span>
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!dmPermission.allowed}
                      title={dmPermission.reason || 'Send message'}
                      onClick={() => {
                        if (!dmPermission.allowed) return;
                        onClose();
                        onStartConversation(targetUser.id);
                      }}
                      className="min-h-[40px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Message</span>
                    </button>
                  </div>
                </div>

                {/* Admin Verification Control (Blue / Silver / None) */}
                {viewerIsAdmin && !targetIsAdmin && (
                  <div
                    className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      targetTick === 'silver'
                        ? 'border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-900/50'
                        : 'border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/25'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {targetTick === 'silver' ? (
                        <SilverTickIcon size="md" />
                      ) : (
                        <BlueTickIcon size="md" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-zinc-950 dark:text-zinc-50">
                          Creator Verification Badge
                        </p>
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                          {targetTick === 'silver'
                            ? 'Silver Tick (Special / VIP Verified) is active'
                            : targetTick === 'blue'
                              ? 'Blue Tick (Standard Verified) is active'
                              : 'Not verified yet — assign a Blue or Silver Tick'}
                        </p>
                      </div>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label={`Verification badge for @${targetUser.username}`}
                      className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/90 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shrink-0 self-start sm:self-auto"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={targetTick === 'none'}
                        disabled={blueTickBusy}
                        onClick={() => {
                          if (targetTick !== 'none') {
                            void onSetVerificationTick(targetUser, 'none');
                          }
                        }}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          targetTick === 'none'
                            ? 'bg-zinc-900 dark:bg-zinc-800 text-white shadow-sm'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                        }`}
                      >
                        {blueTickBusy && targetTick !== 'none' ? '...' : 'Remove'}
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={targetTick === 'blue'}
                        disabled={blueTickBusy}
                        onClick={() => {
                          if (targetTick !== 'blue') {
                            void onSetVerificationTick(targetUser, 'blue');
                          }
                        }}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                          targetTick === 'blue'
                            ? 'bg-sky-600 text-white shadow-sm'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-sky-500/10 hover:text-sky-600'
                        }`}
                      >
                        <BlueTickIcon size="xs" />
                        <span>Blue</span>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={targetTick === 'silver'}
                        disabled={blueTickBusy}
                        onClick={() => {
                          if (targetTick !== 'silver') {
                            void onSetVerificationTick(targetUser, 'silver');
                          }
                        }}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                          targetTick === 'silver'
                            ? 'bg-gradient-to-r from-slate-700 via-slate-600 to-slate-800 text-white shadow-sm ring-1 ring-slate-300/60'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-slate-500/15 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <SilverTickIcon size="xs" />
                        <span>Silver VIP</span>
                      </button>
                    </div>
                  </div>
                )}

                {blueTickError && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{blueTickError}</span>
                  </div>
                )}

                {/* Stats Counters (Clickable Followers / Following) */}
                <div className="flex items-center gap-6 sm:gap-10 py-2 border-y border-zinc-100 dark:border-zinc-800/80">
                  <div>
                    <span className="font-display text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                      {userPosts.length}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1.5">Posts</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (targetUser.isPrivate && !targetUser.isFollowing && !viewerIsAdmin && currentUser.id !== targetUser.id) return;
                      onOpenFollowList?.(targetUser, 'followers');
                    }}
                    className={`text-left ${
                      !targetUser.isPrivate || targetUser.isFollowing || viewerIsAdmin || currentUser.id === targetUser.id
                        ? 'cursor-pointer hover:opacity-85'
                        : 'cursor-default'
                    }`}
                  >
                    <span className="font-display text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50 hover:underline">
                      {targetUser.followersCount.toLocaleString()}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1.5">Followers</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (targetUser.isPrivate && !targetUser.isFollowing && !viewerIsAdmin && currentUser.id !== targetUser.id) return;
                      onOpenFollowList?.(targetUser, 'following');
                    }}
                    className={`text-left ${
                      !targetUser.isPrivate || targetUser.isFollowing || viewerIsAdmin || currentUser.id === targetUser.id
                        ? 'cursor-pointer hover:opacity-85'
                        : 'cursor-default'
                    }`}
                  >
                    <span className="font-display text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50 hover:underline">
                      {targetUser.followingCount.toLocaleString()}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1.5">Following</span>
                  </button>
                </div>

                <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {targetUser.bio || 'No bio added yet.'}
                </p>
              </div>
            </div>
          </section>

          {/* Private Account Lock Screen OR Media Tabs */}
          {targetUser.isPrivate &&
          !targetUser.isFollowing &&
          !viewerIsAdmin &&
          currentUser.id !== targetUser.id ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-10 sm:p-14 text-center space-y-3 shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center mx-auto">
                <Lock className="w-7 h-7" />
              </div>
              <p className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">
                This Account is Private
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
                Follow this creator to see their posts and reels.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setActiveTab('posts')}
                  className={`min-h-[42px] px-4 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                    activeTab === 'posts'
                      ? 'border-red-600 text-zinc-950 dark:text-white'
                      : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Grid3X3 className="w-4 h-4" />
                  <span>Posts ({userPosts.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reels')}
                  className={`min-h-[42px] px-4 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                    activeTab === 'reels'
                      ? 'border-red-600 text-zinc-950 dark:text-white'
                      : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Film className="w-4 h-4" />
                  <span>Reels ({userReels.length})</span>
                </button>
              </div>

              {activeTab === 'posts' &&
                (userPosts.length === 0 ? (
                  <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center">
                    <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      No posts published yet
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                    {userPosts.map((post) => (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => {
                          setPreviewPostId(post.id);
                          onRecordPostView?.(post.id);
                        }}
                        className="group relative aspect-square rounded-xl sm:rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                      >
                        <MediaRenderer
                          mediaUrl={post.mediaUrl}
                          mediaType={post.mediaType}
                          visualVariant={post.visualVariant}
                          cssFilter={post.cssFilter}
                          alt={post.caption}
                          className="group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3 text-white text-xs font-semibold">
                          <span className="flex items-center gap-1 tabular-nums">
                            <Eye className="w-3.5 h-3.5" />
                            {formatCompactNumber(post.viewsCount || 0)}
                          </span>
                          <span className="flex items-center gap-1 tabular-nums">
                            <Heart className="w-3.5 h-3.5 fill-white" />
                            {post.likesCount}
                          </span>
                          <span className="flex items-center gap-1 tabular-nums">
                            <MessageCircle className="w-3.5 h-3.5 fill-white" />
                            {post.commentsCount}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                ))}

              {activeTab === 'reels' &&
                (userReels.length === 0 ? (
                  <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center">
                    <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      No reels published yet
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                    {userReels.map((reel, idx) => (
                      <button
                        key={reel.id}
                        type="button"
                        onClick={() => onOpenReel?.(userReels, reel.id, idx)}
                        aria-label={`Play reel: ${reel.caption || 'Reel'}`}
                        className="group relative aspect-[9/14] rounded-xl sm:rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                      >
                        <MediaRenderer
                          mediaUrl={reel.mediaUrl}
                          mediaType={reel.mediaType}
                          visualVariant={reel.visualVariant}
                          cssFilter={reel.cssFilter}
                          aspectMode={reel.aspectMode}
                          alt={reel.caption}
                          isPlaying={false}
                          className="group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute top-2.5 left-2.5 w-7 h-7 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center pointer-events-none">
                          <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                        </span>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent flex flex-col justify-end p-3 text-white pointer-events-none">
                          <p className="text-xs line-clamp-2 font-medium">{reel.caption}</p>
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-zinc-300 tabular-nums">
                            <span className="flex items-center gap-1 font-semibold text-white">
                              <Eye className="w-3 h-3 text-red-400" />
                              {formatViewsLabel(reel.viewsCount || 0)}
                            </span>
                            <span>·</span>
                            <span>{reel.likesCount.toLocaleString()} likes</span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>

      {/* Nested Post Detail Modal */}
      {previewPost && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewPostId(null)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-[4/3] bg-zinc-950 relative">
              <MediaRenderer
                mediaUrl={previewPost.mediaUrl}
                mediaType={previewPost.mediaType}
                visualVariant={previewPost.visualVariant}
                cssFilter={previewPost.cssFilter}
                alt={previewPost.caption}
                videoControls
              />
              <button
                type="button"
                onClick={() => setPreviewPostId(null)}
                aria-label="Close post preview"
                className="absolute top-3 right-3 min-h-[38px] min-w-[38px] rounded-full bg-black/55 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                {previewPost.caption}
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleLikePost(previewPost)}
                    className="min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        previewPost.isLiked ? 'text-red-600 fill-red-600' : ''
                      }`}
                    />
                    <span className="tabular-nums">{previewPost.likesCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewPostId(null);
                      onClose();
                      onOpenPostComments(previewPost);
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span className="tabular-nums">{previewPost.commentsCount}</span>
                  </button>
                  {onSharePost && (
                    <button
                      type="button"
                      onClick={() => onSharePost(previewPost)}
                      aria-label="Share post"
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onToggleSavePost(previewPost)}
                  aria-label="Toggle save"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center cursor-pointer"
                >
                  <Bookmark
                    className={`w-4 h-4 ${
                      previewPost.isSaved ? 'text-red-600 fill-red-600' : ''
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
