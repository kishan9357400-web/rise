import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  HardDrive,
  HelpCircle,
  MapPin,
  Mic,
  RotateCcw,
  Shield,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { PermissionKey, PermissionState, usePermissions } from '../context/PermissionsContext';
import { ANDROID_MANIFEST_PERMISSIONS_SNIPPET } from '../utils/androidPermissions';

const PERMISSION_CONFIG: Record<
  PermissionKey,
  {
    name: string;
    icon: React.ReactNode;
    usage: string;
    instructions: string;
  }
> = {
  camera: {
    name: 'Camera Access',
    icon: <Camera className="w-5 h-5 text-red-500" />,
    usage: 'Required for taking live photos and recording reels or stories in Photo Studio.',
    instructions: 'Click the tune/lock icon in your browser URL bar, find Camera, and change to "Allow".',
  },
  microphone: {
    name: 'Microphone Access',
    icon: <Mic className="w-5 h-5 text-red-500" />,
    usage: 'Required for recording sound in video reels, live stories, and voice clips.',
    instructions: 'Click the tune/lock icon in your browser URL bar, find Microphone, and change to "Allow".',
  },
  location: {
    name: 'Location & Nearby',
    icon: <MapPin className="w-5 h-5 text-red-500" />,
    usage: 'Enables geotagging photos and discovering local creators and trending tags.',
    instructions: 'Click the tune/lock icon in your browser URL bar, find Location, and change to "Allow".',
  },
  storage: {
    name: 'Storage & Media',
    icon: <HardDrive className="w-5 h-5 text-red-500" />,
    usage: 'Allows uploading photos, videos, custom audio files, and avatar images from your device.',
    instructions: 'Ensure your browser or device has file storage permissions enabled.',
  },
  contacts: {
    name: 'Contacts & Friends',
    icon: <Users className="w-5 h-5 text-red-500" />,
    usage: 'Optional access to find friends and invite contacts to Rise.',
    instructions: 'Supported on mobile Chrome and Android browsers via the Contact Picker API.',
  },
};

interface PermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetKey?: PermissionKey | null;
}

export const PermissionsModal: React.FC<PermissionsModalProps> = ({
  isOpen,
  onClose,
  targetKey,
}) => {
  const {
    permissions,
    requestPermission,
    requestAllPermissions,
    setPermissionStateManually,
  } = usePermissions();
  const [isRequestingAll, setIsRequestingAll] = useState(false);
  const [showAndroidSnippet, setShowAndroidSnippet] = useState(false);
  const [copiedManifest, setCopiedManifest] = useState(false);

  if (!isOpen) return null;

  const handleRequestAll = async () => {
    setIsRequestingAll(true);
    try {
      await requestAllPermissions();
    } finally {
      setIsRequestingAll(false);
    }
  };

  const handleCopyManifest = async () => {
    try {
      await navigator.clipboard.writeText(ANDROID_MANIFEST_PERMISSIONS_SNIPPET);
      setCopiedManifest(true);
      setTimeout(() => setCopiedManifest(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const keys: PermissionKey[] = targetKey
    ? [targetKey]
    : ['camera', 'microphone', 'location', 'storage', 'contacts'];

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-red-600/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50 truncate">
                App Permissions
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                Device access &amp; browser privacy
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close permissions modal"
            className="w-8 h-8 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Info Banner */}
        <div className="p-4 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex items-start gap-3">
          <HelpCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            Rise requests permissions only when needed to capture media, save files, or tag
            locations. You can change these anytime in your browser settings.
          </div>
        </div>

        {/* Permission List */}
        <div className="p-4 sm:p-5 space-y-3 max-h-[55vh] overflow-y-auto">
          {keys.map((k) => {
            const config = PERMISSION_CONFIG[k];
            const status: PermissionState = permissions[k] || 'prompt';
            const isGranted = status === 'granted';
            const isDenied = status === 'denied';

            return (
              <div
                key={k}
                className="p-3.5 rounded-2xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                      {config.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                        {config.name}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                        {config.usage}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                        isGranted
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                          : isDenied
                            ? 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {isGranted ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Granted</span>
                        </>
                      ) : isDenied ? (
                        <>
                          <AlertTriangle className="w-3 h-3" />
                          <span>Denied</span>
                        </>
                      ) : (
                        <span>Prompt</span>
                      )}
                    </span>

                    <button
                      type="button"
                      disabled={isRequestingAll}
                      onClick={() => void requestPermission(k, { silent: true })}
                      className="min-h-[32px] px-2.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-zinc-800 disabled:opacity-60 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{isGranted ? 'Test' : 'Allow'}</span>
                    </button>
                  </div>
                </div>

                {isDenied && (
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 p-2.5 rounded-xl border border-amber-500/20 leading-relaxed">
                    <span className="font-semibold">Permission blocked: </span>
                    {config.instructions}
                    {(k === 'camera' || k === 'microphone') && (
                      <span>
                        {' '}
                        Embedded or sandboxed previews may restrict live camera &amp; microphone
                        access — you can always use Gallery / Upload instead.
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setPermissionStateManually(k, 'granted')}
                      className="ml-2 underline font-semibold cursor-pointer text-zinc-800 dark:text-zinc-200 hover:text-red-600"
                    >
                      Mark as Allowed
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Android APK Manifest Reference */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAndroidSnippet((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100/70 dark:hover:bg-zinc-900/80 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-red-500" />
                <span>Android APK Manifest Permissions</span>
              </span>
              {showAndroidSnippet ? (
                <ChevronUp className="w-4 h-4 text-zinc-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-zinc-400" />
              )}
            </button>
            {showAndroidSnippet && (
              <div className="p-3.5 pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Add to <code className="font-mono">AndroidManifest.xml</code> when packaging APK
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyManifest()}
                    className="px-2.5 py-1 rounded-lg bg-zinc-900 dark:bg-zinc-800 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:opacity-90"
                  >
                    {copiedManifest ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy XML</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-zinc-950 text-zinc-200 text-[10px] leading-relaxed overflow-x-auto font-mono border border-zinc-800">
                  {ANDROID_MANIFEST_PERMISSIONS_SNIPPET}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isRequestingAll}
            onClick={() => void handleRequestAll()}
            className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{isRequestingAll ? 'Requesting...' : 'Request All Permissions'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
