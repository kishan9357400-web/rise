import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Compass,
  Film,
  Home,
  LogOut,
  MessageCircle,
  Moon,
  PlusSquare,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AgeVerificationScreen } from './components/AgeVerificationScreen';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { CallModal } from './components/CallModal';
import { CameraStudioModal, CapturedStudioResult } from './components/CameraStudioModal';
import { CommentsDrawer } from './components/CommentsDrawer';
import { CreateModal } from './components/CreateModal';
import { DpPreviewModal } from './components/DpPreviewModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreView } from './components/ExploreView';
import { FollowListModal } from './components/FollowListModal';
import { HomeFeed } from './components/HomeFeed';
import { MessagesView } from './components/MessagesView';
import { NotificationsModal } from './components/NotificationsModal';
import { PermissionsModal } from './components/PermissionsModal';
import { ProfessionalDashboardModal } from './components/ProfessionalDashboardModal';
import { ProfileSetupScreen } from './components/ProfileSetupScreen';
import { ProfileView } from './components/ProfileView';
import { ReelsView } from './components/ReelsView';
import { ReelViewerModal } from './components/ReelViewerModal';
import { RiseLogo } from './components/RiseLogo';
import { ShareModal, ShareTarget } from './components/ShareModal';
import { StoryViewer } from './components/StoryViewer';
import { UserProfileModal } from './components/UserProfileModal';
import { isUserAdmin } from './components/VerifiedBadge';
import { DpPreviewProvider, useDpPreview } from './context/DpPreviewContext';
import { PermissionsProvider, usePermissions } from './context/PermissionsContext';
import { AuthStateSnapshot, authService, isUserProfileComplete } from './services/authService';
import { callService } from './services/callService';
import { dbService } from './services/dbService';
import { uploadToCloudinary } from './services/storageService';
import {
  CallSignalingSession,
  CallType,
  CommentItem,
  ConversationItem,
  MessageItem,
  NavTab,
  NotificationItem,
  PostItem,
  ReelItem,
  StoryItem,
  ThemeMode,
  UserProfile,
  VerificationTick,
} from './types/rise';
import { canCommentOnAuthor, canMessageUser, isBlockedBetween } from './utils/privacy';

const THEME_KEY = 'rise_theme_v1';

export default function App() {
  return (
    <ErrorBoundary>
      <PermissionsProvider>
        <DpPreviewProvider>
          <RiseAppContent />
        </DpPreviewProvider>
      </PermissionsProvider>
    </ErrorBoundary>
  );
}

