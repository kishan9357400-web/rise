import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bookmark,
  CheckCircle2,
  Edit3,
  Eye,
  Film,
  Grid3X3,
  Heart,
  Lock,
  LogOut,
  MessageCircle,
  Moon,
  Play,
  Settings,
  Share2,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { uploadToCloudinary } from '../services/storageService';
import { AccountType, PostItem, PrivacyAudience, ReelItem, ThemeMode, UserProfile } from '../types/rise';
import { formatCompactNumber, formatViewsLabel } from '../utils/formatters';
import { Avatar } from './Avatar';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MediaRenderer } from './MediaRenderer';
import { SettingsView } from './SettingsView';
import { GoldTickIcon, VerifiedBadge, isUserAdmin } from './VerifiedBadge';

interface ProfileViewProps {
  currentUser: UserProfile;
  posts: PostItem[];
  reels: ReelItem[];
  viewedPostIds: string[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUpdateProfile: (patch: {
    username: string;
    displayName: string;
    bio: string;
    badge: string;
    avatarUrl?: string;
  }) => Promise<void>;
  onUpdateSettings: (patch: {
    accountType?: AccountType;
    isPrivate?: boolean;
    requireFollowApproval?: boolean;
    allowMessagesFrom?: PrivacyAudience;
    allowCommentsFrom?: PrivacyAudience;
    notificationsEnabled?: boolean;
  }) => Promise<void>;
  onToggleLikePost: (post: PostItem) => void;
  onToggleSavePost: (post: PostItem) => void;
  onToggleSaveReel: (reel: ReelItem) => void;
  onOpenPostComments: (post: PostItem) => void;
  onSharePost?: (post: PostItem) => void;
  onRecordPostView: (postId: string) => void;
  onClearHistory: () => Promise<void>;
  onDeletePost: (post: PostItem) => Promise<void>;
  onDeleteReel: (reel: ReelItem) => Promise<void>;
  onOpenReel?: (reelsList: ReelItem[], selectedReelId: string, selectedIndex: number) => void;
  onOpenFollowList?: (user: UserProfile, listType: 'followers' | 'following') => void;
  onOpenProfessionalDashboard?: () => void;
  onOpenAdminPanel?: () => void;
  showSettings?: boolean;
  onSetShowSettings?: (open: boolean) => void;
  onLogout: () => void;
}

type ProfileTab = 'posts' | 'reels' | 'saved';

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  posts,
  reels,
  viewedPostIds,
  theme,
  onToggleTheme,
  onUpdateProfile,
  onUpdateSettings,
  onToggleLikePost,
  onToggleSavePost,
  onToggleSaveReel,
  onOpenPostComments,
  onSharePost,
  onRecordPostView,
  onClearHistory,
  onDeletePost,
  onDeleteReel,
  onOpenReel,
  onOpenFollowList,
  onOpenProfessionalDashboard,
  onOpenAdminPanel,
  showSettings: controlledShowSettings,
  onSetShowSettings,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [internalShowSettings, setInternalShowSettings] = useState(false);
  const showSettings =
    controlledShowSettings !== undefined ? controlledShowSettings : internalShowSettings;
  const setShowSettings = (open: boolean) => {
    setInternalShowSettings(open);
    onSetShowSettings?.(open);
  };
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarUploaded, setAvatarUploaded] = useState(false);
  const [editError, setEditError] = useState('');
  const [previewPostId, setPreviewPostId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<
    { kind: 'post'; item: PostItem } | { kind: 'reel'; item: ReelItem } | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [editUsername, setEditUsername] = useState(currentUser.username);
  const [editName, setEditName] = useState(currentUser.displayName);
  const [editBio, setEditBio] = useState(currentUser.bio);
  const [editBadge, setEditBadge] = useState(currentUser.badge || '');
  const [editAvatar, setEditAvatar] = useState(currentUser.avatarUrl || '');

  const myPosts = useMemo(
    () => posts.filter((p) => p.authorId === currentUser.id),
    [currentUser.id, posts]
  );
  const myReels = useMemo(
    () => reels.filter((r) => r.authorId === currentUser.id),
    [currentUser.id, reels]
  );
  const savedPosts = useMemo(() => posts.filter((p) => p.isSaved), [posts]);
  const savedReels = useMemo(() => reels.filter((r) => r.isSaved), [reels]);

  const previewPost = useMemo(
    () => posts.find((p) => p.id === previewPostId) || null,
    [posts, previewPostId]
  );

  const thirtyDayViews = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return (
      myPosts
        .filter((p) => (p.createdAtMs || 0) >= cutoff)
        .reduce((s, p) => s + (p.viewsCount || 0), 0) +
      myReels
        .filter((r) => (r.createdAtMs || 0) >= cutoff)
        .reduce((s, r) => s + (r.viewsCount || 0), 0)
    );
  }, [myPosts, myReels]);

  const openEditModal = () => {
    setEditUsername(currentUser.username);
    setEditName(currentUser.displayName);
    setEditBio(currentUser.bio);
    setEditBadge(currentUser.badge || '');
    setEditAvatar(currentUser.avatarUrl || '');
    setEditError('');
    setAvatarUploaded(false);
    setIsEditing(true);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleteError('');
    setIsDeleting(true);
    try {
      if (pendingDelete.kind === 'post') {
        await onDeletePost(pendingDelete.item);
        if (previewPostId === pendingDelete.item.id) {
          setPreviewPostId(null);
        }
      } else {
        await onDeleteReel(pendingDelete.item);
      }
      setPendingDelete(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete item.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEditError('');
    setAvatarUploaded(false);
    setIsUploadingAvatar(true);
    try {
      const uploaded = await uploadToCloudinary(file);
      setEditAvatar(uploaded.url);
      setAvatarUploaded(true);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Cloudinary upload failed.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');
    setIsSaving(true);
    try {
      await onUpdateProfile({
        username: editUsername.trim(),
        displayName: editName.trim() || currentUser.displayName,
        bio: editBio.trim(),
        badge: editBadge.trim(),
        avatarUrl: editAvatar.trim() || undefined,
      });
      setIsEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const openPostPreview = (postId: string) => {
    setPreviewPostId(postId);
    onRecordPostView(postId);
  };

  return (
    <>
      {showSettings ? (
        <SettingsView
          currentUser={currentUser}
          posts={posts}
          reels={reels}
          viewedPostIds={viewedPostIds}
          onBack={() => setShowSettings(false)}
          onOpenEditProfile={openEditModal}
          onUpdateAccountType={(accountType) => onUpdateSettings({ accountType })}
          onTogglePrivacy={(isPrivate) => onUpdateSettings({ isPrivate })}
          onUpdatePrivacyPreferences={(prefs) => onUpdateSettings(prefs)}
          onToggleNotifications={(notificationsEnabled) =>
            onUpdateSettings({ notificationsEnabled })
          }
          onToggleLikePost={onToggleLikePost}
          onToggleSavePost={onToggleSavePost}
          onToggleSaveReel={onToggleSaveReel}
          onOpenPostPreview={(post) => openPostPreview(post.id)}
          onOpenReelPreview={onOpenReel}
          onOpenProfessionalDashboard={onOpenProfessionalDashboard}
          onOpenAdminPanel={onOpenAdminPanel}
          onClearHistory={onClearHistory}
          onLogout={onLogout}
        />
      ) : (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* Profile Header Card */}
      <section className="relative bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-8">
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          aria-label="Open settings"
          className="absolute top-4 right-4 sm:top-6 sm:right-6 min-h-[42px] min-w-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
        >
          <Settings className="w-5 h-5" />
        </button>

        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <Avatar user={currentUser} size="xl" className="self-start" />

          <div className="flex-1 min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pr-14">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50">
                    {currentUser.displayName}
                  </h1>
                  <VerifiedBadge user={currentUser} size="lg" />
                  {currentUser.badge && isUserAdmin(currentUser) && (
                    <span className="px-2.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-400/40 text-[11px] font-semibold tracking-wide">
                      {currentUser.badge}
                    </span>
                  )}
                  {currentUser.accountType === 'professional' && (
                    <span className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                      · Professional
                    </span>
                  )}
                </div>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
                  <span>@{currentUser.username}</span>
                  <VerifiedBadge user={currentUser} size="xs" />
                  {currentUser.isPrivate && (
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
                  onClick={openEditModal}
                  className="min-h-[40px] px-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Toggle theme"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Log out"
                  className="min-h-[40px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-red-600 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            </div>

            {/* Stats Counters */}
            <div className="flex items-center gap-6 sm:gap-10 py-2 border-y border-zinc-100 dark:border-zinc-800/80">
              <div>
                <span className="font-display text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                  {myPosts.length}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1.5">Posts</span>
              </div>
              <button
                type="button"
                onClick={() => onOpenFollowList?.(currentUser, 'followers')}
                className="text-left cursor-pointer group/stat hover:opacity-85 transition-opacity"
              >
                <span className="font-display text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50 group-hover/stat:underline">
                  {currentUser.followersCount.toLocaleString()}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1.5">Followers</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenFollowList?.(currentUser, 'following')}
                className="text-left cursor-pointer group/stat hover:opacity-85 transition-opacity"
              >
                <span className="font-display text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50 group-hover/stat:underline">
                  {currentUser.followingCount.toLocaleString()}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1.5">Following</span>
              </button>
            </div>

            <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed max-w-xl">
              {currentUser.bio || 'No bio added yet.'}
            </p>
          </div>
        </div>
      </section>

      {/* Admin Panel Card (Owner / Admin Only) */}
      {isUserAdmin(currentUser) && onOpenAdminPanel && (
        <section
          onClick={onOpenAdminPanel}
          className="bg-gradient-to-r from-amber-500/10 via-white to-slate-100 dark:from-amber-950/35 dark:via-zinc-900 dark:to-slate-900/60 border border-amber-300/70 dark:border-amber-700/50 hover:border-amber-400 rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 transition-all shadow-sm cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <GoldTickIcon size="md" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
                  Admin Panel · Verification Badges
                </h3>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-700 dark:text-amber-300">
                  Admin
                </span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 truncate mt-0.5">
                Assign, switch, or remove Blue Tick and Silver VIP Tick badges
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAdminPanel();
            }}
            className="min-h-[38px] px-3.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-amber-600 dark:hover:bg-amber-400 hover:text-white dark:hover:text-zinc-950 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Manage Users</span>
          </button>
        </section>
      )}

      {/* Instagram-Style Professional Creator Dashboard Card */}
      {onOpenProfessionalDashboard && (
        <section
          onClick={onOpenProfessionalDashboard}
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 transition-all shadow-sm cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-red-600/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0 border border-red-500/20 group-hover:scale-105 transition-transform">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
                  Professional dashboard
                </h3>
                {currentUser.accountType === 'professional' && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400">
                    Pro
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                {currentUser.followersCount > 0 || thirtyDayViews > 0
                  ? `${currentUser.followersCount.toLocaleString()} ${
                      currentUser.followersCount === 1 ? 'follower' : 'followers'
                    } · ${formatCompactNumber(thirtyDayViews)} views (30d)`
                  : 'Track followers, views, and content performance'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenProfessionalDashboard();
            }}
            className="min-h-[38px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-red-600 hover:text-white dark:hover:bg-red-600 text-zinc-800 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>View Insights</span>
          </button>
        </section>
      )}

      {/* Tabs: Posts / Reels / Saved */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className={`min-h-[44px] px-4 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'posts'
                  ? 'border-red-600 text-zinc-950 dark:text-white'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Grid3X3 className="w-4 h-4" />
              <span>Posts ({myPosts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reels')}
              className={`min-h-[44px] px-4 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'reels'
                  ? 'border-red-600 text-zinc-950 dark:text-white'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Film className="w-4 h-4" />
              <span>Reels ({myReels.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('saved')}
              className={`min-h-[44px] px-4 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'saved'
                  ? 'border-red-600 text-zinc-950 dark:text-white'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              <span>Saved ({savedPosts.length + savedReels.length})</span>
            </button>
          </div>
        </div>

        {/* Tab Grids */}
        {activeTab === 'posts' && (
          myPosts.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center">
              <p className="font-display font-bold text-base">No posts published yet</p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                Tap the + button in navigation to share your first frame.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
              {myPosts.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => openPostPreview(post.id)}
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
          )
        )}

        {activeTab === 'reels' && (
          myReels.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center">
              <p className="font-display font-bold text-base">No reels yet</p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                Publish a vertical clip from the Create menu.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
              {myReels.map((reel, idx) => (
                <div
                  key={reel.id}
                  className="group relative aspect-[9/14] rounded-xl sm:rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenReel?.(myReels, reel.id, idx)}
                    aria-label={`Play reel: ${reel.caption || 'Reel'}`}
                    className="w-full h-full block text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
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
                  {reel.authorId === currentUser.id && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteError('');
                        setPendingDelete({ kind: 'reel', item: reel });
                      }}
                      aria-label="Delete reel"
                      className="absolute top-2.5 right-2.5 z-20 min-h-[34px] min-w-[34px] rounded-full bg-black/65 hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )
        )}

        {activeTab === 'saved' && (
          savedPosts.length + savedReels.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center">
              <p className="font-display font-bold text-base">Nothing saved yet</p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                Bookmark posts or reels across Rise to revisit them here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
              {savedPosts.map((post) => (
                <button
                  key={`saved_p_${post.id}`}
                  type="button"
                  onClick={() => openPostPreview(post.id)}
                  className="group relative aspect-square rounded-xl sm:rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                >
                  <MediaRenderer
                    mediaUrl={post.mediaUrl}
                    mediaType={post.mediaType}
                    visualVariant={post.visualVariant}
                    cssFilter={post.cssFilter}
                    alt={post.caption}
                  />
                </button>
              ))}
              {savedReels.map((reel, idx) => (
                <button
                  key={`saved_r_${reel.id}`}
                  type="button"
                  onClick={() => onOpenReel?.(savedReels, reel.id, idx)}
                  aria-label={`Play saved reel: ${reel.caption || 'Reel'}`}
                  className="group relative aspect-square rounded-xl sm:rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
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
                  <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-lg bg-black/60 text-white flex items-center justify-center pointer-events-none">
                    <Film className="w-4 h-4" />
                  </span>
                </button>
              ))}
            </div>
          )
        )}
      </div>
    </div>
      )}

      {/* Edit Profile Modal */}
      {isEditing && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsEditing(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white dark:bg-zinc-900 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-zinc-950 dark:text-zinc-50">
                Edit Profile
              </h2>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label="Close edit profile"
                className="min-h-[38px] min-w-[38px] rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                <p className="min-w-0 break-words">{editError}</p>
              </div>
            )}

            {avatarUploaded && !editError && (
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Avatar uploaded to Cloudinary. Click Save Changes to update your profile.</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar
                  user={{
                    displayName: editName || currentUser.displayName,
                    username: currentUser.username,
                    avatarUrl: editAvatar || undefined,
                    avatarColor: currentUser.avatarColor,
                  }}
                  size="lg"
                />
                <label className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-red-600" />
                  <span>{isUploadingAvatar ? 'Uploading...' : 'Change Avatar'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isUploadingAvatar}
                    onChange={handleAvatarUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-zinc-400 select-none">
                    @
                  </span>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) =>
                      setEditUsername(e.target.value.toLowerCase().replace(/^@+/, ''))
                    }
                    placeholder="your.username"
                    className="w-full h-11 pl-7 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Lowercase letters, numbers, underscores (_), and dots (.) only.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Display name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              {isUserAdmin(currentUser) && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Role / Profile badge
                  </label>
                  <input
                    type="text"
                    value={editBadge}
                    onChange={(e) => setEditBadge(e.target.value)}
                    placeholder="Admin"
                    className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Bio
                </label>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-red-600 resize-none"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="flex-1 h-11 rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isUploadingAvatar}
                  className="flex-1 h-11 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post Detail Modal */}
      {previewPost && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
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
                    onClick={() => onOpenPostComments(previewPost)}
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
                <div className="flex items-center gap-2">
                  {previewPost.authorId === currentUser.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError('');
                        setPendingDelete({ kind: 'post', item: previewPost });
                      }}
                      aria-label="Delete post"
                      className="min-h-[38px] px-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/70 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete</span>
                    </button>
                  )}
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
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(pendingDelete)}
        title={pendingDelete?.kind === 'reel' ? 'Delete this reel?' : 'Delete this post?'}
        description="This action cannot be undone and will remove it permanently."
        isDeleting={isDeleting}
        error={deleteError}
        onCancel={() => {
          setPendingDelete(null);
          setDeleteError('');
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  );
};
