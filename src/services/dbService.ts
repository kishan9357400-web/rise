import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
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
  FollowRequestItem,
  MediaType,
  MessageItem,
  NotificationItem,
  PostItem,
  PrivacyAudience,
  ReelItem,
  StoryItem,
  UserProfile,
  VerificationTick,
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

export const ADMIN_EMAIL = 'kishan9357400@gmail.com';
export const OWNER_EMAIL = ADMIN_EMAIL;
export const ADMIN_UID = '1JwtT5PuQzcKnnK6sW23LrAUSoH3';
export const KNOWN_OWNER_UIDS = new Set([ADMIN_UID]);

export function isMainAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.toLowerCase().trim() === ADMIN_EMAIL;
}

export function checkIsOwnerAccount(email?: string | null, uid?: string | null): boolean {
  const isMainAdmin = isMainAdminEmail(email);
  if (isMainAdmin) return true;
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

  /**
   * Live availability check for usernames during registration and profile setup
   */
  async checkUsernameAvailability(
    rawUsername: string,
    currentUserId?: string
  ): Promise<{ available: boolean; error?: string; normalized?: string }> {
    const trimmed = rawUsername.trim().replace(/^@+/, '');
    if (!trimmed) {
      return { available: false, error: 'Username cannot be empty.' };
    }
    if (trimmed.length < 3) {
      return { available: false, error: 'Username must be at least 3 characters long.' };
    }
    if (trimmed.length > 30) {
      return { available: false, error: 'Username cannot exceed 30 characters.' };
    }
    if (!/^[a-z0-9._]+$/.test(trimmed.toLowerCase())) {
      return {
        available: false,
        error: 'Only lowercase letters, numbers, underscores (_), and dots (.) are allowed.',
      };
    }
    if (trimmed.includes('..')) {
      return { available: false, error: 'Consecutive dots (..) are not allowed.' };
    }

    try {
      const normalized = normalizeAndValidateUsername(trimmed);
      const snap = await getDoc(doc(db, 'usernames', normalized));
      if (!snap.exists()) {
        return { available: true, normalized };
      }
      const data = snap.data();
      if (currentUserId && data?.uid === currentUserId) {
        return { available: true, normalized };
      }
      return { available: false, error: `@${normalized} is already taken. Try another username.` };
    } catch (err) {
      return {
        available: false,
        error: err instanceof Error ? err.message : 'Invalid username format.',
      };
    }
  }

  /**
   * Atomically completes a new or incomplete creator profile with chosen username and details
   */
  async completeUserProfile(
    userId: string,
    payload: {
      username: string;
      displayName: string;
      bio?: string;
      dateOfBirth?: string;
      isAgeVerified?: boolean;
    }
  ): Promise<UserProfile> {
    const cleanUsername = normalizeAndValidateUsername(payload.username);
    const displayName = (payload.displayName || cleanUsername).trim().slice(0, 60);
    const bio = (payload.bio || 'Visual storyteller on Rise.').trim().slice(0, 300);

    // 1. Verify username availability in Firestore
    const unameRef = doc(db, 'usernames', cleanUsername);
    const unameSnap = await getDoc(unameRef);
    if (unameSnap.exists() && unameSnap.data()?.uid !== userId) {
      throw new Error(`Username @${cleanUsername} is already taken. Please choose another.`);
    }

    // 2. Fetch existing user document
    const userRef = doc(db, 'users', userId);
    const existingSnap = await getDoc(userRef);
    const existingData = existingSnap.data() || {};
    const oldUsername = existingData.username;
    const email = existingData.email || auth.currentUser?.email || `${userId}@rise.social`;

    const updatePayload: Record<string, unknown> = {
      username: cleanUsername,
      displayName,
      bio,
      isProfileComplete: true,
      updatedAt: serverTimestamp(),
    };

    if (payload.dateOfBirth) {
      updatePayload.dateOfBirth = payload.dateOfBirth;
    }
    if (payload.isAgeVerified !== undefined) {
      updatePayload.isAgeVerified = Boolean(payload.isAgeVerified);
      if (payload.isAgeVerified) {
        updatePayload.ageVerifiedAt = serverTimestamp();
      }
    }

    // 3. Write profile updates to Firestore
    await setDoc(userRef, updatePayload, { merge: true });

    // 4. Reserve unique username mapping
    await setDoc(
      unameRef,
      {
        username: cleanUsername,
        uid: userId,
        email,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    // 5. Clean up previous temporary username mapping if different
    if (oldUsername && oldUsername !== cleanUsername) {
      try {
        const oldRef = doc(db, 'usernames', oldUsername);
        const oldSnap = await getDoc(oldRef);
        if (oldSnap.exists() && oldSnap.data()?.uid === userId) {
          await deleteDoc(oldRef);
        }
      } catch (cleanErr) {
        console.warn('Non-fatal old username cleanup notice:', cleanErr);
      }
    }

    // 6. Ensure private info doc exists
    try {
      const privateRef = doc(db, 'users', userId, 'private', 'info');
      await setDoc(
        privateRef,
        {
          uid: userId,
          email,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch {
      // non-fatal
    }

    // 7. Refresh and return updated UserProfile
    return this.ensureUserProfile(auth.currentUser || ({ uid: userId, email } as User));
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
    overrides?: {
      username?: string;
      displayName?: string;
      dateOfBirth?: string;
      isAgeVerified?: boolean;
    }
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
    overrides?: {
      username?: string;
      displayName?: string;
      dateOfBirth?: string;
      isAgeVerified?: boolean;
    }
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
      throw err;
    }

    const isOwnerAccount = checkIsOwnerAccount(email, firebaseUser.uid);

    // Step (a) & (b): Check if account exists by uid or email in Firestore
    let existingDocSnap: any = snap && snap.exists() ? snap : null;
    let existingData = existingDocSnap ? existingDocSnap.data() : null;

    if (!existingDocSnap && firebaseUser.email) {
      const rawEmail = firebaseUser.email.trim();
      try {
        const q1 = query(collection(db, 'users'), where('email', '==', rawEmail), limit(1));
        const res1 = await getDocs(q1);
        if (!res1.empty) {
          existingDocSnap = res1.docs[0];
          existingData = existingDocSnap.data();
          console.info(`[Rise Auth] Found existing account for ${rawEmail} with document ID ${existingDocSnap.id}`);
        } else {
          const lower = rawEmail.toLowerCase();
          if (lower !== rawEmail) {
            const q2 = query(collection(db, 'users'), where('email', '==', lower), limit(1));
            const res2 = await getDocs(q2);
            if (!res2.empty) {
              existingDocSnap = res2.docs[0];
              existingData = existingDocSnap.data();
              console.info(`[Rise Auth] Found existing account for ${lower} with document ID ${existingDocSnap.id}`);
            }
          }
        }
      } catch (emailQueryErr) {
        console.warn(`[Rise Auth] Query users by email (${rawEmail}) error:`, emailQueryErr);
      }
    }

    if (!existingDocSnap) {
      const isManualSignup = Boolean(overrides?.username);
      const isProfileComplete = isOwnerAccount || isManualSignup;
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
        silverTick: false,
        accountType: 'personal',
        isPrivate: false,
        allowMessagesFrom: 'everyone',
        allowCommentsFrom: 'everyone',
        requireFollowApproval: true,
        notificationsEnabled: true,
        followersCount: initialFollowersCount,
        followingCount: 0,
        postsCount: 0,
        profileVisitsCount: 0,
        isOnline: true,
        isProfileComplete,
        dateOfBirth: (overrides as any)?.dateOfBirth,
        isAgeVerified: Boolean((overrides as any)?.isAgeVerified || isOwnerAccount),
        ageVerifiedAt: (overrides as any)?.isAgeVerified || isOwnerAccount ? serverTimestamp() : undefined,
        lastSeen: serverTimestamp(),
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

      if (isProfileComplete && username) {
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
        silverTick: false,
        verificationTick: 'none',
        accountType: 'personal',
        isPrivate: false,
        allowMessagesFrom: 'everyone',
        allowCommentsFrom: 'everyone',
        requireFollowApproval: true,
        notificationsEnabled: true,
        followersCount: initialFollowersCount,
        followingCount: initialFollowingCount,
        postsCount: 0,
        profileVisitsCount: 0,
        isOnline: true,
        isProfileComplete,
        dateOfBirth: (overrides as any)?.dateOfBirth,
        isAgeVerified: Boolean((overrides as any)?.isAgeVerified || isOwnerAccount),
        ageVerifiedAt: (overrides as any)?.isAgeVerified || isOwnerAccount ? new Date().toISOString() : undefined,
      };
    }

    const targetUserRef = existingDocSnap.ref;
    const resolvedUserId = existingDocSnap.id;
    const data = existingDocSnap.data() || {};
    const rawExistingUsername = String(data.username || '').trim();
    const existingUsername = sanitizeUsername(
      rawExistingUsername && rawExistingUsername !== 'creator'
        ? rawExistingUsername
        : (firebaseUser.email?.split('@')[0] || 'creator')
    );

    const hasValidUsername = Boolean(
      data.username &&
      !String(data.username).startsWith('user_') &&
      data.username !== 'creator' &&
      String(data.username).trim().length >= 2
    );
    const hasValidDob = Boolean(
      (data.dateOfBirth && String(data.dateOfBirth).trim().length >= 4) ||
      ((data as any).dob && String((data as any).dob).trim().length >= 4)
    );

    if (resolvedUserId === firebaseUser.uid) {
      try {
        const privSnap = await getDoc(privateRef);
        if (!privSnap.exists()) {
          await setDoc(
            privateRef,
            {
              uid: firebaseUser.uid,
              email,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      } catch {
        // ignore
      }

      if (hasValidUsername) {
        try {
          const unameRef = doc(db, 'usernames', existingUsername);
          const unameSnap = await getDoc(unameRef);
          if (!unameSnap.exists()) {
            await setDoc(
              unameRef,
              {
                username: existingUsername,
                uid: firebaseUser.uid,
                email,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
        } catch {
          // ignore
        }
      }
    }

    if (isOwnerAccount) {
      if (!data.isAdmin || !data.isVerified || data.badge !== 'Admin' || !data.isOwner) {
        try {
          await updateDoc(targetUserRef, {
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
    } else if (resolvedUserId === firebaseUser.uid) {
      // Normal user: explicitly ensure they do NOT have admin or creator badge in Firestore
      if (data.isAdmin || data.isOwner || data.badge === 'Admin' || data.badge === 'Creator') {
        try {
          await updateDoc(targetUserRef, {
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
    const resolvedSilverTick = !isOwnerAccount && Boolean(data.silverTick);
    const resolvedBlueTick = !isOwnerAccount && !resolvedSilverTick && Boolean(data.blueTick);
    const resolvedVerificationTick: VerificationTick = resolvedSilverTick
      ? 'silver'
      : resolvedBlueTick
        ? 'blue'
        : 'none';
    const resolvedBadge = isOwnerAccount
      ? 'Admin'
      : (typeof data.badge === 'string' && data.badge !== 'Admin' && data.badge !== 'Creator')
        ? data.badge
        : undefined;

    const resolvedIsProfileComplete = isOwnerAccount || (
      data.isProfileComplete === true || (hasValidUsername && hasValidDob)
    );

    // If username and dob exist (or owner) but isProfileComplete was missing, merge { isProfileComplete: true } without overwriting any existing fields
    if (resolvedIsProfileComplete && data.isProfileComplete !== true) {
      try {
        await setDoc(
          targetUserRef,
          {
            isProfileComplete: true,
            isAgeVerified: true,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (mergeErr) {
        console.warn('[Rise Auth] Error merging isProfileComplete: true:', mergeErr);
      }
    }

    const resolvedDob =
      typeof data.dateOfBirth === 'string'
        ? data.dateOfBirth
        : typeof (data as any).dob === 'string'
          ? (data as any).dob
          : undefined;

    const resolvedIsAgeVerified = Boolean(
      data.isAgeVerified ||
      isOwnerAccount ||
      hasValidDob
    );

    return {
      id: resolvedUserId,
      username: existingUsername,
      displayName: String(data.displayName || firebaseUser.displayName || 'Rise Creator'),
      email: typeof data.email === 'string' && data.email ? data.email : email,
      avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : firebaseUser.photoURL || undefined,
      avatarColor: typeof data.avatarColor === 'string' ? data.avatarColor : '#DC2626',
      bio: String(data.bio || ''),
      badge: resolvedBadge,
      isVerified: resolvedIsAdmin || resolvedSilverTick || resolvedBlueTick,
      isAdmin: resolvedIsAdmin,
      isOwner: isOwnerAccount,
      role: isOwnerAccount ? 'admin' : 'user',
      isCreatorBadge: false,
      blueTick: resolvedBlueTick,
      silverTick: resolvedSilverTick,
      verificationTick: resolvedVerificationTick,
      accountType: data.accountType === 'professional' ? 'professional' : 'personal',
      isPrivate: Boolean(data.isPrivate),
      allowMessagesFrom:
        data.allowMessagesFrom === 'followers' || data.allowMessagesFrom === 'nobody'
          ? data.allowMessagesFrom
          : 'everyone',
      allowCommentsFrom:
        data.allowCommentsFrom === 'followers' || data.allowCommentsFrom === 'nobody'
          ? data.allowCommentsFrom
          : 'everyone',
      requireFollowApproval:
        data.requireFollowApproval === undefined ? true : Boolean(data.requireFollowApproval),
      notificationsEnabled:
        data.notificationsEnabled === undefined ? true : Boolean(data.notificationsEnabled),
      followersCount: Number(data.followersCount || 0),
      followingCount: Number(data.followingCount || 0),
      postsCount: Number(data.postsCount || 0),
      profileVisitsCount: Math.max(0, Number(data.profileVisitsCount || 0)),
      isOnline: Boolean(data.isOnline),
      lastSeen: data.lastSeen,
      blockedUsers: Array.isArray(data.blockedUsers) ? (data.blockedUsers as string[]) : [],
      dateOfBirth: resolvedDob,
      isAgeVerified: resolvedIsAgeVerified,
      ageVerifiedAt: data.ageVerifiedAt,
      isProfileComplete: resolvedIsProfileComplete,
    };
  }

  subscribeUsers(
    currentUserId: string,
    callback: (users: UserProfile[]) => void
  ): () => void {
    const q = query(collection(db, 'users'), limit(500));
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
            let hasPendingFollowRequest = false;
            const targetIsPrivate = Boolean(data.isPrivate);
            if (d.id !== currentUserId && auth.currentUser) {
              try {
                const followSnap = await getDoc(
                  doc(db, 'users', d.id, 'followers', currentUserId)
                );
                isFollowing = followSnap.exists();
                if (!isFollowing && targetIsPrivate) {
                  const reqSnap = await getDoc(
                    doc(db, 'users', d.id, 'followRequests', currentUserId)
                  );
                  hasPendingFollowRequest = reqSnap.exists();
                }
              } catch {
                isFollowing = false;
                hasPendingFollowRequest = false;
              }
            }
            const isOwner =
              (typeof data.email === 'string' && checkIsOwnerAccount(data.email, d.id)) ||
              Boolean(data.isOwner) ||
              KNOWN_OWNER_UIDS.has(d.id);

            const silverTickFlag = !isOwner && Boolean(data.silverTick);
            const blueTickFlag = !isOwner && !silverTickFlag && Boolean(data.blueTick);
            const verificationTick: VerificationTick = silverTickFlag
              ? 'silver'
              : blueTickFlag
                ? 'blue'
                : 'none';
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
              isVerified: isOwner || silverTickFlag || blueTickFlag,
              isAdmin: isOwner,
              isOwner,
              role: isOwner ? 'admin' : 'user',
              isCreatorBadge: false,
              blueTick: blueTickFlag,
              silverTick: silverTickFlag,
              verificationTick,
              accountType: data.accountType === 'professional' ? 'professional' : 'personal',
              isPrivate: targetIsPrivate,
              allowMessagesFrom: (
                data.allowMessagesFrom === 'followers' || data.allowMessagesFrom === 'nobody'
                  ? data.allowMessagesFrom
                  : 'everyone'
              ) as PrivacyAudience,
              allowCommentsFrom: (
                data.allowCommentsFrom === 'followers' || data.allowCommentsFrom === 'nobody'
                  ? data.allowCommentsFrom
                  : 'everyone'
              ) as PrivacyAudience,
              requireFollowApproval:
                data.requireFollowApproval === undefined ? true : Boolean(data.requireFollowApproval),
              notificationsEnabled:
                data.notificationsEnabled === undefined ? true : Boolean(data.notificationsEnabled),
              followersCount: Math.max(0, Number(data.followersCount || 0)),
              followingCount: Math.max(0, Number(data.followingCount || 0)),
              postsCount: Math.max(0, Number(data.postsCount || 0)),
              profileVisitsCount: Math.max(0, Number(data.profileVisitsCount || 0)),
              isFollowing,
              hasPendingFollowRequest,
              isOnline: Boolean(data.isOnline),
              lastSeen: data.lastSeen,
              blockedUsers: Array.isArray(data.blockedUsers) ? (data.blockedUsers as string[]) : [],
              dateOfBirth:
                typeof data.dateOfBirth === 'string'
                  ? data.dateOfBirth
                  : typeof (data as any).dob === 'string'
                    ? (data as any).dob
                    : undefined,
              isAgeVerified: Boolean(
                data.isAgeVerified ||
                isOwner ||
                data.dateOfBirth ||
                (data as any).dob
              ),
              ageVerifiedAt: data.ageVerifiedAt,
              isProfileComplete: Boolean(
                data.isProfileComplete ||
                isOwner ||
                (data.username &&
                  !String(data.username).startsWith('user_') &&
                  data.username !== 'creator' &&
                  (data.dateOfBirth || (data as any).dob))
              ),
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

  async setUserVerificationTick(targetUserId: string, tick: VerificationTick): Promise<void> {
    const isBlue = tick === 'blue';
    const isSilver = tick === 'silver';
    try {
      await updateDoc(doc(db, 'users', targetUserId), {
        blueTick: isBlue,
        silverTick: isSilver,
        isVerified: isBlue || isSilver,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.warn('setUserVerificationTick error:', error);
      throw error;
    }
  }

  async setUserBlueTick(targetUserId: string, enabled: boolean): Promise<void> {
    return this.setUserVerificationTick(targetUserId, enabled ? 'blue' : 'none');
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
        | 'allowMessagesFrom'
        | 'allowCommentsFrom'
        | 'requireFollowApproval'
        | 'notificationsEnabled'
        | 'dateOfBirth'
        | 'isAgeVerified'
        | 'isProfileComplete'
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
      if (patch.allowMessagesFrom !== undefined) {
        updatePayload.allowMessagesFrom =
          patch.allowMessagesFrom === 'followers' || patch.allowMessagesFrom === 'nobody'
            ? patch.allowMessagesFrom
            : 'everyone';
      }
      if (patch.allowCommentsFrom !== undefined) {
        updatePayload.allowCommentsFrom =
          patch.allowCommentsFrom === 'followers' || patch.allowCommentsFrom === 'nobody'
            ? patch.allowCommentsFrom
            : 'everyone';
      }
      if (patch.requireFollowApproval !== undefined) {
        updatePayload.requireFollowApproval = Boolean(patch.requireFollowApproval);
      }
      if (patch.notificationsEnabled !== undefined) {
        updatePayload.notificationsEnabled = Boolean(patch.notificationsEnabled);
      }
      if (patch.dateOfBirth !== undefined) {
        updatePayload.dateOfBirth = patch.dateOfBirth;
      }
      if (patch.isAgeVerified !== undefined) {
        updatePayload.isAgeVerified = Boolean(patch.isAgeVerified);
        updatePayload.ageVerifiedAt = serverTimestamp();
      }
      if (patch.isProfileComplete !== undefined) {
        updatePayload.isProfileComplete = Boolean(patch.isProfileComplete);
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

  async verifyUserAge(userId: string, dateOfBirth: string): Promise<void> {
    if (!userId || !dateOfBirth) return;
    const path = `users/${userId}`;
    try {
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, {
        dateOfBirth,
        isAgeVerified: true,
        ageVerifiedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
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

      const [followerEdgeSnap, followingEdgeSnap, targetSnap, currentSnap] = await Promise.all([
        getDoc(followerEdgeRef),
        getDoc(followingEdgeRef),
        getDoc(targetRef),
        getDoc(currentRef),
      ]);

      const batch = writeBatch(db);
      if (currentlyFollowing) {
        batch.delete(followerEdgeRef);
        batch.delete(followingEdgeRef);
        if (followerEdgeSnap.exists() && targetSnap.exists()) {
          const currentTargetFollowers = Math.max(0, Number(targetSnap.data()?.followersCount || 0));
          batch.update(targetRef, {
            followersCount: Math.max(0, currentTargetFollowers - 1),
            updatedAt: serverTimestamp(),
          });
        }
        if (followingEdgeSnap.exists() && currentSnap.exists()) {
          const currentFollowing = Math.max(0, Number(currentSnap.data()?.followingCount || 0));
          batch.update(currentRef, {
            followingCount: Math.max(0, currentFollowing - 1),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        if (!followerEdgeSnap.exists()) {
          batch.set(followerEdgeRef, {
            followerId: currentUser.id,
            targetUserId,
            createdAt: serverTimestamp(),
          });
          if (targetSnap.exists()) {
            batch.update(targetRef, {
              followersCount: increment(1),
              updatedAt: serverTimestamp(),
            });
          }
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
        if (!followingEdgeSnap.exists()) {
          batch.set(followingEdgeRef, {
            followerId: currentUser.id,
            targetUserId,
            createdAt: serverTimestamp(),
          });
          if (currentSnap.exists()) {
            batch.update(currentRef, {
              followingCount: increment(1),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      await batch.commit();
    } catch (error) {
      console.warn('toggleFollow error:', error);
      throw error;
    }
  }

  async removeFollower(currentUser: UserProfile, followerUserId: string): Promise<void> {
    if (!currentUser.id || !followerUserId || currentUser.id === followerUserId) return;
    try {
      const followerEdgeRef = doc(db, 'users', currentUser.id, 'followers', followerUserId);
      const followingEdgeRef = doc(db, 'users', followerUserId, 'following', currentUser.id);
      const currentRef = doc(db, 'users', currentUser.id);
      const followerRef = doc(db, 'users', followerUserId);

      const [followerEdgeSnap, followingEdgeSnap, currentSnap, followerSnap] = await Promise.all([
        getDoc(followerEdgeRef),
        getDoc(followingEdgeRef),
        getDoc(currentRef),
        getDoc(followerRef),
      ]);

      const batch = writeBatch(db);
      batch.delete(followerEdgeRef);
      batch.delete(followingEdgeRef);

      if (followerEdgeSnap.exists() && currentSnap.exists()) {
        const currentFollowers = Math.max(0, Number(currentSnap.data()?.followersCount || 0));
        batch.update(currentRef, {
          followersCount: Math.max(0, currentFollowers - 1),
          updatedAt: serverTimestamp(),
        });
      }

      if (followerEdgeSnap.exists() && followingEdgeSnap.exists() && followerSnap.exists()) {
        const prevFollowing = Math.max(0, Number(followerSnap.data()?.followingCount || 0));
        batch.update(followerRef, {
          followingCount: Math.max(0, prevFollowing - 1),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      console.warn('removeFollower error:', error);
      throw error;
    }
  }

  async requestFollow(currentUser: UserProfile, targetUserId: string): Promise<void> {
    if (!currentUser.id || !targetUserId || currentUser.id === targetUserId) return;
    const reqRef = doc(db, 'users', targetUserId, 'followRequests', currentUser.id);
    const notifRef = doc(collection(db, 'notifications'));
    try {
      const batch = writeBatch(db);
      batch.set(
        reqRef,
        omitUndefined({
          requesterId: currentUser.id,
          targetUserId,
          requesterUsername: currentUser.username.slice(0, 40),
          requesterDisplayName: currentUser.displayName.slice(0, 60),
          requesterAvatarUrl:
            currentUser.avatarUrl && currentUser.avatarUrl.length <= 2048
              ? currentUser.avatarUrl
              : undefined,
          requesterAvatarColor: currentUser.avatarColor || '#DC2626',
          status: 'pending',
          createdAt: serverTimestamp(),
        })
      );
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
          type: 'follow_request',
          targetText: 'requested to follow your private account',
          read: false,
          createdAt: serverTimestamp(),
        })
      );
      await batch.commit();
    } catch (error) {
      console.warn('requestFollow error:', error);
      throw error;
    }
  }

  async cancelFollowRequest(currentUserId: string, targetUserId: string): Promise<void> {
    if (!currentUserId || !targetUserId) return;
    try {
      await deleteDoc(doc(db, 'users', targetUserId, 'followRequests', currentUserId));
    } catch (error) {
      console.warn('cancelFollowRequest error:', error);
      throw error;
    }
  }

  subscribeFollowRequests(
    userId: string,
    callback: (requests: FollowRequestItem[]) => void
  ): () => void {
    const q = query(
      collection(db, 'users', userId, 'followRequests'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const items: FollowRequestItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            requesterId: String(data.requesterId || d.id),
            targetUserId: String(data.targetUserId || userId),
            requesterUsername: String(data.requesterUsername || 'creator'),
            requesterDisplayName: String(data.requesterDisplayName || 'Rise Creator'),
            requesterAvatarUrl:
              typeof data.requesterAvatarUrl === 'string' ? data.requesterAvatarUrl : undefined,
            requesterAvatarColor:
              typeof data.requesterAvatarColor === 'string'
                ? data.requesterAvatarColor
                : '#DC2626',
            status: 'pending',
            createdAt: formatTimestamp(data.createdAt),
            createdAtMs: timestampToMs(data.createdAt),
          };
        });
        callback(items);
      },
      (error) => {
        if (auth.currentUser) console.warn('followRequests snapshot error:', error);
      }
    );
  }

  async acceptFollowRequest(currentUser: UserProfile, requesterId: string): Promise<void> {
    if (!currentUser.id || !requesterId || currentUser.id === requesterId) return;
    const reqRef = doc(db, 'users', currentUser.id, 'followRequests', requesterId);
    const followerEdgeRef = doc(db, 'users', currentUser.id, 'followers', requesterId);
    const followingEdgeRef = doc(db, 'users', requesterId, 'following', currentUser.id);
    const currentRef = doc(db, 'users', currentUser.id);
    const requesterRef = doc(db, 'users', requesterId);
    const notifRef = doc(collection(db, 'notifications'));

    try {
      const [followerSnap, followingSnap, requesterSnap] = await Promise.all([
        getDoc(followerEdgeRef),
        getDoc(followingEdgeRef),
        getDoc(requesterRef),
      ]);

      const batch = writeBatch(db);
      if (!followerSnap.exists()) {
        batch.set(followerEdgeRef, {
          followerId: requesterId,
          targetUserId: currentUser.id,
          createdAt: serverTimestamp(),
        });
        batch.update(currentRef, {
          followersCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      if (!followingSnap.exists()) {
        batch.set(followingEdgeRef, {
          followerId: requesterId,
          targetUserId: currentUser.id,
          createdAt: serverTimestamp(),
        });
        if (requesterSnap.exists()) {
          batch.update(requesterRef, {
            followingCount: increment(1),
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.delete(reqRef);
      batch.set(
        notifRef,
        omitUndefined({
          id: notifRef.id,
          recipientId: requesterId,
          actorId: currentUser.id,
          actorUsername: currentUser.username,
          actorDisplayName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          actorAvatarColor: currentUser.avatarColor,
          type: 'follow',
          targetText: 'accepted your follow request',
          read: false,
          createdAt: serverTimestamp(),
        })
      );
      await batch.commit();
    } catch (error) {
      console.warn('acceptFollowRequest error:', error);
      throw error;
    }
  }

  async declineFollowRequest(currentUserId: string, requesterId: string): Promise<void> {
    if (!currentUserId || !requesterId) return;
    try {
      await deleteDoc(doc(db, 'users', currentUserId, 'followRequests', requesterId));
    } catch (error) {
      console.warn('declineFollowRequest error:', error);
      throw error;
    }
  }

  subscribeFollowList(
    userId: string,
    listType: 'followers' | 'following',
    callback: (ids: string[]) => void,
    onError?: (err: unknown) => void
  ): () => void {
    if (!userId) {
      callback([]);
      return () => {};
    }
    const q = query(collection(db, 'users', userId, listType), limit(1000));
    return onSnapshot(
      q,
      (snapshot) => {
        const ids = new Set<string>();
        for (const d of snapshot.docs) {
          const data = d.data();
          const resolvedId =
            listType === 'followers'
              ? String(data.followerId || d.id)
              : String(data.targetUserId || d.id);
          if (resolvedId) ids.add(resolvedId);
        }
        callback(Array.from(ids));
      },
      (err) => {
        if (auth.currentUser) {
          console.warn(`subscribeFollowList (${listType}) error:`, err);
        }
        onError?.(err);
      }
    );
  }

  async reconcileFollowCounts(
    userId: string,
    counts: { followersCount?: number; followingCount?: number }
  ): Promise<void> {
    if (!userId || !auth.currentUser) return;
    const tasks: Promise<void>[] = [];
    const userRef = doc(db, 'users', userId);
    if (typeof counts.followersCount === 'number' && Number.isFinite(counts.followersCount)) {
      tasks.push(
        updateDoc(userRef, {
          followersCount: Math.max(0, Math.round(counts.followersCount)),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined)
      );
    }
    if (typeof counts.followingCount === 'number' && Number.isFinite(counts.followingCount)) {
      tasks.push(
        updateDoc(userRef, {
          followingCount: Math.max(0, Math.round(counts.followingCount)),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined)
      );
    }
    await Promise.all(tasks);
  }

  async fetchExactFollowCountsForUsers(
    userIds: string[]
  ): Promise<Record<string, { followersCount: number; followingCount: number }>> {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    const result: Record<string, { followersCount: number; followingCount: number }> = {};
    if (uniqueIds.length === 0 || !auth.currentUser) return result;

    const chunkSize = 15;
    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      const chunk = uniqueIds.slice(i, i + chunkSize);
      await Promise.all(
        chunk.map(async (uid) => {
          try {
            const [followersCountSnap, followingCountSnap] = await Promise.all([
              getCountFromServer(collection(db, 'users', uid, 'followers')),
              getCountFromServer(collection(db, 'users', uid, 'following')),
            ]);
            result[uid] = {
              followersCount: followersCountSnap.data().count,
              followingCount: followingCountSnap.data().count,
            };
          } catch {
            // Skip failed individual count without blocking others
          }
        })
      );
    }
    return result;
  }

  async fetchFollowList(
    userId: string,
    listType: 'followers' | 'following'
  ): Promise<string[]> {
    if (!userId) return [];
    const ids = new Set<string>();
    try {
      const snap = await getDocs(query(collection(db, 'users', userId, listType), limit(1000)));
      for (const d of snap.docs) {
        const data = d.data();
        const resolvedId =
          listType === 'followers'
            ? String(data.followerId || d.id)
            : String(data.targetUserId || d.id);
        if (resolvedId) ids.add(resolvedId);
      }
    } catch (err) {
      console.warn(`fetchFollowList (${listType}) subcollection warning:`, err);
    }

    // Fallback: also support optional `followers` / `following` array fields if stored on user doc
    try {
      const userSnap = await getDoc(doc(db, 'users', userId));
      if (userSnap.exists()) {
        const arr = userSnap.data()?.[listType];
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (typeof item === 'string' && item.trim()) {
              ids.add(item.trim());
            }
          }
        }
      }
    } catch {
      // Ignore fallback read warning
    }

    return Array.from(ids);
  }

  async fetchUsersByIds(userIds: string[], currentUserId?: string): Promise<UserProfile[]> {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueIds.length === 0) return [];
    const collected: Array<UserProfile | null> = [];
    const chunkSize = 50;
    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      const chunk = uniqueIds.slice(i, i + chunkSize);
      const chunkResults = await Promise.all(
        chunk.map(async (uid) => {
          try {
            const snap = await getDoc(doc(db, 'users', uid));
            if (!snap.exists()) return null;
          const data = snap.data();
          let isFollowing = false;
          let hasPendingFollowRequest = false;
          const targetIsPrivate = Boolean(data.isPrivate);
          if (currentUserId && uid !== currentUserId) {
            try {
              const followSnap = await getDoc(doc(db, 'users', uid, 'followers', currentUserId));
              isFollowing = followSnap.exists();
              if (!isFollowing && targetIsPrivate) {
                const reqSnap = await getDoc(doc(db, 'users', uid, 'followRequests', currentUserId));
                hasPendingFollowRequest = reqSnap.exists();
              }
            } catch {
              isFollowing = false;
            }
          }
          const isOwner =
            (typeof data.email === 'string' && checkIsOwnerAccount(data.email, snap.id)) ||
            Boolean(data.isOwner) ||
            KNOWN_OWNER_UIDS.has(snap.id);
          const silverTickFlag = !isOwner && Boolean(data.silverTick);
          const blueTickFlag = !isOwner && !silverTickFlag && Boolean(data.blueTick);
          const verificationTick: VerificationTick = silverTickFlag
            ? 'silver'
            : blueTickFlag
              ? 'blue'
              : 'none';
          const userBadge = isOwner
            ? 'Admin'
            : (typeof data.badge === 'string' && data.badge !== 'Admin' && data.badge !== 'Creator')
              ? data.badge
              : undefined;

          return {
            id: snap.id,
            username: String(data.username || 'creator'),
            displayName: String(data.displayName || 'Rise Creator'),
            email: typeof data.email === 'string' ? data.email : '',
            avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
            avatarColor: typeof data.avatarColor === 'string' ? data.avatarColor : '#DC2626',
            bio: String(data.bio || ''),
            badge: userBadge,
            isVerified: isOwner || silverTickFlag || blueTickFlag,
            isAdmin: isOwner,
            isOwner,
            role: isOwner ? 'admin' : 'user',
            isCreatorBadge: false,
            blueTick: blueTickFlag,
            silverTick: silverTickFlag,
            verificationTick,
            accountType: data.accountType === 'professional' ? 'professional' : 'personal',
            isPrivate: targetIsPrivate,
            allowMessagesFrom: (
              data.allowMessagesFrom === 'followers' || data.allowMessagesFrom === 'nobody'
                ? data.allowMessagesFrom
                : 'everyone'
            ) as PrivacyAudience,
            allowCommentsFrom: (
              data.allowCommentsFrom === 'followers' || data.allowCommentsFrom === 'nobody'
                ? data.allowCommentsFrom
                : 'everyone'
            ) as PrivacyAudience,
            requireFollowApproval:
              data.requireFollowApproval === undefined ? true : Boolean(data.requireFollowApproval),
            notificationsEnabled:
              data.notificationsEnabled === undefined ? true : Boolean(data.notificationsEnabled),
            followersCount: Math.max(0, Number(data.followersCount || 0)),
            followingCount: Math.max(0, Number(data.followingCount || 0)),
            postsCount: Math.max(0, Number(data.postsCount || 0)),
            profileVisitsCount: Math.max(0, Number(data.profileVisitsCount || 0)),
            isFollowing,
            hasPendingFollowRequest,
            isOnline: Boolean(data.isOnline),
            lastSeen: data.lastSeen,
            blockedUsers: Array.isArray(data.blockedUsers) ? (data.blockedUsers as string[]) : [],
            dateOfBirth: typeof data.dateOfBirth === 'string' ? data.dateOfBirth : undefined,
            isAgeVerified: Boolean(data.isAgeVerified || isOwner),
            ageVerifiedAt: data.ageVerifiedAt,
          } as UserProfile;
        } catch {
            return null;
          }
        })
      );
      collected.push(...chunkResults);
    }
    return collected.filter((u): u is UserProfile => Boolean(u));
  }

  async recordProfileVisit(visitorId: string, targetUserId: string): Promise<void> {
    if (!visitorId || !targetUserId || visitorId === targetUserId || !auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'users', targetUserId), {
        profileVisitsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Passive visit tracking should not block opening profiles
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
              cssFilter: typeof data.cssFilter === 'string' ? data.cssFilter : undefined,
              audioLabel: typeof data.audioLabel === 'string' ? data.audioLabel : undefined,
              musicUrl: typeof data.musicUrl === 'string' ? data.musicUrl : undefined,
              musicStartSec:
                typeof data.musicStartSec === 'number' ? data.musicStartSec : undefined,
              createdAt: formatTimestamp(data.createdAt),
              createdAtMs: timestampToMs(data.createdAt),
              likesCount: Math.max(0, Number(data.likesCount || 0)),
              commentsCount: Math.max(0, Number(data.commentsCount || 0)),
              viewsCount: Math.max(0, Number(data.viewsCount || 0)),
              sharesCount: Math.max(0, Number(data.sharesCount || 0)),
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
      const historyRef = doc(db, 'users', userId, 'viewedPosts', postId);
      const uniqueViewRef = doc(db, 'posts', postId, 'views', userId);
      const viewSnap = await getDoc(uniqueViewRef);

      const batch = writeBatch(db);
      batch.set(historyRef, {
        userId,
        targetId: postId,
        createdAt: serverTimestamp(),
      });
      if (!viewSnap.exists()) {
        batch.set(uniqueViewRef, {
          userId,
          targetId: postId,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'posts', postId), {
          viewsCount: increment(1),
        });
      }
      await batch.commit();
    } catch {
      // Passive view tracking should never interrupt browsing
    }
  }

  async recordPostShare(postId: string): Promise<void> {
    if (!postId || !auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'posts', postId), {
        sharesCount: increment(1),
      });
    } catch {
      // Passive share analytics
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
      cssFilter?: string;
      audioLabel?: string;
      musicUrl?: string;
      musicStartSec?: number;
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
          authorVerified: isAuthorOwner || Boolean(author.blueTick) || Boolean(author.silverTick),
          authorIsOwner: isAuthorOwner,
          mediaUrl:
            input.mediaUrl && input.mediaUrl.length <= 2048 ? input.mediaUrl : undefined,
          mediaType: input.mediaType,
          visualVariant: input.visualVariant,
          aspectRatio: 'square',
          caption: input.caption.trim().slice(0, 2200),
          location: input.location?.trim().slice(0, 120) || undefined,
          cssFilter: input.cssFilter ? input.cssFilter.slice(0, 240) : undefined,
          audioLabel: input.audioLabel?.trim().slice(0, 150) || undefined,
          musicUrl: input.musicUrl && input.musicUrl.length <= 2048 ? input.musicUrl : undefined,
          musicStartSec: typeof input.musicStartSec === 'number' ? input.musicStartSec : undefined,
          likesCount: 0,
          commentsCount: 0,
          viewsCount: 0,
          sharesCount: 0,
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

  async deletePost(
    postId: string,
    authorId: string,
    currentUserId: string = authorId
  ): Promise<void> {
    const postRef = doc(db, 'posts', postId);
    const userRef = doc(db, 'users', authorId);
    const savedRef = doc(db, 'users', currentUserId, 'savedPosts', postId);
    try {
      const authorSnap = await getDoc(userRef);
      const batch = writeBatch(db);
      batch.delete(postRef);
      if (authorSnap.exists()) {
        const currentCount = Math.max(0, Math.round(Number(authorSnap.data()?.postsCount || 0)));
        batch.set(
          userRef,
          {
            postsCount: Math.max(0, currentCount - 1),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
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
        const postSnap = await getDoc(postRef);
        batch.delete(likeRef);
        if (postSnap.exists()) {
          const currentLikes = Math.max(0, Math.round(Number(postSnap.data()?.likesCount || 0)));
          batch.set(postRef, { likesCount: Math.max(0, currentLikes - 1) }, { merge: true });
        }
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
        const commentSnap = await getDoc(commentRef);
        batch.delete(likeRef);
        if (commentSnap.exists()) {
          const currentLikes = Math.max(
            0,
            Math.round(Number(commentSnap.data()?.likesCount || 0))
          );
          batch.set(commentRef, { likesCount: Math.max(0, currentLikes - 1) }, { merge: true });
        }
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
              musicStartSec:
                typeof data.musicStartSec === 'number' ? data.musicStartSec : undefined,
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
              createdAtMs: timestampToMs(data.createdAt),
              likesCount: Math.max(0, Number(data.likesCount || 0)),
              commentsCount: Math.max(0, Number(data.commentsCount || 0)),
              viewsCount: Math.max(0, Number(data.viewsCount || 0)),
              sharesCount: Math.max(0, Number(data.sharesCount || 0)),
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
      musicStartSec?: number;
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
          authorVerified: isAuthorOwner || Boolean(author.blueTick) || Boolean(author.silverTick),
          authorIsOwner: isAuthorOwner,
          mediaUrl:
            input.mediaUrl && input.mediaUrl.length <= 2048 ? input.mediaUrl : undefined,
          mediaType: input.mediaType || 'image',
          visualVariant: input.visualVariant,
          caption: input.caption.trim().slice(0, 2200),
          audioLabel: (input.audioLabel.trim() || 'Original Audio · Rise').slice(0, 120),
          musicUrl:
            input.musicUrl && input.musicUrl.length <= 2048 ? input.musicUrl : undefined,
          musicStartSec:
            typeof input.musicStartSec === 'number' ? input.musicStartSec : undefined,
          musicVolume: safeMusicVol,
          filterName: input.filterName ? input.filterName.slice(0, 40) : undefined,
          cssFilter: input.cssFilter ? input.cssFilter.slice(0, 240) : undefined,
          aspectMode: input.aspectMode,
          playbackSpeed: safeSpeed,
          muteOriginalAudio: input.muteOriginalAudio,
          durationSec: safeDuration,
          likesCount: 0,
          commentsCount: 0,
          viewsCount: 0,
          sharesCount: 0,
          createdAt: serverTimestamp(),
        })
      );
    } catch (error) {
      console.warn('createReel error:', error);
      throw error;
    }
  }

  async recordReelView(userId: string, reelId: string): Promise<void> {
    if (!userId || !reelId || !auth.currentUser) return;
    try {
      const uniqueViewRef = doc(db, 'reels', reelId, 'views', userId);
      const viewSnap = await getDoc(uniqueViewRef);
      if (!viewSnap.exists()) {
        const batch = writeBatch(db);
        batch.set(uniqueViewRef, {
          userId,
          targetId: reelId,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'reels', reelId), {
          viewsCount: increment(1),
        });
        await batch.commit();
      }
    } catch {
      // Passive view tracking should never interrupt reel playback
    }
  }

  async recordReelShare(reelId: string): Promise<void> {
    if (!reelId || !auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'reels', reelId), {
        sharesCount: increment(1),
      });
    } catch {
      // Passive share analytics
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
        const reelSnap = await getDoc(reelRef);
        batch.delete(likeRef);
        if (reelSnap.exists()) {
          const currentLikes = Math.max(0, Math.round(Number(reelSnap.data()?.likesCount || 0)));
          batch.set(reelRef, { likesCount: Math.max(0, currentLikes - 1) }, { merge: true });
        }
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
        const nowMs = Date.now();
        const stories: StoryItem[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            const isStoryOwner =
              data.userId === '1JwtT5PuQzcKnnK6sW23LrAUSoH3' ||
              checkIsOwnerAccount(undefined, String(data.userId));
            const safeBadge = isStoryOwner ? 'Admin' : undefined;
            const rawExpiresAt =
              typeof data.expiresAtMs === 'number' && Number.isFinite(data.expiresAtMs)
                ? data.expiresAtMs
                : undefined;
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
              cssFilter: typeof data.cssFilter === 'string' ? data.cssFilter : undefined,
              caption: String(data.caption || ''),
              isReelStory: Boolean(data.isReelStory),
              sourceReelId: typeof data.sourceReelId === 'string' ? data.sourceReelId : undefined,
              duration: typeof data.duration === 'number' ? data.duration : undefined,
              audioLabel: typeof data.audioLabel === 'string' ? data.audioLabel : undefined,
              musicUrl: typeof data.musicUrl === 'string' ? data.musicUrl : undefined,
              musicStartSec:
                typeof data.musicStartSec === 'number' ? data.musicStartSec : undefined,
              musicVolume: typeof data.musicVolume === 'number' ? data.musicVolume : undefined,
              muteOriginalAudio:
                typeof data.muteOriginalAudio === 'boolean' ? data.muteOriginalAudio : undefined,
              createdAt: formatTimestamp(data.createdAt),
              createdAtMs:
                typeof data.createdAtMs === 'number'
                  ? data.createdAtMs
                  : timestampToMs(data.createdAt),
              expiresAtMs: rawExpiresAt,
              viewed: false,
            };
          })
          .filter((story) => !story.expiresAtMs || story.expiresAtMs > nowMs);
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
      cssFilter?: string;
      caption: string;
      isReelStory?: boolean;
      sourceReelId?: string;
      duration?: number;
      audioLabel?: string;
      musicUrl?: string;
      musicStartSec?: number;
      musicVolume?: number;
      muteOriginalAudio?: boolean;
    }
  ): Promise<void> {
    const isAuthorOwner = checkIsOwnerAccount(author.email, author.id);
    const storyRef = doc(collection(db, 'stories'));
    const nowMs = Date.now();
    const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
    const safeMusicVol =
      input.musicVolume !== undefined
        ? Math.max(0, Math.min(100, Math.round(input.musicVolume)))
        : undefined;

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
          cssFilter: input.cssFilter ? input.cssFilter.slice(0, 240) : undefined,
          caption: input.caption.trim().slice(0, 300),
          isReelStory: input.isReelStory ? true : undefined,
          sourceReelId: input.sourceReelId ? input.sourceReelId.slice(0, 128) : undefined,
          duration:
            typeof input.duration === 'number' && Number.isFinite(input.duration)
              ? Math.max(1, Math.min(600, Math.round(input.duration)))
              : undefined,
          audioLabel: input.audioLabel?.trim() ? input.audioLabel.trim().slice(0, 120) : undefined,
          musicUrl:
            input.musicUrl && input.musicUrl.length <= 2048 ? input.musicUrl : undefined,
          musicStartSec:
            typeof input.musicStartSec === 'number' ? input.musicStartSec : undefined,
          musicVolume: input.musicUrl ? safeMusicVol : undefined,
          muteOriginalAudio: input.muteOriginalAudio,
          createdAtMs: nowMs,
          expiresAtMs: nowMs + TWENTY_FOUR_HOURS_MS,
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
            const rawNicknames = data.chatNicknames;
            const chatNicknames =
              rawNicknames && typeof rawNicknames === 'object' && !Array.isArray(rawNicknames)
                ? (rawNicknames as Record<string, string>)
                : undefined;
            return {
              id: d.id,
              participantIds: participants,
              participantId: otherId,
              lastMessage: String(data.lastMessage || ''),
              lastMessageAt: formatTimestamp(data.updatedAt),
              updatedAtMs: timestampToMs(data.updatedAt),
              unreadCount: unreadBy.includes(currentUserId) ? 1 : 0,
              unreadBy,
              chatTheme: typeof data.chatTheme === 'string' ? data.chatTheme : undefined,
              chatNicknames,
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
            mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
            mediaType:
              data.mediaType === 'video'
                ? 'video'
                : data.mediaType === 'image'
                  ? 'image'
                  : undefined,
            createdAt: formatTimestamp(data.createdAt),
            read: Boolean(data.read),
            readAt: data.readAt ? formatTimestamp(data.readAt) : undefined,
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
    receiverId?: string,
    media?: { mediaUrl?: string; mediaType?: 'image' | 'video' }
  ): Promise<void> {
    const cleanText = text.trim().slice(0, 2000);
    const cleanMediaUrl = media?.mediaUrl?.trim().slice(0, 2048) || '';
    const cleanMediaType: 'image' | 'video' | undefined = cleanMediaUrl
      ? media?.mediaType === 'video'
        ? 'video'
        : 'image'
      : undefined;
    if ((!cleanText && !cleanMediaUrl) || !conversationId || !senderId) return;

    const resolvedReceiverId =
      receiverId || participantIds.find((id) => id !== senderId) || '';
    if (resolvedReceiverId === senderId) {
      throw new Error('Cannot send messages to yourself.');
    }

    // Block enforcement check before creating message
    if (resolvedReceiverId) {
      try {
        const [senderSnap, receiverSnap] = await Promise.all([
          getDoc(doc(db, 'users', senderId)),
          getDoc(doc(db, 'users', resolvedReceiverId)),
        ]);
        const senderBlocked = Array.isArray(senderSnap.data()?.blockedUsers)
          ? (senderSnap.data()?.blockedUsers as string[])
          : [];
        const receiverBlocked = Array.isArray(receiverSnap.data()?.blockedUsers)
          ? (receiverSnap.data()?.blockedUsers as string[])
          : [];
        if (senderBlocked.includes(resolvedReceiverId)) {
          throw new Error('You blocked this user. Unblock them in Chat Settings to send a message.');
        }
        if (receiverBlocked.includes(senderId)) {
          throw new Error('You cannot send messages to this user.');
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('blocked') || (err instanceof Error && err.message.includes('You cannot send'))) {
          throw err;
        }
      }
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

      const lastMessagePreview =
        cleanText || (cleanMediaType === 'video' ? 'Sent a video' : 'Sent a photo');

      const batch = writeBatch(db);
      batch.set(
        msgRef,
        omitUndefined({
          id: msgRef.id,
          conversationId,
          senderId,
          receiverId: resolvedReceiverId || undefined,
          text: cleanText,
          mediaUrl: cleanMediaUrl || undefined,
          mediaType: cleanMediaType,
          read: false,
          createdAt: serverTimestamp(),
        })
      );
      batch.set(convRef, {
        id: conversationId,
        participantIds: persistedParticipants,
        lastMessage: lastMessagePreview.slice(0, 1000),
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

  async markConversationMessagesRead(
    conversationId: string,
    currentUserId: string,
    messages: MessageItem[],
    unreadBy: string[]
  ): Promise<void> {
    const unreadIncoming = messages.filter(
      (m) => m.senderId !== currentUserId && !m.read && !m.id.startsWith('temp_msg_')
    );
    const shouldClearConvUnread = unreadBy.includes(currentUserId);
    if (unreadIncoming.length === 0 && !shouldClearConvUnread) return;
    try {
      const batch = writeBatch(db);
      for (const msg of unreadIncoming.slice(0, 50)) {
        batch.update(doc(db, 'conversations', conversationId, 'messages', msg.id), {
          read: true,
          readAt: serverTimestamp(),
        });
      }
      if (shouldClearConvUnread) {
        batch.set(
          doc(db, 'conversations', conversationId),
          {
            unreadBy: unreadBy.filter((id) => id !== currentUserId),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      await batch.commit();
    } catch (error) {
      console.warn('markConversationMessagesRead warning:', error);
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
          mediaUrl:
            'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%2309090b"/><circle cx="400" cy="400" r="280" fill="%23dc2626" opacity="0.3"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Tokyo Rain</text></svg>',
          aspectRatio: 'landscape',
          caption:
            'Rain turns every intersection into a darkroom mirror. Shot handheld at blue hour as crimson signals bled across the crosswalk.',
          location: 'Shinjuku, Tokyo',
        },
        {
          mediaUrl:
            'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%2318181b"/><polygon points="400,200 650,600 150,600" fill="%23ef4444" opacity="0.35"/><text x="400" y="450" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Alpine Ridge</text></svg>',
          aspectRatio: 'landscape',
          caption:
            'Started the ridge ascent at 3:30 AM. Worth every step when the first crimson sunray broke above the cloud deck.',
          location: 'Dolomites, Italy',
        },
        {
          mediaUrl:
            'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%2327272a"/><rect x="200" y="250" width="400" height="300" rx="20" fill="%23dc2626" opacity="0.25"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Studio Desk</text></svg>',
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
            viewsCount: 0,
            sharesCount: 0,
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
          mediaUrl:
            'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%23000000"/><ellipse cx="400" cy="400" rx="300" ry="180" fill="%23dc2626" opacity="0.4"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Crimson Coupe</text></svg>',
          caption: 'Midnight tunnel session — matte black chassis under crimson architectural strips.',
          audioLabel: 'Rise Originals · Nocturne Bassline',
        },
        {
          mediaUrl:
            'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%2318181b"/><circle cx="400" cy="400" r="220" fill="%23f59e0b" opacity="0.35"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Coffee Pour</text></svg>',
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
            viewsCount: 0,
            sharesCount: 0,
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
          mediaUrl:
            'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%23000000"/><ellipse cx="400" cy="400" rx="300" ry="180" fill="%23dc2626" opacity="0.4"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Studio Story</text></svg>',
          caption: 'Live from Rise Studio.',
          createdAt: serverTimestamp(),
        })
      );

      await batch.commit();
    } catch (error) {
      console.warn('seedStarterContent warning:', error);
    }
  }

  async updateUserPresence(userId: string, isOnline: boolean): Promise<void> {
    if (!userId || !auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'users', userId), {
        isOnline,
        lastSeen: serverTimestamp(),
      });
    } catch {
      // Passive presence update
    }
  }

  async setChatThemeAndNicknames(
    conversationId: string,
    chatTheme?: string,
    chatNicknames?: Record<string, string>
  ): Promise<void> {
    if (!conversationId || !auth.currentUser) return;
    try {
      const payload: Record<string, any> = { updatedAt: serverTimestamp() };
      if (chatTheme !== undefined) payload.chatTheme = chatTheme;
      if (chatNicknames !== undefined) payload.chatNicknames = chatNicknames;
      await setDoc(doc(db, 'conversations', conversationId), payload, { merge: true });
    } catch (err) {
      console.warn('setChatThemeAndNicknames error:', err);
      throw err;
    }
  }

  async toggleBlockUser(currentUserId: string, targetUserId: string, block: boolean): Promise<void> {
    if (!currentUserId || !targetUserId || currentUserId === targetUserId || !auth.currentUser) return;
    const userRef = doc(db, 'users', currentUserId);
    try {
      const snap = await getDoc(userRef);
      const data = snap.data() || {};
      const currentBlocked = Array.isArray(data.blockedUsers) ? (data.blockedUsers as string[]) : [];
      let nextBlocked = [...currentBlocked];
      if (block) {
        if (!nextBlocked.includes(targetUserId)) nextBlocked.push(targetUserId);
      } else {
        nextBlocked = nextBlocked.filter((id) => id !== targetUserId);
      }
      await setDoc(userRef, { blockedUsers: nextBlocked, updatedAt: serverTimestamp() }, { merge: true });
    } catch (err) {
      console.warn('toggleBlockUser error:', err);
      throw err;
    }
  }
}

export const dbService = new DbService();
