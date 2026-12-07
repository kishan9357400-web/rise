import React, { useState } from 'react';
import { UserProfile } from '../types/rise';

interface AvatarProps {
  user?: Pick<UserProfile, 'displayName' | 'username' | 'avatarUrl' | 'avatarColor' | 'isOnline'>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  ring?: 'none' | 'unseen' | 'seen';
  showOnline?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-20 h-20 sm:w-24 sm:h-24 text-2xl',
};

export const Avatar: React.FC<AvatarProps> = ({
  user,
  size = 'md',
  ring = 'none',
  showOnline = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const name = user?.displayName || user?.username || 'R';
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join('');

  const ringWrapper =
    ring === 'unseen'
      ? 'p-[2.5px] bg-gradient-to-tr from-red-700 via-red-500 to-zinc-900 dark:to-red-400 rounded-full'
      : ring === 'seen'
        ? 'p-[2px] bg-zinc-300 dark:bg-zinc-700 rounded-full'
        : '';

  return (
    <div className={`relative inline-flex shrink-0 ${ringWrapper} ${className}`}>
      <div
        className={`${SIZE_MAP[size]} rounded-full overflow-hidden flex items-center justify-center font-display font-bold text-white select-none ${
          ring !== 'none' ? 'ring-2 ring-white dark:ring-zinc-950' : 'border border-zinc-200 dark:border-zinc-800'
        }`}
        style={{ backgroundColor: user?.avatarColor || '#DC2626' }}
      >
        {user?.avatarUrl && !imgFailed ? (
          <img
            src={user.avatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      {showOnline && user?.isOnline && (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-zinc-950"
        />
      )}
    </div>
  );
};
