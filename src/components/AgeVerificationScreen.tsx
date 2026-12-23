import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Lock,
  LogOut,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { ThemeMode, UserProfile } from '../types/rise';
import { RiseLogo } from './RiseLogo';

interface AgeVerificationScreenProps {
  currentUser: UserProfile;
  onAgeVerified: (dateOfBirth: string) => Promise<void> | void;
  onSignOut: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export function calculateAgeFromDob(dobString: string): number | null {
  if (!dobString) return null;
  const trimmed = dobString.trim();
  let year: number;
  let month: number;
  let day: number;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parts = trimmed.split('-');
    year = parseInt(parts[0], 10);
    month = parseInt(parts[1], 10);
    day = parseInt(parts[2], 10);
  } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
    const parts = trimmed.split('/');
    day = parseInt(parts[0], 10);
    month = parseInt(parts[1], 10);
    year = parseInt(parts[2], 10);
  } else {
    return null;
  }

  if (isNaN(year) || isNaN(month) || isNaN(day) || year < 1900) return null;
  const parsedDate = new Date(year, month - 1, day);
  if (
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() !== month - 1 ||
    parsedDate.getDate() !== day
  ) {
    return null;
  }

  const today = new Date();
  if (parsedDate.getTime() > today.getTime()) return null;

  let age = today.getFullYear() - year;
  const m = today.getMonth() + 1 - month;
  if (m < 0 || (m === 0 && today.getDate() < day)) {
    age--;
  }
  return age;
}

export const AgeVerificationScreen: React.FC<AgeVerificationScreenProps> = ({
  currentUser,
  onAgeVerified,
  onSignOut,
  theme,
  onToggleTheme,
}) => {
  const [dob, setDob] = useState('');
  const [hasConfirmedAgreement, setHasConfirmedAgreement] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const calculatedAge = calculateAgeFromDob(dob);
  const isUnder18 = calculatedAge !== null && calculatedAge < 18;
  const isEligible = calculatedAge !== null && calculatedAge >= 18;

  const today = new Date();
  const maxDate = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    .toISOString()
    .split('T')[0];
  const minDate = new Date(today.getFullYear() - 110, 0, 1)
    .toISOString()
    .split('T')[0];

  const handleConfirmAge = async () => {
    if (!dob) {
      setError('Please select your Date of Birth.');
      return;
    }
    if (calculatedAge === null || calculatedAge < 18) {
      setError('You must be at least 18 years old to access Rise.');
      return;
    }
    if (!hasConfirmedAgreement) {
      setError('Please check the confirmation box to verify your age.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await onAgeVerified(dob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete age verification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 flex flex-col justify-between px-4 py-6 sm:px-6 lg:px-8 transition-colors">
      {/* Top Header Bar */}
      <div className="max-w-4xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <RiseLogo size={34} />
          <span className="font-display text-lg font-extrabold tracking-tight">Rise</span>
          <span className="ml-1.5 px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/80 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-[10px] font-bold tracking-wide uppercase">
            18+ Only
          </span>
        </div>
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Main Age Verification Card */}
      <div className="max-w-md w-full mx-auto my-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-xl">
        {/* Brand Icon & Heading */}
        <div className="flex flex-col items-center text-center mb-6">
          <RiseLogo size={64} showGlow={true} className="mb-3.5 shadow-lg rounded-2xl" />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-semibold mb-2">
            <Lock className="w-3.5 h-3.5" />
            <span>Age-Restricted Community</span>
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">
            18+ Age Verification
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 max-w-sm leading-relaxed">
            Rise is exclusively for adults aged 18 and older. Please enter your Date of Birth to verify
            your age before accessing posts, reels, and direct messages.
          </p>
        </div>

        {/* User Identity Pill */}
        <div className="mb-5 px-3.5 py-2.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/60 flex items-center justify-between gap-3 text-xs">
          <div className="min-w-0 flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-red-600 text-white font-bold flex items-center justify-center shrink-0 text-xs">
              {currentUser.displayName ? currentUser.displayName[0].toUpperCase() : 'U'}
            </div>
            <div className="truncate">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {currentUser.displayName || 'Rise Creator'}
              </p>
              <p className="text-zinc-500 dark:text-zinc-400 truncate">@{currentUser.username}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline shrink-0 cursor-pointer"
          >
            Switch Account
          </button>
        </div>

        {/* Date of Birth Input Field */}
        <div className="space-y-4">
          <div>
            <label
              htmlFor="rise-dob-input"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Date of Birth <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="rise-dob-input"
                type="date"
                value={dob}
                max={maxDate}
                min={minDate}
                onChange={(e) => {
                  setDob(e.target.value);
                  setError('');
                }}
                className="w-full h-12 pl-10 pr-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-950 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-red-600 transition-colors"
                aria-describedby="dob-helper"
                required
              />
            </div>
            <p id="dob-helper" className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">
              Used strictly for age verification and community safety compliance.
            </p>
          </div>

          {/* Under 18: Strict Block Message */}
          {isUnder18 && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 space-y-2 animate-in fade-in duration-200"
            >
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
                <h3 className="font-display text-sm font-bold">18+ Only — Access Restricted</h3>
              </div>
              <p className="text-xs leading-relaxed text-red-700 dark:text-red-300">
                You must be at least 18 years old to join and use Rise. Based on the Date of Birth
                provided, your calculated age is{' '}
                <span className="font-bold underline">{calculatedAge} years old</span>.
                Access to the application is strictly prohibited for minors.
              </p>
            </div>
          )}

          {/* 18 or older: Eligible Message & Checkbox */}
          {isEligible && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <h3 className="font-display text-sm font-bold">Age Verified ({calculatedAge} years old)</h3>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    You meet the age requirement for Rise.
                  </p>
                </div>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer pt-1 border-t border-emerald-200/60 dark:border-emerald-900/60">
                <input
                  type="checkbox"
                  checked={hasConfirmedAgreement}
                  onChange={(e) => setHasConfirmedAgreement(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <span className="text-xs text-emerald-900 dark:text-emerald-100 font-medium leading-snug">
                  I certify that the date of birth entered above is accurate, that I am at least 18
                  years of age, and that I agree to Rise&apos;s Community Standards and Terms.
                </span>
              </label>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Primary Action Button */}
          <div className="pt-2 space-y-2.5">
            <button
              type="button"
              onClick={handleConfirmAge}
              disabled={!isEligible || !hasConfirmedAgreement || isSubmitting}
              className={`w-full h-12 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                isEligible && hasConfirmedAgreement && !isSubmitting
                  ? 'bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white shadow-md'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500 cursor-not-allowed opacity-75'
              }`}
            >
              {isSubmitting ? (
                <span>Verifying...</span>
              ) : isUnder18 ? (
                <span>Blocked: Under 18</span>
              ) : (
                <>
                  <span>Continue to Rise</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {/* Exit / Sign Out Button */}
            <button
              type="button"
              onClick={onSignOut}
              className="w-full h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out &amp; Exit</span>
            </button>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="max-w-md w-full mx-auto text-center text-xs text-zinc-400 dark:text-zinc-600">
        Rise 18+ Creator Safety &amp; Age Gate Compliance
      </footer>
    </div>
  );
};
