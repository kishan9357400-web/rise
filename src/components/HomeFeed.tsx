import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Eye,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Plus,
  Send,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PostItem, StoryItem, UserProfile } from '../types/rise';
import { formatViewsLabel } from '../utils/formatters';
import { canCommentOnAuthor } from '../utils/privacy';
import { Avatar } from './Avatar';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MediaRenderer } from './MediaRenderer';
import { VerifiedBadge, isUserAdmin } from './VerifiedBadge';

interface HomeFeedProps {
  currentUser: UserProfile;
  users: UserProfile[];
  posts: PostItem[];
  stories: StoryItem[];
  onOpenStory: (index: number) => void;
  onOpenCreatePost: () => void;
  onOpenCreateStory: () => void;
  onOpenCameraStudio?: () => void;
  onSeedShowcase: () => void;
  isSeeding?: boolean;
  onToggleLike: (post: PostItem) => void;
  onDoubleTapLike: (post: PostItem) => void;
  onToggleSave: (post: PostItem) => void;
  onOpenComments: (post: PostItem) => void;
  onSharePost: (post: PostItem) => void;
  onAddInlineComment: (post: PostItem, text: string) => void;
  onToggleFollow: (user: UserProfile) => void;
  onOpenUserDM: (userId: string) => void;
  onSelectProfileTab: () => void;
  onOpenUserProfile?: (userId: string) => void;
  onDeletePost: (post: PostItem) => Promise<void>;
}

