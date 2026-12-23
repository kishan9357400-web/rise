import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { UserProfile } from '../types/rise';

export type DpPreviewUser = Partial<UserProfile> & {
  id?: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  avatarColor?: string;
  bio?: string;
  badge?: string;
  isVerified?: boolean;
  isAdmin?: boolean;
  blueTick?: boolean;
  silverTick?: boolean;
  verificationTick?: UserProfile['verificationTick'];
  isPrivate?: boolean;
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  isFollowing?: boolean;
  hasPendingFollowRequest?: boolean;
  isOnline?: boolean;
};

interface DpPreviewContextValue {
  activeUser: DpPreviewUser | null;
  isOpen: boolean;
  openPreview: (user: DpPreviewUser) => void;
  closePreview: () => void;
  bindLongPress: (user?: DpPreviewUser) => {
    onPointerDown: (e: React.PointerEvent) => void;
    onPointerUp: (e: React.PointerEvent) => void;
    onPointerCancel: (e: React.PointerEvent) => void;
    onPointerMove: (e: React.PointerEvent) => void;
    onContextMenu: (e: React.MouseEvent) => void;
    onClickCapture?: (e: React.MouseEvent) => void;
  };
}

const DpPreviewContext = createContext<DpPreviewContextValue | null>(null);

let globalSuppressClickUntil = 0;

export function shouldSuppressClickAfterLongPress(): boolean {
  return Date.now() < globalSuppressClickUntil;
}

export const DpPreviewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeUser, setActiveUser] = useState<DpPreviewUser | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const didTriggerRef = useRef(false);

  const openPreview = useCallback((user: DpPreviewUser) => {
    if (!user || (!user.id && !user.username && !user.displayName)) return;
    setActiveUser(user);
    setIsOpen(true);
  }, []);

  const closePreview = useCallback(() => {
    setIsOpen(false);
    setActiveUser(null);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const bindLongPress = useCallback(
    (user?: DpPreviewUser) => {
      const handlePointerDown = (e: React.PointerEvent) => {
        if (!user || e.button !== 0) return;
        clearTimer();
        didTriggerRef.current = false;
        startPosRef.current = { x: e.clientX, y: e.clientY };

        timerRef.current = window.setTimeout(() => {
          didTriggerRef.current = true;
          globalSuppressClickUntil = Date.now() + 450;
          try {
            if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
              navigator.vibrate(20);
            }
          } catch {
            // ignore
          }
          openPreview(user);
        }, 420);
      };

      const handlePointerMove = (e: React.PointerEvent) => {
        if (!startPosRef.current) return;
        const dist = Math.hypot(
          e.clientX - startPosRef.current.x,
          e.clientY - startPosRef.current.y
        );
        if (dist > 10) {
          clearTimer();
          startPosRef.current = null;
        }
      };

      const handlePointerUp = () => {
        clearTimer();
        startPosRef.current = null;
        if (didTriggerRef.current) {
          globalSuppressClickUntil = Date.now() + 450;
        }
      };

      const handlePointerCancel = () => {
        clearTimer();
        startPosRef.current = null;
      };

      const handleContextMenu = (e: React.MouseEvent) => {
        if (didTriggerRef.current) {
          e.preventDefault();
        }
      };

      const handleClickCapture = (e: React.MouseEvent) => {
        if (shouldSuppressClickAfterLongPress() || didTriggerRef.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      };

      return {
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerCancel,
        onContextMenu: handleContextMenu,
        onClickCapture: handleClickCapture,
      };
    },
    [clearTimer, openPreview]
  );

  const contextValue = useMemo<DpPreviewContextValue>(
    () => ({
      activeUser,
      isOpen,
      openPreview,
      closePreview,
      bindLongPress,
    }),
    [activeUser, isOpen, openPreview, closePreview, bindLongPress]
  );

  return (
    <DpPreviewContext.Provider value={contextValue}>
      {children}
    </DpPreviewContext.Provider>
  );
};

export function useOptionalDpPreview(): DpPreviewContextValue | null {
  return useContext(DpPreviewContext);
}

export function useDpPreview(): DpPreviewContextValue {
  const ctx = useContext(DpPreviewContext);
  if (!ctx) {
    throw new Error('useDpPreview must be used within a DpPreviewProvider');
  }
  return ctx;
}
