import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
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
  dateOfBirth?: string;
  isAgeVerified?: boolean;
}

export interface VerifiedOtpSignUpPayload {
  email: string;
  password: string;
  confirmPassword: string;
  dateOfBirth: string;
  isAgeConfirmed: boolean;
  verificationToken: string;
}

export interface SendOtpResponse {
  sent: boolean;
  email: string;
  deliveryMode: 'resend' | 'smtp' | 'preview';
  cooldownSeconds: number;
  previewCode?: string;
}

export interface VerifyOtpResponse {
  verified: boolean;
  email: string;
  verificationToken: string;
}

export interface AuthStateSnapshot {
  authReady: boolean;
  isCheckingProfile: boolean;
  needsSetup: boolean;
  firebaseUser: User | null;
  session: AuthSession | null;
  hydrationError?: string | null;
}

function extractErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const maybe = err as { code?: unknown };
  if (typeof maybe.code === 'string' && maybe.code.trim()) return maybe.code.trim();
  return '';
}

function mapFirebaseError(error: unknown): Error {
  const code = extractErrorCode(error);
  const rawMessage = (error as { message?: string })?.message || '';

  if (code === 'auth/email-already-in-use') {
    return new Error('An account with this email already exists. Switch to Log In or reset your password.');
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return new Error('Invalid email or password. Please check your credentials and try again.');
  }
  if (code === 'auth/invalid-email') {
    return new Error('Please enter a valid Gmail or email address.');
  }
  if (code === 'auth/weak-password') {
    return new Error('Password must be at least 6 characters.');
  }
  if (code === 'auth/too-many-requests') {
    return new Error('Too many attempts. Please wait a moment and try again.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Network error. Please check your internet connection and try again.');
  }
  if (code) {
    return new Error(`[${code}] ${rawMessage || 'Authentication failed.'}`);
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

export function isUserProfileComplete(profile: UserProfile | null | undefined): boolean {
  if (!profile) return false;
  if (profile.isOwner || profile.isAdmin) return true;
  if (profile.isProfileComplete === true) return true;
  if (profile.isProfileComplete === false) return false;
  const hasValidUsername = Boolean(
    profile.username &&
      profile.username.trim().length >= 2 &&
      !profile.username.startsWith('user_') &&
      profile.username !== 'creator'
  );
  const hasValidDob = Boolean(profile.dateOfBirth && profile.dateOfBirth.trim().length >= 4);
  return hasValidUsername && hasValidDob;
}

interface PendingSignupData {
  username?: string;
  displayName?: string;
  dateOfBirth?: string;
  isAgeVerified?: boolean;
}

const PENDING_SIGNUP_PREFIX = 'rise_pending_signup_';
const pendingSignupByEmail = new Map<string, PendingSignupData>();

function savePendingSignup(uid: string, data: PendingSignupData) {
  try {
    localStorage.setItem(`${PENDING_SIGNUP_PREFIX}${uid}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

function consumePendingSignup(uid: string, email?: string | null): PendingSignupData | undefined {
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
    const parsed = JSON.parse(raw) as PendingSignupData;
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

async function parseJsonResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data?.error || fallbackMessage);
  }
  return data;
}

class AuthService {
  private listeners = new Set<(snapshot: AuthStateSnapshot) => void>();
  private completedUids = new Set<string>();
  private lastSnapshot: AuthStateSnapshot = {
    authReady: false,
    isCheckingProfile: false,
    needsSetup: false,
    firebaseUser: null,
    session: null,
    hydrationError: null,
  };

  private emitSnapshot(snapshot: AuthStateSnapshot): void {
    this.lastSnapshot = snapshot;
    this.listeners.forEach((cb) => cb(snapshot));
  }

  private async buildSnapshot(firebaseUser: User | null): Promise<AuthStateSnapshot> {
    if (!firebaseUser) {
      return {
        authReady: true,
        isCheckingProfile: false,
        needsSetup: false,
        firebaseUser: null,
        session: null,
        hydrationError: null,
      };
    }

    try {
      const pending = consumePendingSignup(firebaseUser.uid, firebaseUser.email);
      const profile = await dbService.ensureUserProfile(firebaseUser, pending);
      clearPendingSignup(firebaseUser.uid);

      const alreadyCompletedInSession =
        this.completedUids.has(firebaseUser.uid) || this.completedUids.has(profile.id);
      const isComplete = alreadyCompletedInSession || isUserProfileComplete(profile);
      if (isComplete) {
        this.completedUids.add(firebaseUser.uid);
        this.completedUids.add(profile.id);
      }

      const finalProfile: UserProfile = isComplete
        ? { ...profile, isProfileComplete: true }
        : profile;

      const session: AuthSession = {
        user: finalProfile,
        token: firebaseUser.uid,
        provider: 'firebase',
        signedInAt: new Date().toISOString(),
      };

      return {
        authReady: true,
        isCheckingProfile: false,
        needsSetup: !isComplete,
        firebaseUser,
        session,
        hydrationError: null,
      };
    } catch (err) {
      return {
        authReady: true,
        isCheckingProfile: false,
        needsSetup: false,
        firebaseUser,
        session: null,
        hydrationError: extractReadableError(err),
      };
    }
  }

  subscribe(callback: (snapshot: AuthStateSnapshot) => void): () => void {
    this.listeners.add(callback);
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        this.completedUids.clear();
        this.emitSnapshot({
          authReady: true,
          isCheckingProfile: false,
          needsSetup: false,
          firebaseUser: null,
          session: null,
          hydrationError: null,
        });
        return;
      }

      const sameActiveUser =
        this.lastSnapshot.firebaseUser?.uid === firebaseUser.uid &&
        this.lastSnapshot.session !== null &&
        !this.lastSnapshot.needsSetup;

      if (!sameActiveUser) {
        this.emitSnapshot({
          authReady: true,
          isCheckingProfile: true,
          needsSetup: false,
          firebaseUser,
          session:
            this.lastSnapshot.firebaseUser?.uid === firebaseUser.uid
              ? this.lastSnapshot.session
              : null,
          hydrationError: null,
        });
      }

      const snapshot = await this.buildSnapshot(firebaseUser);
      this.emitSnapshot(snapshot);
    });
    return () => {
      this.listeners.delete(callback);
      unsubAuth();
    };
  }

  markProfileComplete(updatedProfile: UserProfile): void {
    const uid = auth.currentUser?.uid || updatedProfile.id;
    this.completedUids.add(uid);
    this.completedUids.add(updatedProfile.id);

    const lockedProfile: UserProfile = {
      ...updatedProfile,
      isProfileComplete: true,
      isAgeVerified: true,
    };

    this.emitSnapshot({
      authReady: true,
      isCheckingProfile: false,
      needsSetup: false,
      firebaseUser: auth.currentUser || this.lastSnapshot.firebaseUser,
      session: {
        user: lockedProfile,
        token: uid,
        provider: 'firebase',
        signedInAt: this.lastSnapshot.session?.signedInAt || new Date().toISOString(),
      },
      hydrationError: null,
    });
  }

  async retryHydration(): Promise<void> {
    if (auth.currentUser) {
      this.emitSnapshot({
        ...this.lastSnapshot,
        authReady: true,
        isCheckingProfile: true,
        hydrationError: null,
      });
    }
    const snapshot = await this.buildSnapshot(auth.currentUser);
    this.emitSnapshot(snapshot);
  }

  async sendEmailOtp(email: string): Promise<SendOtpResponse> {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
      throw new Error('Please enter a valid Gmail or email address.');
    }

    const res = await fetch('/api/auth/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalized }),
    });
    return parseJsonResponse<SendOtpResponse>(
      res,
      'Unable to send verification code. Please try again.'
    );
  }

  async verifyEmailOtp(email: string, otp: string): Promise<VerifyOtpResponse> {
    const normalized = email.trim().toLowerCase();
    const cleanedOtp = otp.trim();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
      throw new Error('Please enter a valid Gmail or email address.');
    }
    if (!/^\d{6}$/.test(cleanedOtp)) {
      throw new Error('Please enter the 6-digit verification code sent to your email.');
    }

    const res = await fetch('/api/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalized, otp: cleanedOtp }),
    });
    return parseJsonResponse<VerifyOtpResponse>(
      res,
      'Invalid or expired verification code. Please try again.'
    );
  }

  async createAccountAfterOtp(payload: VerifiedOtpSignUpPayload): Promise<User> {
    const normalizedEmail = payload.email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
      throw new Error('Please enter a valid Gmail or email address.');
    }
    if (!payload.verificationToken.trim()) {
      throw new Error('Please verify your email OTP before creating your account.');
    }
    if (payload.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    if (payload.password !== payload.confirmPassword) {
      throw new Error('Passwords do not match. Please enter the same password twice.');
    }

    const dobIso = payload.dateOfBirth.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dobIso)) {
      throw new Error('Please enter a valid Date of Birth (DD/MM/YYYY).');
    }
    const [yStr, mStr, dStr] = dobIso.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    const day = parseInt(dStr, 10);
    const parsedDate = new Date(year, month - 1, day);
    const today = new Date();
    if (
      parsedDate.getFullYear() !== year ||
      parsedDate.getMonth() !== month - 1 ||
      parsedDate.getDate() !== day ||
      parsedDate.getTime() > today.getTime()
    ) {
      throw new Error('Please enter a valid Date of Birth.');
    }
    let age = today.getFullYear() - year;
    const mDiff = today.getMonth() + 1 - month;
    if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
      age--;
    }
    if (age < 18) {
      throw new Error('18+ Only: You must be at least 18 years old to create a Rise account.');
    }

    if (!payload.isAgeConfirmed) {
      throw new Error('Please confirm that you are 18+ and agree to the Terms & Privacy Policy.');
    }

    const consumeRes = await fetch('/api/auth/consume-verification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: normalizedEmail,
        verificationToken: payload.verificationToken.trim(),
      }),
    });
    await parseJsonResponse<{ ok: boolean; email: string }>(
      consumeRes,
      'Email verification expired. Please verify your email code again.'
    );

    const pendingData: PendingSignupData = {
      dateOfBirth: dobIso,
      isAgeVerified: true,
    };
    pendingSignupByEmail.set(normalizedEmail, pendingData);

    try {
      const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, payload.password);
      savePendingSignup(cred.user.uid, pendingData);
      await dbService.ensureUserProfile(cred.user, pendingData);
      clearPendingSignup(cred.user.uid);
      pendingSignupByEmail.delete(normalizedEmail);
      return cred.user;
    } catch (err) {
      pendingSignupByEmail.delete(normalizedEmail);
      throw mapFirebaseError(err);
    }
  }

  async loginWithEmail(identifier: string, password: string): Promise<User> {
    const trimmed = identifier.trim();
    if (!trimmed) {
      throw new Error('Please enter your Gmail or email address.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    try {
      let resolvedEmail = trimmed;
      try {
        resolvedEmail = await dbService.resolveEmailForLogin(trimmed);
      } catch (err) {
        if (trimmed.includes('@')) {
          resolvedEmail = trimmed;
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

    const pendingData: PendingSignupData = {
      username,
      displayName,
      dateOfBirth: payload.dateOfBirth,
      isAgeVerified: payload.isAgeVerified,
    };
    pendingSignupByEmail.set(email.toLowerCase(), pendingData);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, payload.password);
      savePendingSignup(cred.user.uid, pendingData);
      await updateProfile(cred.user, { displayName });
      await dbService.ensureUserProfile(cred.user, pendingData);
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

  async sendPasswordReset(email: string): Promise<void> {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      throw new Error('Please enter a valid Gmail or email address.');
    }
    try {
      await sendPasswordResetEmail(auth, trimmed);
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  async changePassword(newPassword: string): Promise<void> {
    if (!auth.currentUser) throw new Error('You must be signed in to change your password.');
    if (newPassword.length < 6) throw new Error('Password must be at least 6 characters long.');
    await updatePassword(auth.currentUser, newPassword);
  }

  async logout(): Promise<void> {
    this.completedUids.clear();
    if (auth.currentUser?.uid) {
      await dbService.updateUserPresence(auth.currentUser.uid, false);
    }
    await signOut(auth);
  }
}

export const authService = new AuthService();
