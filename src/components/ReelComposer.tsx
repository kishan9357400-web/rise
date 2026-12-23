import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Film,
  Loader2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { uploadToCloudinary } from '../services/storageService';
import { MediaType, ReelAspectMode } from '../types/rise';
import {
  REEL_FILTERS,
  REEL_MUSIC_PRESETS,
  ReelFilterId,
  ReelMusicPreset,
  buildReelCssFilter,
  createPresetTrackWavFile,
} from '../utils/reelStudio';
import { QUICK_STUDIO_SAMPLES, QuickStudioSample } from '../utils/cameraFallback';
import { CapturedMediaFile, LiveCameraRecorder } from './LiveCameraRecorder';
import { MusicSelectorModal, SelectedMusicTrack } from './MusicSelectorModal';
import { PermissionsCameraBanner } from './PermissionsCameraBanner';

const REEL_STUDIO_SAMPLES = QUICK_STUDIO_SAMPLES.filter((s) => Boolean(s.mediaUrl));

export interface ReelPublishPayload {
  mediaUrl?: string;
  mediaType?: MediaType;
  caption: string;
  audioLabel: string;
  musicUrl?: string;
  musicStartSec?: number;
  musicVolume?: number;
  filterName?: string;
  cssFilter?: string;
  aspectMode?: ReelAspectMode;
  playbackSpeed?: number;
  muteOriginalAudio?: boolean;
  durationSec?: number;
}

interface ReelComposerProps {
  onPublishReel: (payload: ReelPublishPayload) => Promise<void>;
  onDone: () => void;
  onDiscard?: () => void;
  initialMediaUrl?: string;
  initialMediaType?: MediaType;
  initialFileName?: string | null;
  initialIsUploading?: boolean;
  initialFilterId?: ReelFilterId;
  initialMusicTrack?: SelectedMusicTrack | null;
}

type EditorTab = 'music' | 'filters' | 'edit';

const SPEED_OPTIONS = [0.5, 1, 1.25, 1.5, 2];

