import React from 'react';
import { CheckCheck, Heart, MessageCircle, UserPlus, X } from 'lucide-react';
import { NotificationItem, UserProfile } from '../types/rise';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface NotificationsModalProps {
  isOpen: boolean;
  notifications: NotificationItem[];
  users: UserProfile[];
  notificationsEnabled?: boolean;
  onClose: () => void;
  onMarkAllRead: () => void;
  onOpenUserProfile?: (userId: string) => void;
  onAcceptFollowRequest?: (actorId: string) => Promise<void>;
  onDeclineFollowRequest?: (actorId: string) => Promise<void>;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  notifications,
  users,
  notificationsEnabled = true,
  onClose,
  onMarkAllRead,
  onOpenUserProfile,
  onAcceptFollowRequest,
  onDeclineFollowRequest,
}) => {
  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white dark:bg-zinc-900 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl max-h-[80vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">
              Notifications
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {!notificationsEnabled
                ? 'Paused in Settings'
                : unreadCount > 0
                  ? `${unreadCount} unread updates`
                  : 'All caught up'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-4 h-4" />
                <span>Mark read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="min-h-[38px] min-w-[38px] rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {!notificationsEnabled && (
          <div className="px-5 py-2.5 bg-zinc-100 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
            Notification alerts are turned off in your Profile Settings.
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {notifications.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                No notifications yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Likes, comments, and new followers will appear here in real time.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const actor = users.find((u) => u.id === item.actorId) || {
                username: item.actorUsername || 'creator',
                displayName: item.actorDisplayName || 'Creator',
                avatarUrl: item.actorAvatarUrl,
                avatarColor: item.actorAvatarColor,
              };
              const Icon =
                item.type === 'like'
                  ? Heart
                  : item.type === 'follow' || item.type === 'follow_request'
                    ? UserPlus
                    : MessageCircle;

              const isFollowRequest = item.type === 'follow_request';

              return (
                <div
                  key={item.id}
                  className={`px-5 py-3.5 flex items-start gap-3 ${
                    !item.read ? 'bg-red-50/40 dark:bg-red-950/15' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUserProfile?.(item.actorId);
                    }}
                    className="shrink-0 cursor-pointer"
                  >
                    <Avatar user={actor} size="sm" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-snug">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenUserProfile?.(item.actorId);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-zinc-950 dark:text-zinc-50 mr-1 hover:underline cursor-pointer"
                      >
                        <span>{actor.username}</span>
                        <VerifiedBadge user={actor} size="xs" />
                      </button>
                      {item.targetText}
                    </p>
                    <span className="text-xs text-zinc-400">{item.createdAt}</span>

                    {/* Inline Follow Request Action Buttons */}
                    {isFollowRequest && onAcceptFollowRequest && (
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => void onAcceptFollowRequest(item.actorId)}
                          className="min-h-[30px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Accept
                        </button>
                        {onDeclineFollowRequest && (
                          <button
                            type="button"
                            onClick={() => void onDeclineFollowRequest(item.actorId)}
                            className="min-h-[30px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-semibold cursor-pointer"
                          >
                            Decline
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      item.type === 'like'
                        ? 'bg-red-100 dark:bg-red-950/60 text-red-600'
                        : isFollowRequest
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
