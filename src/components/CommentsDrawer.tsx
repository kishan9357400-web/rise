import React, { useState } from 'react';
import { Heart, Send, X } from 'lucide-react';
import { CommentItem, UserProfile } from '../types/rise';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface CommentsDrawerProps {
  isOpen: boolean;
  title: string;
  comments: CommentItem[];
  users?: UserProfile[];
  currentUser: UserProfile;
  canComment?: boolean;
  commentDisabledReason?: string;
  onClose: () => void;
  onAddComment: (text: string) => void;
  onToggleLikeComment?: (comment: CommentItem) => void;
  onOpenUserProfile?: (userId: string) => void;
}

export const CommentsDrawer: React.FC<CommentsDrawerProps> = ({
  isOpen,
  title,
  comments,
  users = [],
  currentUser,
  canComment = true,
  commentDisabledReason,
  onClose,
  onAddComment,
  onToggleLikeComment,
  onOpenUserProfile,
}) => {
  const [text, setText] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAddComment(text);
    setText('');
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl max-h-[82vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Handle */}
        <div className="sm:hidden w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">
            {title} <span className="text-zinc-400 font-normal tabular-nums">({comments.length})</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {comments.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">No comments yet</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Start the conversation below.
              </p>
            </div>
          ) : (
            comments.map((comment) => {
              const commentAuthor = users.find((u) => u.id === comment.userId) || {
                id: comment.userId,
                displayName: comment.displayName,
                username: comment.username,
                avatarUrl: comment.avatarUrl,
                avatarColor: comment.avatarColor,
              };
              const likesCount = Math.max(0, Number(comment.likesCount || 0));
              return (
                <div key={comment.id} className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUserProfile?.(comment.userId);
                    }}
                    className="shrink-0 cursor-pointer"
                  >
                    <Avatar user={commentAuthor} size="sm" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenUserProfile?.(comment.userId);
                        }}
                        className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate hover:underline cursor-pointer"
                      >
                        {comment.username}
                      </button>
                      <VerifiedBadge user={commentAuthor} size="xs" />
                      <span className="text-xs text-zinc-400 shrink-0">{comment.createdAt}</span>
                    </div>
                    <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-0.5 break-words leading-relaxed">
                      {comment.text}
                    </p>
                  </div>
                  {onToggleLikeComment && (
                    <button
                      type="button"
                      onClick={() => onToggleLikeComment(comment)}
                      aria-label={comment.isLiked ? 'Unlike comment' : 'Like comment'}
                      className="shrink-0 min-h-[36px] min-w-[36px] px-1.5 flex flex-col items-center justify-center gap-0.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <Heart
                        className={`w-4 h-4 transition-transform active:scale-125 ${
                          comment.isLiked
                            ? 'text-red-600 fill-red-600'
                            : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                        }`}
                      />
                      {likesCount > 0 && (
                        <span className="text-[11px] font-semibold tabular-nums text-zinc-500 dark:text-zinc-400">
                          {likesCount}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Input Form or Restriction Notice */}
        {canComment ? (
          <form
            onSubmit={handleSubmit}
            className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 flex items-center gap-2.5"
          >
            <Avatar user={currentUser} size="sm" />
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Comment as @${currentUser.username}...`}
              className="flex-1 h-10 px-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              aria-label="Send comment"
              className="min-h-[40px] min-w-[40px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold text-sm flex items-center justify-center transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="px-4 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-center">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {commentDisabledReason || 'Comments are restricted by this user.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
