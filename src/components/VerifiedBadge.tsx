import React, { useId } from 'react';
import { UserProfile, VerificationTick } from '../types/rise';

export type BadgeUserLike = Partial<UserProfile>;
export type { VerificationTick };

export const ADMIN_EMAIL = 'kishan9357400@gmail.com';
export const OWNER_EMAIL = ADMIN_EMAIL;
export const KNOWN_OWNER_UIDS = new Set(['1JwtT5PuQzcKnnK6sW23LrAUSoH3']);

export function isMainAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.toLowerCase().trim() === ADMIN_EMAIL;
}

export function isUserAdmin(user?: BadgeUserLike | null): boolean {
  if (!user) return false;
  const isMainAdmin = isMainAdminEmail(user.email);
  if (isMainAdmin) return true;
  if (user.id && KNOWN_OWNER_UIDS.has(user.id)) return true;
  if ((user as { isOwner?: boolean }).isOwner === true) return true;
  return false;
}

export function hasUserSilverTick(user?: BadgeUserLike | null): boolean {
  if (!user || isUserAdmin(user)) return false;
  return Boolean(user.silverTick || user.verificationTick === 'silver');
}

export function hasUserBlueTick(user?: BadgeUserLike | null): boolean {
  if (!user || isUserAdmin(user) || hasUserSilverTick(user)) return false;
  if (user.verificationTick === 'blue') return true;
  if (user.verificationTick === 'none') return false;
  return Boolean(user.blueTick !== undefined ? user.blueTick : (user.isVerified && !user.isAdmin));
}

export function getUserVerificationTick(user?: BadgeUserLike | null): VerificationTick {
  if (!user || isUserAdmin(user)) return 'none';
  if (hasUserSilverTick(user)) return 'silver';
  if (hasUserBlueTick(user)) return 'blue';
  return 'none';
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-[18px] h-[18px]',
  lg: 'w-5 h-5',
};

const SEAL_PATH =
  'M12 1.5l2.38 1.9 2.98-.47 1.24 2.75 2.75 1.24-.47 2.98L22.5 12l-1.9 2.38.47 2.98-2.75 1.24-1.24 2.75-2.98-.47L12 22.5l-2.38-1.9-2.98.47-1.24-2.75-2.75-1.24.47-2.98L1.5 12l1.9-2.38-.47-2.98 2.75-1.24 1.24-2.75 2.98.47L12 1.5z';

export const GoldTickIcon: React.FC<{ size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string }> = ({
  size = 'sm',
  className = '',
}) => {
  const gradId = useId();
  const shineId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      aria-label="Verified Admin"
      role="img"
      className={`${SIZE_CLASSES[size]} shrink-0 inline-block ${className}`}
      style={{
        filter:
          'drop-shadow(0 0 6px rgba(255, 215, 0, 0.78)) drop-shadow(0 0 2px rgba(255, 165, 0, 0.95))',
      }}
    >
      <title>Verified Admin</title>
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF078" />
          <stop offset="35%" stopColor="#FFD700" />
          <stop offset="75%" stopColor="#FFB000" />
          <stop offset="100%" stopColor="#FFA500" />
        </linearGradient>
        <linearGradient id={shineId} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={SEAL_PATH} fill={`url(#${gradId})`} />
      <path d={SEAL_PATH} fill={`url(#${shineId})`} />
      <path
        d="M8.6 12.2l2.25 2.25 4.75-4.95"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const SilverTickIcon: React.FC<{ size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string }> = ({
  size = 'sm',
  className = '',
}) => {
  const baseGradId = useId();
  const shineGradId = useId();
  const rimGradId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      aria-label="Silver Verified (VIP)"
      role="img"
      className={`${SIZE_CLASSES[size]} shrink-0 inline-block ${className}`}
      style={{
        filter:
          'drop-shadow(0 0 5px rgba(226, 232, 240, 0.85)) drop-shadow(0 1px 2px rgba(51, 65, 85, 0.45))',
      }}
    >
      <title>Silver Verified (VIP)</title>
      <defs>
        <linearGradient id={baseGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="28%" stopColor="#CBD5E1" />
          <stop offset="52%" stopColor="#94A3B8" />
          <stop offset="76%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id={shineGradId} x1="12%" y1="0%" x2="88%" y2="85%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
          <stop offset="38%" stopColor="#FFFFFF" stopOpacity="0.18" />
          <stop offset="60%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="85%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={rimGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#64748B" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#334155" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <path
        d={SEAL_PATH}
        fill={`url(#${baseGradId})`}
        stroke={`url(#${rimGradId})`}
        strokeWidth="0.7"
      />
      <path d={SEAL_PATH} fill={`url(#${shineGradId})`} />
      {/* Subtle platinum specular glint at top-right crest */}
      <circle cx="16.2" cy="7.1" r="0.85" fill="#FFFFFF" fillOpacity="0.92" />
      <path
        d="M8.6 12.2l2.25 2.25 4.75-4.95"
        fill="none"
        stroke="#0F172A"
        strokeOpacity="0.28"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.6 12.2l2.25 2.25 4.75-4.95"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const BlueTickIcon: React.FC<{ size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string }> = ({
  size = 'sm',
  className = '',
}) => {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      aria-label="Blue Verified"
      role="img"
      className={`${SIZE_CLASSES[size]} shrink-0 inline-block ${className}`}
    >
      <title>Blue Verified</title>
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#1D9BF0" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <path d={SEAL_PATH} fill={`url(#${gradId})`} />
      <path
        d="M8.6 12.2l2.25 2.25 4.75-4.95"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

interface VerifiedBadgeProps {
  user?: BadgeUserLike | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  user,
  size = 'sm',
  className = '',
}) => {
  if (isUserAdmin(user)) {
    return <GoldTickIcon size={size} className={className} />;
  }
  if (hasUserSilverTick(user)) {
    return <SilverTickIcon size={size} className={className} />;
  }
  if (hasUserBlueTick(user)) {
    return <BlueTickIcon size={size} className={className} />;
  }
  return null;
};
