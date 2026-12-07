import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  MailCheck,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { authService } from '../services/authService';
import { ThemeMode } from '../types/rise';
import { RiseLogo } from './RiseLogo';

interface AuthScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  pendingVerificationEmail?: string | null;
  hydrationError?: string | null;
  onRetryHydration?: () => void;
  onVerificationComplete?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  theme,
  onToggleTheme,
  pendingVerificationEmail,
  hydrationError,
  onRetryHydration,
  onVerificationComplete,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setStatusMessage('');
    setIsSubmitting(true);
    try {
      await authService.loginWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        await authService.loginWithEmail(loginIdentifier, password);
      } else {
        await authService.signUpWithEmail({
          email,
          username,
          displayName,
          password,
        });
        setStatusMessage('Account created! Check your inbox to verify your email.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckVerification = async () => {
    setError('');
    setStatusMessage('');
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
    setError('');
    setStatusMessage('');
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
              src="/src/assets/images/post_tokyo_rain_1796567386099.jpg"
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
                Claim your unique @username, share reels and stories, and connect with creators privately.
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
                    ? 'Sign in with your @username and password'
                    : 'Create your Rise account and claim your @username'}
                </p>
              </div>

              {/* Primary Google Sign-In */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSubmitting}
                className="w-full h-11 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.84z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.88-3.02c-.98.66-2.23 1.06-3.4 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                <span className="text-xs font-medium text-zinc-400">
                  {mode === 'login' ? 'or with username' : 'or sign up'}
                </span>
                <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
              </div>

              {/* Mode Segmented Toggle */}
              <div className="grid grid-cols-2 p-1 bg-zinc-100 dark:bg-zinc-950 rounded-xl mb-4 border border-zinc-200/70 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setStatusMessage('');
                  }}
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
                  onClick={() => {
                    setMode('signup');
                    setError('');
                    setStatusMessage('');
                  }}
                  className={`min-h-[38px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs leading-relaxed"
                >
                  {error}
                </div>
              )}

              {statusMessage && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs">
                  {statusMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'login' ? (
                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Username
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="@username or email"
                      autoComplete="username"
                      className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="signup-email"
                        className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                      >
                        Email address
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@domain.com"
                        autoComplete="email"
                        className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                      <p className="text-[11px] text-zinc-400 mt-1">
                        Kept private for account security — never shown on your public profile.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="signup-name"
                          className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                        >
                          Display name
                        </label>
                        <input
                          id="signup-name"
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Alex Rivera"
                          className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="signup-username"
                          className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                        >
                          Username
                        </label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-zinc-400 select-none">
                            @
                          </span>
                          <input
                            id="signup-username"
                            type="text"
                            value={username}
                            onChange={(e) =>
                              setUsername(e.target.value.toLowerCase().replace(/^@+/, ''))
                            }
                            placeholder="alex.frames"
                            autoComplete="username"
                            className="w-full h-11 pl-7 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                          />
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-zinc-400 -mt-1">
                      Username allows lowercase letters, numbers, underscore (_), and dot (.).
                    </p>
                  </>
                )}

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
                >
                  <span>{mode === 'login' ? 'Log In' : 'Create Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Quiet Footer */}
      <footer className="max-w-6xl w-full mx-auto text-center text-xs text-zinc-400 dark:text-zinc-600">
        Rise Social · Creator Community
      </footer>
    </div>
  );
};
