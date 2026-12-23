import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Ban,
  Check,
  CheckCheck,
  Edit2,
  ImagePlus,
  Loader2,
  Palette,
  Phone,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react';
import { dbService } from '../services/dbService';
import { ConversationItem, MessageItem, UserProfile, VerificationTick } from '../types/rise';
import { formatLastSeen, isUserTrulyOnline } from '../utils/formatters';
import { canMessageUser } from '../utils/privacy';
import { Avatar } from './Avatar';
import {
  BlueTickIcon,
  SilverTickIcon,
  VerifiedBadge,
  getUserVerificationTick,
  isUserAdmin,
} from './VerifiedBadge';

export const CHAT_THEMES = [
  {
    id: 'default',
    name: 'Classic Slate',
    previewClass: 'bg-gradient-to-br from-zinc-200 to-zinc-400 dark:from-zinc-800 dark:to-zinc-950',
    threadClass: 'bg-zinc-50/70 dark:bg-zinc-950/40',
    myBubbleClass: 'bg-red-600 text-white',
  },
  {
    id: 'crimson-noir',
    name: 'Crimson Noir',
    previewClass: 'bg-gradient-to-br from-rose-500 to-red-900',
    threadClass:
      'bg-gradient-to-br from-rose-50 via-white to-red-50/70 dark:from-zinc-950 dark:via-red-950/35 dark:to-zinc-900',
    myBubbleClass: 'bg-gradient-to-r from-red-600 to-rose-600 text-white',
  },
  {
    id: 'ocean-breeze',
    name: 'Ocean Breeze',
    previewClass: 'bg-gradient-to-br from-sky-400 to-indigo-700',
    threadClass:
      'bg-gradient-to-br from-sky-50 via-white to-cyan-50 dark:from-slate-950 dark:via-sky-950/35 dark:to-cyan-950/30',
    myBubbleClass: 'bg-gradient-to-r from-sky-600 to-blue-600 text-white',
  },
  {
    id: 'aurora-violet',
    name: 'Aurora Violet',
    previewClass: 'bg-gradient-to-br from-violet-500 to-fuchsia-700',
    threadClass:
      'bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 dark:from-zinc-950 dark:via-violet-950/35 dark:to-fuchsia-950/30',
    myBubbleClass: 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white',
  },
  {
    id: 'emerald-pine',
    name: 'Emerald Pine',
    previewClass: 'bg-gradient-to-br from-emerald-500 to-teal-800',
    threadClass:
      'bg-gradient-to-br from-emerald-50 via-white to-teal-50 dark:from-zinc-950 dark:via-emerald-950/35 dark:to-teal-950/30',
    myBubbleClass: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white',
  },
  {
    id: 'sunset-amber',
    name: 'Sunset Amber',
    previewClass: 'bg-gradient-to-br from-amber-400 to-orange-700',
    threadClass:
      'bg-gradient-to-br from-amber-50 via-white to-orange-50 dark:from-zinc-950 dark:via-amber-950/30 dark:to-orange-950/25',
    myBubbleClass: 'bg-gradient-to-r from-amber-600 to-orange-600 text-white',
  },
] as const;

