import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type PermissionKey = 'camera' | 'microphone' | 'location' | 'contacts' | 'storage';

export type PermissionState = 'granted' | 'denied' | 'prompt';

export interface PermissionDetails {
  key: PermissionKey;
  name: string;
  description: string;
  usage: string;
  status: PermissionState;
}

export interface AllowAllPermissionsHandlers {
  requestCamera?: () => Promise<boolean> | boolean;
  requestMicrophone?: () => Promise<boolean> | boolean;
  requestLocation?: () => Promise<boolean> | boolean;
}

export interface AllowAllPermissionsResult {
  camera: boolean;
  microphone: boolean;
  location: boolean;
}

export async function handleAllowAllPermissions({
  requestCamera,
  requestMicrophone,
  requestLocation,
}: AllowAllPermissionsHandlers): Promise<AllowAllPermissionsResult> {
  const results = await Promise.allSettled([
    requestCamera?.(),
    requestMicrophone?.(),
    requestLocation?.(),
  ]);

  return {
    camera: results[0]?.status === 'fulfilled' ? Boolean(results[0].value) : false,
    microphone: results[1]?.status === 'fulfilled' ? Boolean(results[1].value) : false,
    location: results[2]?.status === 'fulfilled' ? Boolean(results[2].value) : false,
  };
}

export interface PermissionsContextValue {
  permissions: Record<PermissionKey, PermissionState>;
  isBlockedModalOpen: boolean;
  blockedPermissionKey: PermissionKey | null;
  requestPermission: (key: PermissionKey, options?: { silent?: boolean }) => Promise<boolean>;
  requestCamera: (options?: { silent?: boolean }) => Promise<boolean>;
  requestMicrophone: (options?: { silent?: boolean }) => Promise<boolean>;
  requestLocation: (options?: { silent?: boolean }) => Promise<boolean>;
  requestStorage: (options?: { silent?: boolean }) => Promise<boolean>;
  requestContacts: (options?: { silent?: boolean }) => Promise<boolean>;
  requestAllPermissions: () => Promise<Record<PermissionKey, PermissionState>>;
  setPermissionStateManually: (key: PermissionKey, state: PermissionState) => void;
  openBlockedHelp: (key: PermissionKey) => void;
  closeBlockedHelp: () => void;
  refreshPermissions: () => Promise<void>;
}

const STORAGE_KEY = 'rise_app_permissions_v1';

const PERMISSION_KEYS: PermissionKey[] = ['camera', 'microphone', 'location', 'contacts', 'storage'];

const DEFAULT_PERMISSIONS: Record<PermissionKey, PermissionState> = {
  camera: 'prompt',
  microphone: 'prompt',
  location: 'prompt',
  contacts: 'prompt',
  storage: 'prompt',
};

function isPermissionState(val: unknown): val is PermissionState {
  return val === 'granted' || val === 'denied' || val === 'prompt';
}

function sanitizePermissionsRecord(
  raw: unknown,
  fallback: Record<PermissionKey, PermissionState> = DEFAULT_PERMISSIONS
): Record<PermissionKey, PermissionState> {
  const next: Record<PermissionKey, PermissionState> = { ...fallback };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return next;
  }
  const obj = raw as Record<string, unknown>;
  for (const key of PERMISSION_KEYS) {
    if (isPermissionState(obj[key])) {
      next[key] = obj[key];
    }
  }
  return next;
}

function persistPermissions(updated: Record<PermissionKey, PermissionState>) {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    }
  } catch {
    // ignore storage access errors in sandboxed iframes
  }
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

export type PermissionsProviderValueProp =
  | Partial<PermissionsContextValue>
  | Partial<Record<PermissionKey, PermissionState>>;

