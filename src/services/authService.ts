import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { AuthSession, UserProfile } from '../types/rise';
import { dbService, normalizeAndValidateUsername } from './dbService';
import { auth } from './firebase';

export interface SignUpPayload {
  email: string;
  username: string;
  displayName: string;
  password: string;
}

export interface AuthStateSnapshot {
  authReady: boolean;
  firebaseUser: User | null;
  session: AuthSession | null;
  hydrationError?: string | null;
}

const PENDING_SIGNUP_PREFIX = 'rise_pending_signup_';
const pendingSignupByEmail = new Map<string, { username: string; displayName: string }>();

function savePendingSignup(uid: string, data: { username: string; displayName: string }) {
  try {
    localStorage.setItem(`${PENDING_SIGNUP_PREFIX}${uid}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

function consumePendingSignup(uid: string, email?: string | null): { username?: string; displayName?: string } | undefined {
  if (email) {
    const byEmail = pendingSignupByEmail.get(email.toLowerCase().trim());
    if (byEmail) {
      pendingSignupByEmail.delete(email.toLowerCase().trim());
      return byEmail;
    }
  }
  try {
    const raw = localStorage.getItem(`${PENDING_SIGNUP_PREFIX}${uid}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { username?: string; displayName?: string };
    return parsed;
  } catch {
    return undefined;
  }
}

function clearPendingSignup(uid: string) {
  try {
    localStorage.removeItem(`${PENDING_SIGNUP_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

function mapFirebaseError(error: unknown): Error {
  const code = (error as { code?: string })?.code || '';
  const message = (error as { message?: string })?.message || '';
  if (code) {
    return new Error(`[${code}] ${message || 'Authentication failed.'}`);
  }
  return error instanceof Error ? error : new Error('Authentication failed.');
}

function extractReadableError(err: unknown): string {
  if (!(err instanceof Error)) return 'Unable to connect to Firestore.';
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed?.error) return parsed.error;
  } catch {
    // not JSON
  }
  return err.message;
}

class AuthService {
  private googleProvider = new GoogleAuthProvider();
  private listeners = new Set<(snapshot: AuthStateSnapshot) => void>();

  private async buildSnapshot(firebaseUser: User | null): Promise<AuthStateSnapshot> {
    if (!firebaseUser) {
      return { authReady: true, firebaseUser: null, session: null, hydrationError: null };
    }

    try {
      const pending = consumePendingSignup(firebaseUser.uid, firebaseUser.email);
      const profile = await dbService.ensureUserProfile(firebaseUser, pending);
      clearPendingSignup(firebaseUser.uid);

      const session: AuthSession = {
        user: profile,
        token: firebaseUser.uid,
        provider: 'firebase',
        signedInAt: new Date().toISOString(),
      };

      return { authReady: true, firebaseUser, session, hydrationError: null };
    } catch (err) {
      return {
        authReady: true,
        firebaseUser,
        session: null,
        hydrationError: extractReadableError(err),
      };
    }
  }

  subscribe(callback: (snapshot: AuthStateSnapshot) => void): () => void {
    this.listeners.add(callback);
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      const snapshot = await this.buildSnapshot(firebaseUser);
      this.listeners.forEach((cb) => cb(snapshot));
    });
    return () => {
      this.listeners.delete(callback);
      unsubAuth();
    };
  }

  async retryHydration(): Promise<void> {
    const snapshot = await this.buildSnapshot(auth.currentUser);
    this.listeners.forEach((cb) => cb(snapshot));
  }

  async loginWithGoogle(): Promise<User> {
    try {
      const cred = await signInWithPopup(auth, this.googleProvider);
      if (cred.user) {
        await dbService.ensureUserProfile(cred.user);
      }
      return cred.user;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  async loginWithEmail(identifier: string, password: string): Promise<User> {
    if (!identifier.trim()) {
      throw new Error('Please enter your @username or email address.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    try {
      let resolvedEmail = identifier;
      try {
        resolvedEmail = await dbService.resolveEmailForLogin(identifier);
      } catch (err) {
        if (identifier.includes('@')) {
          resolvedEmail = identifier;
        } else {
          throw err;
        }
      }
      const cred = await signInWithEmailAndPassword(auth, resolvedEmail, password);
      if (cred.user) {
        const pending = consumePendingSignup(cred.user.uid);
        await dbService.ensureUserProfile(cred.user, pending);
        clearPendingSignup(cred.user.uid);
      }
      return cred.user;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  async signUpWithEmail(payload: SignUpPayload): Promise<User> {
    const email = payload.email.trim();
    const displayName = payload.displayName.trim();

    if (!email || !email.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    const username = normalizeAndValidateUsername(payload.username);
    if (!displayName) {
      throw new Error('Please enter your display name.');
    }
    if (payload.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    try {
      const available = await dbService.isUsernameAvailable(username);
      if (!available) {
        throw new Error(`Username @${username} is already taken. Please choose another.`);
      }
    } catch (err) {
      console.warn('Pre-login username check skipped or failed:', err);
    }

    pendingSignupByEmail.set(email.toLowerCase(), { username, displayName });
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, payload.password);
      savePendingSignup(cred.user.uid, { username, displayName });
      await updateProfile(cred.user, { displayName });
      await dbService.ensureUserProfile(cred.user, { username, displayName });
      clearPendingSignup(cred.user.uid);
      pendingSignupByEmail.delete(email.toLowerCase());
      return cred.user;
    } catch (err) {
      pendingSignupByEmail.delete(email.toLowerCase());
      throw mapFirebaseError(err);
    }
  }

  async resendVerificationEmail(): Promise<void> {
    if (!auth.currentUser) throw new Error('No signed-in user.');
    await sendEmailVerification(auth.currentUser);
  }

  async refreshVerificationState(): Promise<boolean> {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      const pending = consumePendingSignup(auth.currentUser.uid);
      await dbService.ensureUserProfile(auth.currentUser, pending);
      clearPendingSignup(auth.currentUser.uid);
    }
    return auth.currentUser.emailVerified;
  }

  async logout(): Promise<void> {
    await signOut(auth);
  }
}

export const authService = new AuthService();