interface MessagesViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  conversations: ConversationItem[];
  activeConversationId: string | null;
  getMessages: (conversationId: string) => MessageItem[];
  onSelectConversation: (conversationId: string | null) => void;
  onStartConversation: (userId: string) => void;
  onSendMessage: (
    conversationId: string,
    payload:
      | string
      | { text?: string; mediaFile?: File | null; mediaType?: 'image' | 'video' | null }
  ) => Promise<void> | void;
  onUpdateChatSettings?: (
    conversationId: string,
    patch: { chatTheme?: string; chatNicknames?: Record<string, string> }
  ) => Promise<void>;
  onToggleBlockUser?: (targetUserId: string, block: boolean) => Promise<void>;
  onOpenUserProfile?: (userId: string) => void;
  onStartCall?: (participant: UserProfile, callType: 'audio' | 'video') => void;
  onSetUserVerificationTick?: (user: UserProfile, tick: VerificationTick) => Promise<void>;
  blueTickBusyUserId?: string | null;
  blueTickError?: string;
  messageError?: string;
  onClearMessageError?: () => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  currentUser,
  users,
  conversations,
  activeConversationId,
  getMessages,
  onSelectConversation,
  onStartConversation,
  onSendMessage,
  onUpdateChatSettings,
  onToggleBlockUser,
  onOpenUserProfile,
  onStartCall,
  onSetUserVerificationTick,
  blueTickBusyUserId = null,
  blueTickError = '',
  messageError = '',
  onClearMessageError,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video' | null>(null);
  const [mediaValidationError, setMediaValidationError] = useState('');
  const [sending, setSending] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<{ url: string; type: 'image' | 'video' } | null>(
    null
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState('');
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaPreviewRef = useRef<string>('');

  // Refresh relative "last seen" & 60s online window periodically
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 20_000);
    return () => window.clearInterval(id);
  }, []);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const participant = users.find((u) => u.id === conv.participantId);
      if (!participant) return false;
      const customNick = conv.chatNicknames?.[participant.id] || '';
      return (
        customNick.toLowerCase().includes(q) ||
        participant.displayName.toLowerCase().includes(q) ||
        participant.username.toLowerCase().includes(q) ||
        conv.lastMessage.toLowerCase().includes(q)
      );
    });
  }, [conversations, searchQuery, users]);

  const otherUsersWithoutConv = useMemo(() => {
    const existingIds = new Set(conversations.map((c) => c.participantId));
    return users.filter(
      (u) =>
        u.id !== currentUser.id &&
        !existingIds.has(u.id) &&
        (!searchQuery.trim() ||
          u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          u.username.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [conversations, currentUser.id, searchQuery, users]);

  const activeConv = conversations.find((c) => c.id === activeConversationId) || null;
  const activeParticipant = useMemo(() => {
    if (!activeConv) return undefined;
    const found = users.find((u) => u.id === activeConv.participantId);
    if (found) return found;
    if (!activeConv.participantId || activeConv.participantId === currentUser.id) return undefined;
    return {
      id: activeConv.participantId,
      username: 'creator',
      displayName: 'Rise Creator',
      email: '',
      avatarColor: '#DC2626',
      bio: '',
      isVerified: false,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      isOnline: false,
    } as UserProfile;
  }, [activeConv, currentUser.id, users]);
  const activeMessages = activeConv ? getMessages(activeConv.id) : [];

  const activeNickname =
    activeConv && activeParticipant
      ? activeConv.chatNicknames?.[activeParticipant.id]?.trim() || ''
      : '';
  const activeDisplayName = activeNickname || activeParticipant?.displayName || 'Rise Creator';
  const activeThemeConfig =
    CHAT_THEMES.find((t) => t.id === (activeConv?.chatTheme || 'default')) || CHAT_THEMES[0];

  const isBlockedByMe = Boolean(
    activeParticipant && currentUser.blockedUsers?.includes(activeParticipant.id)
  );
  const isBlockedByThem = Boolean(
    activeParticipant && activeParticipant.blockedUsers?.includes(currentUser.id)
  );
  const isMessagingBlocked = isBlockedByMe || isBlockedByThem;
  const dmPermission = activeParticipant
    ? canMessageUser(currentUser, activeParticipant)
    : { allowed: false, reason: 'Recipient unavailable.' };
  const isPrivacyDisallowed = !isMessagingBlocked && !dmPermission.allowed;
  const isCallDisabled = isMessagingBlocked || isPrivacyDisallowed;

  const isParticipantTrulyOnline = isUserTrulyOnline(activeParticipant, nowMs);
  const participantPresenceLabel = formatLastSeen(activeParticipant, nowMs);

  const clearMedia = () => {
    if (mediaPreviewRef.current) {
      URL.revokeObjectURL(mediaPreviewRef.current);
      mediaPreviewRef.current = '';
    }
    setMediaFile(null);
    setMediaPreview('');
    setMediaType(null);
    setMediaValidationError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    return () => {
      if (mediaPreviewRef.current) {
        URL.revokeObjectURL(mediaPreviewRef.current);
        mediaPreviewRef.current = '';
      }
    };
  }, []);

  useEffect(() => {
    setChatSettingsOpen(false);
    setSettingsFeedback('');
    setLightboxMedia(null);
    clearMedia();
  }, [activeConversationId]);

  useEffect(() => {
    if (chatSettingsOpen && activeParticipant) {
      setNicknameDraft(activeConv?.chatNicknames?.[activeParticipant.id] || '');
      setSettingsFeedback('');
    }
  }, [chatSettingsOpen, activeParticipant?.id, activeConv?.chatNicknames]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, activeConversationId]);

  const activeConvId = activeConv?.id;
  const activeConvUnreadBy = activeConv?.unreadBy;

  useEffect(() => {
    if (activeConvId && currentUser?.id) {
      void dbService.markConversationMessagesRead(
        activeConvId,
        currentUser.id,
        activeMessages,
        activeConvUnreadBy || []
      );
    }
  }, [activeConvId, activeConvUnreadBy, activeMessages, currentUser?.id]);

  const handleSelectMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|avi|mkv)$/i.test(file.name);
    const isImage =
      file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|heic)$/i.test(file.name);

    if (!isImage && !isVideo) {
      setMediaValidationError('Please select a photo or video file (JPG, PNG, WebP, MP4, WebM, MOV).');
      return;
    }

    const maxBytes = 95 * 1024 * 1024;
    if (file.size > maxBytes) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setMediaValidationError(`File is too large (${sizeMb} MB). Maximum supported attachment size is 95 MB.`);
      return;
    }

    setMediaValidationError('');
    if (mediaPreviewRef.current) {
      URL.revokeObjectURL(mediaPreviewRef.current);
    }
    const nextPreview = URL.createObjectURL(file);
    mediaPreviewRef.current = nextPreview;
    setMediaFile(file);
    setMediaType(isVideo ? 'video' : 'image');
    setMediaPreview(nextPreview);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedText = draft.trim();
    if (
      !activeConv ||
      (!trimmedText && !mediaFile) ||
      isMessagingBlocked ||
      isPrivacyDisallowed ||
      sending
    ) {
      return;
    }
    onClearMessageError?.();
    setMediaValidationError('');

    const fileToSend = mediaFile;
    const typeToSend = mediaType;
    setDraft('');
    clearMedia();

    setSending(true);
    try {
      await onSendMessage(activeConv.id, {
        text: trimmedText,
        mediaFile: fileToSend,
        mediaType: typeToSend,
      });
    } catch {
      // Error surfaced via messageError toast banner
    } finally {
      setSending(false);
    }
  };

  const handleSelectTheme = async (themeId: string) => {
    if (!activeConv || !onUpdateChatSettings) return;
    setSettingsBusy(true);
    setSettingsFeedback('');
    try {
      await onUpdateChatSettings(activeConv.id, { chatTheme: themeId });
    } catch (err) {
      setSettingsFeedback(err instanceof Error ? err.message : 'Unable to save chat theme.');
    } finally {
      setSettingsBusy(false);
    }
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !activeParticipant || !onUpdateChatSettings) return;
    setSettingsBusy(true);
    setSettingsFeedback('');
    try {
      const nextNicknames: Record<string, string> = { ...(activeConv.chatNicknames || {}) };
      const cleaned = nicknameDraft.trim().slice(0, 40);
      if (cleaned) {
        nextNicknames[activeParticipant.id] = cleaned;
      } else {
        delete nextNicknames[activeParticipant.id];
      }
      await onUpdateChatSettings(activeConv.id, { chatNicknames: nextNicknames });
      setSettingsFeedback(cleaned ? `Nickname updated to "${cleaned}"` : 'Nickname reset to profile name');
    } catch (err) {
      setSettingsFeedback(err instanceof Error ? err.message : 'Unable to save nickname.');
    } finally {
      setSettingsBusy(false);
    }
  };

  const handleBlockToggle = async () => {
    if (!activeParticipant || !onToggleBlockUser) return;
    setSettingsBusy(true);
    setSettingsFeedback('');
    try {
      await onToggleBlockUser(activeParticipant.id, !isBlockedByMe);
      setSettingsFeedback(
        !isBlockedByMe
          ? `@${activeParticipant.username} has been blocked.`
          : `@${activeParticipant.username} has been unblocked.`
      );
    } catch (err) {
      setSettingsFeedback(err instanceof Error ? err.message : 'Unable to update block setting.');
    } finally {
      setSettingsBusy(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-0 sm:px-6 py-0 sm:py-6 flex-1 h-full min-h-0 overflow-hidden overscroll-y-contain">
      <div className="h-full min-h-0 bg-white dark:bg-zinc-900 sm:border border-zinc-200 dark:border-zinc-800 sm:rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Conversation Inbox */}
        <div
          className={`md:col-span-5 lg:col-span-4 border-r border-zinc-200 dark:border-zinc-800 flex flex-col h-full min-h-0 overflow-hidden ${
            activeConv ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="shrink-0 p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
                Messages
              </h1>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <span>@{currentUser.username}</span>
                <VerifiedBadge user={currentUser} size="xs" />
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats..."
                className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-transparent focus:border-zinc-300 dark:focus:border-zinc-700 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {filteredConversations.map((conv) => {
              const participant = users.find((u) => u.id === conv.participantId);
              if (!participant) return null;
              const isSelected = conv.id === activeConversationId;
              const rowNickname = conv.chatNicknames?.[participant.id]?.trim();
              const rowName = rowNickname || participant.displayName;
              const isRowBlocked = currentUser.blockedUsers?.includes(participant.id);

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-red-50/70 dark:bg-red-950/25'
                      : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <Avatar user={participant} size="md" showOnline />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                          {rowName}
                        </span>
                        <VerifiedBadge user={participant} size="xs" />
                        {isRowBlocked && (
                          <span className="text-[10px] font-semibold text-red-500 ml-0.5">
                            · Blocked
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-zinc-400 shrink-0">
                        {conv.lastMessageAt}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={`text-xs truncate ${
                          conv.unreadCount > 0
                            ? 'font-semibold text-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {conv.lastMessage || `@${participant.username}`}
                      </p>
                      {conv.unreadCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}

            {otherUsersWithoutConv.length > 0 && (
              <div className="p-3">
                <p className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Start a conversation
                </p>
                <div className="space-y-1">
                  {otherUsersWithoutConv.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onStartConversation(u.id)}
                      className="w-full px-2.5 py-2 rounded-xl flex items-center gap-3 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left transition-colors cursor-pointer"
                    >
                      <Avatar user={u} size="sm" showOnline />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate flex items-center gap-1">
                          <span className="truncate">{u.displayName}</span>
                          <VerifiedBadge user={u} size="xs" />
                        </p>
                        <p className="text-xs text-zinc-400 truncate">@{u.username}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Active Chat Thread */}
        <div
          className={`md:col-span-7 lg:col-span-8 flex flex-col h-full min-h-0 overflow-hidden relative ${
            activeConv ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeConv && activeParticipant ? (
            <>
              {/* Sticky Chat Thread Header */}
              <div className="sticky top-0 z-50 shrink-0 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md">
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 w-full whitespace-nowrap">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectConversation(null)}
                      aria-label="Back to inbox"
                      className="md:hidden w-9 h-9 flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile?.(activeParticipant.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left group cursor-pointer"
                    >
                      <Avatar
                        user={activeParticipant}
                        size="sm"
                        showOnline={false}
                        className="w-9 h-9 rounded-full shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50 group-hover:underline">
                            {activeDisplayName}
                          </p>
                          <VerifiedBadge user={activeParticipant} size="xs" />
                        </div>
                        <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                          <span>@{activeParticipant.username}</span>
                          <span className="mx-1">·</span>
                          <span
                            className={
                              isParticipantTrulyOnline
                                ? 'text-emerald-500 font-medium'
                                : 'text-zinc-400'
                            }
                          >
                            {participantPresenceLabel}
                          </span>
                        </p>
                      </div>
                    </button>
                  </div>

                  <div className="shrink-0 flex items-center gap-1.5">
                    {/* Audio Call Button */}
                    <button
                      type="button"
                      disabled={isCallDisabled}
                      onClick={() => onStartCall?.(activeParticipant, 'audio')}
                      aria-label={`Start voice call with ${activeDisplayName}`}
                      title={
                        isCallDisabled
                          ? dmPermission.reason || 'Calls unavailable'
                          : 'Audio Call'
                      }
                      className="w-8 h-8 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <Phone className="w-4 h-4 text-zinc-700 dark:text-zinc-200" />
                    </button>

                    {/* Video Call Button */}
                    <button
                      type="button"
                      disabled={isCallDisabled}
                      onClick={() => onStartCall?.(activeParticipant, 'video')}
                      aria-label={`Start video call with ${activeDisplayName}`}
                      title={
                        isCallDisabled
                          ? dmPermission.reason || 'Calls unavailable'
                          : 'Video Call'
                      }
                      className="w-8 h-8 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <Video className="w-4 h-4 text-red-600" />
                    </button>

                    {isUserAdmin(currentUser) &&
                      !isUserAdmin(activeParticipant) &&
                      onSetUserVerificationTick && (() => {
                        const activeTick = getUserVerificationTick(activeParticipant);
                        const nextTick: VerificationTick =
                          activeTick === 'none'
                            ? 'blue'
                            : activeTick === 'blue'
                              ? 'silver'
                              : 'none';
                        const isBusy = blueTickBusyUserId === activeParticipant.id;
                        const tickLabel =
                          activeTick === 'silver'
                            ? 'Silver VIP'
                            : activeTick === 'blue'
                              ? 'Blue Tick'
                              : 'No Tick';

                        return (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onSetUserVerificationTick(activeParticipant, nextTick)}
                            title={`Verification: ${tickLabel} (tap to switch to ${
                              nextTick === 'blue'
                                ? 'Blue Tick'
                                : nextTick === 'silver'
                                  ? 'Silver Tick'
                                  : 'No Tick'
                            })`}
                            aria-label={`Cycle verification tick for @${activeParticipant.username} (current: ${tickLabel})`}
                            className={`h-8 px-2 rounded-full border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${
                              activeTick === 'silver'
                                ? 'bg-gradient-to-r from-slate-700 via-slate-600 to-slate-800 border-slate-500 text-white shadow-sm'
                                : activeTick === 'blue'
                                  ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
                                  : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : activeTick === 'silver' ? (
                              <SilverTickIcon size="xs" />
                            ) : activeTick === 'blue' ? (
                              <BlueTickIcon size="xs" />
                            ) : (
                              <BadgeCheck className="w-3.5 h-3.5 text-zinc-400" />
                            )}
                            <span className="hidden sm:inline">
                              {activeTick === 'silver'
                                ? 'Silver'
                                : activeTick === 'blue'
                                  ? 'Blue'
                                  : 'Tick'}
                            </span>
                          </button>
                        );
                      })()}

                    {/* Chat Settings Button */}
                    <button
                      type="button"
                      onClick={() => setChatSettingsOpen((prev) => !prev)}
                      aria-label="Chat settings"
                      aria-expanded={chatSettingsOpen}
                      className={`h-8 w-8 sm:w-auto sm:px-2.5 rounded-xl border flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        chatSettingsOpen
                          ? 'bg-red-600 border-red-600 text-white'
                          : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                      <span className="hidden sm:inline">Info</span>
                    </button>
                  </div>
                </div>

                {blueTickError && (
                  <div
                    role="alert"
                    className="mx-3 mb-2.5 flex items-center gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{blueTickError}</span>
                  </div>
                )}
              </div>

              {/* Chat Info / Settings Panel */}
              {chatSettingsOpen && (
                <div className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-4 space-y-5 shadow-lg z-10 overflow-y-auto max-h-[65%]">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                      Chat Settings
                    </h2>
                    <button
                      type="button"
                      onClick={() => setChatSettingsOpen(false)}
                      aria-label="Close chat settings"
                      className="w-7 h-7 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-400 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* a) Chat Theme Selector */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      <Palette className="w-3.5 h-3.5 text-red-500" />
                      <span>Chat Theme</span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {CHAT_THEMES.map((t) => {
                        const isActiveTheme = activeThemeConfig.id === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={settingsBusy}
                            onClick={() => void handleSelectTheme(t.id)}
                            className={`p-2 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                              isActiveTheme
                                ? 'border-red-600 bg-red-50/60 dark:bg-red-950/30 ring-1 ring-red-600'
                                : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                            }`}
                          >
                            <span className={`w-7 h-7 rounded-full ${t.previewClass} shadow-inner border border-white/20`} />
                            <span className="text-[10px] font-semibold text-zinc-800 dark:text-zinc-200 truncate max-w-full">
                              {t.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* b) Edit Nickname */}
                  <form onSubmit={handleSaveNickname} className="space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      <Edit2 className="w-3.5 h-3.5 text-red-500" />
                      <span>Nickname for @{activeParticipant.username}</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={nicknameDraft}
                        onChange={(e) => setNicknameDraft(e.target.value)}
                        maxLength={40}
                        placeholder={activeParticipant.displayName}
                        className="flex-1 h-9 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                      <button
                        type="submit"
                        disabled={settingsBusy}
                        className="h-9 px-3.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                      >
                        Save
                      </button>
                      {activeNickname && (
                        <button
                          type="button"
                          disabled={settingsBusy}
                          onClick={() => {
                            setNicknameDraft('');
                            if (activeConv && onUpdateChatSettings) {
                              const next = { ...(activeConv.chatNicknames || {}) };
                              delete next[activeParticipant.id];
                              void onUpdateChatSettings(activeConv.id, { chatNicknames: next });
                            }
                          }}
                          className="h-9 px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </form>

                  {/* c) Block / Unblock User */}
                  {onToggleBlockUser && !isUserAdmin(activeParticipant) && (
                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {isBlockedByMe ? 'User Blocked' : 'Block User'}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {isBlockedByMe
                            ? 'Unblock to resume sending and receiving direct messages.'
                            : 'Prevent this account from sending you new messages.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={settingsBusy}
                        onClick={() => void handleBlockToggle()}
                        className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                          isBlockedByMe
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-100'
                        }`}
                      >
                        {isBlockedByMe ? (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Unblock</span>
                          </>
                        ) : (
                          <>
                            <Ban className="w-3.5 h-3.5" />
                            <span>Block @{activeParticipant.username}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {settingsFeedback && (
                    <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {settingsFeedback}
                    </p>
                  )}
                </div>
              )}

              {/* Messages Scroll Area */}
              <div
                className={`flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y px-4 py-4 space-y-3 transition-colors ${activeThemeConfig.threadClass}`}
              >
                {activeMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12">
                    <Avatar user={activeParticipant} size="lg" className="mb-3" />
                    <p className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50 flex items-center gap-1.5">
                      <span>{activeDisplayName}</span>
                      <VerifiedBadge user={activeParticipant} size="sm" />
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      @{activeParticipant.username}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 max-w-xs">
                      Send a direct message to start chatting on Rise.
                    </p>
                  </div>
                ) : (
                  activeMessages.map((msg) => {
                    const isMine = msg.senderId === currentUser.id;
                    const incomingUser = !isMine ? activeParticipant : null;
                    const incomingIsAdmin = incomingUser ? isUserAdmin(incomingUser) : false;

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        {/* Only display sender name on incoming messages if admin or custom nickname */}
                        {!isMine && (incomingIsAdmin || activeNickname) && (
                          <div className="flex items-center gap-1 px-1 mb-1 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                            <span>{activeNickname || incomingUser?.displayName}</span>
                            {incomingUser && <VerifiedBadge user={incomingUser} size="xs" />}
                          </div>
                        )}
                        <div
                          className={`max-w-[78%] sm:max-w-[68%] rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words overflow-hidden ${
                            msg.mediaUrl && !msg.text ? 'p-1.5' : msg.mediaUrl ? 'p-2' : 'px-4 py-2.5'
                          } ${
                            isMine
                              ? `${activeThemeConfig.myBubbleClass} rounded-br-sm shadow-sm`
                              : 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-bl-sm'
                          }`}
                        >
                          {msg.mediaUrl && (
                            <div className={msg.text ? 'mb-1.5' : ''}>
                              {msg.mediaType === 'video' ? (
                                <video
                                  src={msg.mediaUrl}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="w-full max-w-[260px] max-h-[300px] rounded-xl bg-black object-cover"
                                />
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxMedia({ url: msg.mediaUrl!, type: 'image' })
                                  }
                                  className="block rounded-xl overflow-hidden cursor-pointer focus:outline-none focus:ring-2 focus:ring-white/60"
                                >
                                  <img
                                    src={msg.mediaUrl}
                                    alt="Chat media attachment"
                                    className="w-full max-w-[260px] max-h-[300px] rounded-xl object-cover hover:opacity-95 transition-opacity"
                                  />
                                </button>
                              )}
                            </div>
                          )}
                          {msg.text && (
                            <span className={msg.mediaUrl ? 'block px-2 pb-0.5' : undefined}>
                              {msg.text}
                            </span>
                          )}
                        </div>
                        <div
                          className={`flex items-center gap-1.5 text-[11px] mt-1 px-1 ${
                            isMine ? 'text-zinc-400 justify-end' : 'text-zinc-400 justify-start'
                          }`}
                        >
                          <span>{msg.createdAt}</span>
                          {isMine && (
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                msg.read
                                  ? 'text-sky-500 dark:text-sky-400 font-semibold'
                                  : 'text-zinc-400'
                              }`}
                            >
                              {msg.read ? (
                                <>
                                  <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
                                  <span>Seen{msg.readAt ? ` · ${msg.readAt}` : ''}</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Delivered</span>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              {/* Message or Media Validation Error Feedback */}
              {(messageError || mediaValidationError) && (
                <div
                  role="alert"
                  className="mx-4 mt-2 flex items-center justify-between gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{mediaValidationError || messageError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMediaValidationError('');
                      onClearMessageError?.();
                    }}
                    aria-label="Dismiss error"
                    className="p-0.5 rounded hover:bg-red-200/50 dark:hover:bg-red-900/50 shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Message Input + Media Composer OR Blocked Banner */}
              {isBlockedByMe ? (
                <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 text-center sm:text-left">
                    <Ban className="w-4 h-4 text-red-500 shrink-0" />
                    <span>
                      You blocked <span className="font-semibold">@{activeParticipant.username}</span>. Unblock them to send messages.
                    </span>
                  </div>
                  {onToggleBlockUser && (
                    <button
                      type="button"
                      disabled={settingsBusy}
                      onClick={() => void handleBlockToggle()}
                      className="min-h-[36px] px-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
                    >
                      Unblock User
                    </button>
                  )}
                </div>
              ) : isBlockedByThem ? (
                <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  You cannot reply to this conversation.
                </div>
              ) : isPrivacyDisallowed ? (
                <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  {dmPermission.reason || 'You cannot message this account.'}
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleSend(e)}
                  className="shrink-0 p-3 sm:p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2.5"
                >
                  {/* Selected Photo / Video Preview */}
                  {mediaPreview && (
                    <div className="relative inline-flex items-start gap-2 p-2 rounded-2xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 max-w-full">
                      {mediaType === 'video' ? (
                        <video
                          src={mediaPreview}
                          controls
                          playsInline
                          className="h-32 max-w-[220px] rounded-xl bg-black object-cover"
                        />
                      ) : (
                        <img
                          src={mediaPreview}
                          alt="Attachment preview"
                          className="h-32 max-w-[220px] rounded-xl object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={clearMedia}
                        aria-label="Remove media"
                        className="min-h-[28px] min-w-[28px] rounded-full bg-zinc-900/80 hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {/* Photo & Video Picker Button */}
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach photo or video"
                      aria-label="Attach photo or video"
                      className="min-h-[44px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-950 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <ImagePlus className="w-4 h-4 text-red-600" />
                      <span className="hidden sm:inline">Media</span>
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,video/*"
                      onChange={handleSelectMedia}
                      className="sr-only"
                    />

                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => {
                        if (messageError) onClearMessageError?.();
                        if (mediaValidationError) setMediaValidationError('');
                        setDraft(e.target.value);
                      }}
                      placeholder={`Message ${activeDisplayName}...`}
                      className="flex-1 min-w-0 h-11 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-transparent focus:border-zinc-300 dark:focus:border-zinc-700 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none"
                    />

                    <button
                      type="submit"
                      disabled={sending || (!draft.trim() && !mediaFile)}
                      aria-label="Send message"
                      className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
              <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-red-600 mb-3">
                <Send className="w-6 h-6" />
              </div>
              <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
                Your Rise Inbox
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs">
                Select a conversation from the left or search for a creator to send a direct message.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Chat Media Lightbox Modal */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-[85] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxMedia(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxMedia(null)}
            aria-label="Close media preview"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className="max-w-3xl max-h-[85vh] w-full flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {lightboxMedia.type === 'video' ? (
              <video
                src={lightboxMedia.url}
                controls
                autoPlay
                playsInline
                className="max-h-[85vh] max-w-full rounded-2xl bg-black shadow-2xl"
              />
            ) : (
              <img
                src={lightboxMedia.url}
                alt="Full size chat attachment"
                className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
