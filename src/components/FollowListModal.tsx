import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Lock, Search, UserCheck, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { dbService } from '../services/dbService';
import { UserProfile } from '../types/rise';
import { Avatar } from './Avatar';
import { VerifiedBadge, isUserAdmin } from './VerifiedBadge';

interface FollowListModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUser: UserProfile | null;
  listType: 'followers' | 'following';
  allUsers: UserProfile[];
  currentUser: UserProfile;
  onToggleFollow: (user: UserProfile) => void;
  onRequestFollow?: (user: UserProfile) => void;
  onCancelFollowRequest?: (user: UserProfile) => void;
  onRemoveFollower?: (user: UserProfile) => Promise<void> | void;
  onOpenProfile: (userId: string) => void;
}

export const FollowListModal: React.FC<FollowListModalProps> = ({
  isOpen,
  onClose,
  targetUser,
  listType,
  allUsers,
  currentUser,
  onToggleFollow,
  onRequestFollow,
  onCancelFollowRequest,
  onRemoveFollower,
  onOpenProfile,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [userIds, setUserIds] = useState<string[]>([]);
  const [fetchedUsers, setFetchedUsers] = useState<Record<string, UserProfile>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [removingId, setRemovingId] = useState<string | null>(null);

  const knownUsersRef = useRef<Set<string>>(new Set());
  knownUsersRef.current = new Set([
    ...allUsers.map((u) => u.id),
    ...Object.keys(fetchedUsers),
  ]);

  const isSelf = targetUser ? targetUser.id === currentUser.id : false;
  const isTargetPrivate = Boolean(targetUser?.isPrivate);
  const isAllowedToView =
    isSelf ||
    !isTargetPrivate ||
    Boolean(targetUser?.isFollowing) ||
    isUserAdmin(currentUser);

  useEffect(() => {
    if (!isOpen || !targetUser || !isAllowedToView) {
      setUserIds([]);
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setFetchError('');
    setSearchQuery('');

    const unsubscribe = dbService.subscribeFollowList(
      targetUser.id,
      listType,
      async (ids) => {
        if (!isMounted) return;
        setUserIds(ids);

        const missingIds = ids.filter((id) => !knownUsersRef.current.has(id));
        if (missingIds.length > 0) {
          try {
            const loaded = await dbService.fetchUsersByIds(missingIds, currentUser.id);
            if (isMounted && loaded.length > 0) {
              setFetchedUsers((prev) => {
                const next = { ...prev };
                for (const u of loaded) {
                  next[u.id] = u;
                }
                return next;
              });
            }
          } catch (err) {
            console.warn('Failed to fetch missing follow list profiles:', err);
          }
        }
        if (isMounted) setIsLoading(false);
      },
      (err) => {
        if (isMounted) {
          console.warn('Failed to subscribe to follow list:', err);
          setFetchError('Unable to load follow list.');
          setIsLoading(false);
        }
      }
    );

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [isOpen, targetUser?.id, listType, isAllowedToView, currentUser.id]);

  const matchedUsers = useMemo(() => {
    if (!isOpen || !targetUser) return [];

    const userMap = new Map<string, UserProfile>();
    for (const u of Object.values(fetchedUsers)) {
      userMap.set(u.id, u);
    }
    for (const u of allUsers) {
      userMap.set(u.id, u);
    }

    const baseList: UserProfile[] = userIds
      .map((id) => userMap.get(id))
      .filter((u): u is UserProfile => Boolean(u))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;

    return baseList.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.bio && u.bio.toLowerCase().includes(q))
    );
  }, [allUsers, fetchedUsers, isOpen, searchQuery, targetUser, userIds]);

  const handleRemove = async (u: UserProfile) => {
    if (!onRemoveFollower || removingId) return;
    setRemovingId(u.id);
    setUserIds((prev) => prev.filter((id) => id !== u.id));
    try {
      await onRemoveFollower(u);
    } catch {
      setUserIds((prev) => (prev.includes(u.id) ? prev : [...prev, u.id]));
    } finally {
      setRemovingId(null);
    }
  };

  if (!isOpen || !targetUser) return null;

  const displayTotalCount = isLoading
    ? listType === 'followers'
      ? targetUser.followersCount
      : targetUser.followingCount
    : userIds.length;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[85vh] sm:max-w-md bg-white dark:bg-zinc-900 sm:border border-zinc-200 dark:border-zinc-800 sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50 capitalize truncate">
                {listType}
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs font-bold tabular-nums text-zinc-700 dark:text-zinc-300">
                {displayTotalCount.toLocaleString()}
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              @{targetUser.username}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Private account lock */}
        {!isAllowedToView ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <p className="font-display font-bold text-base text-zinc-950 dark:text-zinc-50">
              This Account is Private
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
              Follow @{targetUser.username} to view their {listType} list.
            </p>
          </div>
        ) : (
          <>
            {/* Search Bar */}
            <div className="p-4 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${listType}...`}
                  className="w-full h-10 pl-10 pr-4 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-transparent focus:border-zinc-300 dark:focus:border-zinc-700 text-xs text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none"
                />
              </div>
            </div>

            {/* List Body */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/60 p-2 sm:p-3">
              {isLoading ? (
                <div className="space-y-2 p-2" aria-label={`Loading ${listType}`}>
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="px-3 py-2.5 rounded-2xl flex items-center justify-between gap-3 animate-pulse"
                    >
                      <div className="flex items-center gap-3 flex-1">
                        <div className="w-11 h-11 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <div className="h-3.5 w-28 bg-zinc-200 dark:bg-zinc-800 rounded" />
                          <div className="h-3 w-20 bg-zinc-100 dark:bg-zinc-800/70 rounded" />
                        </div>
                      </div>
                      <div className="h-8 w-20 rounded-xl bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                    </div>
                  ))}
                </div>
              ) : fetchError ? (
                <div className="py-10 text-center text-xs text-red-500 font-medium">
                  {fetchError}
                </div>
              ) : matchedUsers.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto">
                    <Users className="w-5 h-5" />
                  </div>
                  <p className="font-display font-semibold text-sm text-zinc-950 dark:text-zinc-50">
                    {searchQuery
                      ? 'No matching creators'
                      : listType === 'followers'
                        ? 'No followers yet'
                        : 'Not following anyone yet'}
                  </p>
                  <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                    {searchQuery
                      ? 'Try searching with a different username or display name.'
                      : listType === 'followers'
                        ? 'When people follow this profile, they will appear here.'
                        : 'Creators followed by this profile will be listed here.'}
                  </p>
                </div>
              ) : (
                matchedUsers.map((u) => {
                  const isViewer = u.id === currentUser.id;
                  const isFollowingUser = Boolean(u.isFollowing);
                  const isPending = Boolean(u.hasPendingFollowRequest);
                  const isAdminTarget = isUserAdmin(u);
                  const showRemoveButton = isSelf && listType === 'followers' && !isViewer && Boolean(onRemoveFollower);

                  return (
                    <div
                      key={u.id}
                      className="px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile(u.id);
                        }}
                        className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer group"
                      >
                        <Avatar user={u} size="md" showOnline />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate group-hover:underline">
                              {u.displayName}
                            </p>
                            <VerifiedBadge user={u} size="xs" />
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            @{u.username}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isViewer && !isAdminTarget && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isFollowingUser) {
                                onToggleFollow(u);
                              } else if (isPending) {
                                onCancelFollowRequest?.(u);
                              } else if (u.isPrivate && u.requireFollowApproval !== false && onRequestFollow) {
                                onRequestFollow(u);
                              } else {
                                onToggleFollow(u);
                              }
                            }}
                            className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer ${
                              isFollowingUser
                                ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                                : isPending
                                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60'
                                  : 'bg-red-600 hover:bg-red-700 text-white'
                            }`}
                          >
                            {isFollowingUser ? (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>Following</span>
                              </>
                            ) : isPending ? (
                              <span>Requested</span>
                            ) : (
                              <>
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>
                                  {u.isPrivate && u.requireFollowApproval !== false
                                    ? 'Request'
                                    : isSelf && listType === 'followers'
                                      ? 'Follow back'
                                      : 'Follow'}
                                </span>
                              </>
                            )}
                          </button>
                        )}

                        {showRemoveButton && (
                          <button
                            type="button"
                            disabled={removingId === u.id}
                            onClick={() => void handleRemove(u)}
                            aria-label={`Remove @${u.username} from followers`}
                            className="min-h-[34px] px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 flex items-center gap-1 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {removingId === u.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserMinus className="w-3.5 h-3.5" />
                            )}
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