function RiseAppContent() {
  const { isBlockedModalOpen, blockedPermissionKey, closeBlockedHelp } = usePermissions();
  const { isOpen: dpPreviewOpen, closePreview: closeDpPreview } = useDpPreview();

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  const [authState, setAuthState] = useState<AuthStateSnapshot>({
    authReady: false,
    isCheckingProfile: false,
    needsSetup: false,
    firebaseUser: null,
    session: null,
  });

  // Live Firestore collections
  const [rawUsers, setRawUsers] = useState<UserProfile[]>([]);
  const [myFollowerIds, setMyFollowerIds] = useState<string[] | null>(null);
  const [myFollowingIds, setMyFollowingIds] = useState<string[] | null>(null);
  const [rawPosts, setRawPosts] = useState<PostItem[]>([]);
  const [rawReels, setRawReels] = useState<ReelItem[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(new Set());
  const [savedReelIds, setSavedReelIds] = useState<Set<string>>(new Set());
  const [viewedPostIds, setViewedPostIds] = useState<string[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [viewedStoryIds, setViewedStoryIds] = useState<Set<string>>(new Set());
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeMessages, setActiveMessages] = useState<MessageItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeComments, setActiveComments] = useState<CommentItem[]>([]);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);
  const [createModalState, setCreateModalState] = useState<{
    open: boolean;
    mode: 'post' | 'reel' | 'story';
  }>({ open: false, mode: 'post' });
  const [cameraStudioState, setCameraStudioState] = useState<{
    open: boolean;
    aspect: 'post' | 'story';
  }>({ open: false, aspect: 'post' });
  const [capturedStudioMedia, setCapturedStudioMedia] = useState<CapturedStudioResult | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [commentTarget, setCommentTarget] = useState<
    { kind: 'post'; id: string; authorId: string } | { kind: 'reel'; id: string; authorId: string } | null
  >(null);
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);
  const [viewedUserId, setViewedUserId] = useState<string | null>(null);
  const [profileSettingsOpen, setProfileSettingsOpen] = useState(false);
  const [followListState, setFollowListState] = useState<{
    targetUserId: string;
    listType: 'followers' | 'following';
  } | null>(null);
  const [professionalDashboardOpen, setProfessionalDashboardOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [reelViewerState, setReelViewerState] = useState<{
    reelIds: string[];
    initialReelId: string;
    initialIndex: number;
  } | null>(null);
  const [blueTickBusyUserId, setBlueTickBusyUserId] = useState<string | null>(null);
  const [blueTickError, setBlueTickError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [pendingConversation, setPendingConversation] = useState<ConversationItem | null>(null);
  const [actionError, setActionError] = useState('');
  const [isSeeding, setIsSeeding] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [incomingCalls, setIncomingCalls] = useState<CallSignalingSession[]>([]);
  const [activeCallSession, setActiveCallSession] = useState<
    | { role: 'outgoing'; callType: CallType; participant: UserProfile }
    | {
        role: 'incoming';
        callType: CallType;
        participant: UserProfile;
        incomingCall: CallSignalingSession;
      }
    | null
  >(null);

  const actionErrorTimerRef = useRef<number | null>(null);
  const postLikeBusyRef = useRef<Set<string>>(new Set());
  const reelLikeBusyRef = useRef<Set<string>>(new Set());
  const commentLikeBusyRef = useRef<Set<string>>(new Set());
  const followBusyRef = useRef<Set<string>>(new Set());
  const handledCallIdsRef = useRef<Set<string>>(new Set());
  const reconciledCountsSignatureRef = useRef<string>('');
  const prevAuthUidRef = useRef<string | null>(null);

  const clearSavedNavigationRoutes = () => {
    try {
      const routeKeys = ['lastTab', 'lastRoute', 'rise_last_tab', 'rise_last_route', 'rise_active_tab'];
      for (const key of routeKeys) {
        window.localStorage?.removeItem(key);
        window.sessionStorage?.removeItem(key);
      }
      window.localStorage?.setItem('lastTab', 'home');
      window.sessionStorage?.setItem('lastTab', 'home');
    } catch {
      // ignore storage errors
    }
  };

  const resetNavigationToHome = () => {
    setActiveTab('home');
    setProfileSettingsOpen(false);
    setAdminPanelOpen(false);
    setProfessionalDashboardOpen(false);
    setNotificationsOpen(false);
    setViewedUserId(null);
    setFollowListState(null);
    setActiveConversationId(null);
    setCreateModalState({ open: false, mode: 'post' });
    setCameraStudioState({ open: false, aspect: 'post' });
    setCommentTarget(null);
    setShareTarget(null);
    setReelViewerState(null);
    setStoryViewerIndex(null);
    clearSavedNavigationRoutes();
  };

  useEffect(() => {
    return () => {
      if (actionErrorTimerRef.current) {
        window.clearTimeout(actionErrorTimerRef.current);
        actionErrorTimerRef.current = null;
      }
    };
  }, []);

  const showActionError = (err: unknown, fallback: string) => {
    let message = fallback;
    if (err instanceof Error && err.message) {
      message = err.message;
      try {
        const parsed = JSON.parse(err.message) as { error?: string };
        if (parsed?.error) message = parsed.error;
      } catch {
        // plain error message
      }
    }
    setActionError(message);
    if (actionErrorTimerRef.current) {
      window.clearTimeout(actionErrorTimerRef.current);
    }
    actionErrorTimerRef.current = window.setTimeout(() => {
      setActionError('');
      actionErrorTimerRef.current = null;
    }, 5000);
  };

  const handleLogout = async () => {
    setIsSigningOut(true);
    resetNavigationToHome();
    await new Promise((resolve) => window.setTimeout(resolve, 60));
    try {
      await authService.logout();
    } catch (err) {
      showActionError(err, 'Unable to sign out.');
    } finally {
      setIsSigningOut(false);
    }
  };

  // Sync theme to document root
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Subscribe to Firebase Authentication state
  useEffect(() => {
    const unsubscribe = authService.subscribe((snapshot) => {
      const nextUid = snapshot.firebaseUser?.uid || null;
      if (nextUid !== prevAuthUidRef.current) {
        prevAuthUidRef.current = nextUid;
        resetNavigationToHome();
      }
      setAuthState(snapshot);
    });
    return unsubscribe;
  }, []);

  const uid = authState.session?.user.id || authState.firebaseUser?.uid;
  const isVerifiedAuth = Boolean(
    authState.authReady && !authState.isCheckingProfile && authState.firebaseUser && !isSigningOut
  );

  // Attach primary Firestore listeners only when auth is ready and verified
  useEffect(() => {
    if (!isVerifiedAuth || !uid) {
      setRawUsers([]);
      setMyFollowerIds(null);
      setMyFollowingIds(null);
      reconciledCountsSignatureRef.current = '';
      setRawPosts([]);
      setRawReels([]);
      setSavedPostIds(new Set());
      setSavedReelIds(new Set());
      setViewedPostIds([]);
      setStories([]);
      setConversations([]);
      setPendingConversation(null);
      setNotifications([]);
      setIncomingCalls([]);
      setActiveCallSession(null);
      return;
    }

    const unsubUsers = dbService.subscribeUsers(uid, setRawUsers);
    const unsubMyFollowers = dbService.subscribeFollowList(uid, 'followers', setMyFollowerIds);
    const unsubMyFollowing = dbService.subscribeFollowList(uid, 'following', setMyFollowingIds);
    const unsubPosts = dbService.subscribePosts(uid, setRawPosts);
    const unsubReels = dbService.subscribeReels(uid, setRawReels);
    const unsubSavedPosts = dbService.subscribeSavedPostIds(uid, setSavedPostIds);
    const unsubSavedReels = dbService.subscribeSavedReelIds(uid, setSavedReelIds);
    const unsubViewedPosts = dbService.subscribeViewedPostIds(uid, setViewedPostIds);
    const unsubStories = dbService.subscribeStories(setStories);
    const unsubConvs = dbService.subscribeConversations(uid, setConversations);
    const unsubNotifs = dbService.subscribeNotifications(uid, setNotifications);
    const unsubCalls = callService.subscribeIncomingCalls(uid, setIncomingCalls);

    return () => {
      unsubUsers();
      unsubMyFollowers();
      unsubMyFollowing();
      unsubPosts();
      unsubReels();
      unsubSavedPosts();
      unsubSavedReels();
      unsubViewedPosts();
      unsubStories();
      unsubConvs();
      unsubNotifs();
      unsubCalls();
    };
  }, [isVerifiedAuth, uid]);

  const myFollowingSet = useMemo(
    () => (myFollowingIds !== null ? new Set(myFollowingIds) : null),
    [myFollowingIds]
  );

  const users = useMemo(() => {
    if (!uid) return rawUsers;
    return rawUsers.map((u) => {
      if (u.id === uid) {
        return {
          ...u,
          followersCount:
            myFollowerIds !== null ? myFollowerIds.length : u.followersCount,
          followingCount:
            myFollowingIds !== null ? myFollowingIds.length : u.followingCount,
        };
      }
      if (myFollowingSet !== null) {
        return {
          ...u,
          isFollowing: myFollowingSet.has(u.id),
        };
      }
      return u;
    });
  }, [rawUsers, uid, myFollowerIds, myFollowingIds, myFollowingSet]);

  // Surface incoming real-time WebRTC calls across any screen
  useEffect(() => {
    if (!isVerifiedAuth || !uid || activeCallSession || incomingCalls.length === 0) return;
    const nextIncoming = incomingCalls.find((c) => !handledCallIdsRef.current.has(c.id));
    if (!nextIncoming) return;

    handledCallIdsRef.current.add(nextIncoming.id);
    const liveCurrentUser = users.find((u) => u.id === uid) || authState.session?.user;
    const callerFromUsers = users.find((u) => u.id === nextIncoming.callerId);
    if (callerFromUsers && isBlockedBetween(liveCurrentUser, callerFromUsers)) {
      return;
    }
    const callerProfile: UserProfile = callerFromUsers || {
      id: nextIncoming.callerId,
      username: nextIncoming.callerUsername || 'creator',
      displayName: nextIncoming.callerName || 'Rise Creator',
      email: '',
      avatarUrl: nextIncoming.callerAvatarUrl,
      avatarColor: nextIncoming.callerAvatarColor || '#DC2626',
      bio: '',
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
    };

    setActiveCallSession({
      role: 'incoming',
      callType: nextIncoming.callType,
      participant: callerProfile,
      incomingCall: nextIncoming,
    });
  }, [isVerifiedAuth, uid, activeCallSession, incomingCalls, users, authState.session]);

  // Lock document root scroll & disable mobile pull-to-refresh while inside Messages
  const isMessagesTab = activeTab === 'messages';
  const isInsideActiveChat = activeTab === 'messages' && Boolean(activeConversationId);

  useEffect(() => {
    document.documentElement.classList.toggle('chat-viewport-lock', isMessagesTab);
    return () => {
      document.documentElement.classList.remove('chat-viewport-lock');
    };
  }, [isMessagesTab]);

  // Attach active conversation messages listener only when a chat thread is open
  useEffect(() => {
    if (!isVerifiedAuth || !activeConversationId) {
      setActiveMessages([]);
      return;
    }
    const unsub = dbService.subscribeMessages(activeConversationId, setActiveMessages);
    return unsub;
  }, [isVerifiedAuth, activeConversationId]);

  // Attach comments listener only when CommentsDrawer is open
  useEffect(() => {
    if (!isVerifiedAuth || !commentTarget || !uid) {
      setActiveComments([]);
      return;
    }
    const unsub = dbService.subscribeComments(
      commentTarget.kind === 'post' ? 'posts' : 'reels',
      commentTarget.id,
      uid,
      setActiveComments
    );
    return unsub;
  }, [isVerifiedAuth, commentTarget, uid]);

  // Real online presence & periodic 30s heartbeat
  useEffect(() => {
    if (!isVerifiedAuth || !uid) return;

    const markOnline = () => {
      if (document.visibilityState === 'visible') {
        void dbService.updateUserPresence(uid, true);
      }
    };
    const markOffline = () => {
      void dbService.updateUserPresence(uid, false);
    };

    markOnline();

    const heartbeatId = window.setInterval(markOnline, 30_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        markOnline();
      } else {
        markOffline();
      }
    };

    window.addEventListener('focus', markOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', markOffline);
    window.addEventListener('pagehide', markOffline);

    return () => {
      window.clearInterval(heartbeatId);
      window.removeEventListener('focus', markOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', markOffline);
      window.removeEventListener('pagehide', markOffline);
      void dbService.updateUserPresence(uid, false);
    };
  }, [isVerifiedAuth, uid]);

  // Compute navigation depth & back button handler for Mobile / PWA History API + Capacitor
  const navDepth =
    (isBlockedModalOpen ? 1 : 0) +
    (dpPreviewOpen ? 1 : 0) +
    (cameraStudioState.open ? 1 : 0) +
    (createModalState.open ? 1 : 0) +
    (shareTarget ? 1 : 0) +
    (notificationsOpen ? 1 : 0) +
    (commentTarget ? 1 : 0) +
    (reelViewerState ? 1 : 0) +
    (storyViewerIndex !== null ? 1 : 0) +
    (followListState ? 1 : 0) +
    (adminPanelOpen ? 1 : 0) +
    (professionalDashboardOpen ? 1 : 0) +
    (viewedUserId ? 1 : 0) +
    (activeTab === 'messages' && activeConversationId ? 1 : 0) +
    (activeTab === 'profile' && profileSettingsOpen ? 1 : 0) +
    (activeTab !== 'home' ? 1 : 0);

  const closeTopMostLayerRef = useRef<() => boolean>(() => false);
  closeTopMostLayerRef.current = () => {
    if (isBlockedModalOpen) {
      closeBlockedHelp();
      return true;
    }
    if (dpPreviewOpen) {
      closeDpPreview();
      return true;
    }
    if (cameraStudioState.open) {
      setCameraStudioState((prev) => ({ ...prev, open: false }));
      return true;
    }
    if (createModalState.open) {
      setCapturedStudioMedia(null);
      setCreateModalState((prev) => ({ ...prev, open: false }));
      return true;
    }
    if (shareTarget) {
      setShareTarget(null);
      return true;
    }
    if (notificationsOpen) {
      setNotificationsOpen(false);
      return true;
    }
    if (commentTarget) {
      setCommentTarget(null);
      return true;
    }
    if (reelViewerState) {
      setReelViewerState(null);
      return true;
    }
    if (storyViewerIndex !== null) {
      setStoryViewerIndex(null);
      return true;
    }
    if (followListState) {
      setFollowListState(null);
      return true;
    }
    if (adminPanelOpen) {
      setAdminPanelOpen(false);
      return true;
    }
    if (professionalDashboardOpen) {
      setProfessionalDashboardOpen(false);
      return true;
    }
    if (viewedUserId) {
      setViewedUserId(null);
      return true;
    }
    if (activeTab === 'messages' && activeConversationId) {
      setActiveConversationId(null);
      return true;
    }
    if (activeTab === 'profile' && profileSettingsOpen) {
      setProfileSettingsOpen(false);
      return true;
    }
    if (activeTab !== 'home') {
      setActiveTab('home');
      return true;
    }
    return false;
  };

  const navDepthRef = useRef(navDepth);
  navDepthRef.current = navDepth;
  const guardActiveRef = useRef(false);

  // Sync browser History guard whenever user is beyond root Home tab
  useEffect(() => {
    if (!isVerifiedAuth) {
      guardActiveRef.current = false;
      return;
    }
    if (navDepth > 0 && !guardActiveRef.current) {
      try {
        window.history.pushState({ riseNavGuard: true }, '');
        guardActiveRef.current = true;
      } catch {
        // ignore sandbox history errors
      }
    }
  }, [isVerifiedAuth, navDepth]);

  useEffect(() => {
    if (!isVerifiedAuth) return;

    const handlePopState = () => {
      guardActiveRef.current = false;
      const closed = closeTopMostLayerRef.current();
      if (closed) {
        window.setTimeout(() => {
          if (navDepthRef.current > 0 && !guardActiveRef.current) {
            try {
              window.history.pushState({ riseNavGuard: true }, '');
              guardActiveRef.current = true;
            } catch {
              // ignore
            }
          }
        }, 0);
      }
    };

    const handleNativeBackButton = (e: Event) => {
      if (closeTopMostLayerRef.current()) {
        e.preventDefault();
      }
    };

    window.addEventListener('popstate', handlePopState);
    document.addEventListener('backbutton', handleNativeBackButton);

    let disposed = false;
    let capacitorRemove: (() => void) | undefined;
    try {
      const capApp = (window as unknown as {
        Capacitor?: {
          Plugins?: {
            App?: {
              addListener?: (
                event: string,
                cb: () => void
              ) => Promise<{ remove: () => void }> | { remove: () => void };
              exitApp?: () => void;
            };
          };
        };
      }).Capacitor?.Plugins?.App;

      if (capApp?.addListener) {
        const res = capApp.addListener('backButton', () => {
          const handled = closeTopMostLayerRef.current();
          if (!handled && capApp.exitApp) {
            capApp.exitApp();
          }
        });
        if (res && typeof (res as Promise<{ remove: () => void }>).then === 'function') {
          void (res as Promise<{ remove: () => void }>).then((handle) => {
            if (disposed) {
              handle?.remove?.();
            } else {
              capacitorRemove = handle?.remove;
            }
          });
        } else if (res && typeof (res as { remove?: () => void }).remove === 'function') {
          capacitorRemove = (res as { remove: () => void }).remove;
        }
      }
    } catch {
      // Capacitor not installed in pure web/PWA runtime
    }

    return () => {
      disposed = true;
      window.removeEventListener('popstate', handlePopState);
      document.removeEventListener('backbutton', handleNativeBackButton);
      capacitorRemove?.();
    };
  }, [isVerifiedAuth]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const posts = useMemo(
    () =>
      rawPosts.map((p) => ({
        ...p,
        isSaved: savedPostIds.has(p.id),
      })),
    [rawPosts, savedPostIds]
  );

  const reels = useMemo(
    () =>
      rawReels.map((r) => ({
        ...r,
        isSaved: savedReelIds.has(r.id),
      })),
    [rawReels, savedReelIds]
  );

  const hydratedStories = useMemo(() => {
    const nowMs = Date.now();
    return stories
      .filter((s) => !s.expiresAtMs || s.expiresAtMs > nowMs)
      .map((s) => ({
        ...s,
        viewed: viewedStoryIds.has(s.id),
      }));
  }, [stories, viewedStoryIds]);

  const currentUser = useMemo(() => {
    if (!authState.session) return null;
    const live = users.find((u) => u.id === authState.session!.user.id);
    if (live) {
      return {
        ...live,
        email: authState.session.user.email,
        isProfileComplete: Boolean(
          live.isProfileComplete || authState.session.user.isProfileComplete || !authState.needsSetup
        ),
        isAgeVerified: Boolean(live.isAgeVerified || authState.session.user.isAgeVerified),
        dateOfBirth: live.dateOfBirth || authState.session.user.dateOfBirth,
      };
    }
    const sessionUser = authState.session.user;
    return {
      ...sessionUser,
      followersCount:
        myFollowerIds !== null ? myFollowerIds.length : sessionUser.followersCount,
      followingCount:
        myFollowingIds !== null ? myFollowingIds.length : sessionUser.followingCount,
    };
  }, [authState.session, authState.needsSetup, users, myFollowerIds, myFollowingIds]);

  const viewedUser = useMemo(() => {
    if (!viewedUserId) return null;
    return users.find((u) => u.id === viewedUserId) || null;
  }, [users, viewedUserId]);

  const followListTargetUser = useMemo(() => {
    if (!followListState) return null;
    if (currentUser && followListState.targetUserId === currentUser.id) return currentUser;
    return users.find((u) => u.id === followListState.targetUserId) || null;
  }, [currentUser, followListState, users]);

  // Reconcile stored currentUser follower/following counters with live subcollection counts
  useEffect(() => {
    if (!isVerifiedAuth || !uid) return;
    if (myFollowerIds === null && myFollowingIds === null) return;
    const rawCurrentUser = rawUsers.find((u) => u.id === uid);
    if (!rawCurrentUser) return;

    const nextFollowersCount =
      myFollowerIds !== null && rawCurrentUser.followersCount !== myFollowerIds.length
        ? myFollowerIds.length
        : undefined;
    const nextFollowingCount =
      myFollowingIds !== null && rawCurrentUser.followingCount !== myFollowingIds.length
        ? myFollowingIds.length
        : undefined;

    if (nextFollowersCount === undefined && nextFollowingCount === undefined) return;

    const sig = `${uid}:${nextFollowersCount ?? '-'}:${nextFollowingCount ?? '-'}`;
    if (reconciledCountsSignatureRef.current === sig) return;
    reconciledCountsSignatureRef.current = sig;

    void dbService.reconcileFollowCounts(uid, {
      followersCount: nextFollowersCount,
      followingCount: nextFollowingCount,
    });
  }, [isVerifiedAuth, uid, rawUsers, myFollowerIds, myFollowingIds]);

  const activeViewerReels = useMemo(() => {
    if (!reelViewerState) return [];
    const reelMap = new Map(reels.map((r) => [r.id, r]));
    return reelViewerState.reelIds
      .map((id) => reelMap.get(id))
      .filter((r): r is ReelItem => Boolean(r));
  }, [reelViewerState, reels]);

  const displayConversations = useMemo(() => {
    if (!pendingConversation) return conversations;
    if (conversations.some((c) => c.id === pendingConversation.id)) {
      return conversations;
    }
    return [pendingConversation, ...conversations];
  }, [conversations, pendingConversation]);

  const unreadMessagesCount = useMemo(
    () => displayConversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [displayConversations]
  );

  const notificationsEnabled = currentUser?.notificationsEnabled !== false;

  const unreadNotificationsCount = useMemo(
    () => (notificationsEnabled ? notifications.filter((n) => !n.read).length : 0),
    [notifications, notificationsEnabled]
  );

  if (!authState.authReady || authState.isCheckingProfile) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 relative overflow-hidden select-none">
        {/* Subtle Ambient Crimson Background Glow */}
        <div
          className="absolute -top-32 left-1/2 -translate-x-1/2 w-96 h-96 bg-red-600/15 rounded-full blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-32 left-1/2 -translate-x-1/2 w-96 h-96 bg-rose-900/10 rounded-full blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        {/* Brand Splash Content */}
        <div className="relative z-10 flex flex-col items-center text-center animate-in fade-in duration-300">
          <RiseLogo size={80} showGlow={true} className="mb-5 shadow-2xl rounded-3xl" />
          <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white">
            Rise
          </h1>
          <p className="text-xs sm:text-sm font-medium text-zinc-400 mt-1.5 tracking-wide">
            Visual Creator Community · Stories &amp; Reels
          </p>

          {/* Loading Indicator */}
          <div className="mt-8 flex flex-col items-center gap-2.5">
            <div className="w-36 h-1 rounded-full bg-zinc-800 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-red-600 via-rose-500 to-pink-500 rounded-full animate-[pulse_1.5s_ease-in-out_infinite]" />
            </div>
            <p className="text-[11px] text-zinc-500 font-mono tracking-tight">
              Initializing Rise...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!authState.firebaseUser || !currentUser) {
    return (
      <AuthScreen
        theme={theme}
        onToggleTheme={toggleTheme}
        pendingVerificationEmail={null}
        hydrationError={authState.hydrationError}
        onRetryHydration={() => void authService.retryHydration()}
        onVerificationComplete={() => {
          resetNavigationToHome();
        }}
      />
    );
  }

  // Single source of truth: Only render setup if authState.needsSetup is true and profile is incomplete
  const needsSetup = Boolean(authState.needsSetup && !isUserProfileComplete(currentUser));

  if (needsSetup) {
    return (
      <ProfileSetupScreen
        currentUser={currentUser}
        firebaseUser={authState.firebaseUser}
        onProfileCompleted={(updatedProfile) => {
          setRawUsers((prev) => {
            const index = prev.findIndex((u) => u.id === updatedProfile.id);
            if (index >= 0) {
              const next = [...prev];
              next[index] = updatedProfile;
              return next;
            }
            return [updatedProfile, ...prev];
          });
          resetNavigationToHome();
          authService.markProfileComplete(updatedProfile);
        }}
        onSignOut={() => void handleLogout()}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  // Mandatory 18+ Age Verification Gate before entering main app
  if (!currentUser.isAgeVerified) {
    return (
      <AgeVerificationScreen
        currentUser={currentUser}
        onAgeVerified={async (dob) => {
          await dbService.verifyUserAge(currentUser.id, dob);
          const updatedUser: UserProfile = {
            ...currentUser,
            isAgeVerified: true,
            dateOfBirth: dob,
            isProfileComplete: true,
          };
          setRawUsers((prev) =>
            prev.map((u) => (u.id === currentUser.id ? updatedUser : u))
          );
          resetNavigationToHome();
          authService.markProfileComplete(updatedUser);
        }}
        onSignOut={() => void handleLogout()}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const handleOpenConversation = (conversationId: string | null) => {
    setMessageError('');
    setActiveConversationId(conversationId);
    if (conversationId) {
      const conv = displayConversations.find((c) => c.id === conversationId);
      if (conv) {
        void dbService.markConversationRead(conversationId, currentUser.id, conv.unreadBy);
      }
    }
  };

  const closeCompetingOverlays = () => {
    setViewedUserId(null);
    setAdminPanelOpen(false);
    setNotificationsOpen(false);
    setFollowListState(null);
    setProfessionalDashboardOpen(false);
    setShareTarget(null);
    setCommentTarget(null);
    setReelViewerState(null);
    setStoryViewerIndex(null);
  };

  const handleStartConversationWithUser = async (otherUserId: string) => {
    setMessageError('');
    if (!otherUserId || otherUserId === currentUser.id) {
      showActionError(new Error('You cannot start a direct message with yourself.'), 'Cannot message yourself.');
      return;
    }
    const targetRecipient = users.find((u) => u.id === otherUserId);
    if (targetRecipient) {
      const dmCheck = canMessageUser(currentUser, targetRecipient);
      if (!dmCheck.allowed) {
        const msg = dmCheck.reason || 'You cannot message this user.';
        setMessageError(msg);
        showActionError(new Error(msg), msg);
        return;
      }
    }

    closeCompetingOverlays();
    const pair = [currentUser.id, otherUserId].sort();
    const expectedConvId = `conv_${pair[0]}_${pair[1]}`.slice(0, 128);
    const alreadyExists = conversations.some((c) => c.id === expectedConvId);

    if (!alreadyExists) {
      setPendingConversation({
        id: expectedConvId,
        participantIds: pair,
        participantId: otherUserId,
        lastMessage: '',
        lastMessageAt: 'Just now',
        updatedAtMs: Date.now(),
        unreadCount: 0,
        unreadBy: [],
      });
    } else {
      setActiveConversationId(expectedConvId);
    }
    setActiveTab('messages');

    try {
      const convId = await dbService.getOrCreateConversation(currentUser.id, otherUserId);
      setActiveConversationId(convId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open conversation.';
      setMessageError(msg);
      showActionError(err, 'Unable to open conversation.');
    }
  };

  const handleSendMessage = async (
    convId: string,
    payload: string | { text?: string; mediaFile?: File | null; mediaType?: 'image' | 'video' | null }
  ) => {
    const rawText = typeof payload === 'string' ? payload : payload.text || '';
    const mediaFile = typeof payload === 'string' ? null : payload.mediaFile || null;
    const pickedMediaType = typeof payload === 'string' ? undefined : payload.mediaType || undefined;
    const cleanText = rawText.trim();
    if ((!cleanText && !mediaFile) || !currentUser) return;
    setMessageError('');

    const conv = displayConversations.find((c) => c.id === convId);
    const receiverId =
      conv?.participantId ||
      conv?.participantIds.find((id) => id !== currentUser.id) ||
      '';

    if (!receiverId || receiverId === currentUser.id) {
      const errMsg = 'Cannot send a message without a valid recipient.';
      setMessageError(errMsg);
      showActionError(new Error(errMsg), errMsg);
      return;
    }

    const receiverProfile = users.find((u) => u.id === receiverId);
    if (receiverProfile) {
      const dmCheck = canMessageUser(currentUser, receiverProfile);
      if (!dmCheck.allowed) {
        const errMsg = dmCheck.reason || 'You cannot message this user.';
        setMessageError(errMsg);
        showActionError(new Error(errMsg), errMsg);
        return;
      }
    }

    const participantIds =
      conv?.participantIds && conv.participantIds.length >= 2
        ? conv.participantIds
        : [currentUser.id, receiverId].sort();

    const resolvedLocalMediaType: 'image' | 'video' | undefined = mediaFile
      ? pickedMediaType || (mediaFile.type.startsWith('video/') ? 'video' : 'image')
      : undefined;
    const previewBlobUrl = mediaFile ? URL.createObjectURL(mediaFile) : undefined;
    const previewLabel =
      cleanText || (resolvedLocalMediaType === 'video' ? 'Sent a video' : 'Sent a photo');

    const optimisticId = `temp_msg_${Date.now()}`;
    const optimisticMsg: MessageItem = {
      id: optimisticId,
      conversationId: convId,
      senderId: currentUser.id,
      receiverId,
      text: cleanText,
      mediaUrl: previewBlobUrl,
      mediaType: resolvedLocalMediaType,
      createdAt: 'Just now',
      read: true,
    };
    setActiveMessages((prev) => [...prev, optimisticMsg]);

    if (pendingConversation?.id === convId) {
      setPendingConversation((prev) =>
        prev
          ? {
              ...prev,
              lastMessage: previewLabel,
              lastMessageAt: 'Just now',
              updatedAtMs: Date.now(),
            }
          : prev
      );
    }

    try {
      let uploadedMedia: { mediaUrl: string; mediaType: 'image' | 'video' } | undefined;
      if (mediaFile) {
        const uploaded = await uploadToCloudinary(mediaFile);
        uploadedMedia = {
          mediaUrl: uploaded.url,
          mediaType: uploaded.mediaType === 'video' ? 'video' : 'image',
        };
      }
      await dbService.sendMessage(
        convId,
        participantIds,
        currentUser.id,
        cleanText,
        receiverId,
        uploadedMedia
      );
    } catch (err) {
      setActiveMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      const msg = err instanceof Error ? err.message : 'Failed to send message. Please try again.';
      setMessageError(msg);
      showActionError(err, 'Failed to send message.');
      throw err;
    } finally {
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
      }
    }
  };

  const handleReplyToStory = async (recipientId: string, text: string) => {
    if (!recipientId || recipientId === currentUser.id) return;
    const recipient = users.find((u) => u.id === recipientId);
    if (recipient) {
      const dmCheck = canMessageUser(currentUser, recipient);
      if (!dmCheck.allowed) {
        showActionError(new Error(dmCheck.reason || 'Cannot reply to this story.'), 'Cannot reply to this story.');
        return;
      }
    }
    try {
      const convId = await dbService.getOrCreateConversation(currentUser.id, recipientId);
      await dbService.sendMessage(
        convId,
        [currentUser.id, recipientId].sort(),
        currentUser.id,
        text,
        recipientId
      );
    } catch (err) {
      showActionError(err, 'Failed to reply to story.');
    }
  };

  const handleRecordPostView = (postId: string) => {
    if (viewedPostIds[0] === postId) return;
    void dbService.recordPostView(currentUser.id, postId);
  };

  const handleRecordReelView = (reelId: string) => {
    void dbService.recordReelView(currentUser.id, reelId);
  };

  const handleOpenPostComments = (post: PostItem) => {
    handleRecordPostView(post.id);
    setCommentTarget({ kind: 'post', id: post.id, authorId: post.authorId });
  };

  const handleOpenReelComments = (reel: ReelItem) => {
    setCommentTarget({ kind: 'reel', id: reel.id, authorId: reel.authorId });
  };

  const handleShareToStory = async (target: ShareTarget, note?: string) => {
    if (!currentUser) return;
    const isReel = target.kind === 'reel';
    const label = isReel ? 'reel' : 'post';
    const baseText = note
      ? `${note} · Shared ${label} from @${target.item.authorUsername}`
      : `Shared @${target.item.authorUsername}'s ${label}: ${target.item.caption}`;
    const caption = baseText.trim().slice(0, 300) || `Shared from @${target.item.authorUsername}`;
    const reelMetadata =
      isReel
        ? {
            isReelStory: true,
            sourceReelId: target.item.id,
            duration: (target.item as ReelItem).durationSec || undefined,
            audioLabel: (target.item as ReelItem).audioLabel,
            musicUrl: (target.item as ReelItem).musicUrl,
            musicVolume: (target.item as ReelItem).musicVolume,
            muteOriginalAudio: (target.item as ReelItem).muteOriginalAudio,
          }
        : {};
    await dbService.createStory(currentUser, {
      mediaUrl: target.item.mediaUrl,
      mediaType: isReel ? 'video' : target.item.mediaType,
      visualVariant: target.item.visualVariant,
      caption,
      ...reelMetadata,
    });
  };

  const handleShareToChat = async (target: ShareTarget, friend: UserProfile, note?: string) => {
    if (!currentUser || !friend.id || friend.id === currentUser.id) {
      throw new Error('Please choose another Rise user to send to.');
    }
    const dmCheck = canMessageUser(currentUser, friend);
    if (!dmCheck.allowed) {
      throw new Error(dmCheck.reason || `Cannot send messages to @${friend.username}.`);
    }
    const convId = await dbService.getOrCreateConversation(currentUser.id, friend.id);
    const kindLabel = target.kind === 'reel' ? 'Reel' : 'Post';
    const parts = [
      `Shared ${kindLabel} from @${target.item.authorUsername}`,
      target.item.caption.slice(0, 220),
      note ? `Note: ${note}` : '',
      target.item.mediaUrl ? target.item.mediaUrl : '',
    ].filter(Boolean);
    const text = parts.join('\n').slice(0, 2000);
    await dbService.sendMessage(convId, [currentUser.id, friend.id].sort(), currentUser.id, text, friend.id);
  };

  const handleSeedShowcase = async () => {
    setIsSeeding(true);
    try {
      await dbService.seedStarterContent(currentUser);
    } catch (err) {
      console.warn('handleSeedShowcase error:', err);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleOpenUserProfile = (userId: string) => {
    setBlueTickError('');
    closeCompetingOverlays();
    if (userId === currentUser.id) {
      setViewedUserId(null);
      setActiveTab('profile');
      return;
    }
    setViewedUserId(userId);
  };

  const handleSetUserVerificationTick = async (
    targetUser: UserProfile,
    tick: VerificationTick
  ) => {
    if (!isUserAdmin(currentUser) || isUserAdmin(targetUser)) return;
    setBlueTickError('');
    setBlueTickBusyUserId(targetUser.id);
    try {
      await dbService.setUserVerificationTick(targetUser.id, tick);
    } catch (err) {
      setBlueTickError(
        err instanceof Error ? err.message : 'Unable to update verification badge.'
      );
    } finally {
      setBlueTickBusyUserId(null);
    }
  };

  const handleToggleLikePost = async (post: PostItem, forceLike?: boolean) => {
    if (!currentUser) return;
    handleRecordPostView(post.id);
    const targetState = forceLike !== undefined ? forceLike : !post.isLiked;
    if (post.isLiked === targetState) return;
    if (postLikeBusyRef.current.has(post.id)) return;
    postLikeBusyRef.current.add(post.id);

    const prevLiked = post.isLiked;
    const prevLikesCount = post.likesCount;
    const countDiff = targetState ? 1 : -1;

    setRawPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              isLiked: targetState,
              likesCount: Math.max(0, p.likesCount + countDiff),
            }
          : p
      )
    );

    try {
      await dbService.toggleLikePost(post, currentUser, forceLike);
    } catch (err) {
      setRawPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, isLiked: prevLiked, likesCount: prevLikesCount }
            : p
        )
      );
      showActionError(err, 'Unable to update post like.');
    } finally {
      postLikeBusyRef.current.delete(post.id);
    }
  };

  const handleToggleLikeReel = async (reel: ReelItem, forceLike?: boolean) => {
    if (!currentUser) return;
    handleRecordReelView(reel.id);
    const targetState = forceLike !== undefined ? forceLike : !reel.isLiked;
    if (reel.isLiked === targetState) return;
    if (reelLikeBusyRef.current.has(reel.id)) return;
    reelLikeBusyRef.current.add(reel.id);

    const prevLiked = reel.isLiked;
    const prevLikesCount = reel.likesCount;
    const countDiff = targetState ? 1 : -1;

    setRawReels((prev) =>
      prev.map((r) =>
        r.id === reel.id
          ? {
              ...r,
              isLiked: targetState,
              likesCount: Math.max(0, r.likesCount + countDiff),
            }
          : r
      )
    );

    try {
      await dbService.toggleLikeReel(reel, currentUser, forceLike);
    } catch (err) {
      setRawReels((prev) =>
        prev.map((r) =>
          r.id === reel.id
            ? { ...r, isLiked: prevLiked, likesCount: prevLikesCount }
            : r
        )
      );
      showActionError(err, 'Unable to update reel like.');
    } finally {
      reelLikeBusyRef.current.delete(reel.id);
    }
  };

  const handleToggleSavePost = async (post: PostItem) => {
    if (!currentUser) return;
    handleRecordPostView(post.id);
    const currentlySaved = savedPostIds.has(post.id);
    setSavedPostIds((prev) => {
      const next = new Set(prev);
      if (currentlySaved) next.delete(post.id);
      else next.add(post.id);
      return next;
    });

    try {
      await dbService.toggleSavePost(currentUser.id, post.id, currentlySaved);
    } catch (err) {
      setSavedPostIds((prev) => {
        const next = new Set(prev);
        if (currentlySaved) next.add(post.id);
        else next.delete(post.id);
        return next;
      });
      showActionError(err, 'Unable to update saved post.');
    }
  };

  const handleToggleSaveReel = async (reel: ReelItem) => {
    if (!currentUser) return;
    const currentlySaved = savedReelIds.has(reel.id);
    setSavedReelIds((prev) => {
      const next = new Set(prev);
      if (currentlySaved) next.delete(reel.id);
      else next.add(reel.id);
      return next;
    });

    try {
      await dbService.toggleSaveReel(currentUser.id, reel.id, currentlySaved);
    } catch (err) {
      setSavedReelIds((prev) => {
        const next = new Set(prev);
        if (currentlySaved) next.add(reel.id);
        else next.delete(reel.id);
        return next;
      });
      showActionError(err, 'Unable to update saved reel.');
    }
  };

  const handleToggleFollow = async (target: UserProfile) => {
    if (!currentUser || !target.id || target.id === currentUser.id) return;
    if (followBusyRef.current.has(target.id)) return;
    followBusyRef.current.add(target.id);

    const existingTarget = users.find((u) => u.id === target.id);
    const wasFollowing = Boolean(existingTarget?.isFollowing ?? target.isFollowing);
    const prevTargetFollowers = existingTarget?.followersCount ?? target.followersCount;
    const prevCurrentFollowing = currentUser.followingCount;
    const prevMyFollowingIds = myFollowingIds;

    setMyFollowingIds((prev) => {
      if (prev === null) return prev;
      if (wasFollowing) {
        return prev.filter((id) => id !== target.id);
      }
      return prev.includes(target.id) ? prev : [...prev, target.id];
    });

    setRawUsers((prev) => {
      const hasTarget = prev.some((u) => u.id === target.id);
      const updated = prev.map((u) => {
        if (u.id === target.id) {
          return {
            ...u,
            isFollowing: !wasFollowing,
            followersCount: Math.max(0, u.followersCount + (wasFollowing ? -1 : 1)),
          };
        }
        if (u.id === currentUser.id) {
          return {
            ...u,
            followingCount: Math.max(0, u.followingCount + (wasFollowing ? -1 : 1)),
          };
        }
        return u;
      });
      if (!hasTarget) {
        updated.push({
          ...target,
          isFollowing: !wasFollowing,
          followersCount: Math.max(0, prevTargetFollowers + (wasFollowing ? -1 : 1)),
        });
      }
      return updated;
    });

    try {
      await dbService.toggleFollow(currentUser, target.id, wasFollowing);
    } catch (err) {
      setMyFollowingIds(prevMyFollowingIds);
      setRawUsers((prev) =>
        prev.map((u) => {
          if (u.id === target.id) {
            return { ...u, isFollowing: wasFollowing, followersCount: prevTargetFollowers };
          }
          if (u.id === currentUser.id) {
            return { ...u, followingCount: prevCurrentFollowing };
          }
          return u;
        })
      );
      showActionError(err, 'Unable to update follow status.');
    } finally {
      followBusyRef.current.delete(target.id);
    }
  };

  const handleRemoveFollower = async (follower: UserProfile) => {
    if (!currentUser || !follower.id || follower.id === currentUser.id) return;
    const prevMyFollowerIds = myFollowerIds;
    const existingFollower = rawUsers.find((u) => u.id === follower.id);
    const prevTargetFollowing = existingFollower?.followingCount ?? follower.followingCount;
    const prevCurrentFollowers = currentUser.followersCount;

    setMyFollowerIds((prev) => (prev === null ? prev : prev.filter((id) => id !== follower.id)));
    setRawUsers((prev) =>
      prev.map((u) => {
        if (u.id === currentUser.id) {
          return { ...u, followersCount: Math.max(0, u.followersCount - 1) };
        }
        if (u.id === follower.id) {
          return { ...u, followingCount: Math.max(0, u.followingCount - 1) };
        }
        return u;
      })
    );

    try {
      await dbService.removeFollower(currentUser, follower.id);
    } catch (err) {
      setMyFollowerIds(prevMyFollowerIds);
      setRawUsers((prev) =>
        prev.map((u) => {
          if (u.id === currentUser.id) {
            return { ...u, followersCount: prevCurrentFollowers };
          }
          if (u.id === follower.id) {
            return { ...u, followingCount: prevTargetFollowing };
          }
          return u;
        })
      );
      showActionError(err, 'Unable to remove follower.');
      throw err;
    }
  };

  const handleRequestFollow = async (target: UserProfile) => {
    if (!currentUser || !target.id || target.id === currentUser.id) return;
    setRawUsers((prev) =>
      prev.map((u) => (u.id === target.id ? { ...u, hasPendingFollowRequest: true } : u))
    );
    try {
      await dbService.requestFollow(currentUser, target.id);
    } catch (err) {
      setRawUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, hasPendingFollowRequest: false } : u))
      );
      showActionError(err, 'Unable to send follow request.');
    }
  };

  const handleCancelFollowRequest = async (target: UserProfile) => {
    if (!currentUser || !target.id) return;
    setRawUsers((prev) =>
      prev.map((u) => (u.id === target.id ? { ...u, hasPendingFollowRequest: false } : u))
    );
    try {
      await dbService.cancelFollowRequest(currentUser.id, target.id);
    } catch (err) {
      setRawUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, hasPendingFollowRequest: true } : u))
      );
      showActionError(err, 'Unable to cancel follow request.');
    }
  };

  const handleAcceptFollowRequest = async (requesterId: string) => {
    if (!currentUser) return;
    try {
      await dbService.acceptFollowRequest(currentUser, requesterId);
    } catch (err) {
      showActionError(err, 'Unable to accept follow request.');
    }
  };

  const handleDeclineFollowRequest = async (requesterId: string) => {
    if (!currentUser) return;
    try {
      await dbService.declineFollowRequest(currentUser.id, requesterId);
    } catch (err) {
      showActionError(err, 'Unable to decline follow request.');
    }
  };

  const handleUpdateChatSettings = async (
    convId: string,
    patch: { chatTheme?: string; chatNicknames?: Record<string, string> }
  ) => {
    await dbService.setChatThemeAndNicknames(convId, patch.chatTheme, patch.chatNicknames);
  };

  const handleToggleBlockUser = async (targetUserId: string, block: boolean) => {
    if (!currentUser) return;
    const prevBlocked = currentUser.blockedUsers || [];
    const nextBlocked = block
      ? Array.from(new Set([...prevBlocked, targetUserId]))
      : prevBlocked.filter((id) => id !== targetUserId);
    setRawUsers((prev) =>
      prev.map((u) => (u.id === currentUser.id ? { ...u, blockedUsers: nextBlocked } : u))
    );
    try {
      await dbService.toggleBlockUser(currentUser.id, targetUserId, block);
    } catch (err) {
      setRawUsers((prev) =>
        prev.map((u) => (u.id === currentUser.id ? { ...u, blockedUsers: prevBlocked } : u))
      );
      showActionError(err, 'Unable to update block status.');
      throw err;
    }
  };

  const handleAddComment = async (
    kind: 'posts' | 'reels',
    targetId: string,
    targetAuthorId: string,
    text: string
  ) => {
    if (!currentUser || !text.trim()) return;
    const targetAuthor = users.find((u) => u.id === targetAuthorId);
    const commentCheck = canCommentOnAuthor(currentUser, targetAuthor);
    if (!commentCheck.allowed) {
      showActionError(
        new Error(commentCheck.reason || 'Comments are restricted.'),
        'Comments are restricted.'
      );
      return;
    }
    const cleanText = text.trim();
    const commentId = dbService.createCommentId(kind, targetId);

    if (kind === 'posts') {
      handleRecordPostView(targetId);
      setRawPosts((prev) =>
        prev.map((p) =>
          p.id === targetId ? { ...p, commentsCount: p.commentsCount + 1 } : p
        )
      );
    } else {
      setRawReels((prev) =>
        prev.map((r) =>
          r.id === targetId ? { ...r, commentsCount: r.commentsCount + 1 } : r
        )
      );
    }

    const optimisticComment: CommentItem = {
      id: commentId,
      userId: currentUser.id,
      username: currentUser.username,
      displayName: currentUser.displayName,
      avatarUrl: currentUser.avatarUrl,
      avatarColor: currentUser.avatarColor,
      text: cleanText,
      createdAt: 'Just now',
      likesCount: 0,
      isLiked: false,
    };

    const isDrawerOpenForTarget = commentTarget?.id === targetId;
    if (isDrawerOpenForTarget) {
      setActiveComments((prev) => [...prev, optimisticComment]);
    }

    try {
      await dbService.addComment(kind, targetId, targetAuthorId, currentUser, cleanText, commentId);
    } catch (err) {
      if (kind === 'posts') {
        setRawPosts((prev) =>
          prev.map((p) =>
            p.id === targetId ? { ...p, commentsCount: Math.max(0, p.commentsCount - 1) } : p
          )
        );
      } else {
        setRawReels((prev) =>
          prev.map((r) =>
            r.id === targetId ? { ...r, commentsCount: Math.max(0, r.commentsCount - 1) } : r
          )
        );
      }
      if (isDrawerOpenForTarget) {
        setActiveComments((prev) => prev.filter((c) => c.id !== commentId));
      }
      showActionError(err, 'Unable to post comment.');
    }
  };

  const handleToggleLikeComment = async (comment: CommentItem) => {
    if (!currentUser || !commentTarget) return;
    if (commentLikeBusyRef.current.has(comment.id)) return;
    commentLikeBusyRef.current.add(comment.id);

    const kind = commentTarget.kind === 'post' ? 'posts' : 'reels';
    const prevLiked = comment.isLiked;
    const prevLikesCount = comment.likesCount;
    const targetState = !prevLiked;
    const countDiff = targetState ? 1 : -1;

    setActiveComments((prev) =>
      prev.map((c) =>
        c.id === comment.id
          ? {
              ...c,
              isLiked: targetState,
              likesCount: Math.max(0, c.likesCount + countDiff),
            }
          : c
      )
    );

    try {
      await dbService.toggleLikeComment(kind, commentTarget.id, comment, currentUser, targetState);
    } catch (err) {
      setActiveComments((prev) =>
        prev.map((c) =>
          c.id === comment.id
            ? { ...c, isLiked: prevLiked, likesCount: prevLikesCount }
            : c
        )
      );
      showActionError(err, 'Unable to update comment like.');
    } finally {
      commentLikeBusyRef.current.delete(comment.id);
    }
  };

  const handleDeletePost = async (post: PostItem) => {
    if (!currentUser) return;
    const prevPosts = rawPosts;
    setRawPosts((prev) => prev.filter((p) => p.id !== post.id));
    try {
      await dbService.deletePost(post.id, post.authorId, currentUser.id);
    } catch (err) {
      setRawPosts(prevPosts);
      showActionError(err, 'Failed to delete post.');
      throw err;
    }
  };

  const handleDeleteReel = async (reel: ReelItem) => {
    if (!currentUser) return;
    const prevReels = rawReels;
    setRawReels((prev) => prev.filter((r) => r.id !== reel.id));
    try {
      await dbService.deleteReel(reel.id, currentUser.id);
    } catch (err) {
      setRawReels(prevReels);
      showActionError(err, 'Failed to delete reel.');
      throw err;
    }
  };

  return (
    <div
      className={`${
        isMessagesTab
          ? 'h-[100dvh] overflow-hidden overscroll-y-contain'
          : 'min-h-screen'
      } bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 flex flex-col md:flex-row transition-colors`}
    >
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex md:w-60 xl:w-64 shrink-0 sticky top-0 h-[100dvh] border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 flex-col justify-between p-4">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-3 px-2 py-1.5 text-left cursor-pointer"
          >
            <RiseLogo size={36} />
            <span className="font-display text-xl font-extrabold tracking-tight">Rise</span>
          </button>

          <nav className="space-y-1" aria-label="Primary Navigation">
            <DesktopNavItem
              icon={<Home className="w-5 h-5" />}
              label="Home"
              active={activeTab === 'home'}
              onClick={() => setActiveTab('home')}
            />
            <DesktopNavItem
              icon={<Compass className="w-5 h-5" />}
              label="Explore"
              active={activeTab === 'explore'}
              onClick={() => setActiveTab('explore')}
            />
            <DesktopNavItem
              icon={<Film className="w-5 h-5" />}
              label="Reels"
              active={activeTab === 'reels'}
              onClick={() => setActiveTab('reels')}
            />
            <DesktopNavItem
              icon={<MessageCircle className="w-5 h-5" />}
              label="Messages"
              badge={unreadMessagesCount}
              active={activeTab === 'messages'}
              onClick={() => setActiveTab('messages')}
            />
            <DesktopNavItem
              icon={<Bell className="w-5 h-5" />}
              label="Notifications"
              badge={unreadNotificationsCount}
              active={notificationsOpen}
              onClick={() => setNotificationsOpen(true)}
            />
            <DesktopNavItem
              icon={<PlusSquare className="w-5 h-5" />}
              label="Create"
              active={createModalState.open}
              onClick={() => setCreateModalState({ open: true, mode: 'post' })}
            />
            <DesktopNavItem
              icon={<Avatar user={currentUser} size="xs" />}
              label="Profile"
              active={activeTab === 'profile'}
              onClick={() => setActiveTab('profile')}
            />
            {isUserAdmin(currentUser) && (
              <DesktopNavItem
                icon={<ShieldCheck className="w-5 h-5 text-amber-500" />}
                label="Admin Panel"
                active={adminPanelOpen}
                onClick={() => {
                  setBlueTickError('');
                  setAdminPanelOpen(true);
                }}
              />
            )}
          </nav>
        </div>

        <div className="space-y-1.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header Bar (hidden when inside an active DM chat) */}
      {!isInsideActiveChat && (
        <header className="md:hidden sticky top-0 z-30 shrink-0 h-14 px-4 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <RiseLogo size={30} />
            <span className="font-display text-lg font-extrabold tracking-tight">Rise</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Notifications"
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-white dark:ring-zinc-950" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              aria-label="Direct Messages"
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            >
              <MessageCircle className="w-5 h-5" />
              {unreadMessagesCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadMessagesCount}
                </span>
              )}
            </button>
          </div>
        </header>
      )}

      {/* Main Content Canvas */}
      <main
        className={
          isMessagesTab
            ? `flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden ${
                isInsideActiveChat ? 'pb-0' : 'pb-16 md:pb-0'
              }`
            : 'flex-1 min-w-0 pb-20 md:pb-6'
        }
      >
        {activeTab === 'home' && (
          <HomeFeed
            currentUser={currentUser}
            users={users}
            posts={posts}
            stories={hydratedStories}
            onOpenStory={(idx) => setStoryViewerIndex(idx)}
            onOpenCreatePost={() => setCreateModalState({ open: true, mode: 'post' })}
            onOpenCreateStory={() => setCreateModalState({ open: true, mode: 'story' })}
            onOpenCameraStudio={() => setCameraStudioState({ open: true, aspect: 'story' })}
            onSeedShowcase={() => void handleSeedShowcase()}
            isSeeding={isSeeding}
            onToggleLike={(post) => handleToggleLikePost(post)}
            onDoubleTapLike={(post) => handleToggleLikePost(post, true)}
            onToggleSave={(post) => handleToggleSavePost(post)}
            onOpenComments={handleOpenPostComments}
            onSharePost={(post) => setShareTarget({ kind: 'post', item: post })}
            onAddInlineComment={(post, text) => handleAddComment('posts', post.id, post.authorId, text)}
            onToggleFollow={(target) => handleToggleFollow(target)}
            onOpenUserDM={(userId) => void handleStartConversationWithUser(userId)}
            onSelectProfileTab={() => setActiveTab('profile')}
            onOpenUserProfile={handleOpenUserProfile}
            onDeletePost={(post) => handleDeletePost(post)}
          />
        )}

        {activeTab === 'explore' && (
          <ExploreView
            currentUser={currentUser}
            users={users}
            posts={posts}
            reels={reels}
            onToggleLikePost={(post) => handleToggleLikePost(post)}
            onToggleSavePost={(post) => handleToggleSavePost(post)}
            onOpenPostComments={handleOpenPostComments}
            onToggleLikeReel={(reel) => handleToggleLikeReel(reel)}
            onToggleSaveReel={(reel) => handleToggleSaveReel(reel)}
            onOpenReelComments={handleOpenReelComments}
            onSharePost={(post) => setShareTarget({ kind: 'post', item: post })}
            onShareReel={(reel) => setShareTarget({ kind: 'reel', item: reel })}
            onToggleFollow={(target) => handleToggleFollow(target)}
            onDeletePost={(post) => handleDeletePost(post)}
            onDeleteReel={(reel) => handleDeleteReel(reel)}
            onRecordPostView={handleRecordPostView}
            onOpenUserProfile={handleOpenUserProfile}
          />
        )}

        {activeTab === 'reels' && (
          <ReelsView
            currentUser={currentUser}
            users={users}
            reels={reels}
            onToggleLike={(reel) => void handleToggleLikeReel(reel)}
            onDoubleTapLike={(reel) => void handleToggleLikeReel(reel, true)}
            onToggleSave={(reel) => void handleToggleSaveReel(reel)}
            onOpenComments={handleOpenReelComments}
            onShareReel={(reel) => setShareTarget({ kind: 'reel', item: reel })}
            onToggleFollow={(target) => void handleToggleFollow(target)}
            onOpenCreateReel={() => setCreateModalState({ open: true, mode: 'reel' })}
            onDeleteReel={(reel) => handleDeleteReel(reel)}
            onOpenUserProfile={handleOpenUserProfile}
            onRecordReelView={handleRecordReelView}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesView
            currentUser={currentUser}
            users={users}
            conversations={displayConversations}
            activeConversationId={activeConversationId}
            getMessages={() => activeMessages}
            onSelectConversation={handleOpenConversation}
            onStartConversation={(userId) => void handleStartConversationWithUser(userId)}
            onSendMessage={(convId, payload) => handleSendMessage(convId, payload)}
            onUpdateChatSettings={handleUpdateChatSettings}
            onToggleBlockUser={handleToggleBlockUser}
            onOpenUserProfile={handleOpenUserProfile}
            onStartCall={(participant, callType) => {
              const callCheck = canMessageUser(currentUser, participant);
              if (!callCheck.allowed) {
                showActionError(
                  new Error(callCheck.reason || 'Cannot call this user.'),
                  'Cannot call this user.'
                );
                return;
              }
              setActiveCallSession({ role: 'outgoing', callType, participant });
            }}
            onSetUserVerificationTick={handleSetUserVerificationTick}
            blueTickBusyUserId={blueTickBusyUserId}
            blueTickError={blueTickError}
            messageError={messageError}
            onClearMessageError={() => setMessageError('')}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            currentUser={currentUser}
            posts={posts}
            reels={reels}
            viewedPostIds={viewedPostIds}
            theme={theme}
            onToggleTheme={toggleTheme}
            showSettings={profileSettingsOpen}
            onSetShowSettings={setProfileSettingsOpen}
            onUpdateProfile={(patch) =>
              dbService.updateUserProfile(
                currentUser.id,
                { ...patch, email: currentUser.email },
                isUserAdmin(currentUser)
              )
            }
            onUpdateSettings={(patch) =>
              dbService.updateUserProfile(
                currentUser.id,
                patch,
                isUserAdmin(currentUser)
              )
            }
            onToggleLikePost={(post) => handleToggleLikePost(post)}
            onToggleSavePost={(post) => handleToggleSavePost(post)}
            onToggleSaveReel={(reel) => handleToggleSaveReel(reel)}
            onOpenPostComments={handleOpenPostComments}
            onSharePost={(post) => setShareTarget({ kind: 'post', item: post })}
            onRecordPostView={handleRecordPostView}
            onClearHistory={() => dbService.clearViewedHistory(currentUser.id, viewedPostIds)}
            onDeletePost={(post) => handleDeletePost(post)}
            onDeleteReel={(reel) => handleDeleteReel(reel)}
            onOpenReel={(list, reelId, idx) =>
              setReelViewerState({
                reelIds: list.map((r) => r.id),
                initialReelId: reelId,
                initialIndex: idx,
              })
            }
            onOpenFollowList={(target, listType) =>
              setFollowListState({ targetUserId: target.id, listType })
            }
            onOpenProfessionalDashboard={() => setProfessionalDashboardOpen(true)}
            onOpenAdminPanel={() => {
              setBlueTickError('');
              setAdminPanelOpen(true);
            }}
            onLogout={() => void handleLogout()}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (hidden when inside an active DM chat) */}
      {!isInsideActiveChat && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5 items-center"
        >
          <MobileNavBtn
            icon={<Home className="w-5 h-5" />}
            label="Home"
            active={activeTab === 'home'}
            onClick={() => setActiveTab('home')}
          />
          <MobileNavBtn
            icon={<Compass className="w-5 h-5" />}
            label="Explore"
            active={activeTab === 'explore'}
            onClick={() => setActiveTab('explore')}
          />
          <MobileNavBtn
            icon={<PlusSquare className="w-6 h-6 text-red-600" />}
            label="Create"
            active={createModalState.open}
            onClick={() => setCreateModalState({ open: true, mode: 'post' })}
          />
          <MobileNavBtn
            icon={<Film className="w-5 h-5" />}
            label="Reels"
            active={activeTab === 'reels'}
            onClick={() => setActiveTab('reels')}
          />
          <MobileNavBtn
            icon={<User className="w-5 h-5" />}
            label="Profile"
            active={activeTab === 'profile'}
            onClick={() => setActiveTab('profile')}
          />
        </nav>
      )}

      {/* Story Viewer Overlay */}
      {storyViewerIndex !== null && (
        <StoryViewer
          stories={hydratedStories}
          users={users}
          currentUserId={currentUser.id}
          currentUser={currentUser}
          initialIndex={storyViewerIndex}
          onClose={() => setStoryViewerIndex(null)}
          onMarkViewed={(storyId) =>
            setViewedStoryIds((prev) => {
              if (prev.has(storyId)) return prev;
              const next = new Set(prev);
              next.add(storyId);
              return next;
            })
          }
          onReplyToStory={(recipientId, text) => void handleReplyToStory(recipientId, text)}
          onDeleteStory={(story) => dbService.deleteStory(story.id)}
          onOpenUserProfile={handleOpenUserProfile}
        />
      )}

      {/* Other User Profile Modal */}
      {viewedUser && (
        <UserProfileModal
          currentUser={currentUser}
          targetUser={viewedUser}
          posts={posts}
          reels={reels}
          onClose={() => setViewedUserId(null)}
          onToggleFollow={(target) => void handleToggleFollow(target)}
          onRequestFollow={(target) => void handleRequestFollow(target)}
          onCancelFollowRequest={(target) => void handleCancelFollowRequest(target)}
          onOpenFollowList={(target, listType) =>
            setFollowListState({ targetUserId: target.id, listType })
          }
          onStartConversation={(userId) => void handleStartConversationWithUser(userId)}
          onSetVerificationTick={handleSetUserVerificationTick}
          blueTickBusy={blueTickBusyUserId === viewedUser.id}
          blueTickError={blueTickError}
          onToggleLikePost={(post) => handleToggleLikePost(post)}
          onToggleSavePost={(post) => handleToggleSavePost(post)}
          onOpenPostComments={handleOpenPostComments}
          onSharePost={(post) => setShareTarget({ kind: 'post', item: post })}
          onRecordPostView={handleRecordPostView}
          onOpenReel={(list, reelId, idx) =>
            setReelViewerState({
              reelIds: list.map((r) => r.id),
              initialReelId: reelId,
              initialIndex: idx,
            })
          }
        />
      )}

      {/* Profile Reel Viewer Modal (renders above UserProfileModal z-50 with sound ON by default) */}
      <ReelViewerModal
        isOpen={Boolean(reelViewerState)}
        reels={activeViewerReels}
        initialReelId={reelViewerState?.initialReelId || null}
        initialIndex={reelViewerState?.initialIndex ?? 0}
        currentUser={currentUser}
        users={users}
        onClose={() => setReelViewerState(null)}
        onToggleLike={(reel) => void handleToggleLikeReel(reel)}
        onDoubleTapLike={(reel) => void handleToggleLikeReel(reel, true)}
        onToggleSave={(reel) => void handleToggleSaveReel(reel)}
        onOpenComments={handleOpenReelComments}
        onShareReel={(reel) => setShareTarget({ kind: 'reel', item: reel })}
        onToggleFollow={(target) => void handleToggleFollow(target)}
        onDeleteReel={(reel) => handleDeleteReel(reel)}
        onOpenUserProfile={handleOpenUserProfile}
        onRecordReelView={handleRecordReelView}
      />

      {/* Comments Drawer */}
      {(() => {
        const commentTargetAuthor = commentTarget
          ? users.find((u) => u.id === commentTarget.authorId)
          : undefined;
        const commentPermission = canCommentOnAuthor(currentUser, commentTargetAuthor);
        return (
          <CommentsDrawer
            isOpen={Boolean(commentTarget)}
            title={commentTarget?.kind === 'reel' ? 'Reel Comments' : 'Comments'}
            comments={activeComments}
            users={users}
            currentUser={currentUser}
            canComment={commentPermission.allowed}
            commentDisabledReason={commentPermission.reason}
            onClose={() => setCommentTarget(null)}
            onOpenUserProfile={handleOpenUserProfile}
            onToggleLikeComment={(comment) => void handleToggleLikeComment(comment)}
            onAddComment={(text) => {
              if (!commentTarget) return;
              void handleAddComment(
                commentTarget.kind === 'post' ? 'posts' : 'reels',
                commentTarget.id,
                commentTarget.authorId,
                text
              );
            }}
          />
        );
      })()}

      {/* Action Error Toast Banner */}
      {actionError && (
        <div
          role="alert"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[80] max-w-md w-[calc(100%-2rem)] bg-red-600 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center justify-between gap-3 text-xs font-semibold"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError('')}
            aria-label="Dismiss error"
            className="shrink-0 p-1 rounded-lg hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Create Post / Reel / Story Modal */}
      <CreateModal
        isOpen={createModalState.open}
        initialMode={createModalState.mode}
        initialCapturedMedia={capturedStudioMedia}
        onClearCapturedMedia={() => setCapturedStudioMedia(null)}
        onClose={() => {
          setCapturedStudioMedia(null);
          setCreateModalState((prev) => ({ ...prev, open: false }));
        }}
        onPublishPost={async (payload) => {
          await dbService.createPost(currentUser, payload);
          setActiveTab('home');
        }}
        onPublishReel={async (payload) => {
          await dbService.createReel(currentUser, payload);
          setActiveTab('reels');
        }}
        onPublishStory={async (payload) => {
          await dbService.createStory(currentUser, payload);
          setActiveTab('home');
        }}
      />

      {/* Instagram-Style Camera Photo Studio Modal */}
      <CameraStudioModal
        isOpen={cameraStudioState.open}
        initialAspect={cameraStudioState.aspect}
        onClose={() => setCameraStudioState((prev) => ({ ...prev, open: false }))}
        onUsePhoto={(result) => {
          setCameraStudioState((prev) => ({ ...prev, open: false }));
          setCapturedStudioMedia(result);
          setCreateModalState({ open: true, mode: result.targetMode });
        }}
      />

      {/* Notifications Modal */}
      <NotificationsModal
        isOpen={notificationsOpen}
        notifications={notifications}
        users={users}
        notificationsEnabled={notificationsEnabled}
        onClose={() => setNotificationsOpen(false)}
        onMarkAllRead={() => void dbService.markAllNotificationsRead(notifications)}
        onOpenUserProfile={handleOpenUserProfile}
        onAcceptFollowRequest={handleAcceptFollowRequest}
        onDeclineFollowRequest={handleDeclineFollowRequest}
      />

      {/* Followers / Following List Modal */}
      <FollowListModal
        isOpen={Boolean(followListState)}
        onClose={() => setFollowListState(null)}
        targetUser={followListTargetUser}
        listType={followListState?.listType || 'followers'}
        allUsers={users}
        currentUser={currentUser}
        onToggleFollow={(target) => void handleToggleFollow(target)}
        onRequestFollow={(target) => void handleRequestFollow(target)}
        onCancelFollowRequest={(target) => void handleCancelFollowRequest(target)}
        onRemoveFollower={(target) => handleRemoveFollower(target)}
        onOpenProfile={handleOpenUserProfile}
      />

      {/* Professional Dashboard Insights Modal */}
      <ProfessionalDashboardModal
        isOpen={professionalDashboardOpen}
        onClose={() => setProfessionalDashboardOpen(false)}
        currentUser={currentUser}
        posts={posts}
        reels={reels}
        allUsers={users}
        followerIds={myFollowerIds}
        onOpenFollowList={(target, listType) =>
          setFollowListState({ targetUserId: target.id, listType })
        }
        onOpenUserProfile={handleOpenUserProfile}
        onOpenPost={(post) => handleOpenPostComments(post)}
        onOpenReel={(list, reelId, idx) =>
          setReelViewerState({
            reelIds: list.map((r) => r.id),
            initialReelId: reelId,
            initialIndex: idx,
          })
        }
      />

      {/* Admin Panel Modal (Blue & Silver VIP Verification Controls) */}
      <AdminPanelModal
        isOpen={adminPanelOpen}
        currentUser={currentUser}
        users={users}
        onClose={() => setAdminPanelOpen(false)}
        onSetVerificationTick={handleSetUserVerificationTick}
        busyUserId={blueTickBusyUserId}
        error={blueTickError}
        onOpenUserProfile={handleOpenUserProfile}
        onOpenFollowList={(target, listType) =>
          setFollowListState({ targetUserId: target.id, listType })
        }
      />

      {/* Long-Press DP Preview Modal */}
      <DpPreviewModal
        currentUser={currentUser}
        users={users}
        onOpenProfile={handleOpenUserProfile}
        onStartMessage={(userId) => void handleStartConversationWithUser(userId)}
        onToggleFollow={(target) => {
          if (target.isFollowing) {
            void handleToggleFollow(target);
          } else if (target.hasPendingFollowRequest) {
            void handleCancelFollowRequest(target);
          } else if (target.isPrivate && target.requireFollowApproval !== false) {
            void handleRequestFollow(target);
          } else {
            void handleToggleFollow(target);
          }
        }}
      />

      {/* Blocked Permission Help Modal */}
      <PermissionsModal
        isOpen={isBlockedModalOpen}
        onClose={closeBlockedHelp}
        targetKey={blockedPermissionKey}
      />

      {/* Share Post / Reel Modal */}
      <ShareModal
        isOpen={Boolean(shareTarget)}
        target={shareTarget}
        currentUser={currentUser}
        users={users}
        onClose={() => setShareTarget(null)}
        onShareToStory={handleShareToStory}
        onShareToChat={handleShareToChat}
        onOpenChatWithUser={(userId) => void handleStartConversationWithUser(userId)}
      />

      {/* Global Live WebRTC Audio / Video Call Screen (Outgoing & Incoming) */}
      {activeCallSession && (
        <CallModal
          isOpen={Boolean(activeCallSession)}
          role={activeCallSession.role}
          callType={activeCallSession.callType}
          participant={activeCallSession.participant}
          currentUser={currentUser}
          incomingCall={
            activeCallSession.role === 'incoming' ? activeCallSession.incomingCall : null
          }
          onEndCall={() => setActiveCallSession(null)}
        />
      )}
    </div>
  );
}

interface DesktopNavItemProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badge?: number;
  onClick: () => void;
}

function DesktopNavItem({ icon, label, active, badge, onClick }: DesktopNavItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-sm transition-colors cursor-pointer ${
        active
          ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold'
          : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium'
      }`}
    >
      <span className="flex items-center gap-3 whitespace-nowrap">
        {icon}
        <span>{label}</span>
      </span>
      {badge !== undefined && badge > 0 && (
        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
          {badge}
        </span>
      )}
    </button>
  );
}

interface MobileNavBtnProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}

function MobileNavBtn({ icon, label, active, onClick }: MobileNavBtnProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
        active
          ? 'text-red-600 dark:text-red-500 font-semibold'
          : 'text-zinc-500 dark:text-zinc-400 font-medium'
      }`}
    >
      {icon}
      <span className="text-[10px] tracking-tight">{label}</span>
    </button>
  );
}
