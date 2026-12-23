import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import { AuthSession, UserProfile } from '../types/rise';
import { ANDROID_PACKAGE_NAME, GOOGLE_WEB_CLIENT_ID, firebaseConfig } from './config';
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

export interface AuthStateSnapshot {
  authReady: boolean;
  isCheckingProfile: boolean;
  needsSetup: boolean;
  firebaseUser: User | null;
  session: AuthSession | null;
  hydrationError?: string | null;
}

export type GoogleSignInResult =
  | { status: 'signed_in'; user: User }
  | { status: 'redirecting' }
  | { status: 'native_bridge'; user: User };

function extractErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const maybe = err as { code?: unknown; errorCode?: unknown };
  if (typeof maybe.code === 'string' && maybe.code.trim()) return maybe.code.trim();
  if (typeof maybe.errorCode === 'string' || typeof maybe.errorCode === 'number') {
    return String(maybe.errorCode).trim();
  }
  const msg = err instanceof Error ? err.message : String(err);
  const bracketMatch = msg.match(/\[(auth\/[a-z0-9-]+|DEVELOPER_ERROR)\]/i);
  if (bracketMatch?.[1]) return bracketMatch[1];
  const parenMatch = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  if (parenMatch?.[1]) return parenMatch[1];
  return '';
}

