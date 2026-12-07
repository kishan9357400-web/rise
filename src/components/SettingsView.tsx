import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Bookmark,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  Film,
  Heart,
  HelpCircle,
  Info,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { AccountType, PostItem, ReelItem, UserProfile } from '../types/rise';
import { MediaRenderer } from './MediaRenderer';

type SettingsSubView =
  | 'main'
  | 'liked'
  | 'saved'
  | 'history'
  | 'help'
  | 'about';

interface SettingsViewProps {
  currentUser: UserProfile;
  posts: PostItem[];
  reels: ReelItem[];
  viewedPostIds: string[];
  onBack: () => void;
  onOpenEditProfile: () => void;
  onUpdateAccountType: (accountType: AccountType) => Promise<void>;
  onTogglePrivacy: (isPrivate: boolean) => Promise<void>;
  onToggleNotifications: (enabled: boolean) => Promise<void>;
  onToggleLikePost: (post: PostItem) => void;
  onToggleSavePost: (post: PostItem) => void;
  onToggleSaveReel: (reel: ReelItem) => void;
  onOpenPostPreview: (post: PostItem) => void;
  onOpenReelPreview?: (reelsList: ReelItem[], selectedReelId: string, selectedIndex: number) => void;
  onClearHistory: () => Promise<void>;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  posts,
  reels,
  viewedPostIds,
  onBack,
  onOpenEditProfile,
  onUpdateAccountType,
  onTogglePrivacy,
  onToggleNotifications,
  onToggleLikePost,
  onToggleSavePost,
  onToggleSaveReel,
  onOpenPostPreview,
  onOpenReelPreview,
  onClearHistory,
  onLogout,
}) => {
  const [subView, setSubView] = useState<SettingsSubView>('main');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusError, setStatusError] = useState('');

  const accountType: AccountType = currentUser.accountType || 'personal';
  const isPrivate = Boolean(currentUser.isPrivate);
  const notificationsEnabled = currentUser.notificationsEnabled !== false;

  const myPosts = useMemo(
    () => posts.filter((p) => p.authorId === currentUser.id),
    [currentUser.id, posts]
  );
  const myReels = useMemo(
    () => reels.filter((r) => r.authorId === currentUser.id),
    [currentUser.id, reels]
  );

  const likedPosts = useMemo(() => posts.filter((p) => p.isLiked), [posts]);
  const savedPosts = useMemo(() => posts.filter((p) => p.isSaved), [posts]);
  const savedReels = useMemo(() => reels.filter((r) => r.isSaved), [reels]);

  const historyPosts = useMemo(() => {
    const map = new Map(posts.map((p) => [p.id, p]));
    return viewedPostIds
      .map((id) => map.get(id))
      .filter((item): item is PostItem => Boolean(item));
  }, [posts, viewedPostIds]);

  const professionalStats = useMemo(() => {
    const postInteractions = myPosts.reduce(
      (sum, p) => sum + p.likesCount + p.commentsCount,
      0
    );
    const reelInteractions = myReels.reduce(
      (sum, r) => sum + r.likesCount + r.commentsCount,
      0
    );
    const interactions30d = postInteractions + reelInteractions;
    const views30d =
      myPosts.length === 0 && myReels.length === 0 && viewedPostIds.length === 0
        ? 0
        : interactions30d + viewedPostIds.length + myPosts.length + myReels.length;
    return {
      views30d,
      interactions30d,
    };
  }, [myPosts, myReels, viewedPostIds.length]);

  const runSettingMutation = async (key: string, fn: () => Promise<void>) => {
    setStatusError('');
    setBusyKey(key);
    try {
      await fn();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to update setting.');
    } finally {
      setBusyKey(null);
    }
  };

  if (subView === 'liked') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        <SubHeader
          title="Liked Posts"
          subtitle={`${likedPosts.length} ${likedPosts.length === 1 ? 'post' : 'posts'}`}
          onBack={() => setSubView('main')}
        />
        {likedPosts.length === 0 ? (
          <EmptyActivity
            icon={<Heart className="w-6 h-6" />}
            title="No liked posts yet"
            description="Double-tap or tap the heart icon on posts in your feed to see them here."
          />
        ) : (
          <div className="space-y-3">
            {likedPosts.map((post) => (
              <div
                key={post.id}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 flex items-center gap-3.5"
              >
                <button
                  type="button"
                  onClick={() => onOpenPostPreview(post)}
                  className="w-16 h-16 rounded-xl overflow-hidden bg-zinc-950 shrink-0 cursor-pointer"
                >
                  <MediaRenderer
                    mediaUrl={post.mediaUrl}
                    mediaType={post.mediaType}
                    visualVariant={post.visualVariant}
                    alt={post.caption}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPostPreview(post)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                    @{post.authorUsername || 'creator'}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2 mt-0.5">
                    {post.caption}
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-1">
                    {post.likesCount} likes · {post.createdAt}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLikePost(post)}
                  aria-label="Unlike post"
                  className="min-h-[38px] px-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Heart className="w-3.5 h-3.5 fill-current" />
                  <span>Liked</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (subView === 'saved') {
    const totalSaved = savedPosts.length + savedReels.length;
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        <SubHeader
          title="Saved Items"
          subtitle={`${totalSaved} ${totalSaved === 1 ? 'item' : 'items'}`}
          onBack={() => setSubView('main')}
        />
        {totalSaved === 0 ? (
          <EmptyActivity
            icon={<Bookmark className="w-6 h-6" />}
            title="No saved items yet"
            description="Bookmark posts or reels to revisit them quickly in Saved Items."
          />
        ) : (
          <div className="space-y-3">
            {savedPosts.map((post) => (
              <div
                key={`saved_post_${post.id}`}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 flex items-center gap-3.5"
              >
                <button
                  type="button"
                  onClick={() => onOpenPostPreview(post)}
                  className="w-16 h-16 rounded-xl overflow-hidden bg-zinc-950 shrink-0 cursor-pointer"
                >
                  <MediaRenderer
                    mediaUrl={post.mediaUrl}
                    mediaType={post.mediaType}
                    visualVariant={post.visualVariant}
                    alt={post.caption}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPostPreview(post)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                    @{post.authorUsername || 'creator'} · Post
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2 mt-0.5">
                    {post.caption}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSavePost(post)}
                  aria-label="Remove saved post"
                  className="min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5 fill-current" />
                  <span>Saved</span>
                </button>
              </div>
            ))}
            {savedReels.map((reel, idx) => (
              <div
                key={`saved_reel_${reel.id}`}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 flex items-center gap-3.5"
              >
                <button
                  type="button"
                  onClick={() => onOpenReelPreview?.(savedReels, reel.id, idx)}
                  aria-label={`Play saved reel: ${reel.caption || 'Reel'}`}
                  className="w-16 h-16 rounded-xl overflow-hidden bg-zinc-950 relative shrink-0 cursor-pointer"
                >
                  <MediaRenderer
                    mediaUrl={reel.mediaUrl}
                    mediaType={reel.mediaType}
                    visualVariant={reel.visualVariant}
                    cssFilter={reel.cssFilter}
                    aspectMode={reel.aspectMode}
                    alt={reel.caption}
                    isPlaying={false}
                  />
                  <span className="absolute top-1 right-1 w-5 h-5 rounded bg-black/60 text-white flex items-center justify-center pointer-events-none">
                    <Film className="w-3 h-3" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenReelPreview?.(savedReels, reel.id, idx)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                    @{reel.authorUsername || 'creator'} · Reel
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2 mt-0.5">
                    {reel.caption}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSaveReel(reel)}
                  aria-label="Remove saved reel"
                  className="min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5 fill-current" />
                  <span>Saved</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (subView === 'history') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <SubHeader
            title="Watch & Post History"
            subtitle={`${historyPosts.length} recently viewed`}
            onBack={() => setSubView('main')}
          />
          {historyPosts.length > 0 && (
            <button
              type="button"
              disabled={busyKey === 'clearHistory'}
              onClick={() => void runSettingMutation('clearHistory', onClearHistory)}
              className="min-h-[38px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold text-red-600 flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{busyKey === 'clearHistory' ? 'Clearing...' : 'Clear History'}</span>
            </button>
          )}
        </div>

        {historyPosts.length === 0 ? (
          <EmptyActivity
            icon={<Clock className="w-6 h-6" />}
            title="No viewing history yet"
            description="Posts you open, comment on, like, or save will appear here automatically."
          />
        ) : (
          <div className="space-y-3">
            {historyPosts.map((post) => (
              <button
                key={`history_${post.id}`}
                type="button"
                onClick={() => onOpenPostPreview(post)}
                className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-2xl p-3.5 flex items-center gap-3.5 text-left transition-colors cursor-pointer"
              >
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-zinc-950 shrink-0">
                  <MediaRenderer
                    mediaUrl={post.mediaUrl}
                    mediaType={post.mediaType}
                    visualVariant={post.visualVariant}
                    alt={post.caption}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                    @{post.authorUsername || 'creator'}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2 mt-0.5">
                    {post.caption}
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-1">{post.createdAt}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (subView === 'help') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        <SubHeader
          title="Help & Support"
          subtitle="Guides for Rise creators"
          onBack={() => setSubView('main')}
        />
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl divide-y divide-zinc-100 dark:divide-zinc-800">
          <div className="p-5 space-y-1.5">
            <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
              Account Privacy &amp; @Username Protection
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Your email address stays private for login and verification only. Public screens,
              comments, feeds, and search results show only your @username and Display Name.
            </p>
          </div>
          <div className="p-5 space-y-1.5">
            <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
              Managing Posts, Reels &amp; Stories
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Open the 3-dot menu on any post, reel, or story you created to delete it permanently.
              Only the original creator can see delete controls.
            </p>
          </div>
          <div className="p-5 space-y-1.5">
            <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
              Professional vs Personal Account
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Switch to a Professional account in Settings to unlock live 30-day Views and
              Interactions analytics in your Professional Dashboard.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (subView === 'about') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        <SubHeader
          title="About Rise"
          subtitle="Platform & Privacy overview"
          onBack={() => setSubView('main')}
        />
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-red-600">
              Rise Social
            </p>
            <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50 mt-1">
              Creator Community Platform
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
              Built for sharing photography, vertical reels, audio stories, and real-time direct
              messages with privacy-first creator handles.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs">
            <div>
              <p className="text-zinc-400">Account Handle</p>
              <p className="font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5">
                @{currentUser.username}
              </p>
            </div>
            <div>
              <p className="text-zinc-400">Account Mode</p>
              <p className="font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5 capitalize">
                {accountType}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
      <SubHeader
        title="Settings and activity"
        subtitle={`@${currentUser.username}`}
        onBack={onBack}
      />

      {statusError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300"
        >
          {statusError}
        </div>
      )}

      {/* 1. Account Type Switch + Professional Dashboard */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
              Account Type
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Switch between Personal and Professional creator tools
            </p>
          </div>
          <span className="text-xs font-semibold text-red-600 dark:text-red-400 capitalize">
            {accountType}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/70 dark:border-zinc-800">
          <button
            type="button"
            disabled={busyKey === 'accountType'}
            onClick={() => {
              if (accountType !== 'personal') {
                void runSettingMutation('accountType', () => onUpdateAccountType('personal'));
              }
            }}
            className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              accountType === 'personal'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Personal</span>
          </button>
          <button
            type="button"
            disabled={busyKey === 'accountType'}
            onClick={() => {
              if (accountType !== 'professional') {
                void runSettingMutation('accountType', () => onUpdateAccountType('professional'));
              }
            }}
            className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              accountType === 'professional'
                ? 'bg-red-600 text-white shadow-sm'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Professional</span>
          </button>
        </div>

        {accountType === 'professional' && (
          <div className="rounded-2xl bg-gradient-to-br from-zinc-950 via-zinc-900 to-red-950/80 text-white p-4 sm:p-5 border border-zinc-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-red-400" />
                <h3 className="font-display text-sm font-bold">Professional Dashboard</h3>
              </div>
              <span className="text-[11px] text-zinc-300">Last 30 days</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                  <Eye className="w-3.5 h-3.5 text-red-400" />
                  <span>Views (30d)</span>
                </div>
                <p className="font-display text-xl font-bold tabular-nums mt-1">
                  {professionalStats.views30d.toLocaleString()}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                  <Heart className="w-3.5 h-3.5 text-red-400" />
                  <span>Interactions (30d)</span>
                </div>
                <p className="font-display text-xl font-bold tabular-nums mt-1">
                  {professionalStats.interactions30d.toLocaleString()}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                  <Sparkles className="w-3.5 h-3.5 text-red-400" />
                  <span>Published</span>
                </div>
                <p className="font-display text-xl font-bold tabular-nums mt-1">
                  {myPosts.length + myReels.length}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. Account Management */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden">
        <div className="px-5 pt-4 pb-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Account Management
          </h2>
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          <button
            type="button"
            onClick={onOpenEditProfile}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                <Edit3 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Edit Profile
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  Update @{currentUser.username}, display name, avatar, and bio
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
          </button>

          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Private Account
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {isPrivate
                    ? 'Private mode active — followers only badge shown'
                    : 'Public creator profile visible across Rise'}
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={isPrivate}
              disabled={busyKey === 'privacy'}
              label="Toggle private account"
              onChange={(next) => void runSettingMutation('privacy', () => onTogglePrivacy(next))}
            />
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  Notifications
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {notificationsEnabled
                    ? 'Receive alerts for likes, comments, and followers'
                    : 'Activity notification alerts are paused'}
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={notificationsEnabled}
              disabled={busyKey === 'notifications'}
              label="Toggle notifications"
              onChange={(next) =>
                void runSettingMutation('notifications', () => onToggleNotifications(next))
              }
            />
          </div>
        </div>
      </section>

      {/* 3. Your Activity */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden">
        <div className="px-5 pt-4 pb-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Your Activity
          </h2>
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          <SettingsNavRow
            icon={<Heart className="w-4 h-4 text-red-600" />}
            title="Liked posts"
            subtitle="Posts you have liked across Rise"
            count={likedPosts.length}
            onClick={() => setSubView('liked')}
          />
          <SettingsNavRow
            icon={<Bookmark className="w-4 h-4" />}
            title="Saved items"
            subtitle="Bookmarked posts and reels"
            count={savedPosts.length + savedReels.length}
            onClick={() => setSubView('saved')}
          />
          <SettingsNavRow
            icon={<Clock className="w-4 h-4" />}
            title="History"
            subtitle="Recently viewed and interacted posts"
            count={historyPosts.length}
            onClick={() => setSubView('history')}
          />
        </div>
      </section>

      {/* 4. Help & About */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden">
        <div className="px-5 pt-4 pb-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Help &amp; About
          </h2>
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          <SettingsNavRow
            icon={<HelpCircle className="w-4 h-4" />}
            title="Help & Support"
            subtitle="Privacy rules, media uploads, and creator tools"
            onClick={() => setSubView('help')}
          />
          <SettingsNavRow
            icon={<Info className="w-4 h-4" />}
            title="About Rise"
            subtitle="Platform details and account summary"
            onClick={() => setSubView('about')}
          />
          <div className="px-5 py-3 flex items-center gap-2.5 text-xs text-zinc-500 dark:text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Email stays private internally · Signed in as @{currentUser.username}</span>
          </div>
        </div>
      </section>

      {/* 5. Log Out */}
      <button
        type="button"
        onClick={onLogout}
        className="w-full h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>Log Out</span>
      </button>
    </div>
  );
};

function SubHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="min-h-[40px] min-w-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-800 dark:text-zinc-100 cursor-pointer"
      >
        <ArrowLeft className="w-5 h-5" />
      </button>
      <div className="min-w-0">
        <h1 className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

function SettingsNavRow({
  icon,
  title,
  subtitle,
  count,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors text-left cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{title}</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{subtitle}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {count !== undefined && (
          <span className="text-xs font-semibold tabular-nums text-zinc-500 dark:text-zinc-400">
            {count}
          </span>
        )}
        <ChevronRight className="w-4 h-4 text-zinc-400" />
      </div>
    </button>
  );
}

function ToggleSwitch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
        checked ? 'bg-red-600' : 'bg-zinc-300 dark:bg-zinc-700'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function EmptyActivity({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-10 text-center space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center mx-auto">
        {icon}
      </div>
      <p className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">{title}</p>
      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
        {description}
      </p>
    </div>
  );
}
