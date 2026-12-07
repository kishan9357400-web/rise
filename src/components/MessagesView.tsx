import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Search, Send } from 'lucide-react';
import { ConversationItem, MessageItem, UserProfile } from '../types/rise';
import { Avatar } from './Avatar';
import { BlueTickIcon, VerifiedBadge, hasUserBlueTick, isUserAdmin } from './VerifiedBadge';

interface MessagesViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  conversations: ConversationItem[];
  activeConversationId: string | null;
  getMessages: (conversationId: string) => MessageItem[];
  onSelectConversation: (conversationId: string | null) => void;
  onStartConversation: (userId: string) => void;
  onSendMessage: (conversationId: string, text: string) => Promise<void> | void;
  onOpenUserProfile?: (userId: string) => void;
  onToggleUserBlueTick?: (user: UserProfile) => Promise<void>;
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
  onOpenUserProfile,
  onToggleUserBlueTick,
  blueTickBusyUserId = null,
  blueTickError = '',
  messageError = '',
  onClearMessageError,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const participant = users.find((u) => u.id === conv.participantId);
      if (!participant) return false;
      return (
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

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, activeConversationId]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim()) return;
    onClearMessageError?.();
    const messageText = draft;
    setDraft('');
    void onSendMessage(activeConv.id, messageText);
  };

  return (
    <div className="max-w-5xl mx-auto px-0 sm:px-6 py-0 sm:py-6 h-[calc(100vh-124px)] sm:h-[calc(100vh-64px)]">
      <div className="h-full bg-white dark:bg-zinc-900 sm:border border-zinc-200 dark:border-zinc-800 sm:rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Conversation Inbox */}
        <div
          className={`md:col-span-5 lg:col-span-4 border-r border-zinc-200 dark:border-zinc-800 flex flex-col h-full ${
            activeConv ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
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

          <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {filteredConversations.map((conv) => {
              const participant = users.find((u) => u.id === conv.participantId);
              if (!participant) return null;
              const isSelected = conv.id === activeConversationId;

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
                          {participant.displayName}
                        </span>
                        <VerifiedBadge user={participant} size="xs" />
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
                        {conv.lastMessage}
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
          className={`md:col-span-7 lg:col-span-8 flex flex-col h-full ${
            activeConv ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeConv && activeParticipant ? (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectConversation(null)}
                      aria-label="Back to inbox"
                      className="md:hidden min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile?.(activeParticipant.id)}
                      className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                    >
                      <Avatar user={activeParticipant} size="sm" showOnline />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate group-hover:underline">
                            {activeParticipant.displayName}
                          </p>
                          <VerifiedBadge user={activeParticipant} size="sm" />
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          @{activeParticipant.username} ·{' '}
                          {activeParticipant.isOnline ? 'Active now' : 'Offline'}
                        </p>
                      </div>
                    </button>
                  </div>

                  {isUserAdmin(currentUser) &&
                    !isUserAdmin(activeParticipant) &&
                    onToggleUserBlueTick && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={hasUserBlueTick(activeParticipant)}
                        disabled={blueTickBusyUserId === activeParticipant.id}
                        onClick={() => void onToggleUserBlueTick(activeParticipant)}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                          hasUserBlueTick(activeParticipant)
                            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-400/50 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-300 hover:border-red-400/50'
                            : 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-sky-600 dark:hover:bg-sky-500 dark:hover:text-white'
                        }`}
                      >
                        <BlueTickIcon size="xs" />
                        <span>
                          {blueTickBusyUserId === activeParticipant.id
                            ? 'Updating...'
                            : hasUserBlueTick(activeParticipant)
                              ? 'Remove Blue Tick'
                              : 'Grant Blue Tick'}
                        </span>
                      </button>
                    )}
                </div>

                {blueTickError && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{blueTickError}</span>
                  </div>
                )}
              </div>

              {/* Messages Scroll Area */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-zinc-50/70 dark:bg-zinc-950/40">
                {activeMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12">
                    <Avatar user={activeParticipant} size="lg" className="mb-3" />
                    <p className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50 flex items-center gap-1.5">
                      <span>{activeParticipant.displayName}</span>
                      <VerifiedBadge user={activeParticipant} size="sm" />
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs">
                      Send a direct message to start chatting on Rise.
                    </p>
                  </div>
                ) : (
                  activeMessages.map((msg) => {
                    const isMine = msg.senderId === currentUser.id;
                    const senderUser = isMine ? currentUser : activeParticipant;
                    const senderIsAdmin = isUserAdmin(senderUser);
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        {senderIsAdmin && (
                          <div className="flex items-center gap-1 px-1 mb-1 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                            <span>{senderUser.displayName}</span>
                            <VerifiedBadge user={senderUser} size="xs" />
                          </div>
                        )}
                        <div
                          className={`max-w-[78%] sm:max-w-[68%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            isMine
                              ? 'bg-red-600 text-white rounded-br-sm'
                              : 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-bl-sm'
                          }`}
                        >
                          {msg.text}
                        </div>
                        <span className="text-[11px] text-zinc-400 mt-1 px-1">
                          {msg.createdAt}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              {/* Message Error Feedback */}
              {messageError && (
                <div
                  role="alert"
                  className="mx-4 mt-2 flex items-center gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{messageError}</span>
                </div>
              )}

              {/* Message Input */}
              <form
                onSubmit={handleSend}
                className="p-3 sm:p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => {
                    if (messageError) onClearMessageError?.();
                    setDraft(e.target.value);
                  }}
                  placeholder={`Message ${activeParticipant.displayName}...`}
                  className="flex-1 h-11 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-transparent focus:border-zinc-300 dark:focus:border-zinc-700 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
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
    </div>
  );
};