function createCodedError(code: string, message: string): Error & { code: string } {
  const formatted = message.startsWith(`[${code}]`) ? message : `[${code}] ${message}`;
  const error = new Error(formatted) as Error & { code: string };
  error.code = code;
  return error;
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutCode: string,
  timeoutMessage: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(createCodedError(timeoutCode, timeoutMessage));
    }, timeoutMs);

    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function isUserProfileComplete(profile: UserProfile | null | undefined): boolean {
  if (!profile) return false;
  if (profile.isOwner || profile.isAdmin) return true;
  if (profile.isProfileComplete === true) return true;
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
  username: string;
  displayName: string;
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

function mapFirebaseError(error: unknown): Error {
  const code = extractErrorCode(error);
  const message = (error as { message?: string })?.message || '';
  if (code) {
    return createCodedError(code, message || 'Authentication failed.');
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
  private redirectErrorListeners = new Set<(error: string | null) => void>();
  private redirectHandled = false;
  private lastRedirectError: string | null = null;
  private completedUids = new Set<string>();
  private pendingNativeBridge: {
    resolve: (user: User) => void;
    reject: (err: Error) => void;
    timer: number;
  } | null = null;
  private lastSnapshot: AuthStateSnapshot = {
    authReady: false,
    isCheckingProfile: false,
    needsSetup: false,
    firebaseUser: null,
    session: null,
    hydrationError: null,
  };

  constructor() {
    this.googleProvider.setCustomParameters({ prompt: 'select_account' });
    this.googleProvider.addScope('profile');
    this.googleProvider.addScope('email');
    void this.handleRedirectResult();
    this.attachNativeAndroidBridge();
  }

  private setRedirectError(message: string | null): void {
    this.lastRedirectError = message;
    this.redirectErrorListeners.forEach((cb) => cb(message));
  }

  subscribeRedirectError(callback: (error: string | null) => void): () => void {
    this.redirectErrorListeners.add(callback);
    if (this.lastRedirectError) {
      callback(this.lastRedirectError);
    }
    return () => {
      this.redirectErrorListeners.delete(callback);
    };
  }

  clearRedirectError(): void {
    if (this.lastRedirectError !== null) {
      this.setRedirectError(null);
    }
  }

  /**
   * Automatically process OAuth redirect result upon return from external browser/Google sheet
   */
  private async handleRedirectResult(): Promise<void> {
    if (this.redirectHandled) return;
    this.redirectHandled = true;

    try {
      const result = await getRedirectResult(auth);
      if (result?.user) {
        console.info('[Rise Auth] Successfully signed in via Google redirect:', result.user.email);
        this.clearRedirectError();
        await dbService.ensureUserProfile(result.user).catch((err) => {
          console.warn('[Rise Auth] ensureUserProfile post-redirect notice:', err);
        });
        const snapshot = await this.buildSnapshot(result.user);
        this.emitSnapshot(snapshot);
      }
    } catch (err: unknown) {
      const parsed = this.parseGoogleAuthError(err);
      console.error('[Rise Auth Redirect Diagnostic]', parsed.message, err);
      this.setRedirectError(parsed.message);
    }
  }

  /**
   * Listen for native Android WebView JavaScriptInterface or custom callbacks
   */
  private attachNativeAndroidBridge(): void {
    if (typeof window === 'undefined') return;

    const win = window as unknown as {
      handleAndroidGoogleSignIn?: (idToken: string) => Promise<void>;
      onAndroidGoogleSignInSuccess?: (idToken: string) => Promise<void>;
      handleAndroidGoogleSignInError?: (message: string) => void;
      onAndroidGoogleSignInError?: (message: string) => void;
      onAndroidGoogleSignInCancel?: () => void;
    };

    const settlePendingBridge = (err?: Error, user?: User) => {
      const pending = this.pendingNativeBridge;
      if (!pending) return;
      this.pendingNativeBridge = null;
      window.clearTimeout(pending.timer);
      if (err) {
        pending.reject(err);
      } else if (user) {
        pending.resolve(user);
      }
    };

    const tokenHandler = async (idToken: string) => {
      console.info('[Rise Auth] Received Google ID token from native Android bridge');
      try {
        if (!idToken) {
          throw createCodedError(
            'auth/invalid-credential',
            'Native Android bridge returned an empty Google ID token.'
          );
        }
        const credential = GoogleAuthProvider.credential(idToken);
        const cred = await signInWithCredential(auth, credential);
        if (cred.user) {
          await dbService.ensureUserProfile(cred.user).catch(() => undefined);
          settlePendingBridge(undefined, cred.user);
        } else {
          throw createCodedError('auth/internal-error', 'No Firebase user returned from native credential.');
        }
      } catch (err) {
        console.error('[Rise Auth] Native bridge signInWithCredential error:', err);
        const parsed = this.parseGoogleAuthError(err);
        settlePendingBridge(parsed);
        this.emitSnapshot({
          authReady: true,
          isCheckingProfile: false,
          needsSetup: false,
          firebaseUser: null,
          session: null,
          hydrationError: parsed.message,
        });
      }
    };

    const errorHandler = (message: string) => {
      const parsed = this.parseGoogleAuthError(new Error(message || 'Native Google Sign-In failed.'));
      settlePendingBridge(parsed);
    };

    const cancelHandler = () => {
      const cancelled = createCodedError(
        'auth/popup-closed-by-user',
        'Google Sign-In was cancelled before selecting an account.'
      );
      settlePendingBridge(cancelled);
    };

    win.handleAndroidGoogleSignIn = tokenHandler;
    win.onAndroidGoogleSignInSuccess = tokenHandler;
    win.handleAndroidGoogleSignInError = errorHandler;
    win.onAndroidGoogleSignInError = errorHandler;
    win.onAndroidGoogleSignInCancel = cancelHandler;
  }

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

      const alreadyCompletedInSession = this.completedUids.has(firebaseUser.uid) || this.completedUids.has(profile.id);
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
          session: this.lastSnapshot.firebaseUser?.uid === firebaseUser.uid ? this.lastSnapshot.session : null,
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

  private detectEnvironment() {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isAndroid = /Android/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isMobile = isAndroid || isIOS || /Mobile/i.test(ua);
    const isInIframe = (() => {
      try {
        return typeof window !== 'undefined' && window.self !== window.top;
      } catch {
        return true;
      }
    })();
    const isReactNativeWebView =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { ReactNativeWebView?: unknown }).ReactNativeWebView);
    const isAndroidWebView =
      isAndroid && (/; wv\)/i.test(ua) || /\bwv\b/i.test(ua) || /Android.*Version\/[\d.]+/i.test(ua));
    const isIOSWebView = isIOS && /AppleWebKit/i.test(ua) && !/Safari/i.test(ua);
    const isWebView = isReactNativeWebView || isAndroidWebView || isIOSWebView;
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';

    return {
      isAndroid,
      isIOS,
      isMobile,
      isInIframe,
      isAndroidWebView,
      isWebView,
      hostname,
      origin,
    };
  }

  /**
   * Attempt native Capacitor / Android Google Sign-In plugin if bundled in APK
   */
  private async loginWithNativePlugin(): Promise<User | null> {
    if (typeof window === 'undefined') return null;

    const cap = (window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: {
          GoogleAuth?: {
            signIn?: () => Promise<{ authentication?: { idToken?: string }; idToken?: string }>;
            initialize?: (config?: Record<string, unknown>) => Promise<void>;
          };
        };
      };
    })?.Capacitor;

    if (cap?.Plugins?.GoogleAuth?.signIn) {
      console.info('[Rise Auth] Native Capacitor GoogleAuth plugin detected. Invoking native prompt...');
      try {
        if (cap.Plugins.GoogleAuth.initialize) {
          await withTimeout(
            cap.Plugins.GoogleAuth.initialize({
              clientId: GOOGLE_WEB_CLIENT_ID,
              serverClientId: GOOGLE_WEB_CLIENT_ID,
              scopes: ['profile', 'email'],
              grantOfflineAccess: true,
            }),
            5000,
            'auth/native-init-timeout',
            'Native GoogleAuth initialization timed out.'
          ).catch((e) => console.warn('[Rise Auth] GoogleAuth initialize warning:', e));
        }

        const nativeUser = await withTimeout(
          cap.Plugins.GoogleAuth.signIn(),
          25000,
          'auth/timeout',
          'Native Google account picker timed out without returning an account.'
        );
        const idToken = nativeUser?.authentication?.idToken || nativeUser?.idToken;
        if (!idToken) {
          throw createCodedError(
            'auth/invalid-credential',
            'No Google ID token returned from native Android account picker.'
          );
        }

        const credential = GoogleAuthProvider.credential(idToken);
        const userCred = await signInWithCredential(auth, credential);
        if (userCred.user) {
          await dbService.ensureUserProfile(userCred.user).catch(() => undefined);
        }
        return userCred.user;
      } catch (err) {
        console.warn('[Rise Auth] Native GoogleAuth plugin returned error:', err);
        throw err;
      }
    }

    // Check Android custom JavaScriptInterface bridge
    const androidBridge = window as unknown as {
      Android?: { signInWithGoogle?: () => void };
      AndroidBridge?: { signInWithGoogle?: () => void };
      RiseAndroid?: { signInWithGoogle?: () => void };
    };
    const bridge = androidBridge.Android || androidBridge.AndroidBridge || androidBridge.RiseAndroid;
    if (bridge?.signInWithGoogle) {
      console.info('[Rise Auth] Native Android JavaScriptInterface detected. Launching native Google intent...');
      if (this.pendingNativeBridge) {
        window.clearTimeout(this.pendingNativeBridge.timer);
        this.pendingNativeBridge.reject(
          createCodedError('auth/cancelled-popup-request', 'Replaced by a newer Google Sign-In request.')
        );
        this.pendingNativeBridge = null;
      }

      return new Promise<User>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          this.pendingNativeBridge = null;
          reject(
            createCodedError(
              'auth/timeout',
              'Android native Google account picker did not respond. Please verify SHA-1/SHA-256 and Play Services, then retry.'
            )
          );
        }, 25000);

        this.pendingNativeBridge = { resolve, reject, timer };
        try {
          bridge.signInWithGoogle?.();
        } catch (err) {
          window.clearTimeout(timer);
          this.pendingNativeBridge = null;
          reject(err);
        }
      });
    }

    return null;
  }

  /**
   * Directly authenticates using a verified Google Identity Services ID token
   */
  async signInWithGoogleIdToken(idToken: string): Promise<User> {
    const credential = GoogleAuthProvider.credential(idToken);
    const userCred = await signInWithCredential(auth, credential);
    if (userCred.user) {
      await dbService.ensureUserProfile(userCred.user).catch((e) => {
        console.warn('Background profile ensure warning in signInWithGoogleIdToken:', e);
      });
    }
    return userCred.user;
  }

  /**
   * Initializes Google Identity Services (GIS) on web/mobile to show native account picker
   */
  initializeGoogleIdentityServices(
    onSuccess: (user: User) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (typeof window === 'undefined') return () => {};

    const isInIframe = this.detectEnvironment().isInIframe;

    const isFedCmAllowed = (() => {
      if (isInIframe) return false;
      try {
        const docAny = document as unknown as {
          permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
          featurePolicy?: { allowsFeature?: (feature: string) => boolean };
        };
        const policy = docAny.permissionsPolicy || docAny.featurePolicy;
        if (policy && typeof policy.allowsFeature === 'function') {
          return policy.allowsFeature('identity-credentials-get');
        }
      } catch {
        return false;
      }
      return true;
    })();

    // Skip GIS One-Tap auto-prompt inside restricted iframes where FedCM / identity-credentials-get is disabled
    if (!isFedCmAllowed) {
      return () => {};
    }

    const win = window as any;
    let cancelled = false;

    const setupGsi = () => {
      if (cancelled || !win.google?.accounts?.id) return;
      try {
        win.google.accounts.id.initialize({
          client_id: GOOGLE_WEB_CLIENT_ID,
          callback: async (response: { credential?: string }) => {
            if (response?.credential) {
              try {
                const user = await this.signInWithGoogleIdToken(response.credential);
                onSuccess(user);
              } catch (err: unknown) {
                const parsed = this.parseGoogleAuthError(err);
                onError?.(parsed);
              }
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
          use_fedcm_for_prompt: false,
          use_fedcm_for_button: false,
        });

        // Attempt One-Tap prompt to show the device's logged-in Google accounts
        win.google.accounts.id.prompt((notification: any) => {
          if (notification.isNotDisplayed()) {
            console.info('[Rise Auth GSI] One-tap not displayed:', notification.getNotDisplayedReason());
          } else if (notification.isSkippedMoment()) {
            console.info('[Rise Auth GSI] One-tap skipped:', notification.getSkippedReason());
          }
        });
      } catch (e) {
        console.warn('[Rise Auth GSI] initialize notice:', e);
      }
    };

    if (win.google?.accounts?.id) {
      setupGsi();
    } else {
      const interval = setInterval(() => {
        if (win.google?.accounts?.id) {
          clearInterval(interval);
          setupGsi();
        }
      }, 500);
      return () => {
        cancelled = true;
        clearInterval(interval);
        try {
          win.google?.accounts?.id?.cancel();
        } catch {
          // ignore
        }
      };
    }

    return () => {
      cancelled = true;
      try {
        win.google?.accounts?.id?.cancel();
      } catch {
        // ignore
      }
    };
  }

  /**
   * Explicitly trigger Firebase signInWithRedirect with timeout protection
   */
  async loginWithGoogleRedirect(): Promise<GoogleSignInResult> {
    this.clearRedirectError();
    this.googleProvider.setCustomParameters({ prompt: 'select_account' });
    const env = this.detectEnvironment();

    if (env.isInIframe) {
      throw this.parseGoogleAuthError(
        createCodedError(
          'auth/operation-not-supported-in-this-environment',
          'Redirect sign-in cannot run inside an embedded frame because Google blocks framing. Allow popups or open Rise in a full browser tab.'
        )
      );
    }

    try {
      await withTimeout(
        signInWithRedirect(auth, this.googleProvider),
        12000,
        'auth/redirect-timeout',
        'Google Sign-In redirect did not start in time. Check your network connection or Authorized Domains in Firebase Console.'
      );
      return { status: 'redirecting' };
    } catch (redirectErr) {
      throw this.parseGoogleAuthError(redirectErr);
    }
  }

  /**
   * Comprehensive Google Sign-In supporting Native Android, Web Popups, and WebView Redirects
   */
  async loginWithGoogle(): Promise<GoogleSignInResult> {
    this.clearRedirectError();
    const env = this.detectEnvironment();

    console.info('[Rise Auth] Starting Google Sign-In', {
      ...env,
      packageName: ANDROID_PACKAGE_NAME,
      webClientId: GOOGLE_WEB_CLIENT_ID,
      projectId: firebaseConfig.projectId,
      authDomain: firebaseConfig.authDomain,
    });

    // 1. Try native Android plugin or JavaScriptInterface bridge if available in the APK
    try {
      const nativeUser = await this.loginWithNativePlugin();
      if (nativeUser) {
        return { status: 'signed_in', user: nativeUser };
      }
    } catch (pluginErr: unknown) {
      const code = extractErrorCode(pluginErr);
      if (
        this.isCancellation(pluginErr) ||
        this.isDeveloperError(pluginErr) ||
        code === 'auth/timeout'
      ) {
        throw this.parseGoogleAuthError(pluginErr);
      }
      console.warn('[Rise Auth] Native plugin failed, attempting Web/WebView fallback:', pluginErr);
    }

    this.googleProvider.setCustomParameters({ prompt: 'select_account' });

    // 2. In Android/iOS WebView without native plugin, popups silently fail or throw disallowed_useragent.
    // Use signInWithRedirect directly in WebView environments (unless nested in an iframe).
    if (env.isWebView && !env.isInIframe) {
      console.info('[Rise Auth] Launching signInWithRedirect for WebView compatibility...');
      return this.loginWithGoogleRedirect();
    }

    // 3. In standard browsers / embedded previews, attempt signInWithPopup with deterministic timeout & fallback
    try {
      const cred = await withTimeout(
        signInWithPopup(auth, this.googleProvider),
        22000,
        'auth/popup-timeout',
        'Google account picker popup did not respond or was blocked before opening.'
      );
      if (cred.user) {
        void dbService.ensureUserProfile(cred.user).catch((e) => {
          console.warn('Background profile ensure warning in loginWithGoogle:', e);
        });
      }
      return { status: 'signed_in', user: cred.user };
    } catch (err: unknown) {
      const code = extractErrorCode(err);
      const shouldFallbackToRedirect =
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        (code === 'auth/popup-timeout' && env.isMobile);

      if (shouldFallbackToRedirect && !env.isInIframe) {
        console.info(`[Rise Auth] Popup failed (${code}), falling back to signInWithRedirect...`);
        return this.loginWithGoogleRedirect();
      }

      throw this.parseGoogleAuthError(err);
    }
  }

  private isCancellation(err: unknown): boolean {
    const str = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
    const code = extractErrorCode(err);
    const errorCode = String((err as { errorCode?: number | string })?.errorCode || '');
    return (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      errorCode === '12501' ||
      str.includes('12501') ||
      str.includes('cancel')
    );
  }

  private isDeveloperError(err: unknown): boolean {
    const str = (err instanceof Error ? err.message : String(err || '')).toUpperCase();
    const code = extractErrorCode(err);
    const errorCode = String((err as { errorCode?: number | string })?.errorCode || '');
    return (
      errorCode === '10' ||
      str.includes('DEVELOPER_ERROR') ||
      str.includes('STATUS: 10') ||
      str.includes('CODE: 10') ||
      str.includes('12500') ||
      code === 'auth/invalid-credential'
    );
  }

  /**
   * Diagnostic parsing for Google Sign-In errors with exact Firebase error codes
   */
  parseGoogleAuthError(err: unknown): Error {
    const str = err instanceof Error ? err.message : String(err || '');
    const code = extractErrorCode(err);
    const errorCode = String((err as { errorCode?: number | string })?.errorCode || '');
    const env = this.detectEnvironment();

    // Detailed diagnostic console output for browser console, Logcat, and remote debugging
    console.error('[Rise Google Sign-In Diagnostic]', {
      code: code || '(none)',
      errorCode: errorCode || '(none)',
      rawMessage: str,
      hostname: env.hostname,
      origin: env.origin,
      isInIframe: env.isInIframe,
      isWebView: env.isWebView,
      packageName: ANDROID_PACKAGE_NAME,
      webClientId: GOOGLE_WEB_CLIENT_ID,
      projectId: firebaseConfig.projectId,
      authDomain: firebaseConfig.authDomain,
      timestamp: new Date().toISOString(),
    });

    // 1. User Cancellation
    if (this.isCancellation(err)) {
      const resolvedCode = code || 'auth/popup-closed-by-user';
      return createCodedError(
        resolvedCode,
        'Google Sign-In was cancelled before selecting an account.'
      );
    }

    // 2. Developer Error / SHA-1 Mismatch (Google Play Services code 10)
    if (this.isDeveloperError(err)) {
      return createCodedError(
        code || 'DEVELOPER_ERROR',
        `Configuration Mismatch (Error 10: DEVELOPER_ERROR). Add release keystore SHA-1 / SHA-256 for "${ANDROID_PACKAGE_NAME}" in Firebase Console -> Android Apps, and ensure Web Client ID matches "${GOOGLE_WEB_CLIENT_ID}".`
      );
    }

    // 3. Popup Blocked
    if (code === 'auth/popup-blocked') {
      const hint = env.isInIframe
        ? 'Allow popups for this site or open Rise in a full browser tab to view the Gmail account picker.'
        : 'Allow popups in your browser settings or tap Continue with Google again.';
      return createCodedError(
        'auth/popup-blocked',
        `Google Sign-In popup was blocked by your browser. ${hint}`
      );
    }

    // 4. Environment not supported (WebView / blocked cookies / iframe restriction)
    if (code === 'auth/operation-not-supported-in-this-environment') {
      return createCodedError(
        'auth/operation-not-supported-in-this-environment',
        'Google Sign-In is blocked in this browser or WebView environment (third-party cookies/storage or embedded frame restriction). Open Rise in Chrome/Safari or allow popups.'
      );
    }

    // 5. Unauthorized Domain
    if (code === 'auth/unauthorized-domain') {
      const domain = env.hostname || 'this domain';
      return createCodedError(
        'auth/unauthorized-domain',
        `Domain "${domain}" is not authorized in Firebase. Add "${domain}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`
      );
    }

    // 6. Popup / Native / Redirect Timeout
    if (
      code === 'auth/popup-timeout' ||
      code === 'auth/timeout' ||
      code === 'auth/redirect-timeout'
    ) {
      return createCodedError(
        code,
        'Google account picker timed out before opening. Check popup blockers, Authorized domains, or network connectivity and try again.'
      );
    }

    // 7. Network Error
    if (
      code === 'auth/network-request-failed' ||
      errorCode === '7' ||
      str.toLowerCase().includes('network')
    ) {
      return createCodedError(
        code || 'auth/network-request-failed',
        'Network error during Google Sign-In. Please check your internet connection and try again.'
      );
    }

    return mapFirebaseError(err);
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
    const trimmed = email.trim();
    if (!trimmed) throw new Error('Please enter a valid email address.');
    await sendPasswordResetEmail(auth, trimmed);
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
