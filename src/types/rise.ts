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
  accountType?: AccountType;
  isPrivate?: boolean;
  notificationsEnabled?: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFollowing?: boolean;
  isOnline?: boolean;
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
  createdAt: string;
  likesCount: number;
  commentsCount: number;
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
  musicVolume?: number;
  filterName?: string;
  cssFilter?: string;
  aspectMode?: ReelAspectMode;
  playbackSpeed?: number;
  muteOriginalAudio?: boolean;
  durationSec: number;
  createdAt: string;
  likesCount: number;
  commentsCount: number;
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
  caption: string;
  createdAt: string;
  viewed: boolean;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  receiverId?: string;
  text: string;
  createdAt: string;
  read: boolean;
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
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorUsername?: string;
  actorDisplayName?: string;
  actorAvatarUrl?: string;
  actorAvatarColor?: string;
  type: 'like' | 'comment' | 'follow' | 'mention';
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
