import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  AtSign,
  Calendar,
  CheckCircle2,
  Loader2,
  Lock,
  LogOut,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { dbService } from '../services/dbService';
import { ThemeMode, UserProfile } from '../types/rise';
import { calculateAgeFromDob } from './AgeVerificationScreen';
import { RiseLogo } from './RiseLogo';

interface ProfileSetupScreenProps {
  currentUser: UserProfile;
  firebaseUser: User;
  onProfileCompleted: (updatedProfile: UserProfile) => void;
  onSignOut: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export const ProfileSetupScreen: React.FC<ProfileSetupScreenProps> = ({
  currentUser,
  firebaseUser,
  onProfileCompleted,
  onSignOut,
  theme,
  onToggleTheme,
}) => {
  // Pre-fill Name from Google account or existing field
  const initialName =
    currentUser.displayName && currentUser.displayName !== 'Rise Creator'
      ? currentUser.displayName
      : firebaseUser.displayName || '';

  // Clean initial username (omit placeholder "user_xxxx" handles)
  const initialUsername =
    currentUser.username &&
    !currentUser.username.startsWith('user_') &&
    currentUser.username !== 'creator'
      ? currentUser.username
      : '';

  const [displayName, setDisplayName] = useState(initialName);
  const [username, setUsername] = useState(initialUsername);
  const [bio, setBio] = useState(currentUser.bio || '');
  const [dateOfBirth, setDateOfBirth] = useState(currentUser.dateOfBirth || '');
  const [hasConfirmedAge, setHasConfirmedAge] = useState(Boolean(currentUser.isAgeVerified));

  const [isCheckingUsername, setIsCheckingUsername] = useState(false);
  const [availabilityResult, setAvailabilityResult] = useState<{
    available: boolean;
    error?: string;
    checkedUsername?: string;
  } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Date of birth calculation
  const calculatedAge = dateOfBirth ? calculateAgeFromDob(dateOfBirth) : null;
  const isUnder18 = calculatedAge !== null && calculatedAge < 18;
  const isAgeValid = calculatedAge !== null && calculatedAge >= 18;

  const today = new Date();
  const maxDate = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    .toISOString()
    .split('T')[0];
  const minDate = new Date(today.getFullYear() - 110, 0, 1)
    .toISOString()
    .split('T')[0];

  // Debounced username availability check
  useEffect(() => {
    const clean = username.trim().replace(/^@+/, '').toLowerCase();
    if (!clean || clean.length < 3) {
      setAvailabilityResult(null);
      setIsCheckingUsername(false);
      return;
    }

    let active = true;
    setIsCheckingUsername(true);

    const timer = setTimeout(async () => {
      try {
        const res = await dbService.checkUsernameAvailability(clean, currentUser.id);
        if (!active) return;
        setAvailabilityResult({
          available: res.available,
          error: res.error,
          checkedUsername: clean,
        });
      } catch (err) {
        if (!active) return;
        setAvailabilityResult({
          available: false,
          error: err instanceof Error ? err.message : 'Error checking availability.',
          checkedUsername: clean,
        });
      } finally {
        if (active) setIsCheckingUsername(false);
      }
    }, 320);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [username, currentUser.id]);

  const cleanUsername = username.trim().replace(/^@+/, '').toLowerCase();
  const isUsernameReady =
    cleanUsername.length >= 3 &&
    availabilityResult?.checkedUsername === cleanUsername &&
    availabilityResult.available;

  const isFormValid =
    displayName.trim().length >= 1 &&
    isUsernameReady &&
    !isCheckingUsername &&
    dateOfBirth.length > 0 &&
    isAgeValid &&
    hasConfirmedAge;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!displayName.trim()) {
      setSubmitError('Please enter your full name or creator name.');
      return;
    }

    if (!cleanUsername || cleanUsername.length < 3) {
      setSubmitError('Username must be at least 3 characters long.');
      return;
    }

    if (!isUsernameReady) {
      setSubmitError(
        availabilityResult?.error || 'Please choose an available unique @username.'
      );
      return;
    }

    if (!dateOfBirth) {
      setSubmitError('Please enter your Date of Birth for 18+ age verification.');
      return;
    }

    if (calculatedAge === null || calculatedAge < 18) {
      setSubmitError('18+ Only: You must be at least 18 years old to join Rise.');
      return;
    }

    if (!hasConfirmedAge) {
      setSubmitError('Please check the age confirmation box to verify your age.');
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await dbService.completeUserProfile(currentUser.id, {
        username: cleanUsername,
        displayName: displayName.trim(),
        bio: bio.trim() || 'Visual storyteller on Rise.',
        dateOfBirth,
        isAgeVerified: true,
      });

      onProfileCompleted(updated);
    } catch (err) {
      console.error('[ProfileSetupScreen] Error completing profile:', err);
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to complete profile setup. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const userEmail = currentUser.email || firebaseUser.email || '';
  const photoUrl = currentUser.avatarUrl || firebaseUser.photoURL;

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 flex flex-col justify-between px-4 py-6 sm:px-6 lg:px-8 transition-colors">
      {/* Top Navigation Header */}
      <header className="max-w-2xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <RiseLogo size={34} />
          <span className="font-display text-lg font-extrabold tracking-tight">Rise</span>
          <span className="ml-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[10px] font-bold tracking-wide uppercase">
            Setup Profile
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-xl text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
            title="Sign out and switch Google account"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Profile Setup Card */}
      <main className="max-w-2xl w-full mx-auto my-6">
        <div className="bg-white dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-xl shadow-zinc-200/40 dark:shadow-black/60 relative overflow-hidden">
          {/* Subtle Accent Glow */}
          <div
            className="absolute -top-24 -right-24 w-64 h-64 bg-gradient-to-br from-rose-500/20 via-pink-500/15 to-transparent rounded-full blur-3xl pointer-events-none"
            aria-hidden="true"
          />

          {/* Heading */}
          <div className="text-center sm:text-left space-y-2 mb-6">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Step 2 of 2 · Account Setup</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50">
              Set Up Your Creator Profile
            </h1>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Choose your unique creator @username and verify your details to complete account creation and start sharing moments on Rise.
            </p>
          </div>

          {/* Connected Google Account Chip */}
          <div className="mb-6 p-3.5 rounded-2xl bg-zinc-100/80 dark:bg-zinc-950/80 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={displayName || 'Google Profile'}
                  className="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-rose-500/20"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-rose-600 to-pink-500 text-white font-bold flex items-center justify-center shrink-0 text-sm">
                  {(displayName[0] || userEmail[0] || 'K').toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                  {displayName || 'Google User'}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {userEmail}
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold">
              <CheckCircle2 className="w-3 h-3" />
              <span>Google Verified</span>
            </div>
          </div>

          {/* Error Banner */}
          {submitError && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 flex items-start gap-3 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{submitError}</p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* 1. Full / Display Name */}
            <div>
              <label
                htmlFor="setup-display-name"
                className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
              >
                Full Name / Creator Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="setup-display-name"
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alex Morgan"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500 transition-all"
                />
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                This is the name shown on your profile header, posts, and comments.
              </p>
            </div>

            {/* 2. Unique Username */}
            <div>
              <label
                htmlFor="setup-username"
                className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
              >
                Choose Unique @username <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="setup-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={30}
                  value={username}
                  onChange={(e) => {
                    const cleaned = e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '');
                    setUsername(cleaned);
                  }}
                  placeholder="your_unique_username"
                  className={`w-full h-11 pl-10 pr-10 rounded-xl bg-zinc-50 dark:bg-zinc-950 border text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none transition-all ${
                    isUsernameReady
                      ? 'border-emerald-500 focus:ring-2 focus:ring-emerald-500'
                      : availabilityResult && !availabilityResult.available
                        ? 'border-red-500 focus:ring-2 focus:ring-red-500'
                        : 'border-zinc-200 dark:border-zinc-800 focus:ring-2 focus:ring-rose-500'
                  }`}
                />
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                  {isCheckingUsername ? (
                    <Loader2 className="w-4 h-4 text-zinc-400 animate-spin" />
                  ) : isUsernameReady ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : availabilityResult && !availabilityResult.available ? (
                    <AlertCircle className="w-4 h-4 text-red-500" />
                  ) : null}
                </div>
              </div>

              {/* Username Feedback Box */}
              <div className="mt-1.5">
                {isCheckingUsername ? (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin text-rose-500" />
                    <span>Checking @{cleanUsername} availability...</span>
                  </p>
                ) : isUsernameReady ? (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>@{cleanUsername} is available!</span>
                  </p>
                ) : availabilityResult && !availabilityResult.available ? (
                  <p className="text-[11px] text-red-600 dark:text-red-400 font-medium flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{availabilityResult.error}</span>
                  </p>
                ) : (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    3–30 characters. Lowercase letters, numbers, underscores (_), and dots (.).
                  </p>
                )}
              </div>
            </div>

            {/* 3. Mandatory 18+ Date of Birth */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="setup-dob"
                  className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                >
                  Date of Birth (18+ Verification) <span className="text-rose-500">*</span>
                </label>
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Required by Rise
                </span>
              </div>
              <div className="relative">
                <Calendar className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="setup-dob"
                  type="date"
                  required
                  min={minDate}
                  max={maxDate}
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-rose-500 transition-all"
                />
              </div>

              {/* Age Verification Feedback */}
              <div className="mt-1.5">
                {dateOfBirth ? (
                  isUnder18 ? (
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        Under 18: You are {calculatedAge} years old. Rise is strictly an 18+ creator community.
                      </span>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>
                        Age Verified: You are {calculatedAge} years old. You meet Rise&apos;s age requirement.
                      </span>
                    </div>
                  )
                ) : (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Your date of birth is kept private and used only to confirm 18+ eligibility.
                  </p>
                )}
              </div>
            </div>

            {/* 4. Mandatory 18+ Confirmation Checkbox */}
            <div className="p-3.5 rounded-2xl bg-zinc-100/60 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  required
                  checked={hasConfirmedAge}
                  onChange={(e) => setHasConfirmedAge(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-zinc-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                />
                <span className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  I certify that I am at least 18 years of age, the information provided is accurate, and I agree to Rise&apos;s Community Guidelines and Terms of Service.
                </span>
              </label>
            </div>

            {/* 5. Short Bio (Optional) */}
            <div>
              <label
                htmlFor="setup-bio"
                className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
              >
                Bio (Optional)
              </label>
              <textarea
                id="setup-bio"
                rows={2}
                maxLength={300}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share a short line about your photography, stories, or creative focus..."
                className="w-full p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500 transition-all resize-none"
              />
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={!isFormValid || isSubmitting}
                className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-pink-600 hover:from-red-500 hover:via-rose-500 hover:to-pink-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-rose-950/20 transition-all cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Profile &amp; Entering Rise...</span>
                  </>
                ) : (
                  <>
                    <span>Complete Setup &amp; Continue to Rise</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Exit note */}
          <p className="text-[11px] text-center text-zinc-500 dark:text-zinc-400 mt-4">
            If you close the app before saving, you can resume setup the next time you sign in.
          </p>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-2xl w-full mx-auto text-center text-xs text-zinc-400">
        Rise Social · Creator Community · 18+ Verified Platform
      </footer>
    </div>
  );
};
