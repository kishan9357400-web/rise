import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  HardDrive,
  Loader2,
  Mic,
  ShieldCheck,
  SwitchCamera,
  Upload,
} from 'lucide-react';
import { usePermissions } from '../context/PermissionsContext';

interface PermissionsCameraBannerProps {
  tabType: 'Post' | 'Reel' | 'Story';
  facingMode: 'environment' | 'user';
  onChangeFacingMode: (mode: 'environment' | 'user') => void;
  isUploading?: boolean;
  isCameraOpen?: boolean;
  onCloseCamera?: () => void;
  onLiveStreamReady: (stream: MediaStream, facingMode: 'environment' | 'user') => void;
  onSelectFile: (file: File) => void;
  onOpenPermissionsHelp?: () => void;
}

export const PermissionsCameraBanner: React.FC<PermissionsCameraBannerProps> = ({
  tabType,
  facingMode,
  onChangeFacingMode,
  isUploading = false,
  isCameraOpen = false,
  onCloseCamera,
  onLiveStreamReady,
  onSelectFile,
}) => {
  const {
    permissions,
    requestCamera,
    requestMicrophone,
    requestStorage,
    setPermissionStateManually,
    openBlockedHelp,
  } = usePermissions();

  const [isGranting, setIsGranting] = useState(false);
  const [isOpeningCamera, setIsOpeningCamera] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState('');

  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const cameraGranted = permissions.camera === 'granted';
  const micGranted = permissions.microphone === 'granted';
  const storageGranted = permissions.storage === 'granted';
  const allReady = cameraGranted && micGranted && storageGranted;

  const handleGrantAllInOneTap = async () => {
    if (isGranting) return;
    setIsGranting(true);
    setFallbackNotice('');
    try {
      await Promise.allSettled([
        requestCamera({ silent: true }),
        requestMicrophone({ silent: true }),
        requestStorage({ silent: true }),
      ]);
    } finally {
      setIsGranting(false);
    }
  };

  const handleOpenCameraClick = async () => {
    if (isCameraOpen) {
      onCloseCamera?.();
      return;
    }
    if (isOpeningCamera || isUploading) return;

    setFallbackNotice('');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setFallbackNotice(
        'Live camera is not supported in this browser. Please use Gallery / Upload instead.'
      );
      return;
    }

    setIsOpeningCamera(true);
    let timeoutHandle: number | null = null;

    try {
      const getUserMediaWithTimeout = (constraints: MediaStreamConstraints) =>
        Promise.race([
          navigator.mediaDevices.getUserMedia(constraints),
          new Promise<MediaStream>((_, reject) => {
            timeoutHandle = window.setTimeout(
              () => reject(new DOMException('Camera request timed out', 'TimeoutError')),
              2500
            );
          }),
        ]);

      let stream: MediaStream;
      try {
        stream = await getUserMediaWithTimeout({
          video: { facingMode },
          audio: tabType === 'Reel',
        });
        setPermissionStateManually('camera', 'granted');
        if (tabType === 'Reel') setPermissionStateManually('microphone', 'granted');
      } catch (primaryErr) {
        const errName = ((primaryErr as { name?: string })?.name || '').toLowerCase();
        if (errName === 'notallowederror' || errName === 'permissiondeniederror' || errName === 'securityerror') {
          throw primaryErr;
        }
        stream = await getUserMediaWithTimeout({
          video: true,
          audio: false,
        });
        setPermissionStateManually('camera', 'granted');
      }

      if (timeoutHandle) {
        window.clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }

      onLiveStreamReady(stream, facingMode);
    } catch {
      if (timeoutHandle) {
        window.clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }
      setFallbackNotice(
        'Live camera preview unavailable or permission denied. Please use Gallery / Upload.'
      );
    } finally {
      if (timeoutHandle) {
        window.clearTimeout(timeoutHandle);
      }
      setIsOpeningCamera(false);
    }
  };

  const galleryAccept =
    tabType === 'Reel'
      ? 'video/*,image/*,.mp4,.webm,.mov,.m4v,.jpg,.jpeg,.png,.webp'
      : 'image/*,video/*,audio/*';

  return (
    <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
      {/* Top Permissions & Camera Ready Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              allReady
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-red-600/10 text-red-600 dark:text-red-400'
            }`}
          >
            {allReady ? <CheckCircle2 className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {allReady ? 'Permissions & Camera Ready' : 'Permissions & Direct Camera'}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
              <span className={cameraGranted ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                <Camera className="w-2.5 h-2.5 inline mr-0.5" />
                Cam {cameraGranted ? '✓' : ''}
              </span>
              <span className={micGranted ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                <Mic className="w-2.5 h-2.5 inline mr-0.5" />
                Mic {micGranted ? '✓' : ''}
              </span>
              <span className={storageGranted ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                <HardDrive className="w-2.5 h-2.5 inline mr-0.5" />
                Gallery {storageGranted ? '✓' : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {!allReady && (
            <button
              type="button"
              disabled={isGranting}
              onClick={() => void handleGrantAllInOneTap()}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 hover:opacity-90 disabled:opacity-60 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              {isGranting ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <ShieldCheck className="w-3 h-3" />
              )}
              <span>{isGranting ? 'Allowing...' : 'Allow Access'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openBlockedHelp('camera')}
            className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer"
          >
            Settings
          </button>
        </div>
      </div>

      {/* Front / Back Camera Switcher */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-200/80 dark:border-zinc-800/80">
        <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
          <SwitchCamera className="w-3.5 h-3.5 text-red-500" />
          <span>Camera Lens:</span>
        </span>
        <div className="inline-flex p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => onChangeFacingMode('environment')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              facingMode === 'environment'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => onChangeFacingMode('user')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              facingMode === 'user'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Front (Selfie)
          </button>
        </div>
      </div>

      {/* Prominent Open Camera + Gallery / Upload */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={isUploading || isOpeningCamera}
          onClick={() => void handleOpenCameraClick()}
          className={`min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
            isCameraOpen
              ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
              : 'bg-red-600 hover:bg-red-700 text-white'
          }`}
        >
          {isOpeningCamera ? (
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
          ) : (
            <Camera className="w-4 h-4 shrink-0" />
          )}
          <span className="truncate">
            {isCameraOpen ? 'Close Camera' : isOpeningCamera ? 'Opening...' : 'Open Camera'}
          </span>
        </button>

        <button
          type="button"
          disabled={isUploading}
          onClick={() => galleryInputRef.current?.click()}
          className="min-h-[42px] px-3 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-red-500 bg-white dark:bg-zinc-900 flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 transition-colors cursor-pointer disabled:opacity-60"
        >
          <Upload className="w-4 h-4 shrink-0 text-red-600" />
          <span className="truncate">Gallery / Upload</span>
        </button>
      </div>

      {/* Hidden input for Gallery Upload */}
      <input
        ref={galleryInputRef}
        type="file"
        accept={galleryAccept}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (picked) {
            setFallbackNotice('');
            onSelectFile(picked);
          }
        }}
        className="sr-only"
      />

      {fallbackNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200">
          <span>{fallbackNotice}</span>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="px-2.5 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 font-semibold cursor-pointer shrink-0"
          >
            Upload File
          </button>
        </div>
      )}
    </div>
  );
};
