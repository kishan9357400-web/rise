import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  MailCheck,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { authService } from '../services/authService';
import { ThemeMode } from '../types/rise';
import { calculateAgeFromDob } from './AgeVerificationScreen';
import { RiseLogo } from './RiseLogo';

interface AuthScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  pendingVerificationEmail?: string | null;
  hydrationError?: string | null;
  onRetryHydration?: () => void;
  onVerificationComplete?: () => void;
}

type AuthMode = 'login' | 'signup' | 'recovery';
type SignUpStep = 'email' | 'otp' | 'password';

function formatDobTyping(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function isoToDdmmyyyy(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function parseDdmmyyyyToIso(ddmmyyyy: string): string | null {
  const match = ddmmyyyy.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (year < 1900) return null;
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  const today = new Date();
  if (dt.getTime() > today.getTime()) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  theme,
  onToggleTheme,
  pendingVerificationEmail,
  hydrationError,
  onRetryHydration,
  onVerificationComplete,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [signupStep, setSignupStep] = useState<SignUpStep>('email');

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Sign Up OTP flow state
  const [signupEmail, setSignupEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [previewOtpNotice, setPreviewOtpNotice] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Sign Up Password, DOB & 18+ confirmation state (Step 3 after OTP verification)
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [dobInput, setDobInput] = useState('');
  const [isAgeConfirmed, setIsAgeConfirmed] = useState(false);

  // Recovery ("Forgot password / resend OTP") state
  const [recoveryEmail, setRecoveryEmail] = useState('');

  // Shared UI status state
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const clearFeedback = () => {
    setError('');
    setStatusMessage('');
  };

  const switchToMode = (nextMode: AuthMode) => {
    clearFeedback();
    setMode(nextMode);
    if (nextMode === 'recovery') {
      setRecoveryEmail((prev) => prev || loginEmail || signupEmail);
    }
  };

  const resetSignUpFlow = () => {
    setSignupStep('email');
    setOtpCode('');
    setVerificationToken('');
    setPreviewOtpNotice(null);
    setResendCooldown(0);
    setSignupPassword('');
    setConfirmPassword('');
    setDobInput('');
    setIsAgeConfirmed(false);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setIsSubmitting(true);
    try {
      await authService.loginWithEmail(loginEmail, loginPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendOtp = async (targetEmail: string, fromRecovery = false) => {
    clearFeedback();
    const cleanedEmail = targetEmail.trim().toLowerCase();
    setIsSubmitting(true);
    try {
      const res = await authService.sendEmailOtp(cleanedEmail);
      setSignupEmail(res.email);
      setOtpCode('');
      setVerificationToken('');
      setResendCooldown(res.cooldownSeconds || 30);
      setPreviewOtpNotice(res.deliveryMode === 'preview' && res.previewCode ? res.previewCode : null);
      setMode('signup');
      setSignupStep('otp');
      setStatusMessage(
        res.deliveryMode === 'preview'
          ? `Verification code generated for ${res.email}.`
          : `We sent a 6-digit verification code to ${res.email}.`
      );
      if (fromRecovery) {
        setRecoveryEmail(res.email);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setIsSubmitting(true);
    try {
      const res = await authService.verifyEmailOtp(signupEmail, otpCode);
      setVerificationToken(res.verificationToken);
      setPreviewOtpNotice(null);
      setSignupStep('password');
      setStatusMessage('Email verified! Set your password and confirm 18+ eligibility to finish.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify OTP code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const dobIso = parseDdmmyyyyToIso(dobInput);
  const calculatedAge = dobIso ? calculateAgeFromDob(dobIso) : null;
  const isDobComplete = dobInput.length === 10;
  const isDobInvalid = isDobComplete && !dobIso;
  const isUnder18 = calculatedAge !== null && calculatedAge < 18;
  const isAgeValid = calculatedAge !== null && calculatedAge >= 18;

  const handleCreateAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError('Passwords do not match. Please enter the same password twice.');
      return;
    }
    if (!dobIso) {
      setError('Please enter a valid Date of Birth in DD/MM/YYYY format.');
      return;
    }
    if (calculatedAge === null || calculatedAge < 18) {
      setError('18+ Only: You must be at least 18 years old to create a Rise account.');
      return;
    }
    if (!isAgeConfirmed) {
      setError('Please confirm that you are 18+ and agree to the Terms & Privacy Policy.');
      return;
    }

    setIsSubmitting(true);
    try {
      await authService.createAccountAfterOtp({
        email: signupEmail,
        password: signupPassword,
        confirmPassword,
        dateOfBirth: dobIso,
        isAgeConfirmed,
        verificationToken,
      });
      setStatusMessage('Account created! Preparing your profile setup...');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create your Rise account.';
      setError(msg);
      if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('verification')) {
        setSignupStep('email');
        setVerificationToken('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setIsSubmitting(true);
    try {
      await authService.sendPasswordReset(recoveryEmail);
      setStatusMessage(
        `Password reset link sent to ${recoveryEmail.trim().toLowerCase()}. Check your inbox and spam folder.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send password reset email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckVerification = async () => {
    clearFeedback();
    setIsSubmitting(true);
    try {
      const verified = await authService.refreshVerificationState();
      if (verified) {
        onVerificationComplete?.();
      } else {
        setError('Your email is not verified yet. Please click the verification link in your inbox.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check verification status.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    clearFeedback();
    setIsSubmitting(true);
    try {
      await authService.resendVerificationEmail();
      setStatusMessage('Verification email sent. Check your inbox and spam folder.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend verification email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const passwordValid = signupPassword.length >= 6;
  const passwordsMatch = signupPassword.length > 0 && signupPassword === confirmPassword;
  const canSubmitNewAccount =
    passwordValid && passwordsMatch && isAgeValid && isAgeConfirmed && !isSubmitting;
  const maxDateIso = new Date().toISOString().split('T')[0];

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 flex flex-col justify-between px-4 py-6 sm:px-6 lg:px-8 transition-colors">
      {/* Minimal Top Bar */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <RiseLogo size={32} />
          <span className="font-display text-lg font-extrabold tracking-tight">Rise</span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>

      {/* Main Split Stage on Desktop / Centered Card on Mobile */}
      <div className="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Editorial Visual Showcase (Desktop) */}
        <div className="hidden lg:flex lg:col-span-6 flex-col gap-6">
          <div className="relative rounded-3xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950 aspect-[4/4.3] shadow-xl">
            <img
              src="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='800' height='800' viewBox='0 0 800 800'><rect width='800' height='800' fill='%2309090b'/><circle cx='400' cy='400' r='280' fill='%23dc2626' opacity='0.3'/><text x='400' y='410' fill='%23ffffff' font-family='sans-serif' font-size='32' font-weight='bold' text-anchor='middle'>Tokyo Rain Studio</text></svg>"
              alt="Rise community photography showcase"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-white">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-400">
                Visual Community
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight mt-1.5 text-balance">
                Stories, reels, and frames built for creators.
              </h2>
              <p className="text-sm text-zinc-300 mt-2">
                Verify your Gmail with a one-time code, claim your unique @username, and share with creators privately.
              </p>
            </div>
          </div>
        </div>

        {/* Auth Form Card */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto">
          {pendingVerificationEmail ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5 text-center">
              <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center mx-auto">
                <MailCheck className="w-7 h-7" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold">Verify your email</h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5">
                  We sent a verification link to{' '}
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {pendingVerificationEmail}
                  </span>
                  . Verify your address to activate your Rise account.
                </p>
              </div>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs">
                  {error}
                </div>
              )}
              {statusMessage && (
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs">
                  {statusMessage}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleCheckVerification}
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>I&apos;ve Verified — Continue</span>
                </button>
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Resend Verification Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => authService.logout()}
                  className="w-full h-10 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Use another account</span>
                </button>
              </div>
            </div>
          ) : hydrationError ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5 text-center">
              <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center mx-auto">
                <RefreshCw className="w-7 h-7" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold">Could not load your Rise profile</h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 break-words">
                  {hydrationError}
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onRetryHydration?.()}
                  className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry Connection</span>
                </button>
                <button
                  type="button"
                  onClick={() => authService.logout()}
                  className="w-full h-10 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm">
              {/* Centered Rise Branding */}
              <div className="flex flex-col items-center text-center mb-6">
                <RiseLogo size={56} className="mb-3 shadow-md rounded-2xl" />
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Rise
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                  {mode === 'login'
                    ? 'Sign in with your Gmail / email and password'
                    : mode === 'recovery'
                      ? 'Reset your password or resend your verification code'
                      : signupStep === 'email'
                        ? 'Enter your Gmail / email to receive a verification code'
                        : signupStep === 'otp'
                          ? 'Enter the 6-digit OTP sent to your email'
                          : 'Set your password and confirm 18+ eligibility'}
                </p>
              </div>

              {/* Mode Segmented Toggle (Log In / Sign Up) */}
              {mode !== 'recovery' && (
                <div className="grid grid-cols-2 p-1 bg-zinc-100 dark:bg-zinc-950 rounded-xl mb-5 border border-zinc-200/70 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => switchToMode('login')}
                    className={`min-h-[38px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchToMode('signup')}
                    className={`min-h-[38px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'signup'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Sign Up
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs leading-relaxed flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="font-medium break-words">{error}</p>
                </div>
              )}

              {statusMessage && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs leading-relaxed">
                  {statusMessage}
                </div>
              )}

              {previewOtpNotice && mode === 'signup' && signupStep === 'otp' && (
                <div className="mb-4 px-3.5 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/80 text-amber-800 dark:text-amber-200 text-xs space-y-1">
                  <p className="font-semibold">
                    Preview Verification Code:{' '}
                    <span className="font-mono tracking-widest text-sm font-bold text-amber-950 dark:text-amber-100">
                      {previewOtpNotice}
                    </span>
                  </p>
                  <p className="text-[11px] opacity-90">
                    Configure <code className="font-mono">SMTP_USER</code> / <code className="font-mono">SMTP_PASS</code> or <code className="font-mono">RESEND_API_KEY</code> in server secrets to deliver real emails to Gmail inboxes.
                  </p>
                </div>
              )}

              {/* LOG IN VIEW */}
              {mode === 'login' && (
                <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Gmail / Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-email"
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="you@gmail.com"
                        autoComplete="email"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchToMode('recovery')}
                        className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Signing in...</span>
                      </>
                    ) : (
                      <>
                        <span>Log In</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* SIGN UP STEP 1: ONLY GMAIL / EMAIL */}
              {mode === 'signup' && signupStep === 'email' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendOtp(signupEmail);
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="signup-gmail"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Gmail / Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signup-gmail"
                        type="email"
                        required
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="you@gmail.com"
                        autoComplete="email"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
                      We will send a 6-digit verification code to verify your email before creating your account.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || !signupEmail.trim()}
                    className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending Verification Code...</span>
                      </>
                    ) : (
                      <>
                        <span>Send Verification OTP</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* SIGN UP STEP 2: OTP VERIFICATION */}
              {mode === 'signup' && signupStep === 'otp' && (
                <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
                  <div className="px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Verifying email</p>
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {signupEmail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        resetSignUpFlow();
                      }}
                      className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline shrink-0 cursor-pointer"
                    >
                      Change
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-otp"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      6-Digit Verification OTP
                    </label>
                    <input
                      id="signup-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-full h-12 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-center font-mono text-lg font-bold tracking-[0.45em] text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || otpCode.length !== 6}
                    className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying Code...</span>
                      </>
                    ) : (
                      <>
                        <span>Verify OTP &amp; Continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      disabled={isSubmitting || resendCooldown > 0}
                      onClick={() => void handleSendOtp(signupEmail)}
                      className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                    >
                      {resendCooldown > 0
                        ? `Resend OTP in ${resendCooldown}s`
                        : 'Resend OTP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        resetSignUpFlow();
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      Use another email
                    </button>
                  </div>
                </form>
              )}

              {/* SIGN UP STEP 3: PASSWORD, CONFIRM PASSWORD & 18+ CONFIRMATION */}
              {mode === 'signup' && signupStep === 'password' && (
                <form onSubmit={handleCreateAccountSubmit} className="space-y-3.5">
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/70 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 truncate">
                        {signupEmail}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                      OTP Verified
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-password"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Password (minimum 6 characters)
                    </label>
                    <div className="relative">
                      <input
                        id="signup-password"
                        type={showSignupPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        autoComplete="new-password"
                        className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupPassword((prev) => !prev)}
                        aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {signupPassword.length > 0 && !passwordValid && (
                      <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                        Password must be at least 6 characters.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="signup-confirm-password"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        id="signup-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        autoComplete="new-password"
                        className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {confirmPassword.length > 0 && (
                      <p
                        className={`text-[11px] mt-1 font-medium ${
                          passwordsMatch
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {passwordsMatch ? 'Passwords match.' : 'Passwords do not match.'}
                      </p>
                    )}
                  </div>

                  {/* Date of Birth (DD/MM/YYYY) with 18+ Validation & Calendar Picker */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="signup-dob"
                        className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                      >
                        Date of Birth (DD/MM/YYYY) <span className="text-red-500">*</span>
                      </label>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
                        18+ Only
                      </span>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        id="signup-dob"
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={10}
                        value={dobInput}
                        onChange={(e) => {
                          setError('');
                          setDobInput(formatDobTyping(e.target.value));
                        }}
                        placeholder="DD/MM/YYYY"
                        aria-label="Date of Birth in DD/MM/YYYY format"
                        className={`w-full h-11 pl-3.5 pr-11 rounded-xl bg-zinc-50 dark:bg-zinc-950 border text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 ${
                          isAgeValid
                            ? 'border-emerald-500 focus:ring-emerald-500'
                            : isUnder18 || isDobInvalid
                              ? 'border-red-500 focus:ring-red-500'
                              : 'border-zinc-200 dark:border-zinc-800 focus:ring-red-600'
                        }`}
                      />
                      <label
                        htmlFor="signup-dob-picker"
                        title="Open date picker"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        <Calendar className="w-4 h-4 pointer-events-none" />
                        <input
                          id="signup-dob-picker"
                          type="date"
                          aria-label="Pick Date of Birth from calendar"
                          max={maxDateIso}
                          value={dobIso || ''}
                          onChange={(e) => {
                            setError('');
                            setDobInput(isoToDdmmyyyy(e.target.value));
                          }}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                      </label>
                    </div>
                    {isDobInvalid ? (
                      <p className="text-[11px] text-red-600 dark:text-red-400 font-medium mt-1 flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        <span>Please enter a valid past date in DD/MM/YYYY format.</span>
                      </p>
                    ) : isUnder18 ? (
                      <p className="text-[11px] text-red-600 dark:text-red-400 font-semibold mt-1 flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        <span>Must be 18+ to join ({calculatedAge} years old calculated).</span>
                      </p>
                    ) : isAgeValid ? (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Age verified: {calculatedAge} years old (18+ eligible).</span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-zinc-400 mt-1">
                        Enter DD/MM/YYYY or tap the calendar icon. Rise requires 18+ verification.
                      </p>
                    )}
                  </div>

                  {/* Mandatory 18+ Age & Terms Confirmation Checkbox */}
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        required
                        checked={isAgeConfirmed}
                        onChange={(e) => setIsAgeConfirmed(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded border-zinc-300 text-red-600 focus:ring-red-600 cursor-pointer"
                      />
                      <span className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed flex items-start gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                        <span>
                          I confirm I am 18+ and agree to the Terms &amp; Privacy Policy
                        </span>
                      </span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={!canSubmitNewAccount}
                    className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <span>Create Rise Account</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* FORGOT PASSWORD / RESEND OTP VIEW */}
              {mode === 'recovery' && (
                <form onSubmit={handleSendPasswordReset} className="space-y-4">
                  <div>
                    <label
                      htmlFor="recovery-email"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Gmail / Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recovery-email"
                        type="email"
                        required
                        value={recoveryEmail}
                        onChange={(e) => setRecoveryEmail(e.target.value)}
                        placeholder="you@gmail.com"
                        autoComplete="email"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="submit"
                      disabled={isSubmitting || !recoveryEmail.trim()}
                      className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Sending Reset Link...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-4 h-4" />
                          <span>Send Password Reset Email</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isSubmitting || !recoveryEmail.trim()}
                      onClick={() => void handleSendOtp(recoveryEmail, true)}
                      className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Resend Sign-Up Verification OTP</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => switchToMode('login')}
                    className="w-full h-10 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Log In</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Quiet Footer */}
      <footer className="max-w-6xl w-full mx-auto text-center text-xs text-zinc-400 dark:text-zinc-600">
        Rise Social · 18+ Verified Creator Community
      </footer>
    </div>
  );
};