export const HomeFeed: React.FC<HomeFeedProps> = ({
  currentUser,
  users,
  posts,
  stories,
  onOpenStory,
  onOpenCreatePost,
  onOpenCreateStory,
  onOpenCameraStudio,
  onSeedShowcase,
  isSeeding = false,
  onToggleLike,
  onDoubleTapLike,
  onToggleSave,
  onOpenComments,
  onSharePost,
  onAddInlineComment,
  onToggleFollow,
  onOpenUserDM,
  onSelectProfileTab,
  onOpenUserProfile,
  onDeletePost,
}) => {
  const [heartBurstId, setHeartBurstId] = useState<string | null>(null);
  const [inlineDrafts, setInlineDrafts] = useState<Record<string, string>>({});
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [pendingDeletePost, setPendingDeletePost] = useState<PostItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [playingAudioPostId, setPlayingAudioPostId] = useState<string | null>(null);
  const feedAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingStartSecRef = useRef<number>(0);
  const lastTapRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const audio = feedAudioRef.current;
    return () => {
      audio?.pause();
    };
  }, []);

  const handleToggleAudio = (post: PostItem) => {
    if (!post.musicUrl) return;
    if (playingAudioPostId === post.id) {
      feedAudioRef.current?.pause();
      setPlayingAudioPostId(null);
    } else if (feedAudioRef.current) {
      const startSec = Math.max(0, post.musicStartSec || 0);
      pendingStartSecRef.current = startSec;
      if (feedAudioRef.current.src !== post.musicUrl) {
        feedAudioRef.current.src = post.musicUrl;
      }
      if (feedAudioRef.current.readyState >= 1) {
        const dur = feedAudioRef.current.duration;
        feedAudioRef.current.currentTime =
          Number.isFinite(dur) && dur > 0 ? Math.min(startSec, Math.max(0, dur - 0.5)) : startSec;
      }
      feedAudioRef.current
        .play()
        .then(() => setPlayingAudioPostId(post.id))
        .catch(() => setPlayingAudioPostId(null));
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeletePost) return;
    setDeleteError('');
    setIsDeleting(true);
    try {
      await onDeletePost(pendingDeletePost);
      setPendingDeletePost(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete post.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleMediaTap = (post: PostItem) => {
    const now = Date.now();
    const last = lastTapRef.current[post.id] || 0;
    if (now - last < 320) {
      onDoubleTapLike(post);
      setHeartBurstId(post.id);
      window.setTimeout(() => setHeartBurstId(null), 650);
    }
    lastTapRef.current[post.id] = now;
  };

  const suggestedCreators = users.filter((u) => u.id !== currentUser.id).slice(0, 4);
  const hasActiveOwnStory = stories.some((s) => s.userId === currentUser.id);

  const visiblePosts = useMemo(() => {
    const userMap = new Map(users.map((u) => [u.id, u]));
    const viewerIsAdmin = isUserAdmin(currentUser);
    return posts.filter((p) => {
      if (p.authorId === currentUser.id || viewerIsAdmin) return true;
      const author = userMap.get(p.authorId);
      if (!author) return true;
      if (!author.isPrivate) return true;
      return Boolean(author.isFollowing);
    });
  }, [currentUser, posts, users]);

  return (
    <div className="max-w-5xl mx-auto px-0 sm:px-6 py-4 sm:py-6 grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      {/* Main Feed Column */}
      <div className="xl:col-span-8 max-w-[540px] w-full mx-auto space-y-5">
        {/* Stories Strip */}
        <section
          aria-label="Stories"
          className="bg-white dark:bg-zinc-900 sm:border border-zinc-200 dark:border-zinc-800 sm:rounded-2xl px-3 py-3.5"
        >
          <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar">
            {/* User Story slot: opens Photo Studio directly if user has no active story */}
            <button
              type="button"
              onClick={() => {
                if (!hasActiveOwnStory && onOpenCameraStudio) {
                  onOpenCameraStudio();
                } else {
                  onOpenCreateStory();
                }
              }}
              className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded-xl py-0.5"
            >
              <div className="relative">
                <Avatar user={currentUser} size="md" />
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-red-600 text-white ring-2 ring-white dark:ring-zinc-900 flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5" />
                </span>
              </div>
              <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 truncate w-full text-center">
                Add story
              </span>
            </button>

            {stories.map((story, index) => {
              const author = users.find((u) => u.id === story.userId) || {
                id: story.userId,
                username: story.username || 'creator',
                displayName: story.displayName || 'Creator',
                avatarUrl: story.avatarUrl,
                avatarColor: story.avatarColor,
                badge: story.badge,
              };
              const isOwn = author.id === currentUser.id;
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => onOpenStory(index)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded-xl py-0.5"
                >
                  <Avatar
                    user={author}
                    size="md"
                    ring={story.viewed ? 'seen' : 'unseen'}
                    className="group-hover:scale-105 transition-transform duration-150"
                  />
                  <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 w-full flex items-center justify-center gap-0.5">
                    <span className="truncate">{isOwn ? 'Your story' : author.username}</span>
                    <VerifiedBadge user={author} size="xs" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Feed Posts or Empty State */}
        {visiblePosts.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
                Your Firestore feed is ready
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
                Publish your first post or load a starter showcase directly into Cloud Firestore.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenCreatePost}
                className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Create First Post
              </button>
              <button
                type="button"
                onClick={onSeedShowcase}
                disabled={isSeeding}
                className="min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isSeeding ? 'Loading showcase...' : 'Load Showcase Feed'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {visiblePosts.map((post) => {
              const matchedUser = users.find((u) => u.id === post.authorId);
              const author: UserProfile = matchedUser || {
                id: post.authorId,
                username: post.authorUsername || 'creator',
                displayName: post.authorDisplayName || 'Creator',
                email: '',
                avatarUrl: post.authorAvatarUrl,
                avatarColor: post.authorAvatarColor || '#DC2626',
                bio: '',
                badge: post.authorBadge,
                isVerified: post.authorVerified,
                followersCount: 0,
                followingCount: 0,
                postsCount: 0,
                isFollowing: false,
              };
              const followTarget = matchedUser || author;
              const commentPermission = canCommentOnAuthor(currentUser, followTarget);
              const draft = inlineDrafts[post.id] || '';
              const aspectClass =
                post.aspectRatio === 'landscape'
                  ? 'aspect-[4/3]'
                  : post.aspectRatio === 'portrait'
                    ? 'aspect-[4/5]'
                    : 'aspect-square';

              return (
                <article
                  key={post.id}
                  className="bg-white dark:bg-zinc-900 border-y sm:border border-zinc-200 dark:border-zinc-800 sm:rounded-2xl overflow-hidden"
                >
                  {/* Post Header */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile?.(author.id)}
                      className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                    >
                      <Avatar user={author} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate group-hover:underline">
                            {author.username}
                          </span>
                          <VerifiedBadge user={author} size="sm" />
                          {author.badge && isUserAdmin(author) && (
                            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold truncate">
                              · {author.badge}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {post.location && (
                            <>
                              <span className="truncate">{post.location}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="shrink-0">{post.createdAt}</span>
                          {post.audioLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-medium truncate max-w-[130px]">
                                <Music2 className="w-3 h-3 text-red-500 shrink-0" />
                                <span className="truncate">{post.audioLabel}</span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    {post.authorId === currentUser.id ? (
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuPostId((prev) => (prev === post.id ? null : post.id))
                          }
                          aria-label="Post options"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="w-5 h-5" />
                        </button>
                        {openMenuPostId === post.id && (
                          <div className="absolute right-0 mt-1 w-40 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg py-1 z-30">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuPostId(null);
                                setDeleteError('');
                                setPendingDeletePost(post);
                              }}
                              className="w-full px-3.5 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete post</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleFollow(followTarget)}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          followTarget.isFollowing
                            ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                            : 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                        }`}
                      >
                        {followTarget.isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>

                  {/* Post Media */}
                  <div
                    onClick={() => handleMediaTap(post)}
                    className={`relative w-full ${aspectClass} bg-zinc-950 overflow-hidden cursor-pointer select-none`}
                  >
                    <MediaRenderer
                      mediaUrl={post.mediaUrl}
                      mediaType={post.mediaType}
                      visualVariant={post.visualVariant}
                      cssFilter={post.cssFilter}
                      alt={post.caption}
                      videoControls
                    />

                    {post.audioLabel && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (post.musicUrl) {
                            handleToggleAudio(post);
                          }
                        }}
                        aria-label={
                          post.musicUrl
                            ? playingAudioPostId === post.id
                              ? 'Pause track'
                              : 'Play track'
                            : post.audioLabel
                        }
                        className="absolute bottom-3 left-3 z-10 max-w-[80%] px-2.5 py-1.5 rounded-full bg-black/65 hover:bg-black/80 backdrop-blur-md border border-white/15 text-white text-[11px] font-semibold flex items-center gap-1.5 shadow-lg transition-transform active:scale-95 cursor-pointer"
                      >
                        <Music2
                          className={`w-3 h-3 shrink-0 ${
                            playingAudioPostId === post.id
                              ? 'text-red-400 animate-spin'
                              : 'text-red-400'
                          }`}
                        />
                        <span className="truncate">{post.audioLabel}</span>
                        {post.musicUrl && (
                          <span className="text-[10px] text-zinc-300 font-normal shrink-0">
                            {playingAudioPostId === post.id ? 'Playing' : 'Play'}
                          </span>
                        )}
                      </button>
                    )}

                    {/* Double-tap Crimson Heart Burst */}
                    {heartBurstId === post.id && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <Heart className="w-20 h-20 text-red-500 fill-red-500 drop-shadow-xl animate-ping" />
                      </div>
                    )}
                  </div>

                  {/* Action Row */}
                  <div className="px-4 pt-3 pb-1 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleLike(post)}
                        aria-label={post.isLiked ? 'Unlike post' : 'Like post'}
                        className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Heart
                          className={`w-6 h-6 transition-transform active:scale-125 ${
                            post.isLiked
                              ? 'text-red-600 fill-red-600'
                              : 'text-zinc-800 dark:text-zinc-200'
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenComments(post)}
                        aria-label="Open comments"
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-6 h-6" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onSharePost(post)}
                        aria-label="Share post"
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer"
                      >
                        <Share2 className="w-5 h-5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleSave(post)}
                      aria-label={post.isSaved ? 'Remove bookmark' : 'Save post'}
                      className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <Bookmark
                        className={`w-6 h-6 ${
                          post.isSaved
                            ? 'text-zinc-950 dark:text-white fill-zinc-950 dark:fill-white'
                            : 'text-zinc-800 dark:text-zinc-200'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Likes, Views & Caption */}
                  <div className="px-4 pb-3 space-y-1.5">
                    <div className="flex items-center justify-between text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                      <span>
                        {post.likesCount.toLocaleString()} {post.likesCount === 1 ? 'like' : 'likes'}
                      </span>
                      <span className="text-xs text-zinc-400 font-normal flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5 text-zinc-400" />
                        <span>{formatViewsLabel(post.viewsCount || 0)}</span>
                      </span>
                    </div>

                    <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile?.(author.id)}
                        className="inline-flex items-center gap-1 font-semibold text-zinc-950 dark:text-zinc-50 mr-1.5 hover:underline align-baseline cursor-pointer"
                      >
                        <span>{author.username}</span>
                        <VerifiedBadge user={author} size="xs" />
                      </button>
                      {post.caption}
                    </p>

                    {post.commentsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenComments(post)}
                        className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors cursor-pointer pt-0.5"
                      >
                        View all {post.commentsCount}{' '}
                        {post.commentsCount === 1 ? 'comment' : 'comments'}
                      </button>
                    )}

                    {/* Quick inline comment */}
                    {commentPermission.allowed ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!draft.trim()) return;
                          onAddInlineComment(post, draft);
                          setInlineDrafts((prev) => ({ ...prev, [post.id]: '' }));
                        }}
                        className="pt-2 mt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={draft}
                          onChange={(e) =>
                            setInlineDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder="Add a comment..."
                          className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none py-1"
                        />
                        {draft.trim() && (
                          <button
                            type="submit"
                            className="text-xs font-semibold text-red-600 hover:text-red-700 px-2 py-1 cursor-pointer"
                          >
                            Post
                          </button>
                        )}
                      </form>
                    ) : (
                      <p className="pt-2 mt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-xs text-zinc-400">
                        {commentPermission.reason}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Right Rail */}
      <aside className="hidden xl:block xl:col-span-4 sticky top-6 space-y-6">
        {/* Signed-in Profile Card */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onSelectProfileTab}
            className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
          >
            <Avatar user={currentUser} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                  {currentUser.username}
                </p>
                <VerifiedBadge user={currentUser} size="xs" />
                {currentUser.badge && isUserAdmin(currentUser) && (
                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    · {currentUser.badge}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {currentUser.displayName}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={onSelectProfileTab}
            className="text-xs font-semibold text-red-600 hover:text-red-700 whitespace-nowrap cursor-pointer"
          >
            Profile
          </button>
        </div>

        {/* Suggested Creators */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
              Creators on Rise
            </h2>
            <span className="text-xs text-zinc-400">Community</span>
          </div>

          {suggestedCreators.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Other Rise creators who sign in will appear here so you can follow or message them.
            </p>
          ) : (
            <div className="space-y-3.5">
              {suggestedCreators.map((creator) => (
                <div key={creator.id} className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile?.(creator.id)}
                    className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                  >
                    <Avatar user={creator} size="sm" showOnline />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate group-hover:underline">
                          {creator.username}
                        </p>
                        <VerifiedBadge user={creator} size="xs" />
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {isUserAdmin(creator) ? (creator.badge || 'Admin') : creator.displayName}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenUserDM(creator.id)}
                      aria-label={`Message ${creator.displayName}`}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFollow(creator)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        creator.isFollowing
                          ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                          : 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-red-600 dark:hover:bg-red-600 dark:hover:text-white'
                      }`}
                    >
                      {creator.isFollowing ? 'Following' : 'Follow'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

      <ConfirmDeleteModal
        isOpen={Boolean(pendingDeletePost)}
        title="Delete this post?"
        description="This post will be removed from your feed and profile permanently."
        isDeleting={isDeleting}
        error={deleteError}
        onCancel={() => {
          setPendingDeletePost(null);
          setDeleteError('');
        }}
        onConfirm={() => void handleConfirmDelete()}
      />

      <audio
        ref={feedAudioRef}
        onLoadedMetadata={() => {
          const audio = feedAudioRef.current;
          if (!audio) return;
          const startSec = pendingStartSecRef.current;
          if (startSec > 0) {
            const dur = audio.duration;
            audio.currentTime =
              Number.isFinite(dur) && dur > 0 ? Math.min(startSec, Math.max(0, dur - 0.5)) : startSec;
          }
        }}
        onEnded={() => setPlayingAudioPostId(null)}
        onPause={() => {
          if (feedAudioRef.current?.ended) setPlayingAudioPostId(null);
        }}
        className="hidden"
      />
    </div>
  );
};
