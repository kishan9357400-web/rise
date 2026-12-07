import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Film,
  Grid3X3,
  Heart,
  Lock,
  MessageCircle,
  Play,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { PostItem, ReelItem, UserProfile } from '../types/rise';
import { Avatar } from './Avatar';
import { MediaRenderer } from './MediaRenderer';
import { BlueTickIcon, VerifiedBadge, hasUserBlueTick, isUserAdmin } from './VerifiedBadge';

interface UserProfileModalProps {
  currentUser: UserProfile;
  targetUser: UserProfile;
  posts: PostItem[];
  reels: ReelItem[];
  onClose: () => void;
  onToggleFollow: (user: UserProfile) => void;
  onStartConversation: (userId: string) => void;
  onToggleBlueTick: (user: UserProfile) => Promise<void>;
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
  onStartConversation,
  onToggleBlueTick,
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
  const targetHasBlueTick = hasUserBlueTick(targetUser);

  return (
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
                    <button
                      type="button"
                      onClick={() => onToggleFollow(targetUser)}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        targetUser.isFollowing
                          ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                          : 'bg-red-600 text-white hover:bg-red-700'
                      }`}
                    >
                      {targetUser.isFollowing ? 'Following' : 'Follow'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onStartConversation(targetUser.id);
                      }}
                      className="min-h-[40px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Message</span>
                    </button>
                  </div>
                </div>

                {/* Admin Blue Tick Control */}
                {viewerIsAdmin && !targetIsAdmin && (
                  <div className="rounded-2xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BlueTickIcon size="md" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-zinc-950 dark:text-zinc-50">
                          Blue Tick Verification
                        </p>
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                          {targetHasBlueTick
                            ? 'Verified badge is currently active across Rise'
                            : 'Not verified yet — grant a Blue Tick to this creator'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={targetHasBlueTick}
                      disabled={blueTickBusy}
                      onClick={() => void onToggleBlueTick(targetUser)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                        targetHasBlueTick
                          ? 'bg-sky-600 hover:bg-red-600 text-white'
                          : 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-sky-600 dark:hover:bg-sky-500 dark:hover:text-white'
                      }`}
                    >
                      <BlueTickIcon size="xs" />
                      <span>
                        {blueTickBusy
                          ? 'Updating...'
                          : targetHasBlueTick
                            ? 'Remove Blue Tick'
                            : 'Grant Blue Tick'}
                      </span>
                    </button>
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

                {/* Stats */}
                <div className="flex items-center gap-6 sm:gap-10 py-2 border-y border-zinc-100 dark:border-zinc-800/80">
                  <div>
                    <span className="font-display text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                      {userPosts.length}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1.5">Posts</span>
                  </div>
                  <div>
                    <span className="font-display text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                      {targetUser.followersCount.toLocaleString()}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1.5">Followers</span>
                  </div>
                  <div>
                    <span className="font-display text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                      {targetUser.followingCount.toLocaleString()}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1.5">Following</span>
                  </div>
                </div>

                <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {targetUser.bio || 'No bio added yet.'}
                </p>
              </div>
            </div>
          </section>

          {/* User Media Tabs */}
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
                        alt={post.caption}
                        className="group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-sm font-semibold">
                        <span className="flex items-center gap-1 tabular-nums">
                          <Heart className="w-4 h-4 fill-white" />
                          {post.likesCount}
                        </span>
                        <span className="flex items-center gap-1 tabular-nums">
                          <MessageCircle className="w-4 h-4 fill-white" />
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
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-3 text-white pointer-events-none">
                        <p className="text-xs line-clamp-2 font-medium">{reel.caption}</p>
                        <span className="text-[11px] text-zinc-300 mt-1 tabular-nums">
                          {reel.likesCount.toLocaleString()} likes
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              ))}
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
    </div>
  );
};
