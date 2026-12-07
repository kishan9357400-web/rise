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
  Sun,
  User,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { CameraStudioModal, CapturedStudioResult } from './components/CameraStudioModal';
import { CommentsDrawer } from './components/CommentsDrawer';
import { CreateModal } from './components/CreateModal';
import { ExploreView } from './components/ExploreView';
import { HomeFeed } from './components/HomeFeed';
import { MessagesView } from './components/MessagesView';
import { NotificationsModal } from './components/NotificationsModal';
import { ProfileView } from './components/ProfileView';
import { ReelsView } from './components/ReelsView';
import { ReelViewerModal } from './components/ReelViewerModal';
import { RiseLogo } from './components/RiseLogo';
import { ShareModal, ShareTarget } from './components/ShareModal';
import { StoryViewer } from './components/StoryViewer';
import { UserProfileModal } from './components/UserProfileModal';
import { hasUserBlueTick, isUserAdmin } from './components/VerifiedBadge';
import { AuthStateSnapshot, authService } from './services/authService';
import { dbService } from './services/dbService';
import {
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
} from './types/rise';

const THEME_KEY = 'rise_theme_v1';

export default function App() {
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
    firebaseUser: null,
    session: null,
  });

  // Live Firestore collections
  const [users, setUsers] = useState<UserProfile[]>([]);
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

  const actionErrorTimerRef = useRef<number | null>(null);
  const postLikeBusyRef = useRef<Set<string>>(new Set());
  const reelLikeBusyRef = useRef<Set<string>>(new Set());
  const commentLikeBusyRef = useRef<Set<string>>(new Set());
  const followBusyRef = useRef<Set<string>>(new Set());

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
      setAuthState(snapshot);
    });
    return unsubscribe;
  }, []);

  const uid = authState.firebaseUser?.uid;
  const isVerifiedAuth = Boolean(authState.authReady && authState.firebaseUser && !isSigningOut);

  // Attach primary Firestore listeners only when auth is ready and verified
  useEffect(() => {
    if (!isVerifiedAuth || !uid) {
      setUsers([]);
      setRawPosts([]);
      setRawReels([]);
      setSavedPostIds(new Set());
      setSavedReelIds(new Set());
      setViewedPostIds([]);
      setStories([]);
      setConversations([]);
      setPendingConversation(null);
      setNotifications([]);
      return;
    }

    const unsubUsers = dbService.subscribeUsers(uid, setUsers);
    const unsubPosts = dbService.subscribePosts(uid, setRawPosts);
    const unsubReels = dbService.subscribeReels(uid, setRawReels);
    const unsubSavedPosts = dbService.subscribeSavedPostIds(uid, setSavedPostIds);
    const unsubSavedReels = dbService.subscribeSavedReelIds(uid, setSavedReelIds);
    const unsubViewedPosts = dbService.subscribeViewedPostIds(uid, setViewedPostIds);
    const unsubStories = dbService.subscribeStories(setStories);
    const unsubConvs = dbService.subscribeConversations(uid, setConversations);
    const unsubNotifs = dbService.subscribeNotifications(uid, setNotifications);

    return () => {
      unsubUsers();
      unsubPosts();
      unsubReels();
      unsubSavedPosts();
      unsubSavedReels();
      unsubViewedPosts();
      unsubStories();
      unsubConvs();
      unsubNotifs();
    };
  }, [isVerifiedAuth, uid]);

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

  const hydratedStories = useMemo(
    () =>
      stories.map((s) => ({
        ...s,
        viewed: viewedStoryIds.has(s.id),
      })),
    [stories, viewedStoryIds]
  );

  const currentUser = useMemo(() => {
    if (!authState.session) return null;
    const live = users.find((u) => u.id === authState.session!.user.id);
    return live ? { ...live, email: authState.session.user.email } : authState.session.user;
  }, [authState.session, users]);

  const viewedUser = useMemo(() => {
    if (!viewedUserId) return null;
    return users.find((u) => u.id === viewedUserId) || null;
  }, [users, viewedUserId]);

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

  if (!authState.authReady) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-center gap-3">
        <RiseLogo size={64} className="shadow-xl rounded-2xl" />
        <div className="text-center">
          <p className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
            Rise
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Connecting to Firebase...
          </p>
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
          setActiveTab('home');
        }}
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

  const handleStartConversationWithUser = async (otherUserId: string) => {
    setMessageError('');
    if (!otherUserId || otherUserId === currentUser.id) {
      showActionError(new Error('You cannot start a direct message with yourself.'), 'Cannot message yourself.');
      return;
    }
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

  const handleSendMessage = async (convId: string, text: string) => {
    const cleanText = text.trim();
    if (!cleanText || !currentUser) return;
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

    const participantIds =
      conv?.participantIds && conv.participantIds.length >= 2
        ? conv.participantIds
        : [currentUser.id, receiverId].sort();

    const optimisticId = `temp_msg_${Date.now()}`;
    const optimisticMsg: MessageItem = {
      id: optimisticId,
      conversationId: convId,
      senderId: currentUser.id,
      receiverId,
      text: cleanText,
      createdAt: 'Just now',
      read: true,
    };
    setActiveMessages((prev) => [...prev, optimisticMsg]);

    if (pendingConversation?.id === convId) {
      setPendingConversation((prev) =>
        prev
          ? {
              ...prev,
              lastMessage: cleanText,
              lastMessageAt: 'Just now',
              updatedAtMs: Date.now(),
            }
          : prev
      );
    }

    try {
      await dbService.sendMessage(convId, participantIds, currentUser.id, cleanText, receiverId);
    } catch (err) {
      setActiveMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      const msg = err instanceof Error ? err.message : 'Failed to send message. Please try again.';
      setMessageError(msg);
      showActionError(err, 'Failed to send message.');
    }
  };

  const handleReplyToStory = async (recipientId: string, text: string) => {
    if (!recipientId || recipientId === currentUser.id) return;
    try {
      const convId = await dbService.getOrCreateConversation(currentUser.id, recipientId);
      await dbService.sendMessage(convId, [currentUser.id, recipientId], currentUser.id, text, recipientId);
    } catch (err) {
      showActionError(err, 'Failed to reply to story.');
    }
  };

  const handleRecordPostView = (postId: string) => {
    if (viewedPostIds[0] === postId) return;
    void dbService.recordPostView(currentUser.id, postId);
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
    const label = target.kind === 'reel' ? 'reel' : 'post';
    const baseText = note
      ? `${note} · Shared ${label} from @${target.item.authorUsername}`
      : `Shared @${target.item.authorUsername}'s ${label}: ${target.item.caption}`;
    const caption = baseText.trim().slice(0, 300) || `Shared from @${target.item.authorUsername}`;
    await dbService.createStory(currentUser, {
      mediaUrl: target.item.mediaUrl,
      mediaType: target.item.mediaType,
      visualVariant: target.item.visualVariant,
      caption,
    });
  };

  const handleShareToChat = async (target: ShareTarget, friend: UserProfile, note?: string) => {
    if (!currentUser || !friend.id || friend.id === currentUser.id) {
      throw new Error('Please choose another Rise user to send to.');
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
    if (userId === currentUser.id) {
      setViewedUserId(null);
      setActiveTab('profile');
      return;
    }
    setViewedUserId(userId);
  };

  const handleToggleUserBlueTick = async (targetUser: UserProfile) => {
    if (!isUserAdmin(currentUser) || isUserAdmin(targetUser)) return;
    setBlueTickError('');
    setBlueTickBusyUserId(targetUser.id);
    try {
      await dbService.setUserBlueTick(targetUser.id, !hasUserBlueTick(targetUser));
    } catch (err) {
      setBlueTickError(
        err instanceof Error ? err.message : 'Unable to update Blue Tick verification.'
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

    setUsers((prev) => {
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
      setUsers((prev) =>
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

  const handleAddComment = async (
    kind: 'posts' | 'reels',
    targetId: string,
    targetAuthorId: string,
    text: string
  ) => {
    if (!currentUser || !text.trim()) return;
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
      await dbService.deletePost(post.id, currentUser.id);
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
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 flex flex-col md:flex-row transition-colors">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex md:w-60 xl:w-64 shrink-0 sticky top-0 h-screen border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 flex-col justify-between p-4">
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

      {/* Mobile Top Header Bar */}
      <header className="md:hidden sticky top-0 z-30 h-14 px-4 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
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

      {/* Main Content Canvas */}
      <main className="flex-1 min-w-0 pb-20 md:pb-6">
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
            onSendMessage={(convId, text) => handleSendMessage(convId, text)}
            onOpenUserProfile={handleOpenUserProfile}
            onToggleUserBlueTick={handleToggleUserBlueTick}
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
            onUpdateProfile={(patch) =>
              dbService.updateUserProfile(
                currentUser.id,
                { ...patch, email: currentUser.email },
                currentUser.email.toLowerCase() === 'kishan9357400@gmail.com'
              )
            }
            onUpdateSettings={(patch) =>
              dbService.updateUserProfile(
                currentUser.id,
                patch,
                currentUser.email.toLowerCase() === 'kishan9357400@gmail.com'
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
            onLogout={() => void handleLogout()}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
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

      {/* Story Viewer Overlay */}
      {storyViewerIndex !== null && (
        <StoryViewer
          stories={hydratedStories}
          users={users}
          currentUserId={currentUser.id}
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
          onToggleFollow={(target) => handleToggleFollow(target)}
          onStartConversation={(userId) => void handleStartConversationWithUser(userId)}
          onToggleBlueTick={handleToggleUserBlueTick}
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
      />

      {/* Comments Drawer */}
      <CommentsDrawer
        isOpen={Boolean(commentTarget)}
        title={commentTarget?.kind === 'reel' ? 'Reel Comments' : 'Comments'}
        comments={activeComments}
        users={users}
        currentUser={currentUser}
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
