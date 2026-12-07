import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CommentItem,
  ConversationItem,
  EditorialVisualVariant,
  MediaType,
  MessageItem,
  NotificationItem,
  PostItem,
  ReelItem,
  StoryItem,
  UserProfile,
} from '../types/rise';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Just now';
  let date: Date | null = null;
  if (ts instanceof Timestamp) {
    date = ts.toDate();
  } else if (typeof (ts as { toDate?: () => Date })?.toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (ts instanceof Date) {
    date = ts;
  }

  if (!date) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function timestampToMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof (ts as { toMillis?: () => number })?.toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, 36);
  return cleaned.length >= 2 && cleaned !== '..' ? cleaned : `user_${cleaned.replace(/\./g, '') || 'rise'}`;
}

export function normalizeAndValidateUsername(raw: string): string {
  const cleaned = raw.trim().replace(/^@+/, '').toLowerCase();
  if (cleaned.length < 2 || cleaned.length > 40) {
    throw new Error('Username must be between 2 and 40 characters.');
  }
  if (cleaned === '..' || !/^[a-z0-9._]+$/.test(cleaned)) {
    throw new Error(
      'Username can only contain lowercase letters, numbers, underscores (_), and dots (.).'
    );
  }
  return cleaned;
}

function omitUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export const OWNER_EMAIL = 'kishan9357400@gmail.com';
export const ADMIN_UID = '1JwtT5PuQzcKnnK6sW23LrAUSoH3';
export const KNOWN_OWNER_UIDS = new Set([ADMIN_UID]);

export function checkIsOwnerAccount(email?: string | null, uid?: string | null): boolean {
  if (email && email.toLowerCase().trim() === OWNER_EMAIL) return true;
  if (uid && KNOWN_OWNER_UIDS.has(uid)) return true;
  return false;
}

class DbService {
  private inFlightProfileEnsures = new Map<string, Promise<UserProfile>>();

  async isUsernameAvailable(rawUsername: string, currentUserId?: string): Promise<boolean> {
    const normalized = normalizeAndValidateUsername(rawUsername);
    const snap = await getDoc(doc(db, 'usernames', normalized));
    if (!snap.exists()) return true;
    return Boolean(currentUserId && snap.data()?.uid === currentUserId);
  }

  async resolveEmailForLogin(identifier: string): Promise<string> {
    const trimmed = identifier.trim();
    if (!trimmed) {
      throw new Error('Please enter your @username or email address.');
    }
    // Allow direct email login as fallback when an email address is provided
    if (trimmed.includes('@') && !trimmed.startsWith('@')) {
      return trimmed;
    }

    const cleanUsername = normalizeAndValidateUsername(trimmed);
    const snap = await getDoc(doc(db, 'usernames', cleanUsername));
    if (!snap.exists()) {
      throw new Error(`No account found with username @${cleanUsername}.`);
    }
    const email = String(snap.data()?.email || '').trim();
    if (!email) {
      throw new Error(`Account email lookup failed for @${cleanUsername}.`);
    }
    return email;
  }

  async ensureUserProfile(
    firebaseUser: User,
    overrides?: { username?: string; displayName?: string }
  ): Promise<UserProfile> {
    const existingPending = this.inFlightProfileEnsures.get(firebaseUser.uid);
    if (existingPending) {
      return existingPending;
    }

    const task = this.ensureUserProfileInternal(firebaseUser, overrides).finally(() => {
      this.inFlightProfileEnsures.delete(firebaseUser.uid);
    });
    this.inFlightProfileEnsures.set(firebaseUser.uid, task);
    return task;
  }

  private async ensureUserProfileInternal(
    firebaseUser: User,
    overrides?: { username?: string; displayName?: string }
  ): Promise<UserProfile> {
    const userPath = `users/${firebaseUser.uid}`;
    const userRef = doc(db, 'users', firebaseUser.uid);
    const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'info');
    const email = firebaseUser.email || `${firebaseUser.uid}@rise.social`;

    let snap;
    try {
      snap = await getDoc(userRef);
    } catch (err) {
      console.warn(`Firestore Error at ${userPath}:`, err);
      const base = sanitizeUsername(
        firebaseUser.email?.split('@')[0] ||
          firebaseUser.displayName ||
          firebaseUser.uid.slice(0, 8)
      );
      const username = overrides?.username ? normalizeAndValidateUsername(overrides.username) : base;
      const displayName = overrides?.displayName || firebaseUser.displayName || username;

      const isOwnerAccount = checkIsOwnerAccount(email, firebaseUser.uid);

      const fallbackProfile: UserProfile = {
        id: firebaseUser.uid,
        username,
        displayName,
        email,
        avatarUrl: firebaseUser.photoURL || undefined,
        avatarColor: '#DC2626',
        bio: 'Visual storyteller on Rise.',
        badge: isOwnerAccount ? 'Admin' : undefined,
        isVerified: isOwnerAccount,
        isAdmin: isOwnerAccount,
        isOwner: isOwnerAccount,
        role: isOwnerAccount ? 'admin' : 'user',
        isCreatorBadge: false,
        blueTick: false,
        accountType: 'personal',
        isPrivate: false,
        notificationsEnabled: true,
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        isOnline: true,
      };

      try {
        await setDoc(userRef, {
          ...fallbackProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: true });
      } catch (writeErr) {
        console.warn('Fallback profile write warning:', writeErr);
      }

      return fallbackProfile;
    }

    const isOwnerAccount = checkIsOwnerAccount(email, firebaseUser.uid);

