import { UserProfile } from '../types/rise';
import { isUserAdmin } from '../components/VerifiedBadge';

export function isBlockedBetween(
  currentUser: UserProfile | null | undefined,
  otherUser: UserProfile | null | undefined
): boolean {
  if (!currentUser || !otherUser) return false;
  const currentBlocked = currentUser.blockedUsers?.includes(otherUser.id) ?? false;
  const otherBlocked = otherUser.blockedUsers?.includes(currentUser.id) ?? false;
  return currentBlocked || otherBlocked;
}

export function canMessageUser(
  currentUser: UserProfile | null | undefined,
  recipient: UserProfile | null | undefined
): { allowed: boolean; reason?: string } {
  if (!currentUser || !recipient) {
    return { allowed: false, reason: 'Recipient unavailable.' };
  }
  if (recipient.id === currentUser.id) {
    return { allowed: true };
  }
  if (currentUser.blockedUsers?.includes(recipient.id)) {
    return {
      allowed: false,
      reason: `You blocked @${recipient.username}. Unblock them to send messages or calls.`,
    };
  }
  if (recipient.blockedUsers?.includes(currentUser.id)) {
    return {
      allowed: false,
      reason: `You cannot message or call @${recipient.username}.`,
    };
  }
  if (isUserAdmin(currentUser)) {
    return { allowed: true };
  }

  const setting = recipient.allowMessagesFrom || 'everyone';
  if (setting === 'nobody') {
    return {
      allowed: false,
      reason: `@${recipient.username} does not accept direct messages or calls.`,
    };
  }
  if (setting === 'followers' && !recipient.isFollowing) {
    return {
      allowed: false,
      reason: `@${recipient.username} only accepts messages from accounts you follow or followers.`,
    };
  }
  return { allowed: true };
}

export function canCommentOnAuthor(
  currentUser: UserProfile | null | undefined,
  author: UserProfile | null | undefined
): { allowed: boolean; reason?: string } {
  if (!currentUser || !author) {
    return { allowed: true };
  }
  if (author.id === currentUser.id) {
    return { allowed: true };
  }
  if (isBlockedBetween(currentUser, author)) {
    return {
      allowed: false,
      reason: `You cannot comment on @${author.username}'s posts.`,
    };
  }
  if (isUserAdmin(currentUser)) {
    return { allowed: true };
  }

  const setting = author.allowCommentsFrom || 'everyone';
  if (setting === 'nobody') {
    return {
      allowed: false,
      reason: `@${author.username} has turned off comments.`,
    };
  }
  if (setting === 'followers' && !author.isFollowing) {
    return {
      allowed: false,
      reason: `Only followers of @${author.username} can comment.`,
    };
  }
  return { allowed: true };
}
