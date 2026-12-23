export type ThemeMode = 'light' | 'dark';

export type NavTab = 'home' | 'explore' | 'create' | 'reels' | 'profile' | 'messages';

export type MediaType = 'image' | 'video' | 'audio';

export type EditorialVisualVariant =
  | 'tokyo-rain'
  | 'alpine-ridge'
  | 'design-studio'
  | 'crimson-coupe'
  | 'specialty-coffee'
  | 'kinetic-typography'
  | 'monolith-arch'
  | 'crimson-wave'
  | 'nocturne-grid';

export type AccountType = 'personal' | 'professional';

export type PrivacyAudience = 'everyone' | 'followers' | 'nobody';

export type VerificationTick = 'none' | 'blue' | 'silver';

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl?: string;
  avatarColor?: string;
  bio: string;
  badge?: string;
  isVerified?: boolean;
  isAdmin?: boolean;
  isOwner?: boolean;
  role?: string;
  isCreatorBadge?: boolean;
  blueTick?: boolean;
  silverTick?: boolean;
  verificationTick?: VerificationTick;
  accountType?: AccountType;
  isPrivate?: boolean;
  allowMessagesFrom?: PrivacyAudience;
  allowCommentsFrom?: PrivacyAudience;
  requireFollowApproval?: boolean;
  notificationsEnabled?: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  profileVisitsCount?: number;
  isFollowing?: boolean;
  hasPendingFollowRequest?: boolean;
  isOnline?: boolean;
  lastSeen?: any;
  blockedUsers?: string[];
  dateOfBirth?: string;
  isAgeVerified?: boolean;
  ageVerifiedAt?: any;
  isProfileComplete?: boolean;
}

export interface FollowRequestItem {
  requesterId: string;
  targetUserId: string;
  requesterUsername: string;
  requesterDisplayName: string;
  requesterAvatarUrl?: string;
  requesterAvatarColor?: string;
  status: 'pending';
  createdAt: string;
  createdAtMs: number;
}

export interface CommentItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  avatarColor?: string;
  text: string;
  createdAt: string;
  likesCount: number;
  isLiked: boolean;
}

export interface PostItem {
  id: string;
  authorId: string;
  authorUsername?: string;
  authorDisplayName?: string;
  authorAvatarUrl?: string;
  authorAvatarColor?: string;
  authorBadge?: string;
  authorVerified?: boolean;
  mediaUrl?: string;
  mediaType?: MediaType;
  visualVariant?: EditorialVisualVariant;
  aspectRatio?: 'square' | 'landscape' | 'portrait';
  caption: string;
  location?: string;
  cssFilter?: string;
  audioLabel?: string;
  musicUrl?: string;
  musicStartSec?: number;
  createdAt: string;
  createdAtMs?: number;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  sharesCount?: number;
  isLiked: boolean;
  isSaved: boolean;
  comments: CommentItem[];
}

export type ReelAspectMode = 'cover' | 'contain' | 'square';

export interface ReelItem {
  id: string;
  authorId: string;
  authorUsername?: string;
  authorDisplayName?: string;
  authorAvatarUrl?: string;
  authorAvatarColor?: string;
  authorVerified?: boolean;
  mediaUrl?: string;
  mediaType?: MediaType;
  visualVariant?: EditorialVisualVariant;
  caption: string;
  audioLabel: string;
  musicUrl?: string;
  musicStartSec?: number;
  musicVolume?: number;
  filterName?: string;
  cssFilter?: string;
  aspectMode?: ReelAspectMode;
  playbackSpeed?: number;
  muteOriginalAudio?: boolean;
  durationSec: number;
  createdAt: string;
  createdAtMs?: number;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  sharesCount?: number;
  isLiked: boolean;
  isSaved: boolean;
  comments: CommentItem[];
}

export interface StoryItem {
  id: string;
  userId: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  avatarColor?: string;
  badge?: string;
  mediaUrl?: string;
  mediaType?: MediaType;
  visualVariant?: EditorialVisualVariant;
  cssFilter?: string;
  caption: string;
  isReelStory?: boolean;
  sourceReelId?: string;
  duration?: number;
  music?: any;
  audioLabel?: string;
  musicUrl?: string;
  musicStartSec?: number;
  musicVolume?: number;
  muteOriginalAudio?: boolean;
  createdAt: string;
  createdAtMs?: number;
  expiresAtMs?: number;
  viewed: boolean;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  receiverId?: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  createdAt: string;
  read: boolean;
  readAt?: string;
}

export interface ConversationItem {
  id: string;
  participantIds: string[];
  participantId: string;
  lastMessage: string;
  lastMessageAt: string;
  updatedAtMs: number;
  unreadCount: number;
  unreadBy: string[];
  chatTheme?: string;
  chatNicknames?: Record<string, string>;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorUsername?: string;
  actorDisplayName?: string;
  actorAvatarUrl?: string;
  actorAvatarColor?: string;
  type: 'like' | 'comment' | 'follow' | 'follow_request' | 'mention';
  targetText: string;
  createdAt: string;
  createdAtMs: number;
  read: boolean;
}

export interface AuthSession {
  user: UserProfile;
  token: string;
  provider: 'firebase';
  signedInAt: string;
}

export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'connected' | 'declined' | 'ended' | 'missed';

export interface CallSdpPayload {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface CallSignalingSession {
  id: string;
  callerId: string;
  callerName?: string;
  callerUsername?: string;
  callerAvatarUrl?: string;
  callerAvatarColor?: string;
  calleeId: string;
  calleeName?: string;
  calleeUsername?: string;
  calleeAvatarUrl?: string;
  calleeAvatarColor?: string;
  participantIds: string[];
  callType: CallType;
  status: CallStatus;
  offer: CallSdpPayload;
  answer?: CallSdpPayload;
  endedBy?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface IceCandidatePayload {
  id: string;
  senderId: string;
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

