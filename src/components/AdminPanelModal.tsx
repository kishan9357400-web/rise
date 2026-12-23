import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Ban, Loader2, Search, ShieldCheck, Users, X } from 'lucide-react';
import { dbService } from '../services/dbService';
import { UserProfile, VerificationTick } from '../types/rise';
import { Avatar } from './Avatar';
import {
  BlueTickIcon,
  GoldTickIcon,
  SilverTickIcon,
  VerifiedBadge,
  getUserVerificationTick,
  isUserAdmin,
} from './VerifiedBadge';

interface AdminPanelModalProps {
  isOpen: boolean;
  currentUser: UserProfile;
  users: UserProfile[];
  onClose: () => void;
  onSetVerificationTick: (targetUser: UserProfile, tick: VerificationTick) => Promise<void>;
  busyUserId?: string | null;
  error?: string;
  onOpenUserProfile?: (userId: string) => void;
  onOpenFollowList?: (user: UserProfile, listType: 'followers' | 'following') => void;
}

type TickFilter = 'all' | 'silver' | 'blue' | 'none';

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  currentUser,
  users,
  onClose,
  onSetVerificationTick,
  busyUserId = null,
  error = '',
  onOpenUserProfile,
  onOpenFollowList,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<TickFilter>('all');
  const [exactCountsMap, setExactCountsMap] = useState<
    Record<string, { followersCount: number; followingCount: number }>
  >({});
  const [isSyncingCounts, setIsSyncingCounts] = useState(false);

  const allRegisteredUsers = useMemo(() => {
    const map = new Map<string, UserProfile>();
    map.set(currentUser.id, currentUser);
    for (const u of users) {
      map.set(u.id, u);
    }
    return Array.from(map.values())
      .map((u) => {
        const exact = exactCountsMap[u.id];
        if (!exact) return u;
        return {
          ...u,
          followersCount: exact.followersCount,
          followingCount: exact.followingCount,
        };
      })
      .sort((a, b) => {
        const aAdmin = isUserAdmin(a) ? 0 : 1;
        const bAdmin = isUserAdmin(b) ? 0 : 1;
        if (aAdmin !== bAdmin) return aAdmin - bAdmin;
        return a.username.localeCompare(b.username);
      });
  }, [currentUser, exactCountsMap, users]);

  useEffect(() => {
    if (!isOpen || !isUserAdmin(currentUser)) return;
    const ids = Array.from(new Set([currentUser.id, ...users.map((u) => u.id)]));
    if (ids.length === 0) return;

    let active = true;
    setIsSyncingCounts(true);

    void dbService
      .fetchExactFollowCountsForUsers(ids)
      .then((counts) => {
        if (!active) return;
        setExactCountsMap(counts);

        const userLookup = new Map<string, UserProfile>();
        userLookup.set(currentUser.id, currentUser);
        for (const u of users) userLookup.set(u.id, u);

        // Reconcile any drifted counts on Firestore user docs
        for (const [uid, exact] of Object.entries(counts)) {
          const existing = userLookup.get(uid);
          if (!existing) continue;
          const patch: { followersCount?: number; followingCount?: number } = {};
          if (existing.followersCount !== exact.followersCount) {
            patch.followersCount = exact.followersCount;
          }
          if (existing.followingCount !== exact.followingCount) {
            patch.followingCount = exact.followingCount;
          }
          if (patch.followersCount !== undefined || patch.followingCount !== undefined) {
            void dbService.reconcileFollowCounts(uid, patch);
          }
        }
      })
      .finally(() => {
        if (active) setIsSyncingCounts(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, currentUser.id, users.length]);

  const counts = useMemo(() => {
    let silver = 0;
    let blue = 0;
    let none = 0;
    for (const u of allRegisteredUsers) {
      const t = getUserVerificationTick(u);
      if (t === 'silver') silver += 1;
      else if (t === 'blue') blue += 1;
      else if (!isUserAdmin(u)) none += 1;
    }
    return { total: allRegisteredUsers.length, silver, blue, none };
  }, [allRegisteredUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRegisteredUsers.filter((u) => {
      const tick = getUserVerificationTick(u);
      if (filter === 'silver' && tick !== 'silver') return false;
      if (filter === 'blue' && tick !== 'blue') return false;
      if (filter === 'none' && (tick !== 'none' || isUserAdmin(u))) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [allRegisteredUsers, filter, searchQuery]);

  if (!isOpen || !isUserAdmin(currentUser)) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin Panel"
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full h-[90dvh] sm:h-auto sm:max-h-[88vh] sm:max-w-2xl bg-zinc-50 dark:bg-zinc-950 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <GoldTickIcon size="md" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-950 dark:text-zinc-50 truncate">
                  Manage Users
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/40 text-[10px] font-bold uppercase tracking-wider">
                  Admin
                </span>
                {isSyncingCounts && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400 shrink-0" />
                )}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                All registered users, live follower counts &amp; verification badges
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admin Panel"
            className="min-h-[38px] min-w-[38px] rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Summary Stats */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <Users className="w-3.5 h-3.5 text-zinc-400" />
                <span>Total Users</span>
              </div>
              <p className="font-display text-lg font-extrabold tabular-nums text-zinc-950 dark:text-zinc-50 mt-0.5">
                {counts.total}
              </p>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-sky-200/70 dark:border-sky-900/50 rounded-2xl p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                <BlueTickIcon size="xs" />
                <span>Blue Tick</span>
              </div>
              <p className="font-display text-lg font-extrabold tabular-nums text-zinc-950 dark:text-zinc-50 mt-0.5">
                {counts.blue}
              </p>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-slate-300 dark:border-slate-700 rounded-2xl p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                <SilverTickIcon size="xs" />
                <span>Silver VIP</span>
              </div>
              <p className="font-display text-lg font-extrabold tabular-nums text-zinc-950 dark:text-zinc-50 mt-0.5">
                {counts.silver}
              </p>
            </div>
          </div>

          {/* Search & Filter Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search users by @username or name..."
                className="w-full h-10 pl-10 pr-9 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear user search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'silver', label: 'Silver VIP' },
                  { id: 'blue', label: 'Blue Tick' },
                  { id: 'none', label: 'None' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab.id
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Users List */}
          {filteredUsers.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center">
              <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                No matching users found
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Try clearing the search query or switching the verification filter.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredUsers.map((user) => {
                const activeTick = getUserVerificationTick(user);
                const isBusy = busyUserId === user.id;
                const isAdminRow = isUserAdmin(user);

                return (
                  <div
                    key={user.id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenUserProfile) {
                            onClose();
                            onOpenUserProfile(user.id);
                          }
                        }}
                        className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                      >
                        <Avatar user={user} size="md" showOnline />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate group-hover:underline">
                              {user.displayName}
                            </span>
                            <VerifiedBadge user={user} size="sm" />
                            {user.id === currentUser.id && (
                              <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                                You
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            @{user.username}
                            <span className="mx-1.5">·</span>
                            <span
                              className={
                                isAdminRow
                                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                  : activeTick === 'silver'
                                    ? 'text-slate-700 dark:text-slate-200 font-semibold'
                                    : activeTick === 'blue'
                                      ? 'text-sky-600 dark:text-sky-400 font-semibold'
                                      : 'text-zinc-400'
                              }
                            >
                              {isAdminRow
                                ? 'Owner · Admin'
                                : activeTick === 'silver'
                                  ? 'Silver VIP Verified'
                                  : activeTick === 'blue'
                                    ? 'Blue Verified'
                                    : 'Unverified'}
                            </span>
                          </p>
                        </div>
                      </button>

                      {/* Accurate Followers / Following / Posts row */}
                      <div className="pl-14 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-600 dark:text-zinc-300 tabular-nums">
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenFollowList) {
                              onClose();
                              onOpenFollowList(user, 'followers');
                            }
                          }}
                          className={`font-semibold ${
                            onOpenFollowList ? 'hover:text-red-600 hover:underline cursor-pointer' : ''
                          }`}
                        >
                          {user.followersCount.toLocaleString()}{' '}
                          {user.followersCount === 1 ? 'follower' : 'followers'}
                        </button>
                        <span className="text-zinc-300 dark:text-zinc-700">·</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenFollowList) {
                              onClose();
                              onOpenFollowList(user, 'following');
                            }
                          }}
                          className={
                            onOpenFollowList ? 'hover:text-red-600 hover:underline cursor-pointer' : ''
                          }
                        >
                          {user.followingCount.toLocaleString()} following
                        </button>
                        <span className="text-zinc-300 dark:text-zinc-700">·</span>
                        <span>{user.postsCount.toLocaleString()} posts</span>
                      </div>
                    </div>

                    {isAdminRow ? (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs font-bold text-amber-700 dark:text-amber-300 shrink-0 self-start sm:self-auto">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Owner / Admin</span>
                      </div>
                    ) : (
                      /* Mutually Exclusive 3-State Tick Switcher */
                      <div
                        role="radiogroup"
                        aria-label={`Verification tick for @${user.username}`}
                        className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shrink-0 self-start sm:self-auto"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={activeTick === 'none'}
                          disabled={isBusy}
                          onClick={() => {
                            if (activeTick !== 'none') {
                              void onSetVerificationTick(user, 'none');
                            }
                          }}
                          className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                            activeTick === 'none'
                              ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>None</span>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={activeTick === 'blue'}
                          disabled={isBusy}
                          onClick={() => {
                            if (activeTick !== 'blue') {
                              void onSetVerificationTick(user, 'blue');
                            }
                          }}
                          className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                            activeTick === 'blue'
                              ? 'bg-sky-600 text-white shadow-sm'
                              : 'text-zinc-600 dark:text-zinc-300 hover:bg-sky-500/10 hover:text-sky-600 dark:hover:text-sky-400'
                          }`}
                        >
                          {isBusy && activeTick !== 'blue' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <BlueTickIcon size="xs" />
                          )}
                          <span>Blue</span>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={activeTick === 'silver'}
                          disabled={isBusy}
                          onClick={() => {
                            if (activeTick !== 'silver') {
                              void onSetVerificationTick(user, 'silver');
                            }
                          }}
                          className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                            activeTick === 'silver'
                              ? 'bg-gradient-to-r from-slate-700 via-slate-600 to-slate-800 text-white shadow-sm ring-1 ring-slate-300/60'
                              : 'text-zinc-600 dark:text-zinc-300 hover:bg-slate-500/15 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <SilverTickIcon size="xs" />
                          <span>Silver</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