export const PermissionsProvider: React.FC<{
  children: React.ReactNode;
  value?: PermissionsProviderValueProp;
}> = ({ children, value }) => {
  const initialOverride =
    value && 'permissions' in value && value.permissions
      ? value.permissions
      : value && PERMISSION_KEYS.some((k) => k in value)
        ? (value as Partial<Record<PermissionKey, PermissionState>>)
        : undefined;

  const [permissions, setPermissions] = useState<Record<PermissionKey, PermissionState>>(() => {
    let base = { ...DEFAULT_PERMISSIONS };
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          base = sanitizePermissionsRecord(JSON.parse(saved), DEFAULT_PERMISSIONS);
        }
      }
    } catch {
      // ignore invalid JSON or blocked storage
    }
    return initialOverride ? sanitizePermissionsRecord(initialOverride, base) : base;
  });

  const permissionsRef = useRef(permissions);
  permissionsRef.current = permissions;

  const [isBlockedModalOpen, setIsBlockedModalOpen] = useState(false);
  const [blockedPermissionKey, setBlockedPermissionKey] = useState<PermissionKey | null>(null);

  const refreshPermissions = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;

    const updates: Partial<Record<PermissionKey, PermissionState>> = {};

    try {
      const geoStatus = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      updates.location =
        geoStatus.state === 'granted' ? 'granted' : geoStatus.state === 'denied' ? 'denied' : 'prompt';
    } catch {
      // not supported
    }

    try {
      const camStatus = await navigator.permissions.query({ name: 'camera' as PermissionName });
      updates.camera =
        camStatus.state === 'granted' ? 'granted' : camStatus.state === 'denied' ? 'denied' : 'prompt';
    } catch {
      // query name not supported on all browsers
    }

    try {
      const micStatus = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      updates.microphone =
        micStatus.state === 'granted' ? 'granted' : micStatus.state === 'denied' ? 'denied' : 'prompt';
    } catch {
      // query name not supported
    }

    if (Object.keys(updates).length === 0) return;

    setPermissions((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [k, v] of Object.entries(updates) as Array<[PermissionKey, PermissionState]>) {
        if (next[k] !== v) {
          next[k] = v;
          changed = true;
        }
      }
      if (!changed) return prev;
      persistPermissions(next);
      return next;
    });
  }, []);

  useEffect(() => {
    void refreshPermissions();
  }, [refreshPermissions]);

  const requestPermission = useCallback(
    async (key: PermissionKey, options?: { silent?: boolean }): Promise<boolean> => {
      let isGranted = false;

      try {
        if (key === 'camera') {
          if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
            try {
              const stream = await navigator.mediaDevices.getUserMedia({ video: true });
              stream.getTracks().forEach((t) => t.stop());
              isGranted = true;
            } catch (err: unknown) {
              const errName = (err as { name?: string })?.name;
              if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
                isGranted = false;
              } else {
                isGranted = true;
              }
            }
          } else {
            isGranted = true;
          }
        } else if (key === 'microphone') {
          if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
            try {
              const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
              stream.getTracks().forEach((t) => t.stop());
              isGranted = true;
            } catch (err: unknown) {
              const errName = (err as { name?: string })?.name;
              if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
                isGranted = false;
              } else {
                isGranted = true;
              }
            }
          } else {
            isGranted = true;
          }
        } else if (key === 'location') {
          if (typeof navigator !== 'undefined' && navigator.geolocation) {
            try {
              await new Promise<void>((resolve, reject) => {
                navigator.geolocation.getCurrentPosition(
                  () => resolve(),
                  (err) => {
                    if (err.code === 1) reject(err);
                    else resolve();
                  },
                  { timeout: 6000 }
                );
              });
              isGranted = true;
            } catch {
              isGranted = false;
            }
          } else {
            isGranted = true;
          }
        } else if (key === 'contacts') {
          if (
            typeof navigator !== 'undefined' &&
            typeof window !== 'undefined' &&
            'contacts' in navigator &&
            'ContactsManager' in window
          ) {
            isGranted = true;
          } else {
            isGranted = true;
          }
        } else if (key === 'storage') {
          if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
            try {
              await navigator.storage.persist();
              isGranted = true;
            } catch {
              isGranted = true;
            }
          } else {
            isGranted = true;
          }
        }
      } catch {
        isGranted = false;
      }

      const nextStatus: PermissionState = isGranted ? 'granted' : 'denied';
      setPermissions((prev) => {
        if (prev[key] === nextStatus) return prev;
        const next = { ...prev, [key]: nextStatus };
        persistPermissions(next);
        return next;
      });

      if (!isGranted && !options?.silent) {
        setBlockedPermissionKey(key);
        setIsBlockedModalOpen(true);
      }

      return isGranted;
    },
    []
  );

  const requestCamera = useCallback(
    (options?: { silent?: boolean }) => requestPermission('camera', options),
    [requestPermission]
  );
  const requestMicrophone = useCallback(
    (options?: { silent?: boolean }) => requestPermission('microphone', options),
    [requestPermission]
  );
  const requestLocation = useCallback(
    (options?: { silent?: boolean }) => requestPermission('location', options),
    [requestPermission]
  );
  const requestStorage = useCallback(
    (options?: { silent?: boolean }) => requestPermission('storage', options),
    [requestPermission]
  );
  const requestContacts = useCallback(
    (options?: { silent?: boolean }) => requestPermission('contacts', options),
    [requestPermission]
  );

  const requestAllPermissions = useCallback(async (): Promise<Record<PermissionKey, PermissionState>> => {
    const [coreResult, extraResults] = await Promise.all([
      handleAllowAllPermissions({
        requestCamera: () => requestCamera({ silent: true }),
        requestMicrophone: () => requestMicrophone({ silent: true }),
        requestLocation: () => requestLocation({ silent: true }),
      }),
      Promise.allSettled([
        requestStorage({ silent: true }),
        requestContacts({ silent: true }),
      ]),
    ]);

    const storageGranted =
      extraResults[0]?.status === 'fulfilled' ? Boolean(extraResults[0].value) : false;
    const contactsGranted =
      extraResults[1]?.status === 'fulfilled' ? Boolean(extraResults[1].value) : false;

    const results: Record<PermissionKey, PermissionState> = {
      ...permissionsRef.current,
      camera: coreResult.camera ? 'granted' : 'denied',
      microphone: coreResult.microphone ? 'granted' : 'denied',
      location: coreResult.location ? 'granted' : 'denied',
      storage: storageGranted ? 'granted' : 'denied',
      contacts: contactsGranted ? 'granted' : 'denied',
    };

    return results;
  }, [requestCamera, requestContacts, requestLocation, requestMicrophone, requestStorage]);

  const setPermissionStateManually = useCallback(
    (key: PermissionKey, state: PermissionState) => {
      setPermissions((prev) => {
        if (prev[key] === state) return prev;
        const next = { ...prev, [key]: state };
        persistPermissions(next);
        return next;
      });
    },
    []
  );

  const openBlockedHelp = useCallback((key: PermissionKey) => {
    setBlockedPermissionKey(key);
    setIsBlockedModalOpen(true);
  }, []);

  const closeBlockedHelp = useCallback(() => {
    setIsBlockedModalOpen(false);
    setBlockedPermissionKey(null);
  }, []);

  const valueOverrides = useMemo(() => {
    if (!value) return undefined;
    if (!('permissions' in value) && PERMISSION_KEYS.some((k) => k in value)) {
      return {
        permissions: sanitizePermissionsRecord(value, permissions),
      } as Partial<PermissionsContextValue>;
    }
    return value as Partial<PermissionsContextValue>;
  }, [value, permissions]);

  const contextValue = useMemo<PermissionsContextValue>(
    () => ({
      permissions: valueOverrides?.permissions
        ? sanitizePermissionsRecord(valueOverrides.permissions, permissions)
        : permissions,
      isBlockedModalOpen: valueOverrides?.isBlockedModalOpen ?? isBlockedModalOpen,
      blockedPermissionKey:
        valueOverrides?.blockedPermissionKey !== undefined
          ? valueOverrides.blockedPermissionKey
          : blockedPermissionKey,
      requestPermission: valueOverrides?.requestPermission ?? requestPermission,
      requestCamera: valueOverrides?.requestCamera ?? requestCamera,
      requestMicrophone: valueOverrides?.requestMicrophone ?? requestMicrophone,
      requestLocation: valueOverrides?.requestLocation ?? requestLocation,
      requestStorage: valueOverrides?.requestStorage ?? requestStorage,
      requestContacts: valueOverrides?.requestContacts ?? requestContacts,
      requestAllPermissions: valueOverrides?.requestAllPermissions ?? requestAllPermissions,
      setPermissionStateManually:
        valueOverrides?.setPermissionStateManually ?? setPermissionStateManually,
      openBlockedHelp: valueOverrides?.openBlockedHelp ?? openBlockedHelp,
      closeBlockedHelp: valueOverrides?.closeBlockedHelp ?? closeBlockedHelp,
      refreshPermissions: valueOverrides?.refreshPermissions ?? refreshPermissions,
    }),
    [
      permissions,
      isBlockedModalOpen,
      blockedPermissionKey,
      requestPermission,
      requestCamera,
      requestMicrophone,
      requestLocation,
      requestStorage,
      requestContacts,
      requestAllPermissions,
      setPermissionStateManually,
      openBlockedHelp,
      closeBlockedHelp,
      refreshPermissions,
      valueOverrides,
    ]
  );

  return (
    <PermissionsContext.Provider value={contextValue}>
      {children}
    </PermissionsContext.Provider>
  );
};

const FALLBACK_CONTEXT: PermissionsContextValue = {
  permissions: DEFAULT_PERMISSIONS,
  isBlockedModalOpen: false,
  blockedPermissionKey: null,
  requestPermission: async () => true,
  requestCamera: async () => true,
  requestMicrophone: async () => true,
  requestLocation: async () => true,
  requestStorage: async () => true,
  requestContacts: async () => true,
  requestAllPermissions: async () => ({ ...DEFAULT_PERMISSIONS }),
  setPermissionStateManually: () => {},
  openBlockedHelp: () => {},
  closeBlockedHelp: () => {},
  refreshPermissions: async () => {},
};

export function usePermissions(): PermissionsContextValue {
  const ctx = useContext(PermissionsContext);
  return ctx ?? FALLBACK_CONTEXT;
}