export const ReelComposer: React.FC<ReelComposerProps> = ({
  onPublishReel,
  onDone,
  onDiscard,
  initialMediaUrl = '',
  initialMediaType = 'video',
  initialFileName = null,
  initialIsUploading = false,
  initialFilterId = 'normal',
  initialMusicTrack = null,
}) => {
  const hasValidInitialUrl = Boolean(initialMediaUrl && !initialMediaUrl.startsWith('data:image/svg+xml'));
  // Device media state (no AI sample photos or templates)
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string>(
    hasValidInitialUrl && initialMediaUrl.startsWith('blob:') ? initialMediaUrl : ''
  );
  const [cloudMediaUrl, setCloudMediaUrl] = useState<string>(
    hasValidInitialUrl && !initialMediaUrl.startsWith('blob:') ? initialMediaUrl : ''
  );
  const [mediaType, setMediaType] = useState<MediaType>(initialMediaType);
  const [mediaFileName, setMediaFileName] = useState<string>(initialFileName || '');
  const [durationSec, setDurationSec] = useState<number>(18);
  const [isUploadingMedia, setIsUploadingMedia] = useState(initialIsUploading);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [initialCameraStream, setInitialCameraStream] = useState<MediaStream | null>(null);

  // Separate editor tabs
  const [activeTab, setActiveTab] = useState<EditorTab>('filters');

  // 1. Music state
  const [audioLabel, setAudioLabel] = useState(
    initialMusicTrack?.audioLabel || 'Original Audio · Rise'
  );
  const [localMusicPreviewUrl, setLocalMusicPreviewUrl] = useState<string>('');
  const [cloudMusicUrl, setCloudMusicUrl] = useState<string>(initialMusicTrack?.musicUrl || '');
  const [musicUrlInput, setMusicUrlInput] = useState<string>('');
  const [musicStartSec, setMusicStartSec] = useState<number>(
    initialMusicTrack?.musicStartSec || 0
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(
    initialMusicTrack?.id || null
  );
  const [selectedModalTrack, setSelectedModalTrack] = useState<SelectedMusicTrack | null>(
    initialMusicTrack
  );
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [musicVolume, setMusicVolume] = useState<number>(80);
  const [muteOriginalAudio, setMuteOriginalAudio] = useState<boolean>(false);
  const [isMusicUploading, setIsMusicUploading] = useState<boolean>(false);
  const [isMusicPreviewPlaying, setIsMusicPreviewPlaying] = useState<boolean>(false);

  // 2. Filters state
  const [filterId, setFilterId] = useState<ReelFilterId>(initialFilterId);

  // 3. Custom Edit state
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);
  const [saturation, setSaturation] = useState<number>(100);
  const [aspectMode, setAspectMode] = useState<ReelAspectMode>('cover');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [caption, setCaption] = useState<string>('');

  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(true);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const localMediaBlobRef = useRef<string | null>(null);
  const localMusicBlobRef = useRef<string | null>(null);
  const initialCameraStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    initialCameraStreamRef.current = initialCameraStream;
  }, [initialCameraStream]);

  // Sync incoming background upload from CreateModal when recording/picking from camera screen
  useEffect(() => {
    if (!hasValidInitialUrl) return;
    if (initialMediaUrl.startsWith('blob:')) {
      setLocalPreviewUrl(initialMediaUrl);
    } else {
      setCloudMediaUrl(initialMediaUrl);
    }
    setMediaType(initialMediaType);
    if (initialFileName) setMediaFileName(initialFileName);
    setIsUploadingMedia(initialIsUploading);
  }, [hasValidInitialUrl, initialMediaUrl, initialMediaType, initialFileName, initialIsUploading]);

  const effectiveMediaPreviewUrl = cloudMediaUrl || localPreviewUrl;
  const effectiveMusicPreviewUrl = localMusicPreviewUrl || cloudMusicUrl || musicUrlInput.trim();
  const effectiveCssFilter = useMemo(
    () => buildReelCssFilter(filterId, brightness, contrast, saturation),
    [filterId, brightness, contrast, saturation]
  );

  const closeCameraCleanly = () => {
    setCameraOpen(false);
    if (initialCameraStreamRef.current) {
      initialCameraStreamRef.current.getTracks().forEach((t) => t.stop());
      initialCameraStreamRef.current = null;
    }
    setInitialCameraStream(null);
  };

  // Cleanup blob URLs and any active camera stream on unmount
  useEffect(() => {
    return () => {
      if (localMediaBlobRef.current) {
        URL.revokeObjectURL(localMediaBlobRef.current);
      }
      if (localMusicBlobRef.current) {
        URL.revokeObjectURL(localMusicBlobRef.current);
      }
      if (initialCameraStreamRef.current) {
        initialCameraStreamRef.current.getTracks().forEach((t) => t.stop());
        initialCameraStreamRef.current = null;
      }
    };
  }, []);

  // Sync video playback speed & original audio mute state
  useEffect(() => {
    const video = videoRef.current;
    if (!video || mediaType !== 'video') return;
    video.playbackRate = playbackSpeed;
    video.muted = muteOriginalAudio;
    if (isPreviewPlaying) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [playbackSpeed, muteOriginalAudio, isPreviewPlaying, mediaType, effectiveMediaPreviewUrl]);

  // Sync music audio preview & volume
  useEffect(() => {
    const audio = musicAudioRef.current;
    if (!audio || !effectiveMusicPreviewUrl) return;
    audio.volume = Math.max(0, Math.min(1, musicVolume / 100));
    if (isMusicPreviewPlaying) {
      if (musicStartSec > 0 && audio.readyState >= 1 && audio.currentTime < musicStartSec) {
        try {
          const dur = audio.duration;
          audio.currentTime = Number.isFinite(dur)
            ? Math.min(musicStartSec, Math.max(0, dur - 0.5))
            : musicStartSec;
        } catch {
          // ignore seek errors
        }
      }
      audio.play().catch(() => {
        setIsMusicPreviewPlaying(false);
      });
    } else {
      audio.pause();
    }
  }, [effectiveMusicPreviewUrl, musicVolume, isMusicPreviewPlaying, musicStartSec]);

  const uploadReelMediaFile = async (file: File) => {
    setError('');
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|avi|mkv)$/i.test(file.name);
    const isImage =
      file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|heic)$/i.test(file.name);

    if (!isVideo && !isImage) {
      setError('Please select a video (MP4, WebM, MOV) or photo (JPG, PNG, WebP) from your device.');
      return;
    }

    const maxBytes = 95 * 1024 * 1024;
    if (file.size > maxBytes) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setError(`File is too large (${sizeMb} MB). Maximum supported upload size is 95 MB.`);
      return;
    }

    if (localMediaBlobRef.current) {
      URL.revokeObjectURL(localMediaBlobRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    localMediaBlobRef.current = objectUrl;
    setLocalPreviewUrl(objectUrl);
    setCloudMediaUrl('');
    setMediaType(isVideo ? 'video' : 'image');
    setMediaFileName(file.name);
    if (!isVideo) {
      setPlaybackSpeed(1);
    }

    setIsUploadingMedia(true);
    try {
      const uploaded = await uploadToCloudinary(file);
      setCloudMediaUrl(uploaded.url);
      setMediaType(uploaded.mediaType);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg.startsWith('Cloudinary') ? msg : `Upload failed: ${msg}`);
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleMediaFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadReelMediaFile(file);
  };

  const handleSelectStudioSample = (sample: QuickStudioSample) => {
    if (!sample.mediaUrl) return;
    setCameraOpen(false);
    setError('');
    if (localMediaBlobRef.current) {
      URL.revokeObjectURL(localMediaBlobRef.current);
      localMediaBlobRef.current = null;
    }
    setLocalPreviewUrl(sample.mediaUrl);
    setCloudMediaUrl(sample.mediaUrl);
    setMediaType('image');
    setMediaFileName(sample.label);
    setPlaybackSpeed(1);
  };

  const handleCameraCapture = async (captured: CapturedMediaFile) => {
    setCameraOpen(false);
    setError('');
    if (localMediaBlobRef.current) {
      URL.revokeObjectURL(localMediaBlobRef.current);
    }
    const objectUrl = URL.createObjectURL(captured.file);
    localMediaBlobRef.current = objectUrl;
    setLocalPreviewUrl(objectUrl);
    setCloudMediaUrl('');
    setMediaType(captured.mediaType);
    setMediaFileName(captured.file.name);
    if (captured.durationSec) {
      setDurationSec(captured.durationSec);
    }
    if (captured.mediaType !== 'video') {
      setPlaybackSpeed(1);
    }

    setIsUploadingMedia(true);
    try {
      const uploaded = await uploadToCloudinary(captured.file);
      setCloudMediaUrl(uploaded.url);
      setMediaType(uploaded.mediaType);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg.startsWith('Cloudinary') ? msg : `Upload failed: ${msg}`);
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleMusicFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isAudio =
      file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac|opus)$/i.test(file.name);
    if (!isAudio) {
      setError('Please select a valid audio file (MP3, WAV, M4A, OGG).');
      return;
    }
    if (file.size > 40 * 1024 * 1024) {
      setError('Audio file is too large. Maximum supported audio size is 40 MB.');
      return;
    }

    setError('');
    setSelectedPresetId(null);
    setMusicUrlInput('');
    if (localMusicBlobRef.current) {
      URL.revokeObjectURL(localMusicBlobRef.current);
    }
    const previewUrl = URL.createObjectURL(file);
    localMusicBlobRef.current = previewUrl;
    setLocalMusicPreviewUrl(previewUrl);
    setCloudMusicUrl('');
    setAudioLabel(file.name.replace(/\.[^/.]+$/, '').slice(0, 120) || 'Custom Track');
    setIsMusicPreviewPlaying(true);

    setIsMusicUploading(true);
    try {
      const uploaded = await uploadToCloudinary(file);
      setCloudMusicUrl(uploaded.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg.startsWith('Cloudinary') ? msg : `Music upload failed: ${msg}`);
    } finally {
      setIsMusicUploading(false);
    }
  };

  const handleSelectMusicPreset = async (preset: ReelMusicPreset) => {
    setError('');
    setSelectedPresetId(preset.id);
    setMusicUrlInput('');
    if (localMusicBlobRef.current) {
      URL.revokeObjectURL(localMusicBlobRef.current);
    }
    const { file, previewUrl } = createPresetTrackWavFile(preset);
    localMusicBlobRef.current = previewUrl;
    setLocalMusicPreviewUrl(previewUrl);
    setCloudMusicUrl('');
    setAudioLabel(`${preset.title} · ${preset.artist}`);
    setIsMusicPreviewPlaying(true);

    setIsMusicUploading(true);
    try {
      const uploaded = await uploadToCloudinary(file);
      setCloudMusicUrl(uploaded.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg.startsWith('Cloudinary') ? msg : `Track upload failed: ${msg}`);
    } finally {
      setIsMusicUploading(false);
    }
  };

  const handleClearMusic = () => {
    setIsMusicPreviewPlaying(false);
    setSelectedPresetId(null);
    setMusicUrlInput('');
    setCloudMusicUrl('');
    if (localMusicBlobRef.current) {
      URL.revokeObjectURL(localMusicBlobRef.current);
      localMusicBlobRef.current = null;
    }
    setLocalMusicPreviewUrl('');
    setAudioLabel('Original Audio · Rise');
  };

  const handleResetAdjustments = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setAspectMode('cover');
    setPlaybackSpeed(1);
    setFilterId('normal');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveMediaPreviewUrl) {
      setError('Select a video or photo from your device before publishing.');
      return;
    }
    if (isUploadingMedia || !cloudMediaUrl) {
      setError('Please wait for your Reel media upload to finish before posting.');
      return;
    }
    if (isMusicUploading) {
      setError('Please wait for your music track upload to finish before posting.');
      return;
    }
    if (!caption.trim()) {
      setError('Please add a caption for your Reel.');
      return;
    }

    const trimmedInputMusicUrl = musicUrlInput.trim();
    if (
      trimmedInputMusicUrl &&
      (!/^https?:\/\/\S+$/i.test(trimmedInputMusicUrl) || trimmedInputMusicUrl.length > 2048)
    ) {
      setError('Please enter a valid http:// or https:// audio track URL (max 2048 characters).');
      return;
    }

    const finalMusicUrl = cloudMusicUrl || trimmedInputMusicUrl || undefined;
    const selectedFilter = REEL_FILTERS.find((f) => f.id === filterId);

    setError('');
    setIsPublishing(true);
    try {
      await onPublishReel({
        mediaUrl: cloudMediaUrl,
        mediaType,
        caption: caption.trim(),
        audioLabel: audioLabel.trim() || 'Original Audio · Rise',
        musicUrl: finalMusicUrl,
        musicStartSec: finalMusicUrl && musicStartSec > 0 ? musicStartSec : undefined,
        musicVolume: finalMusicUrl ? musicVolume : undefined,
        filterName: selectedFilter?.name || 'Normal',
        cssFilter: effectiveCssFilter !== 'none' ? effectiveCssFilter : undefined,
        aspectMode,
        playbackSpeed: mediaType === 'video' ? playbackSpeed : 1,
        muteOriginalAudio: mediaType === 'video' ? muteOriginalAudio : undefined,
        durationSec,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish Reel.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <form id="reel-composer-publish-form" onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
          <p className="min-w-0 break-words">{error}</p>
        </div>
      )}

      {/* Hidden Audio element for Music Track Preview */}
      {effectiveMusicPreviewUrl && (
        <audio
          ref={musicAudioRef}
          src={effectiveMusicPreviewUrl}
          loop
          preload="auto"
          onLoadedMetadata={(e) => {
            if (musicStartSec > 0) {
              try {
                const dur = e.currentTarget.duration;
                e.currentTarget.currentTime = Number.isFinite(dur)
                  ? Math.min(musicStartSec, Math.max(0, dur - 0.5))
                  : musicStartSec;
              } catch {
                // ignore seek failure
              }
            }
          }}
          onEnded={() => setIsMusicPreviewPlaying(false)}
          onError={() => {
            setIsMusicPreviewPlaying(false);
            setError('Unable to play the attached music URL. Try another audio file or URL.');
          }}
        />
      )}

      {cameraOpen ? (
        <LiveCameraRecorder
          mode="reel"
          initialFacingMode={facingMode}
          initialStream={initialCameraStream}
          onFacingModeChange={setFacingMode}
          onCapture={(captured) => {
            closeCameraCleanly();
            void handleCameraCapture(captured);
          }}
          onClose={closeCameraCleanly}
          onFallbackUploadFile={(file) => {
            closeCameraCleanly();
            void uploadReelMediaFile(file);
          }}
          studioSamples={REEL_STUDIO_SAMPLES}
          onSelectStudioSample={(sample) => {
            closeCameraCleanly();
            handleSelectStudioSample(sample);
          }}
        />
      ) : !effectiveMediaPreviewUrl ? (
        /* Step 1: Permissions & Direct Camera + Gallery Picker + Quick Studio Samples */
        <div className="space-y-3">
          <PermissionsCameraBanner
            tabType="Reel"
            facingMode={facingMode}
            onChangeFacingMode={setFacingMode}
            isUploading={isUploadingMedia}
            isCameraOpen={cameraOpen}
            onCloseCamera={closeCameraCleanly}
            onLiveStreamReady={(stream, activeFacing) => {
              setFacingMode(activeFacing);
              setInitialCameraStream(stream);
              setCameraOpen(true);
            }}
            onSelectFile={(pickedFile) => {
              closeCameraCleanly();
              void uploadReelMediaFile(pickedFile);
            }}
          />

          <div className="w-full rounded-2xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-red-600/10 border border-red-500/30 flex items-center justify-center text-red-600">
              <Film className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-xs">
              <p className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                Record or choose Reel media
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tap Open Camera above (or Gallery) to record or pick MP4, WebM, MOV, JPG, PNG up to 95 MB.
              </p>
            </div>
            <div className="w-full pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Quick studio samples
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {REEL_STUDIO_SAMPLES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => handleSelectStudioSample(sample)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-red-500 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Step 2: Live Reel Preview + Separate Music / Filters / Custom Edit Controls */
        <div className="space-y-4">
          {/* Preview Stage + Status Bar */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative w-full max-w-[230px] aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-zinc-200 dark:border-zinc-800 shadow-lg flex items-center justify-center">
              {mediaType === 'video' ? (
                <video
                  ref={videoRef}
                  src={effectiveMediaPreviewUrl}
                  autoPlay
                  loop
                  playsInline
                  muted={muteOriginalAudio}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur >= 1) {
                      setDurationSec(Math.min(600, Math.round(dur)));
                    }
                  }}
                  style={{ filter: effectiveCssFilter }}
                  className={
                    aspectMode === 'contain'
                      ? 'w-full h-full object-contain'
                      : aspectMode === 'square'
                        ? 'w-full aspect-square object-cover'
                        : 'w-full h-full object-cover'
                  }
                />
              ) : (
                <img
                  src={effectiveMediaPreviewUrl}
                  alt="Reel preview"
                  style={{ filter: effectiveCssFilter }}
                  className={
                    aspectMode === 'contain'
                      ? 'w-full h-full object-contain'
                      : aspectMode === 'square'
                        ? 'w-full aspect-square object-cover'
                        : 'w-full h-full object-cover'
                  }
                />
              )}

              {/* Play / Pause preview button for videos */}
              {mediaType === 'video' && (
                <button
                  type="button"
                  onClick={() => setIsPreviewPlaying((p) => !p)}
                  aria-label={isPreviewPlaying ? 'Pause video preview' : 'Play video preview'}
                  className="absolute top-2.5 right-2.5 min-h-[34px] min-w-[34px] rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 cursor-pointer"
                >
                  {isPreviewPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
              )}

              {isUploadingMedia && (
                <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 text-white text-xs font-semibold px-3 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                  <span>Uploading media...</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between w-full max-w-[230px] gap-2 text-[11px]">
              <span className="truncate text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                {cloudMediaUrl && !isUploadingMedia ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : null}
                <span className="truncate">{mediaFileName || 'Device media'}</span>
              </span>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={isUploadingMedia}
                  onClick={() => setCameraOpen(true)}
                  className="text-zinc-700 dark:text-zinc-300 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                >
                  Camera
                </button>
                <label className="text-red-600 dark:text-red-400 font-semibold hover:underline cursor-pointer shrink-0">
                  Change
                  <input
                    type="file"
                    accept="video/*,image/*,.mp4,.webm,.mov,.m4v,.jpg,.jpeg,.png,.webp"
                    disabled={isUploadingMedia}
                    onChange={handleMediaFileSelect}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Separate Control Tabs: Music | Filters | Custom Edit */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setActiveTab('music')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'music'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>Music</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('filters')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'filters'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Filters</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'edit'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Custom Edit</span>
            </button>
          </div>

          {/* Panel 1: Music Controls */}
          {activeTab === 'music' && (
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
              {/* Music Library & Segment Selector Button */}
              <button
                type="button"
                onClick={() => setShowMusicModal(true)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-red-600/10 hover:bg-red-600/20 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Music2 className="w-4 h-4" />
                <span>
                  {selectedModalTrack
                    ? `Track: ${selectedModalTrack.title} (Start 0:${musicStartSec.toString().padStart(2, '0')}) — Change`
                    : 'Open Music Library & Segment Picker'}
                </span>
              </button>

              {/* Built-in Studio Tracks */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                  Quick preset tracks
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {REEL_MUSIC_PRESETS.map((preset) => {
                    const selected = selectedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => void handleSelectMusicPreset(preset)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-red-600 border-red-600 text-white'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-red-500'
                        }`}
                      >
                        {preset.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Local Audio File + Audio URL */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <label
                  className={`sm:col-span-5 min-h-[40px] px-3 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-red-500 bg-white dark:bg-zinc-900 flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 ${
                    isMusicUploading ? 'opacity-60 cursor-wait' : 'cursor-pointer'
                  }`}
                >
                  {isMusicUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-red-600" />
                  )}
                  <span>{isMusicUploading ? 'Uploading audio...' : 'Local Audio File'}</span>
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
                    disabled={isMusicUploading}
                    onChange={handleMusicFileSelect}
                    className="sr-only"
                  />
                </label>
                <input
                  type="url"
                  value={musicUrlInput}
                  onChange={(e) => {
                    setMusicUrlInput(e.target.value);
                    setSelectedPresetId(null);
                    setCloudMusicUrl('');
                    if (localMusicBlobRef.current) {
                      URL.revokeObjectURL(localMusicBlobRef.current);
                      localMusicBlobRef.current = null;
                    }
                    setLocalMusicPreviewUrl('');
                  }}
                  placeholder="Or paste audio track URL..."
                  className="sm:col-span-7 h-10 px-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              {/* Track Title */}
              <div>
                <label
                  htmlFor="reel-audio-label"
                  className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                >
                  Track label shown on Reel
                </label>
                <input
                  id="reel-audio-label"
                  type="text"
                  maxLength={120}
                  value={audioLabel}
                  onChange={(e) => setAudioLabel(e.target.value)}
                  placeholder="Artist · Track name"
                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              {/* Audio Preview & Volume Control */}
              {effectiveMusicPreviewUrl && (
                <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setIsMusicPreviewPlaying((p) => !p)}
                      className="min-h-[36px] px-3 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {isMusicPreviewPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause Music</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Preview Music</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleClearMusic}
                      className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      <span className="flex items-center gap-1">
                        {musicVolume === 0 ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>Music volume</span>
                      </span>
                      <span className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                        {musicVolume}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={musicVolume}
                      onChange={(e) => setMusicVolume(Number(e.target.value))}
                      aria-label="Music volume"
                      className="w-full accent-red-600 cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {mediaType === 'video' && (
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer pt-1">
                  <span>Mute original video audio</span>
                  <input
                    type="checkbox"
                    checked={muteOriginalAudio}
                    onChange={(e) => setMuteOriginalAudio(e.target.checked)}
                    className="w-4 h-4 accent-red-600 rounded cursor-pointer"
                  />
                </label>
              )}
            </div>
          )}

          {/* Panel 2: Visual Filters (Horizontal Filter Selector) */}
          {activeTab === 'filters' && (
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-700 dark:text-zinc-300">Visual Filter</span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {REEL_FILTERS.find((f) => f.id === filterId)?.name}
                </span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {REEL_FILTERS.map((f) => {
                  const isSelected = f.id === filterId;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterId(f.id)}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer shrink-0 min-w-[68px] ${
                        isSelected
                          ? 'border-red-600 bg-red-600/10 ring-1 ring-red-600'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400'
                      }`}
                    >
                      <span
                        style={{ background: f.swatchBackground }}
                        className="w-10 h-10 rounded-lg border border-black/10 dark:border-white/10 block"
                      />
                      <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 truncate w-full text-center">
                        {f.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Panel 3: Custom Edit (Brightness, Contrast, Saturation, Crop/Aspect, Playback Speed) */}
          {activeTab === 'edit' && (
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Custom Adjustments
                </span>
                <button
                  type="button"
                  onClick={handleResetAdjustments}
                  className="text-[11px] font-semibold text-red-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="space-y-2.5">
                <SliderField
                  label="Brightness"
                  value={brightness}
                  min={50}
                  max={150}
                  unit="%"
                  onChange={setBrightness}
                />
                <SliderField
                  label="Contrast"
                  value={contrast}
                  min={50}
                  max={150}
                  unit="%"
                  onChange={setContrast}
                />
                <SliderField
                  label="Saturation"
                  value={saturation}
                  min={0}
                  max={200}
                  unit="%"
                  onChange={setSaturation}
                />
              </div>

              {/* Aspect / Crop */}
              <div className="space-y-1.5 pt-1">
                <span className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Aspect / Crop
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'cover', label: '9:16 Full' },
                      { id: 'contain', label: 'Fit Frame' },
                      { id: 'square', label: '1:1 Square' },
                    ] as Array<{ id: ReelAspectMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAspectMode(opt.id)}
                      className={`min-h-[34px] rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        aspectMode === opt.id
                          ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white'
                          : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Playback Speed (Video only) */}
              {mediaType === 'video' && (
                <div className="space-y-1.5 pt-1">
                  <span className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Playback Speed
                  </span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {SPEED_OPTIONS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setPlaybackSpeed(spd)}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold border tabular-nums transition-colors cursor-pointer ${
                          playbackSpeed === spd
                            ? 'bg-red-600 border-red-600 text-white'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Caption */}
      <div>
        <label
          htmlFor="reel-create-caption"
          className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
        >
          Caption
        </label>
        <textarea
          id="reel-create-caption"
          rows={2}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Describe your Reel..."
          className="w-full p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600 resize-none"
        />
      </div>

      {/* Publish Reel & Discard */}
      <div className="flex items-center gap-2 pt-1">
        {onDiscard && (
          <button
            type="button"
            disabled={isPublishing}
            onClick={onDiscard}
            className="h-11 px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300 font-semibold text-xs sm:text-sm transition-colors cursor-pointer shrink-0"
          >
            Discard
          </button>
        )}
        <button
          type="submit"
          disabled={isUploadingMedia || isMusicUploading || isPublishing || !effectiveMediaPreviewUrl}
          className="flex-1 h-11 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
        >
          {isPublishing
            ? 'Publishing Reel...'
            : isUploadingMedia
              ? 'Uploading media...'
              : isMusicUploading
                ? 'Uploading music...'
                : 'Publish Reel'}
        </button>
      </div>

      <MusicSelectorModal
        isOpen={showMusicModal}
        onClose={() => setShowMusicModal(false)}
        currentTrack={selectedModalTrack}
        onSelectTrack={(track) => {
          setSelectedModalTrack(track);
          if (track) {
            setSelectedPresetId(track.id);
            setAudioLabel(track.audioLabel);
            setCloudMusicUrl(track.musicUrl || '');
            setLocalMusicPreviewUrl('');
            setMusicUrlInput('');
            setMusicStartSec(track.musicStartSec || 0);
            setIsMusicPreviewPlaying(true);
          } else {
            setSelectedPresetId(null);
            setCloudMusicUrl('');
            setLocalMusicPreviewUrl('');
            setMusicStartSec(0);
            setIsMusicPreviewPlaying(false);
            setAudioLabel('Original Audio · Rise');
          }
        }}
      />
    </form>
  );
};

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}

function SliderField({ label, value, min, max, unit, onChange }: SliderFieldProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-zinc-600 dark:text-zinc-400">{label}</span>
        <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="w-full accent-red-600 cursor-pointer"
      />
    </div>
  );
}