    if (!snap.exists()) {
      let username: string;
      if (overrides?.username) {
        try {
          username = normalizeAndValidateUsername(overrides.username);
        } catch {
          username = sanitizeUsername(firebaseUser.email?.split('@')[0] || 'creator');
        }
      } else {
        const baseUsername = sanitizeUsername(
          firebaseUser.email?.split('@')[0] ||
            firebaseUser.displayName ||
            firebaseUser.uid.slice(0, 8)
        );
        username = baseUsername;
        try {
          const existingUnameSnap = await getDoc(doc(db, 'usernames', baseUsername));
          if (existingUnameSnap.exists() && existingUnameSnap.data()?.uid !== firebaseUser.uid) {
            username = sanitizeUsername(`${baseUsername}_${firebaseUser.uid.slice(0, 4).toLowerCase()}`);
          }
        } catch {
          // keep baseUsername if lookup skipped
        }
      }

      const displayName = (
        overrides?.displayName ||
        firebaseUser.displayName ||
        username
      ).slice(0, 60);

      const targetAdminUid = firebaseUser.uid === ADMIN_UID ? null : ADMIN_UID;

      let initialFollowersCount = 0;
      if (isOwnerAccount) {
        try {
          const existingFollowersSnap = await getDocs(
            query(collection(db, 'users', firebaseUser.uid, 'followers'), limit(100))
          );
          initialFollowersCount = existingFollowersSnap.size;
        } catch {
          initialFollowersCount = 0;
        }
      }

      const publicPayload = omitUndefined({
        id: firebaseUser.uid,
        username,
        displayName,
        email,
        avatarUrl:
          firebaseUser.photoURL && firebaseUser.photoURL.length <= 2048
            ? firebaseUser.photoURL
            : undefined,
        avatarColor: '#DC2626',
        bio: 'Visual storyteller on Rise.',
        badge: isOwnerAccount ? 'Admin' : undefined,
        isVerified: isOwnerAccount,
        isAdmin: isOwnerAccount,
        isOwner: isOwnerAccount,
        role: isOwnerAccount ? 'admin' : 'user',
        isCreatorBadge: false,
        blueTick: false,
        accountType: 'personal',
        isPrivate: false,
        notificationsEnabled: true,
        followersCount: initialFollowersCount,
        followingCount: 0,
        postsCount: 0,
        isOnline: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      let initialFollowingCount = 0;
      try {
        const txResult = await runTransaction(db, async (tx) => {
          const existingUserSnap = await tx.get(userRef);
          if (existingUserSnap.exists()) {
            const existingData = existingUserSnap.data() || {};
            return {
              followingCount: Number(existingData.followingCount || 0),
              followersCount: Number(existingData.followersCount || initialFollowersCount),
            };
          }

          if (targetAdminUid && targetAdminUid !== firebaseUser.uid) {
            const followingEdgeRef = doc(db, 'users', firebaseUser.uid, 'following', targetAdminUid);
            const followerEdgeRef = doc(db, 'users', targetAdminUid, 'followers', firebaseUser.uid);
            const adminRef = doc(db, 'users', targetAdminUid);

            const [followingSnap, followerSnap, adminSnap] = await Promise.all([
              tx.get(followingEdgeRef),
              tx.get(followerEdgeRef),
              tx.get(adminRef),
            ]);

            tx.set(userRef, {
              ...publicPayload,
              followingCount: 1,
            });

            if (!followingSnap.exists()) {
              tx.set(followingEdgeRef, {
                followerId: firebaseUser.uid,
                targetUserId: targetAdminUid,
                createdAt: serverTimestamp(),
              });
            }

            if (!followerSnap.exists()) {
              tx.set(followerEdgeRef, {
                followerId: firebaseUser.uid,
                targetUserId: targetAdminUid,
                createdAt: serverTimestamp(),
              });
              if (adminSnap.exists()) {
                tx.update(adminRef, {
                  followersCount: increment(1),
                  updatedAt: serverTimestamp(),
                });
              }
            }

            return {
              followingCount: 1,
              followersCount: initialFollowersCount,
            };
          }

          tx.set(userRef, publicPayload);
          return {
            followingCount: 0,
            followersCount: initialFollowersCount,
          };
        });

        initialFollowingCount = txResult.followingCount;
        initialFollowersCount = txResult.followersCount;
      } catch (writeErr) {
        console.warn('Profile create transaction warning:', writeErr);
        try {
          await setDoc(userRef, publicPayload, { merge: true });
        } catch (fallbackWriteErr) {
          console.warn('Profile create fallback write warning:', fallbackWriteErr);
        }
      }

      try {
        await setDoc(privateRef, {
          uid: firebaseUser.uid,
          email,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      } catch {
        // ignore
      }

      try {
        await setDoc(doc(db, 'usernames', username), {
          username,
          uid: firebaseUser.uid,
          email,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      } catch {
        // ignore
      }

      return {
        id: firebaseUser.uid,
        username,
        displayName,
        email,
        avatarUrl: publicPayload.avatarUrl,
        avatarColor: '#DC2626',
        bio: publicPayload.bio,
        badge: isOwnerAccount ? 'Admin' : undefined,
        isVerified: isOwnerAccount,
        isAdmin: isOwnerAccount,
        isOwner: isOwnerAccount,
        role: isOwnerAccount ? 'admin' : 'user',
        isCreatorBadge: false,
        blueTick: false,
        accountType: 'personal',
        isPrivate: false,
        notificationsEnabled: true,
        followersCount: initialFollowersCount,
        followingCount: initialFollowingCount,
        postsCount: 0,
        isOnline: true,
      };
    }

    const data = snap.data() || {};
    const existingUsername = sanitizeUsername(String(data.username || firebaseUser.email?.split('@')[0] || 'creator'));

    try {
      const privSnap = await getDoc(privateRef);
      if (!privSnap.exists()) {
        await setDoc(privateRef, {
          uid: firebaseUser.uid,
          email,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }
    } catch {
      // ignore
    }

    try {
      const unameRef = doc(db, 'usernames', existingUsername);
      const unameSnap = await getDoc(unameRef);
      if (!unameSnap.exists()) {
        await setDoc(unameRef, {
          username: existingUsername,
          uid: firebaseUser.uid,
          email,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }
    } catch {
      // ignore
    }

    if (isOwnerAccount) {
      if (!data.isAdmin || !data.isVerified || data.badge !== 'Admin' || !data.isOwner) {
        try {
          await updateDoc(userRef, {
            isAdmin: true,
            isVerified: true,
            isOwner: true,
            badge: 'Admin',
            role: 'admin',
            email,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal backfill guard
        }
      }
    } else {
      // Normal user: explicitly ensure they do NOT have admin or creator badge in Firestore
      if (data.isAdmin || data.isOwner || data.badge === 'Admin' || data.badge === 'Creator') {
        try {
          await updateDoc(userRef, {
            isAdmin: false,
            isOwner: false,
            badge: null,
            role: 'user',
            isCreatorBadge: false,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal cleanup guard
        }
      }
    }

    const resolvedIsAdmin = isOwnerAccount;
    const resolvedBlueTick = !isOwnerAccount && Boolean(data.blueTick);
    const resolvedBadge = isOwnerAccount
      ? 'Admin'
      : (typeof data.badge === 'string' && data.badge !== 'Admin' && data.badge !== 'Creator')
        ? data.badge
        : undefined;

    return {
      id: snap.id,
      username: existingUsername,
      displayName: String(data.displayName || firebaseUser.displayName || 'Rise Creator'),
      email,
      avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : firebaseUser.photoURL || undefined,
      avatarColor: typeof data.avatarColor === 'string' ? data.avatarColor : '#DC2626',
      bio: String(data.bio || ''),
      badge: resolvedBadge,
      isVerified: resolvedIsAdmin || resolvedBlueTick,
      isAdmin: resolvedIsAdmin,
      isOwner: isOwnerAccount,
      role: isOwnerAccount ? 'admin' : 'user',
      isCreatorBadge: false,
      blueTick: resolvedBlueTick,
      accountType: data.accountType === 'professional' ? 'professional' : 'personal',
      isPrivate: Boolean(data.isPrivate),
      notificationsEnabled:
        data.notificationsEnabled === undefined ? true : Boolean(data.notificationsEnabled),
      followersCount: Number(data.followersCount || 0),
      followingCount: Number(data.followingCount || 0),
      postsCount: Number(data.postsCount || 0),
      isOnline: Boolean(data.isOnline),
    };
  }

  subscribeUsers(
    currentUserId: string,
    callback: (users: UserProfile[]) => void
  ): () => void {
    const q = query(collection(db, 'users'), limit(100));
    let seq = 0;
    return onSnapshot(
      q,
      async (snapshot) => {
        if (!auth.currentUser) return;
        const currentSeq = ++seq;
        const list: UserProfile[] = await Promise.all(
          snapshot.docs.map(async (d) => {
            const data = d.data();
            let isFollowing = false;
            if (d.id !== currentUserId && auth.currentUser) {
              try {
                const followSnap = await getDoc(
                  doc(db, 'users', d.id, 'followers', currentUserId)
                );
                isFollowing = followSnap.exists();
              } catch {
                isFollowing = false;
              }
            }
            const isOwner =
              (typeof data.email === 'string' && checkIsOwnerAccount(data.email, d.id)) ||
              Boolean(data.isOwner) ||
              KNOWN_OWNER_UIDS.has(d.id);

            const blueTickFlag = !isOwner && Boolean(data.blueTick);
            const userBadge = isOwner
              ? 'Admin'
              : (typeof data.badge === 'string' && data.badge !== 'Admin' && data.badge !== 'Creator')
                ? data.badge
                : undefined;

            return {
              id: d.id,
              username: String(data.username || 'creator'),
              displayName: String(data.displayName || 'Rise Creator'),
              email: typeof data.email === 'string' ? data.email : '',
              avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
              avatarColor: typeof data.avatarColor === 'string' ? data.avatarColor : '#DC2626',
              bio: String(data.bio || ''),
              badge: userBadge,
              isVerified: isOwner || blueTickFlag,
              isAdmin: isOwner,
              isOwner,
              role: isOwner ? 'admin' : 'user',
              isCreatorBadge: false,
              blueTick: blueTickFlag,
              accountType: data.accountType === 'professional' ? 'professional' : 'personal',
              isPrivate: Boolean(data.isPrivate),
              notificationsEnabled:
                data.notificationsEnabled === undefined ? true : Boolean(data.notificationsEnabled),
              followersCount: Math.max(0, Number(data.followersCount || 0)),
              followingCount: Math.max(0, Number(data.followingCount || 0)),
              postsCount: Math.max(0, Number(data.postsCount || 0)),
              isFollowing,
              isOnline: Boolean(data.isOnline),
            };
          })
        );
        if (currentSeq === seq && auth.currentUser) {
          callback(list);
        }
      },
      (error) => {
        if (auth.currentUser) console.warn('users list snapshot error:', error);
      }
    );
  }

  async setUserBlueTick(targetUserId: string, enabled: boolean): Promise<void> {
    const path = `users/${targetUserId}`;
    try {
      await updateDoc(doc(db, 'users', targetUserId), {
        blueTick: enabled,
        isVerified: enabled,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.warn('updateUserProfile error:', error);
      throw error;
    }
  }

  async updateUserProfile(
    userId: string,
    patch: Partial<
      Pick<
        UserProfile,
        | 'username'
        | 'displayName'
        | 'bio'
        | 'badge'
        | 'avatarUrl'
        | 'accountType'
        | 'isPrivate'
        | 'notificationsEnabled'
      >
    > & {
      email?: string;
    },
    isAdminUser = false
  ): Promise<void> {
    const path = `users/${userId}`;
    const userRef = doc(db, 'users', userId);
    let nextUsername: string | undefined;

    if (patch.username !== undefined) {
      nextUsername = normalizeAndValidateUsername(patch.username);
    }

    try {
      const userSnap = await getDoc(userRef);
      const currentUsername = String(userSnap.data()?.username || '');

      const updatePayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.displayName !== undefined) {
        updatePayload.displayName = patch.displayName.trim().slice(0, 60) || 'Rise Creator';
      }
      if (patch.bio !== undefined) {
        updatePayload.bio = patch.bio.trim().slice(0, 300);
      }
      if (patch.badge !== undefined) {
        const cleanBadge = patch.badge.trim().slice(0, 32);
        if (isAdminUser) {
          updatePayload.badge = cleanBadge || 'Admin';
        } else {
          updatePayload.badge =
            cleanBadge && cleanBadge !== 'Admin' && cleanBadge !== 'Creator'
              ? cleanBadge
              : null;
        }
      }
      if (patch.avatarUrl && patch.avatarUrl.length <= 2048) {
        updatePayload.avatarUrl = patch.avatarUrl;
      }
      if (patch.accountType !== undefined) {
        updatePayload.accountType =
          patch.accountType === 'professional' ? 'professional' : 'personal';
      }
      if (patch.isPrivate !== undefined) {
        updatePayload.isPrivate = Boolean(patch.isPrivate);
      }
      if (patch.notificationsEnabled !== undefined) {
        updatePayload.notificationsEnabled = Boolean(patch.notificationsEnabled);
      }

      if (nextUsername && nextUsername !== currentUsername) {
        const nextMappingRef = doc(db, 'usernames', nextUsername);
        const nextMappingSnap = await getDoc(nextMappingRef);
        if (nextMappingSnap.exists() && nextMappingSnap.data()?.uid !== userId) {
          throw new Error(`Username @${nextUsername} is already taken. Please choose another.`);
        }

        const privSnap = await getDoc(doc(db, 'users', userId, 'private', 'info'));
        const accountEmail = String(privSnap.data()?.email || patch.email || '').trim();
        if (!accountEmail) {
          throw new Error('Could not verify your account email for username update.');
        }

        const oldMappingRef = currentUsername ? doc(db, 'usernames', currentUsername) : null;
        const oldMappingSnap = oldMappingRef ? await getDoc(oldMappingRef) : null;

        const batch = writeBatch(db);
        batch.set(nextMappingRef, {
          username: nextUsername,
          uid: userId,
          email: accountEmail,
          updatedAt: serverTimestamp(),
        });
        if (oldMappingRef && oldMappingSnap?.exists() && oldMappingSnap.data()?.uid === userId) {
          batch.delete(oldMappingRef);
        }
        batch.update(userRef, {
          ...updatePayload,
          username: nextUsername,
        });
        await batch.commit();
        return;
      }

      await updateDoc(userRef, updatePayload);
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('already taken') ||
          error.message.includes('Username') ||
          error.message.includes('Could not verify'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  async toggleFollow(
    currentUser: UserProfile,
    targetUserId: string,
    currentlyFollowing: boolean
  ): Promise<void> {
    if (!currentUser.id || !targetUserId || currentUser.id === targetUserId) return;
    try {
      const followerEdgeRef = doc(db, 'users', targetUserId, 'followers', currentUser.id);
      const followingEdgeRef = doc(db, 'users', currentUser.id, 'following', targetUserId);
      const targetRef = doc(db, 'users', targetUserId);
      const currentRef = doc(db, 'users', currentUser.id);
      const targetSnap = await getDoc(targetRef);

      const batch = writeBatch(db);
      if (currentlyFollowing) {
        batch.delete(followerEdgeRef);
        batch.delete(followingEdgeRef);
        if (targetSnap.exists()) {
          const currentTargetFollowers = Number(targetSnap.data()?.followersCount || 0);
          batch.update(targetRef, {
            followersCount: currentTargetFollowers > 0 ? increment(-1) : 0,
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(currentRef, {
          followingCount: currentUser.followingCount > 0 ? increment(-1) : 0,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      } else {
        batch.set(followerEdgeRef, {
          followerId: currentUser.id,
          targetUserId,
          createdAt: serverTimestamp(),
        }, { merge: true });
        batch.set(followingEdgeRef, {
          followerId: currentUser.id,
          targetUserId,
          createdAt: serverTimestamp(),
        }, { merge: true });
        if (targetSnap.exists()) {
          batch.update(targetRef, {
            followersCount: increment(1),
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(currentRef, {
          followingCount: increment(1),
          updatedAt: serverTimestamp(),
        }, { merge: true });

        const notifRef = doc(collection(db, 'notifications'));
        batch.set(
          notifRef,
          omitUndefined({
            id: notifRef.id,
            recipientId: targetUserId,
            actorId: currentUser.id,
            actorUsername: currentUser.username,
            actorDisplayName: currentUser.displayName,
            actorAvatarUrl: currentUser.avatarUrl,
            actorAvatarColor: currentUser.avatarColor,
            type: 'follow',
            targetText: 'started following your profile',
            read: false,
            createdAt: serverTimestamp(),
          })
        );
      }
      await batch.commit();
    } catch (error) {
      console.warn('toggleFollow error:', error);
      throw error;
    }
  }

  subscribePosts(
    currentUserId: string,
    callback: (posts: PostItem[]) => void
  ): () => void {
    const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(25));
    let seq = 0;
    return onSnapshot(
      q,
      async (snapshot) => {
        if (!auth.currentUser) return;
        const currentSeq = ++seq;
        const posts: PostItem[] = await Promise.all(
          snapshot.docs.map(async (d) => {
            const data = d.data();
            let isLiked = false;
            if (currentUserId && auth.currentUser) {
              try {
                const likeSnap = await getDoc(doc(db, 'posts', d.id, 'likes', currentUserId));
                isLiked = likeSnap.exists();
              } catch {
                isLiked = false;
              }
            }
            const isAuthorOwner =
              data.authorIsOwner === true ||
              checkIsOwnerAccount(undefined, String(data.authorId));
            const safeAuthorBadge = isAuthorOwner
              ? 'Admin'
              : (typeof data.authorBadge === 'string' && data.authorBadge !== 'Admin' && data.authorBadge !== 'Creator')
                ? data.authorBadge
                : undefined;

            return {
              id: d.id,
              authorId: String(data.authorId),
              authorUsername: String(data.authorUsername || 'creator'),
              authorDisplayName: String(data.authorDisplayName || 'Creator'),
              authorAvatarUrl:
                typeof data.authorAvatarUrl === 'string' ? data.authorAvatarUrl : undefined,
              authorAvatarColor:
                typeof data.authorAvatarColor === 'string' ? data.authorAvatarColor : '#DC2626',
              authorBadge: safeAuthorBadge,
              authorVerified: isAuthorOwner || Boolean(data.authorVerified),
              mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
              mediaType: (data.mediaType as MediaType | undefined) || undefined,
              visualVariant: data.visualVariant as EditorialVisualVariant | undefined,
              aspectRatio: (data.aspectRatio as PostItem['aspectRatio']) || 'square',
              caption: String(data.caption || ''),
              location: typeof data.location === 'string' ? data.location : undefined,
              createdAt: formatTimestamp(data.createdAt),
              likesCount: Math.max(0, Number(data.likesCount || 0)),
              commentsCount: Math.max(0, Number(data.commentsCount || 0)),
              isLiked,
              isSaved: false,
              comments: [],
            };
          })
        );
        if (currentSeq === seq && auth.currentUser) {
          callback(posts);
        }
      },
      (error) => {
        if (auth.currentUser) console.warn('posts list snapshot error:', error);
      }
    );
  }

  subscribeSavedPostIds(
    userId: string,
    callback: (savedIds: Set<string>) => void
  ): () => void {
    const q = query(collection(db, 'users', userId, 'savedPosts'), limit(50));
    return onSnapshot(
      q,
      (snapshot) => {
        callback(new Set(snapshot.docs.map((d) => d.id)));
      },
      (error) => {
        if (auth.currentUser) console.warn('savedPosts list snapshot error:', error);
      }
    );
  }

  subscribeSavedReelIds(
    userId: string,
    callback: (savedIds: Set<string>) => void
  ): () => void {
    const q = query(collection(db, 'users', userId, 'savedReels'), limit(50));
    return onSnapshot(
      q,
      (snapshot) => {
        callback(new Set(snapshot.docs.map((d) => d.id)));
      },
      (error) => {
        if (auth.currentUser) console.warn('savedReels list snapshot error:', error);
      }
    );
  }

  subscribeViewedPostIds(
    userId: string,
    callback: (viewedIds: string[]) => void
  ): () => void {
    const q = query(
      collection(db, 'users', userId, 'viewedPosts'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        callback(snapshot.docs.map((d) => d.id));
      },
      (error) => {
        if (auth.currentUser) console.warn('viewedPosts list snapshot error:', error);
      }
    );
  }

  async recordPostView(userId: string, postId: string): Promise<void> {
    if (!userId || !postId || !auth.currentUser) return;
    try {
      await setDoc(doc(db, 'users', userId, 'viewedPosts', postId), {
        userId,
        targetId: postId,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Passive view tracking should never interrupt browsing
    }
  }

  async clearViewedHistory(userId: string, postIds: string[]): Promise<void> {
    if (!userId || postIds.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const postId of postIds) {
        batch.delete(doc(db, 'users', userId, 'viewedPosts', postId));
      }
      await batch.commit();
    } catch (error) {
      console.warn('clearViewedHistory error:', error);
      throw error;
    }
  }

  async createPost(
    author: UserProfile,
    input: {
      mediaUrl?: string;
      mediaType?: MediaType;
      visualVariant?: EditorialVisualVariant;
      caption: string;
      location?: string;
    }
  ): Promise<void> {
    const isAuthorOwner = checkIsOwnerAccount(author.email, author.id);
    const postRef = doc(collection(db, 'posts'));
    try {
      const batch = writeBatch(db);
      batch.set(
        postRef,
        omitUndefined({
          id: postRef.id,
          authorId: author.id,
          authorUsername: author.username.slice(0, 40),
          authorDisplayName: author.displayName.slice(0, 60),
          authorAvatarUrl:
            author.avatarUrl && author.avatarUrl.length <= 2048 ? author.avatarUrl : undefined,
          authorAvatarColor: author.avatarColor || '#DC2626',
          authorBadge: isAuthorOwner ? 'Admin' : undefined,
          authorVerified: isAuthorOwner || Boolean(author.blueTick),
          authorIsOwner: isAuthorOwner,
          mediaUrl:
            input.mediaUrl && input.mediaUrl.length <= 2048 ? input.mediaUrl : undefined,
          mediaType: input.mediaType,
          visualVariant: input.visualVariant,
          aspectRatio: 'square',
          caption: input.caption.trim().slice(0, 2200),
          location: input.location?.trim().slice(0, 120) || undefined,
          likesCount: 0,
          commentsCount: 0,
          createdAt: serverTimestamp(),
        })
      );
      batch.set(doc(db, 'users', author.id), {
        postsCount: increment(1),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      await batch.commit();
    } catch (error) {
      console.warn('createPost error:', error);
      throw error;
    }
  }

  async deletePost(postId: string, authorId: string): Promise<void> {
    const postRef = doc(db, 'posts', postId);
    const userRef = doc(db, 'users', authorId);
    const savedRef = doc(db, 'users', authorId, 'savedPosts', postId);
    try {
      const batch = writeBatch(db);
      batch.delete(postRef);
      batch.set(userRef, {
        postsCount: increment(-1),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      batch.delete(savedRef);
      await batch.commit();
    } catch (error) {
      console.warn('deletePost error:', error);
      throw error;
    }
  }

  async toggleLikePost(
    post: PostItem,
    user: UserProfile,
    forceLike?: boolean
  ): Promise<void> {
    if (forceLike !== undefined && post.isLiked === forceLike) return;
    const willBeLiked = forceLike !== undefined ? forceLike : !post.isLiked;
    const likeRef = doc(db, 'posts', post.id, 'likes', user.id);
    const postRef = doc(db, 'posts', post.id);
    try {
      const batch = writeBatch(db);
      if (!willBeLiked) {
        batch.delete(likeRef);
        batch.set(postRef, { likesCount: increment(-1) }, { merge: true });
      } else {
        batch.set(likeRef, {
          userId: user.id,
          targetId: post.id,
          createdAt: serverTimestamp(),
        }, { merge: true });
        batch.set(postRef, { likesCount: increment(1) }, { merge: true });

        if (post.authorId && post.authorId !== user.id) {
          const notifRef = doc(collection(db, 'notifications'));
          batch.set(
            notifRef,
            omitUndefined({
              id: notifRef.id,
              recipientId: post.authorId,
              actorId: user.id,
              actorUsername: user.username,
              actorDisplayName: user.displayName,
              actorAvatarUrl: user.avatarUrl,
              actorAvatarColor: user.avatarColor,
              type: 'like',
              targetText: `liked your post "${post.caption.slice(0, 48)}"`,
              read: false,
              createdAt: serverTimestamp(),
            })
          );
        }
      }
      await batch.commit();
    } catch (error) {
      console.warn('toggleLikePost error:', error);
      throw error;
    }
  }

  async toggleSavePost(userId: string, postId: string, currentlySaved: boolean): Promise<void> {
    const saveRef = doc(db, 'users', userId, 'savedPosts', postId);
    try {
      if (currentlySaved) {
        await deleteDoc(saveRef);
      } else {
        await setDoc(saveRef, {
          userId,
          targetId: postId,
          createdAt: serverTimestamp(),
        }, { merge: true });
      }
    } catch (error) {
      console.warn('toggleSavePost error:', error);
      throw error;
    }
  }

  createCommentId(kind: 'posts' | 'reels', targetId: string): string {
    return doc(collection(db, kind, targetId, 'comments')).id;
  }

  subscribeComments(
    kind: 'posts' | 'reels',
    targetId: string,
    currentUserId: string,
    callback: (comments: CommentItem[]) => void
  ): () => void {
    const q = query(collection(db, kind, targetId, 'comments'), orderBy('createdAt', 'asc'), limit(50));
    let seq = 0;
    return onSnapshot(
      q,
      async (snapshot) => {
        if (!auth.currentUser) return;
        const currentSeq = ++seq;
        const items: CommentItem[] = await Promise.all(
          snapshot.docs.map(async (d) => {
            const data = d.data();
            let isLiked = false;
            if (currentUserId && auth.currentUser) {
              try {
                const likeSnap = await getDoc(
                  doc(db, kind, targetId, 'comments', d.id, 'likes', currentUserId)
                );
                isLiked = likeSnap.exists();
              } catch {
                isLiked = false;
              }
            }
            return {
              id: d.id,
              userId: String(data.userId),
              username: String(data.username || 'creator'),
              displayName: String(data.displayName || 'Creator'),
              avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
              avatarColor: typeof data.avatarColor === 'string' ? data.avatarColor : '#DC2626',
              text: String(data.text || ''),
              createdAt: formatTimestamp(data.createdAt),
              likesCount: Math.max(0, Number(data.likesCount || 0)),
              isLiked,
            };
          })
        );
        if (currentSeq === seq && auth.currentUser) {
          callback(items);
        }
      },
      (error) => {
        if (auth.currentUser) console.warn('comments list snapshot error:', error);
      }
    );
  }

  async addComment(
    kind: 'posts' | 'reels',
    targetId: string,
    targetAuthorId: string,
    user: UserProfile,
    text: string,
    commentId?: string
  ): Promise<void> {
    const cleanText = text.trim().slice(0, 1000);
    if (!cleanText) return;
    const commentRef = commentId
      ? doc(db, kind, targetId, 'comments', commentId)
      : doc(collection(db, kind, targetId, 'comments'));
    try {
      const batch = writeBatch(db);
      batch.set(
        commentRef,
        omitUndefined({
          id: commentRef.id,
          targetId,
          userId: user.id,
          username: user.username.slice(0, 40),
          displayName: user.displayName.slice(0, 60),
          avatarUrl: user.avatarUrl && user.avatarUrl.length <= 2048 ? user.avatarUrl : undefined,
          avatarColor: user.avatarColor || '#DC2626',
          text: cleanText,
          likesCount: 0,
          createdAt: serverTimestamp(),
        })
      );
      batch.set(doc(db, kind, targetId), {
        commentsCount: increment(1),
      }, { merge: true });

      if (targetAuthorId && targetAuthorId !== user.id) {
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(
          notifRef,
          omitUndefined({
            id: notifRef.id,
            recipientId: targetAuthorId,
            actorId: user.id,
            actorUsername: user.username,
            actorDisplayName: user.displayName,
            actorAvatarUrl: user.avatarUrl,
            actorAvatarColor: user.avatarColor,
            type: 'comment',
            targetText: `commented: "${cleanText.slice(0, 60)}"`,
            read: false,
            createdAt: serverTimestamp(),
          })
        );
      }

      await batch.commit();
    } catch (error) {
      console.warn('addComment error:', error);
      throw error;
    }
  }

  async toggleLikeComment(
    kind: 'posts' | 'reels',
    targetId: string,
    comment: CommentItem,
    user: UserProfile,
    forceLike?: boolean
  ): Promise<void> {
    if (forceLike !== undefined && comment.isLiked === forceLike) return;
    const willBeLiked = forceLike !== undefined ? forceLike : !comment.isLiked;
    const likeRef = doc(db, kind, targetId, 'comments', comment.id, 'likes', user.id);
    const commentRef = doc(db, kind, targetId, 'comments', comment.id);
    try {
      const batch = writeBatch(db);
      if (!willBeLiked) {
        batch.delete(likeRef);
        batch.set(commentRef, { likesCount: increment(-1) }, { merge: true });
      } else {
        batch.set(likeRef, {
          userId: user.id,
          targetId: comment.id,
          createdAt: serverTimestamp(),
        }, { merge: true });
        batch.set(commentRef, { likesCount: increment(1) }, { merge: true });

        if (comment.userId && comment.userId !== user.id) {
          const notifRef = doc(collection(db, 'notifications'));
          batch.set(
            notifRef,
            omitUndefined({
              id: notifRef.id,
              recipientId: comment.userId,
              actorId: user.id,
              actorUsername: user.username,
              actorDisplayName: user.displayName,
              actorAvatarUrl: user.avatarUrl,
              actorAvatarColor: user.avatarColor,
              type: 'like',
              targetText: `liked your comment "${comment.text.slice(0, 48)}"`,
              read: false,
              createdAt: serverTimestamp(),
            })
          );
        }
      }
      await batch.commit();
    } catch (error) {
      console.warn('toggleLikeComment error:', error);
      throw error;
    }
  }

  subscribeReels(
    currentUserId: string,
    callback: (reels: ReelItem[]) => void
  ): () => void {
    const q = query(collection(db, 'reels'), orderBy('createdAt', 'desc'), limit(25));
    let seq = 0;
    return onSnapshot(
      q,
      async (snapshot) => {
        if (!auth.currentUser) return;
        const currentSeq = ++seq;
        const reels: ReelItem[] = await Promise.all(
          snapshot.docs.map(async (d) => {
            const data = d.data();
            let isLiked = false;
            if (currentUserId && auth.currentUser) {
              try {
                const likeSnap = await getDoc(doc(db, 'reels', d.id, 'likes', currentUserId));
                isLiked = likeSnap.exists();
              } catch {
                isLiked = false;
              }
            }
            const isAuthorOwner =
              data.authorIsOwner === true ||
              checkIsOwnerAccount(undefined, String(data.authorId));
            return {
              id: d.id,
              authorId: String(data.authorId),
              authorUsername: String(data.authorUsername || 'creator'),
              authorDisplayName: String(data.authorDisplayName || 'Creator'),
              authorAvatarUrl:
                typeof data.authorAvatarUrl === 'string' ? data.authorAvatarUrl : undefined,
              authorAvatarColor:
                typeof data.authorAvatarColor === 'string' ? data.authorAvatarColor : '#DC2626',
              authorVerified: isAuthorOwner || Boolean(data.authorVerified),
              mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
              mediaType: (data.mediaType as MediaType) || 'image',
              visualVariant: data.visualVariant as EditorialVisualVariant | undefined,
              caption: String(data.caption || ''),
              audioLabel: String(data.audioLabel || 'Original Audio · Rise'),
              musicUrl: typeof data.musicUrl === 'string' ? data.musicUrl : undefined,
              musicVolume:
                typeof data.musicVolume === 'number'
                  ? Math.max(0, Math.min(100, Math.round(data.musicVolume)))
                  : undefined,
              filterName: typeof data.filterName === 'string' ? data.filterName : undefined,
              cssFilter: typeof data.cssFilter === 'string' ? data.cssFilter : undefined,
              aspectMode:
                data.aspectMode === 'contain' || data.aspectMode === 'square'
                  ? data.aspectMode
                  : 'cover',
              playbackSpeed:
                typeof data.playbackSpeed === 'number' &&
                data.playbackSpeed >= 0.25 &&
                data.playbackSpeed <= 4
                  ? data.playbackSpeed
                  : 1,
              muteOriginalAudio: Boolean(data.muteOriginalAudio),
              durationSec: Number(data.durationSec || 18),
              createdAt: formatTimestamp(data.createdAt),
              likesCount: Math.max(0, Number(data.likesCount || 0)),
              commentsCount: Math.max(0, Number(data.commentsCount || 0)),
              isLiked,
              isSaved: false,
              comments: [],
            };
          })
        );
        if (currentSeq === seq && auth.currentUser) {
          callback(reels);
        }
      },
      (error) => {
        if (auth.currentUser) console.warn('reels list snapshot error:', error);
      }
    );
  }

  async createReel(
    author: UserProfile,
    input: {
      mediaUrl?: string;
      mediaType?: MediaType;
      visualVariant?: EditorialVisualVariant;
      caption: string;
      audioLabel: string;
      musicUrl?: string;
      musicVolume?: number;
      filterName?: string;
      cssFilter?: string;
      aspectMode?: 'cover' | 'contain' | 'square';
      playbackSpeed?: number;
      muteOriginalAudio?: boolean;
      durationSec?: number;
    }
  ): Promise<void> {
    const isAuthorOwner = checkIsOwnerAccount(author.email, author.id);
    const reelRef = doc(collection(db, 'reels'));
    const safeDuration = Math.max(1, Math.min(600, Math.round(Number(input.durationSec || 18))));
    const safeMusicVol =
      input.musicVolume !== undefined
        ? Math.max(0, Math.min(100, Math.round(input.musicVolume)))
        : undefined;
    const safeSpeed =
      input.playbackSpeed !== undefined
        ? Math.max(0.25, Math.min(4, Number(input.playbackSpeed)))
        : undefined;

    try {
      await setDoc(
        reelRef,
        omitUndefined({
          id: reelRef.id,
          authorId: author.id,
          authorUsername: author.username.slice(0, 40),
          authorDisplayName: author.displayName.slice(0, 60),
          authorAvatarUrl:
            author.avatarUrl && author.avatarUrl.length <= 2048 ? author.avatarUrl : undefined,
          authorAvatarColor: author.avatarColor || '#DC2626',
          authorVerified: isAuthorOwner || Boolean(author.blueTick),
          authorIsOwner: isAuthorOwner,
          mediaUrl:
            input.mediaUrl && input.mediaUrl.length <= 2048 ? input.mediaUrl : undefined,
          mediaType: input.mediaType || 'image',
          visualVariant: input.visualVariant,
          caption: input.caption.trim().slice(0, 2200),
          audioLabel: (input.audioLabel.trim() || 'Original Audio · Rise').slice(0, 120),
          musicUrl:
            input.musicUrl && input.musicUrl.length <= 2048 ? input.musicUrl : undefined,
          musicVolume: safeMusicVol,
          filterName: input.filterName ? input.filterName.slice(0, 40) : undefined,
          cssFilter: input.cssFilter ? input.cssFilter.slice(0, 240) : undefined,
          aspectMode: input.aspectMode,
          playbackSpeed: safeSpeed,
          muteOriginalAudio: input.muteOriginalAudio,
          durationSec: safeDuration,
          likesCount: 0,
          commentsCount: 0,
          createdAt: serverTimestamp(),
        })
      );
    } catch (error) {
      console.warn('createReel error:', error);
      throw error;
    }
  }

  async deleteReel(reelId: string, userId: string): Promise<void> {
    const reelRef = doc(db, 'reels', reelId);
    const savedRef = doc(db, 'users', userId, 'savedReels', reelId);
    try {
      const batch = writeBatch(db);
      batch.delete(reelRef);
      batch.delete(savedRef);
      await batch.commit();
    } catch (error) {
      console.warn('deleteReel error:', error);
      throw error;
    }
  }

  async toggleLikeReel(
    reel: ReelItem,
    user: UserProfile,
    forceLike?: boolean
  ): Promise<void> {
    if (forceLike !== undefined && reel.isLiked === forceLike) return;
    const willBeLiked = forceLike !== undefined ? forceLike : !reel.isLiked;
    const likeRef = doc(db, 'reels', reel.id, 'likes', user.id);
    const reelRef = doc(db, 'reels', reel.id);
    try {
      const batch = writeBatch(db);
      if (!willBeLiked) {
        batch.delete(likeRef);
        batch.set(reelRef, { likesCount: increment(-1) }, { merge: true });
      } else {
        batch.set(likeRef, {
          userId: user.id,
          targetId: reel.id,
          createdAt: serverTimestamp(),
        }, { merge: true });
        batch.set(reelRef, { likesCount: increment(1) }, { merge: true });

        if (reel.authorId && reel.authorId !== user.id) {
          const notifRef = doc(collection(db, 'notifications'));
          batch.set(
            notifRef,
            omitUndefined({
              id: notifRef.id,
              recipientId: reel.authorId,
              actorId: user.id,
              actorUsername: user.username,
              actorDisplayName: user.displayName,
              actorAvatarUrl: user.avatarUrl,
              actorAvatarColor: user.avatarColor,
              type: 'like',
              targetText: `liked your reel "${reel.caption.slice(0, 48)}"`,
              read: false,
              createdAt: serverTimestamp(),
            })
          );
        }
      }
      await batch.commit();
    } catch (error) {
      console.warn('toggleLikeReel error:', error);
      throw error;
    }
  }

  async toggleSaveReel(userId: string, reelId: string, currentlySaved: boolean): Promise<void> {
    const saveRef = doc(db, 'users', userId, 'savedReels', reelId);
    try {
      if (currentlySaved) {
        await deleteDoc(saveRef);
      } else {
        await setDoc(saveRef, {
          userId,
          targetId: reelId,
          createdAt: serverTimestamp(),
        }, { merge: true });
      }
    } catch (error) {
      console.warn('toggleSaveReel error:', error);
      throw error;
    }
  }

  subscribeStories(callback: (stories: StoryItem[]) => void): () => void {
    const q = query(collection(db, 'stories'), orderBy('createdAt', 'desc'), limit(20));
    return onSnapshot(
      q,
      (snapshot) => {
        const stories: StoryItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          const isStoryOwner =
            data.userId === '1JwtT5PuQzcKnnK6sW23LrAUSoH3' ||
            checkIsOwnerAccount(undefined, String(data.userId));
          const safeBadge = isStoryOwner ? 'Admin' : undefined;
          return {
            id: d.id,
            userId: String(data.userId),
            username: String(data.username || 'creator'),
            displayName: String(data.displayName || 'Creator'),
            avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
            avatarColor: typeof data.avatarColor === 'string' ? data.avatarColor : '#DC2626',
            badge: safeBadge,
            mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
            mediaType: (data.mediaType as MediaType | undefined) || undefined,
            visualVariant: data.visualVariant as EditorialVisualVariant | undefined,
            caption: String(data.caption || ''),
            createdAt: formatTimestamp(data.createdAt),
            viewed: false,
          };
        });
        callback(stories);
      },
      (error) => {
        if (auth.currentUser) console.warn('stories list snapshot error:', error);
      }
    );
  }

  async createStory(
    author: UserProfile,
    input: {
      mediaUrl?: string;
      mediaType?: MediaType;
      visualVariant?: EditorialVisualVariant;
      caption: string;
    }
  ): Promise<void> {
    const isAuthorOwner = checkIsOwnerAccount(author.email, author.id);
    const storyRef = doc(collection(db, 'stories'));
    try {
      await setDoc(
        storyRef,
        omitUndefined({
          id: storyRef.id,
          userId: author.id,
          username: author.username.slice(0, 40),
          displayName: author.displayName.slice(0, 60),
          avatarUrl:
            author.avatarUrl && author.avatarUrl.length <= 2048 ? author.avatarUrl : undefined,
          avatarColor: author.avatarColor || '#DC2626',
          badge: isAuthorOwner ? 'Admin' : undefined,
          mediaUrl:
            input.mediaUrl && input.mediaUrl.length <= 2048 ? input.mediaUrl : undefined,
          mediaType: input.mediaType,
          visualVariant: input.visualVariant,
          caption: input.caption.trim().slice(0, 300),
          createdAt: serverTimestamp(),
        })
      );
    } catch (error) {
      console.warn('createStory error:', error);
      throw error;
    }
  }

  async deleteStory(storyId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'stories', storyId));
    } catch (error) {
      console.warn('deleteStory error:', error);
      throw error;
    }
  }

  subscribeConversations(
    currentUserId: string,
    callback: (conversations: ConversationItem[]) => void
  ): () => void {
    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', currentUserId),
      limit(30)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list: ConversationItem[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            const participants = Array.isArray(data.participantIds)
              ? (data.participantIds as string[])
              : [];
            const otherId = participants.find((id) => id !== currentUserId) || currentUserId;
            const unreadBy = Array.isArray(data.unreadBy) ? (data.unreadBy as string[]) : [];
            return {
              id: d.id,
              participantIds: participants,
              participantId: otherId,
              lastMessage: String(data.lastMessage || ''),
              lastMessageAt: formatTimestamp(data.updatedAt),
              updatedAtMs: timestampToMs(data.updatedAt),
              unreadCount: unreadBy.includes(currentUserId) ? 1 : 0,
              unreadBy,
            };
          })
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        callback(list);
      },
      (error) => {
        if (auth.currentUser) console.warn('conversations list snapshot error:', error);
      }
    );
  }

  subscribeMessages(
    conversationId: string,
    callback: (messages: MessageItem[]) => void
  ): () => void {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(80)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const items: MessageItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            conversationId,
            senderId: String(data.senderId),
            receiverId: typeof data.receiverId === 'string' ? data.receiverId : undefined,
            text: String(data.text || ''),
            createdAt: formatTimestamp(data.createdAt),
            read: true,
          };
        });
        callback(items);
      },
      (error) => {
        if (auth.currentUser) console.warn('messages list snapshot error:', error);
      }
    );
  }

  async getOrCreateConversation(
    currentUserId: string,
    otherUserId: string
  ): Promise<string> {
    if (!currentUserId || !otherUserId || currentUserId === otherUserId) {
      throw new Error('Cannot start a conversation with yourself.');
    }
    const pair = [currentUserId, otherUserId].sort();
    const convId = `conv_${pair[0]}_${pair[1]}`.slice(0, 128);
    const convRef = doc(db, 'conversations', convId);
    try {
      const snap = await getDoc(convRef);
      if (!snap.exists()) {
        await setDoc(convRef, {
          id: convId,
          participantIds: pair,
          lastMessage: '',
          unreadBy: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: true });
      } else if (!Array.isArray(snap.data()?.participantIds)) {
        await setDoc(convRef, {
          id: convId,
          participantIds: pair,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }
      return convId;
    } catch (error) {
      console.warn('getOrCreateConversation error:', error);
      throw error;
    }
  }

  async sendMessage(
    conversationId: string,
    participantIds: string[],
    senderId: string,
    text: string,
    receiverId?: string
  ): Promise<void> {
    const cleanText = text.trim().slice(0, 2000);
    if (!cleanText || !conversationId || !senderId) return;

    const resolvedReceiverId =
      receiverId || participantIds.find((id) => id !== senderId) || '';
    if (resolvedReceiverId === senderId) {
      throw new Error('Cannot send messages to yourself.');
    }

    const fullParticipants = Array.from(
      new Set([senderId, ...(resolvedReceiverId ? [resolvedReceiverId] : []), ...participantIds].filter(Boolean))
    ).sort();
    const convRef = doc(db, 'conversations', conversationId);
    const msgRef = doc(collection(db, 'conversations', conversationId, 'messages'));

    try {
      const convSnap = await getDoc(convRef);
      const existingParticipants =
        convSnap.exists() &&
        Array.isArray(convSnap.data()?.participantIds) &&
        convSnap.data()?.participantIds.length === 2
          ? (convSnap.data()?.participantIds as string[])
          : null;
      const persistedParticipants = existingParticipants || fullParticipants;
      const recipientIds = persistedParticipants.filter((id) => id !== senderId);

      if (!convSnap.exists()) {
        await setDoc(convRef, {
          id: conversationId,
          participantIds: persistedParticipants,
          lastMessage: '',
          unreadBy: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }

      const batch = writeBatch(db);
      batch.set(
        msgRef,
        omitUndefined({
          id: msgRef.id,
          conversationId,
          senderId,
          receiverId: resolvedReceiverId || undefined,
          text: cleanText,
          createdAt: serverTimestamp(),
        })
      );
      batch.set(convRef, {
        id: conversationId,
        participantIds: persistedParticipants,
        lastMessage: cleanText.slice(0, 1000),
        lastSenderId: senderId,
        unreadBy: recipientIds,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      await batch.commit();
    } catch (error) {
      console.warn('sendMessage error:', error);
      throw error;
    }
  }

  async markConversationRead(
    conversationId: string,
    currentUserId: string,
    unreadBy: string[]
  ): Promise<void> {
    if (!unreadBy.includes(currentUserId)) return;
    try {
      await setDoc(doc(db, 'conversations', conversationId), {
        unreadBy: unreadBy.filter((id) => id !== currentUserId),
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (error) {
      console.warn('markConversationRead warning:', error);
    }
  }

  subscribeNotifications(
    userId: string,
    callback: (notifications: NotificationItem[]) => void
  ): () => void {
    const q = query(
      collection(db, 'notifications'),
      where('recipientId', '==', userId),
      limit(30)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const items: NotificationItem[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              recipientId: String(data.recipientId),
              actorId: String(data.actorId),
              actorUsername: String(data.actorUsername || 'creator'),
              actorDisplayName: String(data.actorDisplayName || 'Creator'),
              actorAvatarUrl:
                typeof data.actorAvatarUrl === 'string' ? data.actorAvatarUrl : undefined,
              actorAvatarColor:
                typeof data.actorAvatarColor === 'string' ? data.actorAvatarColor : '#DC2626',
              type: (data.type as NotificationItem['type']) || 'like',
              targetText: String(data.targetText || ''),
              createdAt: formatTimestamp(data.createdAt),
              createdAtMs: timestampToMs(data.createdAt),
              read: Boolean(data.read),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        callback(items);
      },
      (error) => {
        if (auth.currentUser) console.warn('notifications list snapshot error:', error);
      }
    );
  }

  async markAllNotificationsRead(notifications: NotificationItem[]): Promise<void> {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const n of unread) {
        batch.update(doc(db, 'notifications', n.id), { read: true });
      }
      await batch.commit();
    } catch (error) {
      console.warn('markAllNotificationsRead warning:', error);
    }
  }

  async seedStarterContent(author: UserProfile): Promise<void> {
    try {
      // Check if posts already exist so we never duplicate starter posts
      const existingPosts = await getDocs(query(collection(db, 'posts'), limit(1)));
      if (!existingPosts.empty) return;

      const batch = writeBatch(db);

      const samplePosts: Array<{
        mediaUrl?: string;
        visualVariant?: EditorialVisualVariant;
        aspectRatio: 'square' | 'landscape';
        caption: string;
        location: string;
      }> = [
        {
          mediaUrl: '/src/assets/images/post_tokyo_rain_1796567386099.jpg',
          aspectRatio: 'landscape',
          caption:
            'Rain turns every intersection into a darkroom mirror. Shot handheld at blue hour as crimson signals bled across the crosswalk.',
          location: 'Shinjuku, Tokyo',
        },
        {
          mediaUrl: '/src/assets/images/post_alpine_ridge_1796567387408.jpg',
          aspectRatio: 'landscape',
          caption:
            'Started the ridge ascent at 3:30 AM. Worth every step when the first crimson sunray broke above the cloud deck.',
          location: 'Dolomites, Italy',
        },
        {
          mediaUrl: '/src/assets/images/post_design_studio_1796567386821.jpg',
          aspectRatio: 'square',
          caption:
            'Clean geometry, raw concrete, and warm morning light across the studio desk.',
          location: 'Rise Studio',
        },
      ];

      const isAuthorOwner = checkIsOwnerAccount(author.email, author.id);

      for (const p of samplePosts) {
        const ref = doc(collection(db, 'posts'));
        batch.set(
          ref,
          omitUndefined({
            id: ref.id,
            authorId: author.id,
            authorUsername: author.username,
            authorDisplayName: author.displayName,
            authorAvatarUrl: author.avatarUrl,
            authorAvatarColor: author.avatarColor || '#DC2626',
            authorBadge: isAuthorOwner ? 'Admin' : undefined,
            authorVerified: Boolean(author.isVerified),
            authorIsOwner: isAuthorOwner,
            mediaUrl: p.mediaUrl,
            mediaType: 'image',
            visualVariant: p.visualVariant,
            aspectRatio: p.aspectRatio,
            caption: p.caption,
            location: p.location,
            likesCount: 0,
            commentsCount: 0,
            createdAt: serverTimestamp(),
          })
        );
      }

      const sampleReels: Array<{
        mediaUrl?: string;
        visualVariant?: EditorialVisualVariant;
        caption: string;
        audioLabel: string;
      }> = [
        {
          mediaUrl: '/src/assets/images/reel_crimson_coupe_1796567386488.jpg',
          caption: 'Midnight tunnel session — matte black chassis under crimson architectural strips.',
          audioLabel: 'Rise Originals · Nocturne Bassline',
        },
        {
          mediaUrl: '/src/assets/images/reel_specialty_coffee_1796567386336.jpg',
          caption: 'Slow-motion rosetta pour into matte stoneware.',
          audioLabel: 'Morning Vinyl Loops',
        },
      ];

      for (const r of sampleReels) {
        const ref = doc(collection(db, 'reels'));
        batch.set(
          ref,
          omitUndefined({
            id: ref.id,
            authorId: author.id,
            authorUsername: author.username,
            authorDisplayName: author.displayName,
            authorAvatarUrl: author.avatarUrl,
            authorAvatarColor: author.avatarColor || '#DC2626',
            authorVerified: Boolean(author.isVerified),
            authorIsOwner: isAuthorOwner,
            mediaUrl: r.mediaUrl,
            mediaType: 'image',
            visualVariant: r.visualVariant,
            caption: r.caption,
            audioLabel: r.audioLabel,
            durationSec: 18,
            likesCount: 0,
            commentsCount: 0,
            createdAt: serverTimestamp(),
          })
        );
      }

      const storyRef = doc(collection(db, 'stories'));
      batch.set(
        storyRef,
        omitUndefined({
          id: storyRef.id,
          userId: author.id,
          username: author.username,
          displayName: author.displayName,
          avatarUrl: author.avatarUrl,
          avatarColor: author.avatarColor || '#DC2626',
          badge: isAuthorOwner ? 'Admin' : undefined,
          mediaUrl: '/src/assets/images/reel_crimson_coupe_1796567386488.jpg',
          caption: 'Live from Rise Studio.',
          createdAt: serverTimestamp(),
        })
      );

      await batch.commit();
    } catch (error) {
      console.warn('seedStarterContent warning:', error);
    }
  }
}

export const dbService = new DbService();
