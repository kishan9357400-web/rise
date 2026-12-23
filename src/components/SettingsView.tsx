import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  Film,
  HardDrive,
  Heart,
  HelpCircle,
  Info,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Mic,
  RotateCcw,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { usePermissions, PermissionKey, PermissionState } from '../context/PermissionsContext';
import { authService } from '../services/authService';
import { auth } from '../services/firebase';
import { AccountType, PostItem, PrivacyAudience, ReelItem, UserProfile } from '../types/rise';
import { MediaRenderer } from './MediaRenderer';
import {
  BlueTickIcon,
  GoldTickIcon,
  SilverTickIcon,
  VerifiedBadge,
  getUserVerificationTick,
  hasUserBlueTick,
  hasUserSilverTick,
  isUserAdmin,
} from './VerifiedBadge';

type SettingsSubView =
  | 'main'
  | 'liked'
  | 'saved'
  | 'history'
  | 'help'
  | 'about'
  | 'permissions'
  | 'password'
  | 'verification';

interface SettingsViewProps {
  currentUser: UserProfile;
  posts: PostItem[];
  reels: ReelItem[];
  viewedPostIds: string[];
  onBack: () => void;
  onOpenEditProfile: () => void;
  onUpdateAccountType: (accountType: AccountType) => Promise<void>;
  onTogglePrivacy: (isPrivate: boolean) => Promise<void>;
  onUpdatePrivacyPreferences?: (prefs: {
    isPrivate?: boolean;
    requireFollowApproval?: boolean;
    allowMessagesFrom?: PrivacyAudience;
    allowCommentsFrom?: PrivacyAudience;
  }) => Promise<void>;
  onToggleNotifications: (enabled: boolean) => Promise<void>;
  onToggleLikePost: (post: PostItem) => void;
  onToggleSavePost: (post: PostItem) => void;
  onToggleSaveReel: (reel: ReelItem) => void;
  onOpenPostPreview: (post: PostItem) => void;
  onOpenReelPreview?: (reelsList: ReelItem[], selectedReelId: string, selectedIndex: number) => void;
  onOpenProfessionalDashboard?: () => void;
  onOpenAdminPanel?: () => void;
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
  onUpdatePrivacyPreferences,
  onToggleNotifications,
  onToggleLikePost,
  onToggleSavePost,
  onToggleSaveReel,
  onOpenPostPreview,
  onOpenReelPreview,
  onOpenProfessionalDashboard,
  onOpenAdminPanel,
  onClearHistory,
  onLogout,
}) => {
  const [subView, setSubView] = useState<SettingsSubView>('main');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusError, setStatusError] = useState('');
  const permissionsCtx = usePermissions();

  const accountType: AccountType = currentUser.accountType || 'personal';
  const isPrivate = Boolean(currentUser.isPrivate);
  const requireApproval = currentUser.requireFollowApproval !== false;
  const allowMessages = currentUser.allowMessagesFrom || 'everyone';
  const allowComments = currentUser.allowCommentsFrom || 'everyone';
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
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const recentPosts = myPosts.filter((p) => (p.createdAtMs || Date.now()) >= cutoff);
    const recentReels = myReels.filter((r) => (r.createdAtMs || Date.now()) >= cutoff);

    const postInteractions = recentPosts.reduce(
      (sum, p) => sum + p.likesCount + p.commentsCount + (p.sharesCount || 0),
      0
    );
    const reelInteractions = recentReels.reduce(
      (sum, r) => sum + r.likesCount + r.commentsCount + (r.sharesCount || 0),
      0
    );
    const views30d =
      recentPosts.reduce((sum, p) => sum + (p.viewsCount || 0), 0) +
      recentReels.reduce((sum, r) => sum + (r.viewsCount || 0), 0);

    return {
      followersCount: currentUser.followersCount,
      views30d,
      interactions30d: postInteractions + reelInteractions,
    };
  }, [currentUser.followersCount, myPosts, myReels]);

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

  const isGoogleUser = useMemo(() => {
    const providers = auth.currentUser?.providerData || [];
    return providers.some((p) => p.providerId === 'google.com');
  }, []);

  if (subView === 'password') {
    return (
      <PasswordSettingsSubView
        currentUser={currentUser}
        onBack={() => setSubView('main')}
      />
    );
  }

  if (subView === 'verification') {
    return (
      <VerificationSettingsSubView
        currentUser={currentUser}
        onBack={() => setSubView('main')}
        onOpenAdminPanel={onOpenAdminPanel}
      />
    );
  }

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
                    cssFilter={post.cssFilter}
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
                    cssFilter={post.cssFilter}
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
                    cssFilter={post.cssFilter}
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

  if (subView === 'permissions') {
    const permList: {
      key: PermissionKey;
      name: string;
      icon: React.ReactNode;
      desc: string;
      help: string;
    }[] = [
      {
        key: 'camera',
        name: 'Camera Access',
        icon: <Camera className="w-5 h-5 text-red-500" />,
        desc: 'Take live photos and record reels in Photo Studio.',
        help: 'Click the tune/lock icon in your browser URL bar, find Camera, and select Allow.',
      },
      {
        key: 'microphone',
        name: 'Microphone Access',
        icon: <Mic className="w-5 h-5 text-red-500" />,
        desc: 'Record audio for reels, audio stories, and live video.',
        help: 'Click the tune/lock icon in your browser URL bar, find Microphone, and select Allow.',
      },
      {
        key: 'location',
        name: 'Location & Nearby',
        icon: <MapPin className="w-5 h-5 text-red-500" />,
        desc: 'Add location tags to posts and discover nearby creators.',
        help: 'Click the tune/lock icon in your browser URL bar, find Location, and select Allow.',
      },
      {
        key: 'storage',
        name: 'Storage & Media',
        icon: <HardDrive className="w-5 h-5 text-red-500" />,
        desc: 'Upload photos, videos, custom audio, and profile avatars from your device.',
        help: 'Ensure your device or browser allows file selection and media access.',
      },
      {
        key: 'contacts',
        name: 'Contacts Access',
        icon: <Users className="w-5 h-5 text-red-500" />,
        desc: 'Find friends and invite contacts to join you on Rise.',
        help: 'Supported on mobile devices with the Contact Picker API.',
      },
    ];

    const grantedCount = Object.values(permissionsCtx.permissions).filter(
      (s) => s === 'granted'
    ).length;

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <SubHeader
            title="App Permissions"
            subtitle={`${grantedCount} of ${permList.length} granted`}
            onBack={() => setSubView('main')}
          />
          <button
            type="button"
            disabled={busyKey === 'requestAllPermissions'}
            onClick={() =>
              void runSettingMutation('requestAllPermissions', async () => {
                await permissionsCtx.requestAllPermissions();
              })
            }
            className="min-h-[38px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{busyKey === 'requestAllPermissions' ? 'Requesting...' : 'Request All'}</span>
          </button>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 space-y-4">
          <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-zinc-950 dark:text-zinc-50">
                Privacy-First Permission Management
              </p>
              <p className="mt-0.5 text-zinc-500 dark:text-zinc-400">
                Rise requests access only when you trigger a relevant feature (like taking a photo
                or tagging a location). If a permission is blocked, you can test it or unblock it
                below.
              </p>
            </div>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {permList.map((p) => {
              const status: PermissionState = permissionsCtx.permissions[p.key] || 'prompt';
              const isGranted = status === 'granted';
              const isDenied = status === 'denied';

              return (
                <div key={p.key} className="py-4 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700 flex items-center justify-center shrink-0">
                        {p.icon}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                          {p.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                          {p.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                          isGranted
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                            : isDenied
                              ? 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {isGranted ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Granted</span>
                          </>
                        ) : isDenied ? (
                          <>
                            <AlertTriangle className="w-3 h-3" />
                            <span>Denied</span>
                          </>
                        ) : (
                          <span>Prompt</span>
                        )}
                      </span>

                      <button
                        type="button"
                        disabled={busyKey === `perm_${p.key}` || busyKey === 'requestAllPermissions'}
                        onClick={() =>
                          void runSettingMutation(`perm_${p.key}`, async () => {
                            await permissionsCtx.requestPermission(p.key, { silent: true });
                          })
                        }
                        className="min-h-[34px] px-3 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-zinc-800 disabled:opacity-60 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isGranted ? 'Test' : 'Allow'}</span>
                      </button>
                    </div>
                  </div>

                  {isDenied && (
                    <div className="ml-12 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 space-y-1">
                      <p className="font-semibold">Access is currently blocked</p>
                      <p className="text-[11px] leading-relaxed">{p.help}</p>
                      <button
                        type="button"
                        onClick={() => permissionsCtx.setPermissionStateManually(p.key, 'granted')}
                        className="text-[11px] underline font-bold text-zinc-900 dark:text-zinc-100 hover:text-red-600 cursor-pointer pt-0.5 block"
                      >
                        Click here if you have already allowed this in browser settings
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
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
        {/* Official Store Listing & Mobile App Icon */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-500">
                Official Store Asset
              </p>
              <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                Rise Mobile App Icon (1024 × 1024)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Instagram-inspired Red, Pink &amp; Black gradient with 3D glassmorphic outer camera frame and glowing script &lsquo;k&rsquo;.
              </p>
            </div>
            <a
              href="/app-icon.jpg"
              download="rise-app-icon-1024x1024.jpg"
              className="min-h-[40px] px-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-rose-600 dark:hover:bg-rose-500 hover:text-white dark:hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>Download Master Icon</span>
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {/* iOS Preview */}
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 p-4 flex items-center gap-4">
              <div className="w-16 h-16 rounded-[22%] overflow-hidden shadow-lg ring-1 ring-white/10 shrink-0">
                <img
                  src="/app-icon.jpg"
                  alt="Rise iOS App Icon"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">iOS App Store Format</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Standard 22% Squircle radius</p>
                <span className="inline-block mt-1 text-[10px] font-mono font-medium text-emerald-600 dark:text-emerald-400">
                  Ready for TestFlight / App Store
                </span>
              </div>
            </div>

            {/* Android Preview */}
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 p-4 flex items-center gap-4">
              <div className="w-16 h-16 rounded-full overflow-hidden shadow-lg ring-1 ring-white/10 shrink-0">
                <img
                  src="/app-icon.jpg"
                  alt="Rise Android Adaptive Icon"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">Android Adaptive Format</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Circular &amp; squircle mask safe</p>
                <span className="inline-block mt-1 text-[10px] font-mono font-medium text-emerald-600 dark:text-emerald-400">
                  Indus Appstore &amp; Play Console
                </span>
              </div>
            </div>
          </div>
        </div>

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
              <p className="font-semibold text-zinc-950 dark:text-zinc-50 mt-0.5 inline-flex items-center gap-1">
                <span>@{currentUser.username}</span>
                <VerifiedBadge user={currentUser} size="xs" />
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

      {/* Admin Panel Controls (Admin Only) */}
      {isUserAdmin(currentUser) && onOpenAdminPanel && (
        <section className="bg-gradient-to-r from-amber-500/10 via-white to-slate-100 dark:from-amber-950/35 dark:via-zinc-900 dark:to-slate-900/50 border border-amber-300/70 dark:border-amber-700/50 rounded-3xl p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <GoldTickIcon size="md" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                Admin Panel · Verification Controls
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Assign, switch between, or remove Blue Tick &amp; Silver VIP Tick badges
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdminPanel}
            className="min-h-[40px] px-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-amber-600 dark:hover:bg-amber-400 hover:text-white dark:hover:text-zinc-950 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Open Admin Panel</span>
          </button>
        </section>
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

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                  <Users className="w-3.5 h-3.5 text-red-400" />
                  <span>Followers</span>
                </div>
                <p className="font-display text-xl font-bold tabular-nums mt-1">
                  {professionalStats.followersCount.toLocaleString()}
                </p>
              </div>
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
                  <span>Interactions</span>
                </div>
                <p className="font-display text-xl font-bold tabular-nums mt-1">
                  {professionalStats.interactions30d.toLocaleString()}
                </p>
              </div>
            </div>

            {onOpenProfessionalDashboard && (
              <button
                type="button"
                onClick={onOpenProfessionalDashboard}
                className="w-full min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-red-400" />
                <span>Open Full Analytics &amp; Insights Dashboard</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* 2. Account Management */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden">
        <div className="px-5 pt-4 pb-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Account Management &amp; Privacy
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

          {/* Private Account Toggle */}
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
                    ? 'Only approved followers can see your posts and reels'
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

          {/* Granular Privacy Preferences when Private */}
          {isPrivate && (
            <div className="px-5 py-3.5 bg-zinc-50/70 dark:bg-zinc-950/40 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Require Follow Approval
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    New followers must send a request that you accept or decline
                  </p>
                </div>
                <ToggleSwitch
                  checked={requireApproval}
                  disabled={busyKey === 'followApproval'}
                  label="Toggle follow approval"
                  onChange={(next) =>
                    void runSettingMutation('followApproval', () =>
                      onUpdatePrivacyPreferences?.({ requireFollowApproval: next }) || Promise.resolve()
                    )
                  }
                />
              </div>

              <div className="pt-2 border-t border-zinc-200/60 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Who Can Message You
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Control who can start new direct conversations
                  </p>
                </div>
                <select
                  value={allowMessages}
                  disabled={busyKey === 'allowMessages'}
                  onChange={(e) => {
                    const val = e.target.value as PrivacyAudience;
                    void runSettingMutation('allowMessages', () =>
                      onUpdatePrivacyPreferences?.({ allowMessagesFrom: val }) || Promise.resolve()
                    );
                  }}
                  className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none cursor-pointer"
                >
                  <option value="everyone">Everyone</option>
                  <option value="followers">Followers only</option>
                </select>
              </div>

              <div className="pt-2 border-t border-zinc-200/60 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Who Can Comment
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Control who can leave comments on your posts
                  </p>
                </div>
                <select
                  value={allowComments}
                  disabled={busyKey === 'allowComments'}
                  onChange={(e) => {
                    const val = e.target.value as PrivacyAudience;
                    void runSettingMutation('allowComments', () =>
                      onUpdatePrivacyPreferences?.({ allowCommentsFrom: val }) || Promise.resolve()
                    );
                  }}
                  className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none cursor-pointer"
                >
                  <option value="everyone">Everyone</option>
                  <option value="followers">Followers only</option>
                </select>
              </div>
            </div>
          )}

          {/* Change Password Row */}
          <SettingsNavRow
            icon={<KeyRound className="w-4 h-4 text-amber-500" />}
            title="Change Password"
            subtitle={
              isGoogleUser
                ? 'Google Sign-In Active · Password setup & email security'
                : 'Update account password or request reset link'
            }
            onClick={() => setSubView('password')}
          />

          {/* Rise Verification Row */}
          <button
            type="button"
            onClick={() => setSubView('verification')}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                <Award className="w-4 h-4 text-blue-500" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-1.5">
                  <span>Rise Verification</span>
                  {isUserAdmin(currentUser) ? (
                    <GoldTickIcon size="xs" />
                  ) : hasUserSilverTick(currentUser) ? (
                    <SilverTickIcon size="xs" />
                  ) : hasUserBlueTick(currentUser) ? (
                    <BlueTickIcon size="xs" />
                  ) : null}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {isUserAdmin(currentUser)
                    ? 'Gold Founder Badge Active · Manage badges in Admin'
                    : hasUserSilverTick(currentUser)
                      ? 'Silver VIP Badge Active · Metallic Platinum finish'
                      : hasUserBlueTick(currentUser)
                        ? 'Blue Standard Badge Active · Official creator'
                        : 'Not Verified · Apply for Blue or Silver Badge'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isUserAdmin(currentUser) ? (
                <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">Admin</span>
              ) : hasUserSilverTick(currentUser) ? (
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-300">VIP Silver</span>
              ) : hasUserBlueTick(currentUser) ? (
                <span className="text-[11px] font-bold text-blue-500">Verified</span>
              ) : (
                <span className="text-[11px] font-semibold text-red-600 dark:text-red-400">Apply</span>
              )}
              <ChevronRight className="w-4 h-4 text-zinc-400" />
            </div>
          </button>

          {/* App Permissions Row */}
          <SettingsNavRow
            icon={<Shield className="w-4 h-4 text-red-600" />}
            title="App Permissions"
            subtitle="Camera, Microphone, Location, Storage & Contacts"
            count={
              Object.values(permissionsCtx.permissions).filter((s) => s === 'granted').length
            }
            onClick={() => setSubView('permissions')}
          />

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

      {/* 5. Sign Out */}
      <button
        type="button"
        onClick={onLogout}
        className="w-full h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>Sign Out</span>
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

function PasswordSettingsSubView({
  currentUser,
  onBack,
}: {
  currentUser: UserProfile;
  onBack: () => void;
}) {
  const providers = auth.currentUser?.providerData || [];
  const isGoogleUser = providers.some((p) => p.providerId === 'google.com');
  const userEmail = currentUser.email || auth.currentUser?.email || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!newPassword || newPassword.length < 6) {
      setFeedback({ type: 'error', message: 'Password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: 'error',
        message: 'Passwords do not match. Please verify and try again.',
      });
      return;
    }

    setIsUpdating(true);
    try {
      await authService.changePassword(newPassword);
      setFeedback({
        type: 'success',
        message: 'Password changed successfully! You can now log in with your updated password.',
      });
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!userEmail) {
      setResetFeedback({ type: 'error', message: 'No email address found for this account.' });
      return;
    }
    setResetFeedback(null);
    setIsSendingReset(true);
    try {
      await authService.sendPasswordReset(userEmail);
      setResetFeedback({
        type: 'success',
        message: `Password setup link sent to ${userEmail}! Please check your inbox and spam folder.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send password reset email.';
      setResetFeedback({ type: 'error', message: msg });
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
      <SubHeader
        title="Change Password"
        subtitle="Manage login credentials & security"
        onBack={onBack}
      />

      {isGoogleUser ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center shrink-0 text-red-600 dark:text-red-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50">
                  Google Account Authentication
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Google Sign-In Active
                </span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Your Rise account is authenticated directly via Google (
                <strong className="text-zinc-900 dark:text-zinc-100 font-medium">{userEmail}</strong>
                ). Your login password, 2-Step Verification, and passkeys are managed securely
                through your Google Account settings.
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <KeyRound className="w-4 h-4 text-red-600" />
              <span>Want to set a password for email login?</span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              If you want to sign in on devices without Google Play Services or use direct email &amp;
              password authentication alongside Google Sign-In, tap below to receive a secure
              password setup email.
            </p>
            {resetFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-medium ${
                  resetFeedback.type === 'success'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30'
                }`}
              >
                {resetFeedback.message}
              </div>
            )}
            <button
              type="button"
              disabled={isSendingReset}
              onClick={() => void handleSendResetEmail()}
              className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {isSendingReset
                  ? 'Sending setup email...'
                  : `Send Password Setup Link to ${userEmail}`}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center shrink-0 text-red-600 dark:text-red-400">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50">
                Update Password
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Enter a new password for your Rise account (
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">{userEmail}</span>
                ).
              </p>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-3.5 rounded-2xl text-xs font-medium ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  : 'bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30'
              }`}
            >
              {feedback.message}
            </div>
          )}

          <form onSubmit={(e) => void handleUpdatePassword(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                New Password (minimum 6 characters)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  autoComplete="new-password"
                  className="w-full h-11 px-3.5 pr-14 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-red-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 text-xs font-medium cursor-pointer"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Confirm New Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                autoComplete="new-password"
                className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-red-500"
              />
            </div>

            <button
              type="submit"
              disabled={isUpdating || !newPassword || !confirmPassword}
              className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isUpdating ? 'Updating password...' : 'Update Password'}</span>
            </button>
          </form>

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-zinc-500 dark:text-zinc-400">
              Forgot or having trouble updating?
            </span>
            <button
              type="button"
              disabled={isSendingReset}
              onClick={() => void handleSendResetEmail()}
              className="text-red-600 hover:text-red-700 dark:text-red-400 font-semibold cursor-pointer underline text-left"
            >
              {isSendingReset ? 'Sending reset link...' : 'Send reset link to your email'}
            </button>
          </div>
          {resetFeedback && (
            <div
              className={`p-3 rounded-xl text-xs font-medium ${
                resetFeedback.type === 'success'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  : 'bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30'
              }`}
            >
              {resetFeedback.message}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function VerificationSettingsSubView({
  currentUser,
  onBack,
  onOpenAdminPanel,
}: {
  currentUser: UserProfile;
  onBack: () => void;
  onOpenAdminPanel?: () => void;
}) {
  const isAdmin = isUserAdmin(currentUser);
  const isSilver = hasUserSilverTick(currentUser);
  const isBlue = hasUserBlueTick(currentUser);

  const storageKey = `rise_verification_application_${currentUser.id}`;
  const [existingApp, setExistingApp] = useState<{
    requestedTick: string;
    legalName: string;
    category: string;
    submittedAt: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [requestedTick, setRequestedTick] = useState<'blue' | 'silver'>('blue');
  const [legalName, setLegalName] = useState(currentUser.displayName || '');
  const [knownAs, setKnownAs] = useState(`@${currentUser.username}`);
  const [category, setCategory] = useState('Creator & Influencer');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [formError, setFormError] = useState('');

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!legalName.trim()) {
      setFormError('Please enter your full legal or official name.');
      return;
    }
    if (!reason.trim() || reason.trim().length < 15) {
      setFormError('Please explain why your account should be verified (at least 15 characters).');
      return;
    }

    setIsSubmitting(true);
    try {
      const appData = {
        userId: currentUser.id,
        username: currentUser.username,
        requestedTick,
        legalName: legalName.trim(),
        knownAs: knownAs.trim(),
        category,
        portfolioUrl: portfolioUrl.trim(),
        reason: reason.trim(),
        status: 'pending',
        submittedAt: new Date().toISOString(),
      };
      localStorage.setItem(storageKey, JSON.stringify(appData));
      setExistingApp(appData);
      setSubmitSuccess(true);
    } catch {
      setFormError('Unable to save application locally.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
      <SubHeader
        title="Rise Verification"
        subtitle="Identity authenticity & badges"
        onBack={onBack}
      />

      {/* Current Status Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Current Verification Status
          </p>
          {isAdmin && onOpenAdminPanel && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              className="text-xs text-amber-600 dark:text-amber-400 font-semibold underline flex items-center gap-1 cursor-pointer"
            >
              <span>Manage all users in Admin Panel</span>
            </button>
          )}
        </div>

        {isAdmin ? (
          <div className="flex items-start gap-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <GoldTickIcon size="lg" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">
                  Verified Founder &amp; Admin
                </span>
                <GoldTickIcon size="sm" />
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                Your account is verified as the official administrator and founder of Rise with the
                Gold Badge. You can assign and switch Blue and Silver badges for any creator from
                the Admin Panel.
              </p>
            </div>
          </div>
        ) : isSilver ? (
          <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-100 dark:bg-slate-900/60 border border-slate-300 dark:border-slate-700">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-200 to-zinc-400 dark:from-slate-700 dark:to-zinc-800 flex items-center justify-center shrink-0 shadow-md">
              <SilverTickIcon size="lg" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">
                  Silver VIP Verified Creator
                </span>
                <SilverTickIcon size="sm" />
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                Your account holds the exclusive Metallic Silver VIP badge. This radiant tick is
                visible beside your username on your profile, feed posts, stories, reels, comments,
                and direct messages.
              </p>
            </div>
          </div>
        ) : isBlue ? (
          <div className="flex items-start gap-4 p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900">
            <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-400/40 flex items-center justify-center shrink-0">
              <BlueTickIcon size="lg" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">
                  Standard Verified Creator
                </span>
                <BlueTickIcon size="sm" />
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                Your account is verified with the standard Rise Blue Tick, confirming your
                authenticity to your audience.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-4 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <div className="w-12 h-12 rounded-2xl bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center shrink-0 text-zinc-400">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <span className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">
                Not Verified
              </span>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                Your account does not currently display a verification badge. You can submit an
                application below for the Blue Tick or the VIP Silver Tick.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Badges Explanation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <BlueTickIcon size="md" />
            <h4 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
              Blue Tick · Standard
            </h4>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Confirms authentic identity for creators, businesses, public figures, and active
            contributors on Rise.
          </p>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <SilverTickIcon size="md" />
            <h4 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
              Silver Tick · VIP Exclusive
            </h4>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Premium metallic platinum badge with radiant shine, reserved for top creators, verified
            public VIPs, and prominent voices.
          </p>
        </div>
      </div>

      {/* Application Form or Review Status */}
      {!isAdmin && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50">
                Apply for Verification
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Submit your credentials for official review by the Rise team
              </p>
            </div>
            {existingApp && (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Application Under Review</span>
              </span>
            )}
          </div>

          {submitSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30 text-xs font-medium space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-sm">
                <CheckCircle2 className="w-4 h-4" />
                Application Submitted Successfully!
              </p>
              <p>
                Our moderation team reviews verification requests within 24–48 hours. Your profile
                details will remain in review until an admin assigns your badge.
              </p>
            </div>
          )}

          {formError && (
            <div className="p-3.5 rounded-2xl bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30 text-xs font-medium">
              {formError}
            </div>
          )}

          <form onSubmit={handleApply} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Select Requested Badge
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRequestedTick('blue')}
                  className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                    requestedTick === 'blue'
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <BlueTickIcon size="md" />
                  <div>
                    <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">Blue Tick</p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Standard Creator</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRequestedTick('silver')}
                  className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                    requestedTick === 'silver'
                      ? 'border-slate-400 bg-slate-100 dark:bg-slate-900/60 ring-1 ring-slate-400'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <SilverTickIcon size="md" />
                  <div>
                    <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      Silver Tick
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">VIP / Exclusive</p>
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Full Legal / Official Name *
                </label>
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="e.g. Kishan Kumar"
                  className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-red-500 cursor-pointer"
                >
                  <option value="Creator & Influencer">Content Creator &amp; Influencer</option>
                  <option value="Artist & Musician">Artist &amp; Musician</option>
                  <option value="Public Figure">Public Figure &amp; Community</option>
                  <option value="Business & Brand">Business, Brand &amp; Enterprise</option>
                  <option value="Journalist & Media">Journalist &amp; Media House</option>
                  <option value="Athlete & Sports">Athlete &amp; Sports Figure</option>
                  <option value="Tech & Developer">Tech, Developer &amp; Innovator</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Official Website or Portfolio / Social Link
              </label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://instagram.com/yourhandle or https://yourportfolio.com"
                className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-red-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Why should this account be verified? *
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly describe your public presence, work, audience, or recent publications..."
                className="w-full p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-red-500 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? 'Submitting Application...'
                  : existingApp
                    ? 'Update Verification Application'
                    : 'Submit Verification Request'}
              </span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

