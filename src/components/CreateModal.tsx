import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Film,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  SwitchCamera,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { uploadToCloudinary } from '../services/storageService';
import { EditorialVisualVariant, MediaType } from '../types/rise';
import {
  REEL_MUSIC_PRESETS,
  ReelMusicPreset,
  createPresetTrackWavFile,
} from '../utils/reelStudio';
import type { CapturedStudioResult } from './CameraStudioModal';
import { ReelComposer, ReelPublishPayload } from './ReelComposer';
import { usePermissions } from '../context/PermissionsContext';
import { MusicSelectorModal, SelectedMusicTrack } from './MusicSelectorModal';

interface CreateModalProps {
  isOpen: boolean;
  initialMode?: 'post' | 'reel' | 'story';
  initialCapturedMedia?: CapturedStudioResult | null;
  onClearCapturedMedia?: () => void;
  onClose: () => void;
  onPublishPost: (payload: {
    mediaUrl?: string;
    mediaType?: MediaType;
    visualVariant?: EditorialVisualVariant;
    caption: string;
    location?: string;
    cssFilter?: string;
    audioLabel?: string;
    musicUrl?: string;
    musicStartSec?: number;
  }) => Promise<void>;
  onPublishReel: (payload: ReelPublishPayload) => Promise<void>;
  onPublishStory: (payload: {
    mediaUrl?: string;
    mediaType?: MediaType;
    visualVariant?: EditorialVisualVariant;
    cssFilter?: string;
    caption: string;
    audioLabel?: string;
    musicUrl?: string;
    musicStartSec?: number;
    musicVolume?: number;
    muteOriginalAudio?: boolean;
  }) => Promise<void>;
}

type ViewStep = 'camera' | 'publish';
type FlashMode = 'off' | 'on' | 'auto';
export type FilterKey = 'normal' | 'vivid' | 'warm' | 'cool' | 'mono' | 'vintage' | 'fade';

const DEFAULT_SAMPLE_MEDIA =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%2318181b"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Captured Shot</text></svg>';

export const FILTER_PRESETS: Record<FilterKey, { label: string; css: string; emoji: string }> = {
  normal: { label: 'Normal', css: 'none', emoji: '✨' },
  vivid: { label: 'Vivid', css: 'saturate(1.4) contrast(1.1)', emoji: '🌈' },
  warm: { label: 'Warm', css: 'sepia(0.3) saturate(1.25) contrast(1.05)', emoji: '🌅' },
  cool: { label: 'Cool', css: 'hue-rotate(190deg) saturate(1.15) brightness(1.02)', emoji: '❄️' },
  mono: { label: 'Mono', css: 'grayscale(1) contrast(1.25)', emoji: '🎬' },
  vintage: { label: 'Vintage', css: 'sepia(0.4) contrast(0.95) brightness(1.05)', emoji: '📼' },
  fade: { label: 'Fade', css: 'contrast(0.85) brightness(1.1) saturate(0.9)', emoji: '🌫️' },
};

export const CreateModal: React.FC<CreateModalProps> = ({
  isOpen,
  initialMode = 'post',
  initialCapturedMedia = null,
  onClearCapturedMedia,
  onClose,
  onPublishPost,
  onPublishReel,
  onPublishStory,
}) => {
  const { openBlockedHelp } = usePermissions();

  // Primary view step: 'camera' (full viewfinder) vs 'publish' (edit & share)
  const [viewStep, setViewStep] = useState<ViewStep>(
    initialCapturedMedia ? 'publish' : 'camera'
  );
  const [mode, setMode] = useState<'post' | 'reel' | 'story'>(initialMode);

  // Camera & Viewfinder controls
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [flashMode, setFlashMode] = useState<FlashMode>('off');
  const [activeFilter, setActiveFilter] = useState<FilterKey>('normal');
  const [bakedFilterKey, setBakedFilterKey] = useState<FilterKey | null>(null);
  const [selectedMusicTrack, setSelectedMusicTrack] = useState<SelectedMusicTrack | null>(null);
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [vignette, setVignette] = useState(false);
  const [gridOn, setGridOn] = useState(false);
  const [squareMode, setSquareMode] = useState(false);
  const [timerSec, setTimerSec] = useState<0 | 3 | 10>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showExtraTools, setShowExtraTools] = useState(false);
  const [showTextSticker, setShowTextSticker] = useState(false);
  const [textSticker, setTextSticker] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // Camera Hardware State
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [, setIsStartingCamera] = useState(false);
  const [cameraErrorMessage, setCameraErrorMessage] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  // Media & Publish State
  const [mediaUrl, setMediaUrl] = useState(DEFAULT_SAMPLE_MEDIA);
  const [mediaType, setMediaType] = useState<MediaType>('image');
  const [visualVariant, setVisualVariant] = useState<EditorialVisualVariant | undefined>(undefined);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [error, setError] = useState('');
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [reelResetKey, setReelResetKey] = useState(0);

  // Story music/audio state
  const [selectedStoryPresetId, setSelectedStoryPresetId] = useState<string | null>(null);
  const [storyAudioLabel, setStoryAudioLabel] = useState('Original Audio');
  const [localStoryMusicPreviewUrl, setLocalStoryMusicPreviewUrl] = useState('');
  const [cloudStoryMusicUrl, setCloudStoryMusicUrl] = useState('');
  const [storyMusicVolume, setStoryMusicVolume] = useState(80);
  const [storyMuteOriginalAudio, setStoryMuteOriginalAudio] = useState(false);
  const [isStoryMusicUploading, setIsStoryMusicUploading] = useState(false);
  const [isStoryMusicPreviewPlaying, setIsStoryMusicPreviewPlaying] = useState(false);

  // Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const shutterPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const countdownIntervalRef = useRef<number | null>(null);
  const cameraAttemptIdRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const capturedMediaBlobRef = useRef<string | null>(null);
  const localStoryMusicBlobRef = useRef<string | null>(null);
  const storyMusicAudioRef = useRef<HTMLAudioElement | null>(null);
  const processedStudioFileRef = useRef<File | null>(null);
  const onClearCapturedMediaRef = useRef(onClearCapturedMedia);
  onClearCapturedMediaRef.current = onClearCapturedMedia;

  const wantsReelAudio = mode === 'reel';
  const effectiveStoryMusicPreviewUrl =
    localStoryMusicPreviewUrl || cloudStoryMusicUrl || selectedMusicTrack?.musicUrl || '';

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(''), 1800);
  };

  const clearCountdownTimer = () => {
    if (countdownIntervalRef.current) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCountdown(null);
  };

  const clearStoryMusic = () => {
    setIsStoryMusicPreviewPlaying(false);
    setSelectedStoryPresetId(null);
    setCloudStoryMusicUrl('');
    if (localStoryMusicBlobRef.current) {
      URL.revokeObjectURL(localStoryMusicBlobRef.current);
      localStoryMusicBlobRef.current = null;
    }
    setLocalStoryMusicPreviewUrl('');
    setStoryAudioLabel('Original Audio');
    setStoryMuteOriginalAudio(false);
  };

  const stopCamera = () => {
    cameraAttemptIdRef.current += 1;
    if (shutterPressTimerRef.current) {
      window.clearTimeout(shutterPressTimerRef.current);
      shutterPressTimerRef.current = null;
    }
    longPressTriggeredRef.current = false;
    clearCountdownTimer();
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  const startCamera = async (
    targetFacing: 'environment' | 'user',
    withAudio: boolean = wantsReelAudio
  ) => {
    stopCamera();
    const attemptId = cameraAttemptIdRef.current;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setIsCameraActive(false);
      setCameraErrorMessage('Live camera is not supported in this browser.');
      return;
    }

    setIsStartingCamera(true);
    setCameraErrorMessage('');
    try {
      const isFront = targetFacing === 'user';
      const videoConstraints: MediaTrackConstraints = isFront
        ? {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1080 },
            height: { ideal: 1920 },
          };

      const constraints: MediaStreamConstraints = {
        video: videoConstraints,
        audio: withAudio,
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch {
        if (withAudio) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: true,
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          }
        } else {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      }

      if (attemptId !== cameraAttemptIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      // If MediaStreamTrack.prototype.getCapabilities supports zoom, set advanced: [{ zoom: 1 }]
      if (isFront) {
        try {
          const videoTrack = stream.getVideoTracks()[0];
          if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
            const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
              zoom?: { min: number; max: number };
            };
            if (caps?.zoom && typeof videoTrack.applyConstraints === 'function') {
              await videoTrack.applyConstraints({
                advanced: [{ zoom: 1 } as MediaTrackConstraintSet],
              });
            }
          }
        } catch {
          // ignore zoom error
        }
      }

      if (attemptId !== cameraAttemptIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      cameraStreamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // ignore play error
        }
      }
      setIsCameraActive(true);
      setCameraErrorMessage('');
    } catch (err) {
      if (attemptId !== cameraAttemptIdRef.current) return;
      const errName = ((err as { name?: string })?.name || 'Error');
      setIsCameraActive(false);
      setCameraErrorMessage(
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'Camera access was blocked. Tap settings or choose from Gallery.'
          : 'Live camera is currently unavailable. Choose from Gallery below.'
      );
    } finally {
      if (attemptId === cameraAttemptIdRef.current) {
        setIsStartingCamera(false);
      }
    }
  };

  // Sync initial mode and incoming studio capture
  useEffect(() => {
    if (isOpen) {
      if (initialCapturedMedia) {
        setMode(initialCapturedMedia.targetMode);
        setViewStep('publish');
      } else {
        setMode(initialMode);
        setViewStep('camera');
      }
    } else {
      stopCamera();
      setIsStoryMusicPreviewPlaying(false);
    }
  }, [isOpen, initialMode, initialCapturedMedia]);

  // Handle incoming media from studio
  useEffect(() => {
    if (!isOpen || !initialCapturedMedia) return;
    if (processedStudioFileRef.current === initialCapturedMedia.file) return;
    processedStudioFileRef.current = initialCapturedMedia.file;
    let cancelled = false;

    setMode(initialCapturedMedia.targetMode);
    setViewStep('publish');
    setMediaUrl(initialCapturedMedia.previewUrl);
    setMediaType('image');
    setUploadedFileName(initialCapturedMedia.file.name);
    if (initialCapturedMedia.suggestedCaption) {
      setCaption(initialCapturedMedia.suggestedCaption);
    }

    setIsUploading(true);
    uploadToCloudinary(initialCapturedMedia.file)
      .then((uploaded) => {
        if (cancelled) return;
        setMediaUrl(uploaded.url);
        setMediaType(uploaded.mediaType);
        onClearCapturedMediaRef.current?.();
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Upload failed';
        setError(msg.startsWith('Cloudinary') ? msg : `Cloudinary upload failed: ${msg}`);
      })
      .finally(() => {
        if (!cancelled) setIsUploading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, initialCapturedMedia]);

  // Start/Stop camera on viewStep, facingMode, or reel audio requirement change
  useEffect(() => {
    if (isOpen && viewStep === 'camera') {
      void startCamera(facingMode, wantsReelAudio);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, viewStep, facingMode, wantsReelAudio]);

  // Cleanup blob URLs and active timers on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      if (capturedMediaBlobRef.current) {
        URL.revokeObjectURL(capturedMediaBlobRef.current);
      }
      if (localStoryMusicBlobRef.current) {
        URL.revokeObjectURL(localStoryMusicBlobRef.current);
      }
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Story music audio preview sync
  useEffect(() => {
    const audio = storyMusicAudioRef.current;
    if (!audio || !effectiveStoryMusicPreviewUrl) return;
    audio.volume = Math.max(0, Math.min(1, storyMusicVolume / 100));
    if (isStoryMusicPreviewPlaying && mode === 'story' && isOpen && viewStep === 'publish') {
      const startSec = selectedMusicTrack?.musicStartSec || 0;
      if (startSec > 0 && audio.readyState >= 1 && audio.currentTime < startSec) {
        try {
          audio.currentTime = startSec;
        } catch {
          // ignore seek errors
        }
      }
      audio.play().catch(() => {
        setIsStoryMusicPreviewPlaying(false);
      });
    } else {
      audio.pause();
    }
  }, [
    effectiveStoryMusicPreviewUrl,
    storyMusicVolume,
    isStoryMusicPreviewPlaying,
    selectedMusicTrack?.musicStartSec,
    mode,
    isOpen,
    viewStep,
  ]);

  if (!isOpen) return null;

  // Handle Pick/Capture Media Transition to Publish Step
  const handleMediaPickedOrCaptured = async (
    file: File,
    type: MediaType,
    bakedFilter: FilterKey | null = null
  ) => {
    setError('');
    setUploadedFileName(file.name);
    setBakedFilterKey(bakedFilter);

    if (capturedMediaBlobRef.current) {
      URL.revokeObjectURL(capturedMediaBlobRef.current);
    }
    const localUrl = URL.createObjectURL(file);
    capturedMediaBlobRef.current = localUrl;
    setMediaUrl(localUrl);
    setMediaType(type);
    setVisualVariant(undefined);

    if (textSticker.trim() && !caption.trim()) {
      setCaption(textSticker.trim());
    }

    // Immediately enter Step 5 (Preview & Publish)
    setViewStep('publish');

    // Start background upload so it's ready when user taps Share
    setIsUploading(true);
    try {
      const uploaded = await uploadToCloudinary(file);
      setMediaUrl(uploaded.url);
      setMediaType(uploaded.mediaType);
      if (capturedMediaBlobRef.current === localUrl) {
        URL.revokeObjectURL(localUrl);
        capturedMediaBlobRef.current = null;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setError(msg.startsWith('Cloudinary') ? msg : `Cloudinary upload failed: ${msg}`);
    } finally {
      setIsUploading(false);
    }
  };

  // Perform Canvas Photo Snapshot
  const performCaptureSnapshot = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) {
      // If camera frame not available, open gallery
      galleryInputRef.current?.click();
      return;
    }

    if (flashMode === 'on' || flashMode === 'auto') {
      setIsFlashing(true);
      window.setTimeout(() => setIsFlashing(false), 160);
    }

    const width = video.videoWidth || 1080;
    const height = video.videoHeight || 1920;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    const cssFilter = FILTER_PRESETS[activeFilter]?.css;
    if (cssFilter && cssFilter !== 'none') {
      ctx.filter = cssFilter;
    }
    ctx.drawImage(video, 0, 0, width, height);

    if (textSticker.trim()) {
      ctx.restore();
      ctx.save();
      ctx.font = 'bold 54px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 14;
      ctx.fillText(textSticker.trim(), width / 2, height / 2);
    }
    ctx.restore();

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `${mode}_photo_${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopCamera();
        void handleMediaPickedOrCaptured(
          file,
          'image',
          activeFilter !== 'normal' ? activeFilter : null
        );
      },
      'image/jpeg',
      0.92
    );
  };

  // Toggle Video Recording (MediaRecorder)
  const handleToggleRecordVideo = () => {
    if (!cameraStreamRef.current) {
      galleryInputRef.current?.click();
      return;
    }

    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
    } else {
      recordedChunksRef.current = [];
      let recorder: MediaRecorder;
      try {
        const mimeCandidates = [
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9,opus',
          'video/webm',
          'video/mp4',
        ];
        const mimeType =
          typeof MediaRecorder !== 'undefined'
            ? mimeCandidates.find((t) => {
                try {
                  return MediaRecorder.isTypeSupported(t);
                } catch {
                  return false;
                }
              })
            : undefined;
        recorder = mimeType
          ? new MediaRecorder(cameraStreamRef.current, { mimeType })
          : new MediaRecorder(cameraStreamRef.current);
      } catch {
        recorder = new MediaRecorder(cameraStreamRef.current);
      }

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const type = recorder.mimeType || 'video/webm';
        const ext = type.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(recordedChunksRef.current, { type });
        if (blob.size === 0) return;
        const file = new File([blob], `${mode}_video_${Date.now()}.${ext}`, { type });
        stopCamera();
        void handleMediaPickedOrCaptured(file, 'video');
      };

      recorder.start(200);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    }
  };

  // Center Shutter Button Click Handler
  const handleShutterClick = () => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

    if (mode === 'reel') {
      handleToggleRecordVideo();
      return;
    }

    if (countdown !== null) {
      clearCountdownTimer();
      return;
    }

    if (timerSec > 0) {
      clearCountdownTimer();
      setCountdown(timerSec);
      let current = timerSec;
      countdownIntervalRef.current = window.setInterval(() => {
        current -= 1;
        if (current <= 0) {
          clearCountdownTimer();
          performCaptureSnapshot();
        } else {
          setCountdown(current);
        }
      }, 1000);
    } else {
      performCaptureSnapshot();
    }
  };

  // Press-and-hold video recording support (unified Pointer Events)
  const handleShutterPointerDown = () => {
    if (mode === 'reel') return;
    if (shutterPressTimerRef.current) {
      window.clearTimeout(shutterPressTimerRef.current);
    }
    longPressTriggeredRef.current = false;
    shutterPressTimerRef.current = window.setTimeout(() => {
      shutterPressTimerRef.current = null;
      longPressTriggeredRef.current = true;
      handleToggleRecordVideo();
    }, 450);
  };

  const handleShutterPointerUp = () => {
    if (shutterPressTimerRef.current) {
      window.clearTimeout(shutterPressTimerRef.current);
      shutterPressTimerRef.current = null;
    }
    if (isRecording && mode !== 'reel') {
      handleToggleRecordVideo();
    }
  };

  // Gallery file picked
  const handlePickGalleryFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isVid = file.type.startsWith('video/');
    stopCamera();
    void handleMediaPickedOrCaptured(file, isVid ? 'video' : 'image');
  };

  // Camera lens flip
  const handleFlipCamera = () => {
    if (isRecording) return;
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    showToast(nextFacing === 'user' ? 'Front Camera (Selfie)' : 'Back Camera');
  };

  // Flash toggle
  const toggleFlash = () => {
    const nextFlash: FlashMode =
      flashMode === 'off' ? 'on' : flashMode === 'on' ? 'auto' : 'off';
    setFlashMode(nextFlash);
    showToast(`Flash: ${nextFlash.toUpperCase()}`);
  };

  // Cycle filters
  const cycleFilter = () => {
    const filterKeys = Object.keys(FILTER_PRESETS) as FilterKey[];
    const idx = filterKeys.indexOf(activeFilter);
    const nextKey = filterKeys[(idx + 1) % filterKeys.length];
    setActiveFilter(nextKey);
    showToast(`Filter: ${FILTER_PRESETS[nextKey].label}`);
  };

  // Cycle timer
  const cycleTimer = () => {
    const next = timerSec === 0 ? 3 : timerSec === 3 ? 10 : 0;
    setTimerSec(next);
    showToast(`Timer: ${next === 0 ? 'Off' : `${next}s`}`);
  };

  // Switch Post / Story / Reel mode
  const handleSwitchMode = (targetMode: 'post' | 'story' | 'reel') => {
    if (isRecording) return;
    clearCountdownTimer();
    setMode(targetMode);
    showToast(`${targetMode.toUpperCase()} Mode`);
  };

  // Discard captured media and return to camera viewfinder
  const handleDiscardBackToCamera = () => {
    if (caption.trim() || uploadedFileName || mediaUrl !== DEFAULT_SAMPLE_MEDIA) {
      setShowDiscardConfirm(true);
    } else {
      executeDiscardBackToCamera();
    }
  };

  const executeDiscardBackToCamera = () => {
    setShowDiscardConfirm(false);
    clearCountdownTimer();
    if (capturedMediaBlobRef.current?.startsWith('blob:')) {
      URL.revokeObjectURL(capturedMediaBlobRef.current);
      capturedMediaBlobRef.current = null;
    }
    clearStoryMusic();
    setSelectedMusicTrack(null);
    setBakedFilterKey(null);
    setActiveFilter('normal');
    setCaption('');
    setLocation('');
    setTextSticker('');
    setUploadedFileName(null);
    setMediaUrl(DEFAULT_SAMPLE_MEDIA);
    setMediaType('image');
    setError('');
    setIsPublishing(false);
    setIsUploading(false);
    setReelResetKey((k) => k + 1);
    setViewStep('camera');
  };

  // Completely exit create flow
  const executeClose = () => {
    stopCamera();
    if (capturedMediaBlobRef.current?.startsWith('blob:')) {
      URL.revokeObjectURL(capturedMediaBlobRef.current);
      capturedMediaBlobRef.current = null;
    }
    clearStoryMusic();
    setSelectedMusicTrack(null);
    setCaption('');
    setLocation('');
    setTextSticker('');
    setUploadedFileName(null);
    setMediaUrl(DEFAULT_SAMPLE_MEDIA);
    onClearCapturedMediaRef.current?.();
    onClose();
  };

  // Story Music Presets
  const handleSelectStoryMusicPreset = async (preset: ReelMusicPreset) => {
    setError('');
    setSelectedMusicTrack(null);
    setSelectedStoryPresetId(preset.id);
    if (localStoryMusicBlobRef.current) {
      URL.revokeObjectURL(localStoryMusicBlobRef.current);
    }
    const { file, previewUrl } = createPresetTrackWavFile(preset);
    localStoryMusicBlobRef.current = previewUrl;
    setLocalStoryMusicPreviewUrl(previewUrl);
    setCloudStoryMusicUrl('');
    setStoryAudioLabel(`${preset.title} · ${preset.artist}`);
    setIsStoryMusicPreviewPlaying(true);

    setIsStoryMusicUploading(true);
    try {
      const uploaded = await uploadToCloudinary(file);
      setCloudStoryMusicUrl(uploaded.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setError(msg.startsWith('Cloudinary') ? msg : `Music upload failed: ${msg}`);
    } finally {
      setIsStoryMusicUploading(false);
    }
  };

  const handleStoryMusicFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 40 * 1024 * 1024) {
      setError('Audio file is too large (max 40 MB).');
      return;
    }

    setError('');
    setSelectedMusicTrack(null);
    setSelectedStoryPresetId(null);
    if (localStoryMusicBlobRef.current) {
      URL.revokeObjectURL(localStoryMusicBlobRef.current);
    }
    const previewUrl = URL.createObjectURL(file);
    localStoryMusicBlobRef.current = previewUrl;
    setLocalStoryMusicPreviewUrl(previewUrl);
    setCloudStoryMusicUrl('');
    setStoryAudioLabel(file.name.replace(/\.[^/.]+$/, '').slice(0, 120) || 'Custom Track');
    setIsStoryMusicPreviewPlaying(true);

    setIsStoryMusicUploading(true);
    try {
      const uploaded = await uploadToCloudinary(file);
      setCloudStoryMusicUrl(uploaded.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setError(msg.startsWith('Cloudinary') ? msg : `Music upload failed: ${msg}`);
    } finally {
      setIsStoryMusicUploading(false);
    }
  };

  // Form Submit for Post / Story
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!caption.trim()) {
      setError('Please add a caption before publishing.');
      return;
    }
    if (mediaUrl.trim().startsWith('blob:')) {
      setError('Media is still uploading to cloud storage. Please wait a moment.');
      return;
    }
    if (mode === 'story' && isStoryMusicUploading) {
      setError('Please wait for Story music upload to finish.');
      return;
    }

    const resolvedStoryMusicUrl = selectedMusicTrack?.musicUrl || cloudStoryMusicUrl || undefined;
    if (resolvedStoryMusicUrl?.startsWith('blob:')) {
      setError('Soundtrack is still uploading or failed to upload. Please wait or re-select audio.');
      return;
    }

    const publishCssFilter =
      bakedFilterKey === activeFilter || activeFilter === 'normal'
        ? undefined
        : FILTER_PRESETS[activeFilter]?.css;

    setError('');
    setIsPublishing(true);
    try {
      if (mode === 'post') {
        await onPublishPost({
          mediaUrl: mediaUrl.trim() || undefined,
          mediaType,
          visualVariant,
          cssFilter: publishCssFilter,
          caption: caption.trim(),
          location: location.trim() || undefined,
          audioLabel: selectedMusicTrack?.audioLabel,
          musicUrl: selectedMusicTrack?.musicUrl,
          musicStartSec: selectedMusicTrack?.musicStartSec,
        });
      } else {
        await onPublishStory({
          mediaUrl: mediaUrl.trim() || undefined,
          mediaType,
          visualVariant,
          cssFilter: publishCssFilter,
          caption: caption.trim(),
          audioLabel:
            selectedMusicTrack?.audioLabel ||
            (cloudStoryMusicUrl ? storyAudioLabel.trim() || 'Rise Audio' : undefined),
          musicUrl: resolvedStoryMusicUrl,
          musicStartSec: selectedMusicTrack?.musicStartSec,
          musicVolume: resolvedStoryMusicUrl ? storyMusicVolume : undefined,
          muteOriginalAudio:
            resolvedStoryMusicUrl && mediaType === 'video' ? storyMuteOriginalAudio : undefined,
        });
      }
      executeClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish to Firestore.');
    } finally {
      setIsPublishing(false);
    }
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const secs = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  /* ========================================================================= */
  /* STEP 1: FULL-SCREEN INSTAGRAM/SNAPCHAT CAMERA CAPTURE SCREEN              */
  /* ========================================================================= */
  if (viewStep === 'camera') {
    return (
      <div className="fixed inset-0 h-[100dvh] w-full bg-black z-50 overflow-hidden select-none flex flex-col justify-between">
        {/* Full-bleed Live Camera Video Canvas */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover transition-all ${
            squareMode ? 'aspect-square my-auto' : ''
          }`}
          style={{
            transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
            filter: FILTER_PRESETS[activeFilter]?.css || 'none',
          }}
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Hidden Gallery Input */}
        <input
          ref={galleryInputRef}
          type="file"
          accept={mode === 'reel' ? 'video/*,image/*' : 'image/*,video/*'}
          onChange={handlePickGalleryFile}
          className="sr-only"
        />

        {/* Camera Unavailable / Blocked Overlay */}
        {!isCameraActive && (
          <div className="absolute inset-0 bg-zinc-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3 z-15 pointer-events-auto">
            <div className="w-16 h-16 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-red-500 shadow-xl">
              <Camera className="w-8 h-8" />
            </div>
            <div className="space-y-1 max-w-xs">
              <p className="font-display font-bold text-sm text-white">Live Camera</p>
              <p className="text-xs text-zinc-400">
                {cameraErrorMessage || 'Camera preview unavailable in this browser.'}
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer shadow-lg"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Gallery / Upload</span>
              </button>
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="min-h-[40px] px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {/* 3x3 Rule-of-Thirds Grid Overlay */}
        {gridOn && (
          <div className="absolute inset-0 pointer-events-none z-15 grid grid-cols-3 grid-rows-3 opacity-60">
            <div className="border-r border-b border-white/20" />
            <div className="border-r border-b border-white/20" />
            <div className="border-b border-white/20" />
            <div className="border-r border-b border-white/20" />
            <div className="border-r border-b border-white/20" />
            <div className="border-b border-white/20" />
            <div className="border-r border-white/20" />
            <div className="border-r border-white/20" />
            <div />
          </div>
        )}

        {/* Cinematic Vignette Overlay */}
        {vignette && (
          <div
            className="absolute inset-0 pointer-events-none z-15"
            style={{ boxShadow: 'inset 0 0 100px rgba(0,0,0,0.88)' }}
          />
        )}

        {/* Flash Simulation Overlay */}
        {isFlashing && (
          <div className="absolute inset-0 bg-white z-40 pointer-events-none animate-out fade-out duration-150" />
        )}

        {/* Timer Countdown Screen Overlay */}
        {countdown !== null && (
          <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none bg-black/30">
            <span className="text-8xl font-black text-white drop-shadow-2xl animate-ping tabular-nums">
              {countdown}
            </span>
          </div>
        )}

        {/* On-Screen Text Sticker Prompt */}
        {showTextSticker && (
          <div className="absolute inset-x-6 top-32 z-35 flex flex-col items-center gap-2 pointer-events-auto">
            <input
              type="text"
              autoFocus
              value={textSticker}
              onChange={(e) => setTextSticker(e.target.value)}
              placeholder="Type caption sticker..."
              className="w-full max-w-sm px-4 py-2.5 rounded-2xl bg-black/60 backdrop-blur-md border border-white/40 text-center font-bold text-lg text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-red-500 shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setShowTextSticker(false)}
              className="px-3 py-1 rounded-full bg-white text-zinc-950 font-bold text-xs cursor-pointer shadow"
            >
              Done
            </button>
          </div>
        )}

        {/* Quick Toast Notification */}
        {toastMessage && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-35 px-3.5 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/20 text-white text-xs font-semibold shadow-lg">
            {toastMessage}
          </div>
        )}

        {/* Recording Status Pill */}
        {isRecording && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-35 px-3 py-1 rounded-full bg-red-600/90 text-white text-xs font-bold tabular-nums flex items-center gap-2 shadow-lg backdrop-blur-md animate-pulse">
            <span className="w-2.5 h-2.5 rounded-full bg-white" />
            <span>REC {formatDuration(recordSeconds)}</span>
          </div>
        )}

        {/* 2. Top Controls: Close (X), Flash toggle, Settings (gear) */}
        <div className="absolute top-0 left-0 right-0 z-30 pt-safe px-4 py-3 flex items-center justify-between pointer-events-none bg-gradient-to-b from-black/70 via-black/25 to-transparent">
          <button
            type="button"
            onClick={executeClose}
            aria-label="Close camera"
            className="pointer-events-auto min-h-[42px] min-w-[42px] rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-md transition-all active:scale-90 cursor-pointer shadow"
          >
            <X className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={toggleFlash}
            aria-label="Toggle flash"
            className="pointer-events-auto min-h-[42px] min-w-[42px] rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-md transition-all active:scale-90 cursor-pointer shadow relative"
          >
            {flashMode === 'on' ? (
              <Zap className="w-5 h-5 text-amber-400 fill-amber-400" />
            ) : flashMode === 'auto' ? (
              <div className="relative">
                <Zap className="w-5 h-5 text-amber-300" />
                <span className="absolute -top-1 -right-1 text-[9px] font-extrabold text-amber-300">
                  A
                </span>
              </div>
            ) : (
              <ZapOff className="w-5 h-5 text-white/80" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal((v) => !v)}
            aria-label="Camera settings"
            className="pointer-events-auto min-h-[42px] min-w-[42px] rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-md transition-all active:scale-90 cursor-pointer shadow"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        {/* 3. Left Side Tools: Aa, Effects, Draw/Brush, Expand/Chevron */}
        <div className="absolute left-4 top-20 z-30 flex flex-col items-center gap-3.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => setShowTextSticker((v) => !v)}
            aria-label="Text tool"
            className={`min-h-[40px] min-w-[40px] rounded-full ${
              showTextSticker
                ? 'bg-white text-zinc-950 shadow-md font-black'
                : 'bg-black/40 hover:bg-black/60 text-white'
            } backdrop-blur-md flex items-center justify-center font-bold text-xs transition-all active:scale-90 cursor-pointer shadow`}
            title="Add text sticker"
          >
            Aa
          </button>

          <button
            type="button"
            onClick={cycleFilter}
            aria-label="Filter effects"
            className={`min-h-[40px] min-w-[40px] rounded-full ${
              activeFilter !== 'normal'
                ? 'bg-red-600 text-white shadow-md'
                : 'bg-black/40 hover:bg-black/60 text-white'
            } backdrop-blur-md flex items-center justify-center transition-all active:scale-90 cursor-pointer shadow`}
            title="Filter effects"
          >
            <Sparkles className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setVignette((v) => !v)}
            aria-label="Cinematic mood"
            className={`min-h-[40px] min-w-[40px] rounded-full ${
              vignette
                ? 'bg-amber-500 text-white shadow-md'
                : 'bg-black/40 hover:bg-black/60 text-white'
            } backdrop-blur-md flex items-center justify-center transition-all active:scale-90 cursor-pointer shadow`}
            title="Cinematic vignette"
          >
            <Palette className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowMusicModal(true)}
            aria-label="Add music track"
            className={`min-h-[40px] min-w-[40px] rounded-full ${
              selectedMusicTrack
                ? 'bg-red-600 text-white shadow-md'
                : 'bg-black/40 hover:bg-black/60 text-white'
            } backdrop-blur-md flex items-center justify-center transition-all active:scale-90 cursor-pointer shadow`}
            title={selectedMusicTrack ? `Music: ${selectedMusicTrack.title}` : 'Add Music'}
          >
            <Music2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowExtraTools((v) => !v)}
            aria-label="More tools"
            className="min-h-[40px] min-w-[40px] rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md flex items-center justify-center transition-all active:scale-90 cursor-pointer shadow"
            title="More options"
          >
            {showExtraTools ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showExtraTools && (
            <div className="flex flex-col items-center gap-2 pt-1 animate-in fade-in zoom-in-95 duration-150">
              <button
                type="button"
                onClick={cycleTimer}
                className={`px-2 py-1 rounded-full text-[11px] font-bold backdrop-blur-md border ${
                  timerSec > 0
                    ? 'bg-amber-500 text-white border-amber-400'
                    : 'bg-black/50 text-white border-white/20'
                }`}
              >
                ⏱️ {timerSec === 0 ? 'Off' : `${timerSec}s`}
              </button>
              <button
                type="button"
                onClick={() => setGridOn((g) => !g)}
                className={`px-2 py-1 rounded-full text-[11px] font-bold backdrop-blur-md border ${
                  gridOn
                    ? 'bg-emerald-500 text-white border-emerald-400'
                    : 'bg-black/50 text-white border-white/20'
                }`}
              >
                📐 Grid
              </button>
              <button
                type="button"
                onClick={() => setSquareMode((s) => !s)}
                className={`px-2 py-1 rounded-full text-[11px] font-bold backdrop-blur-md border ${
                  squareMode
                    ? 'bg-blue-500 text-white border-blue-400'
                    : 'bg-black/50 text-white border-white/20'
                }`}
              >
                🔲 {squareMode ? '1:1' : 'Full'}
              </button>
            </div>
          )}
        </div>

        {/* 4. Bottom Capture Bar & Mode Switcher */}
        <div className="absolute bottom-0 left-0 right-0 z-30 pb-safe pb-5 pt-8 flex flex-col items-center gap-2.5 bg-gradient-to-t from-black/90 via-black/40 to-transparent pointer-events-none">
          {/* Horizontal Live Filter Selector Strip (7 visual filters) */}
          <div className="w-full max-w-sm px-4 overflow-x-auto no-scrollbar pointer-events-auto flex items-center justify-start sm:justify-center gap-2 py-1">
            {(Object.keys(FILTER_PRESETS) as FilterKey[]).map((fKey) => {
              const f = FILTER_PRESETS[fKey];
              const isSelected = activeFilter === fKey;
              return (
                <button
                  key={fKey}
                  type="button"
                  onClick={() => {
                    setActiveFilter(fKey);
                    showToast(`Filter: ${f.label}`);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 backdrop-blur-md cursor-pointer ${
                    isSelected
                      ? 'bg-white text-zinc-950 shadow-lg scale-105 ring-2 ring-white/80'
                      : 'bg-black/50 text-white/80 hover:text-white border border-white/20'
                  }`}
                >
                  <span className="text-xs">{f.emoji}</span>
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>

          {/* Shutter Dock */}
          <div className="flex items-center justify-center gap-4 sm:gap-6 w-full max-w-sm px-6 pointer-events-auto">
            {/* Gallery button */}
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              aria-label="Pick from gallery"
              className="w-12 h-12 rounded-2xl bg-zinc-900/80 hover:bg-zinc-800 border border-white/30 backdrop-blur-md flex items-center justify-center text-white transition-all active:scale-90 overflow-hidden cursor-pointer shadow-lg shrink-0"
            >
              <ImageIcon className="w-5 h-5 text-white/90" />
            </button>

            {/* Left Filter preview pill (Vivid) */}
            <button
              type="button"
              onClick={() => {
                setActiveFilter((prev) => (prev === 'vivid' ? 'normal' : 'vivid'));
                showToast(activeFilter === 'vivid' ? 'Filter: Normal' : 'Filter: Vivid');
              }}
              aria-label="Vivid filter"
              className={`w-9 h-9 rounded-full border transition-all hover:scale-105 active:scale-95 cursor-pointer shadow backdrop-blur-md flex items-center justify-center text-xs shrink-0 ${
                activeFilter === 'vivid'
                  ? 'border-amber-400 ring-2 ring-amber-400 bg-amber-500/40 text-amber-200'
                  : 'border-white/30 bg-black/40 text-white/80'
              }`}
            >
              🌈
            </button>

            {/* Large White Circular Shutter Button */}
            <button
              type="button"
              onClick={handleShutterClick}
              onPointerDown={handleShutterPointerDown}
              onPointerUp={handleShutterPointerUp}
              onPointerCancel={handleShutterPointerUp}
              onPointerLeave={handleShutterPointerUp}
              aria-label={
                mode === 'reel' ? (isRecording ? 'Stop recording' : 'Record reel') : 'Take photo'
              }
              className="w-20 h-20 rounded-full border-4 border-white p-1 flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer shadow-2xl shrink-0 touch-none"
            >
              {mode === 'reel' ? (
                <div
                  className={`w-full h-full bg-red-600 transition-all ${
                    isRecording ? 'rounded-lg w-8 h-8 animate-pulse' : 'rounded-full'
                  }`}
                />
              ) : (
                <div className="w-full h-full rounded-full bg-white active:bg-zinc-200 transition-colors" />
              )}
            </button>

            {/* Right Filter preview pill (Mono) */}
            <button
              type="button"
              onClick={() => {
                setActiveFilter((prev) => (prev === 'mono' ? 'normal' : 'mono'));
                showToast(activeFilter === 'mono' ? 'Filter: Normal' : 'Filter: Mono');
              }}
              aria-label="Mono filter"
              className={`w-9 h-9 rounded-full border transition-all hover:scale-105 active:scale-95 cursor-pointer shadow backdrop-blur-md flex items-center justify-center text-xs shrink-0 ${
                activeFilter === 'mono'
                  ? 'border-zinc-300 ring-2 ring-white bg-zinc-800/80 text-white'
                  : 'border-white/30 bg-black/40 text-white/80'
              }`}
            >
              🎬
            </button>

            {/* Camera Flip button */}
            <button
              type="button"
              disabled={isRecording}
              onClick={handleFlipCamera}
              aria-label="Switch camera lens"
              className="w-12 h-12 rounded-full bg-zinc-900/80 hover:bg-zinc-800 border border-white/30 backdrop-blur-md flex items-center justify-center text-white transition-all active:scale-90 disabled:opacity-40 cursor-pointer shadow-lg shrink-0"
            >
              <SwitchCamera className="w-5 h-5 text-white/90" />
            </button>
          </div>

          {/* Bottom Mode Switcher Row */}
          <div className="pointer-events-auto flex items-center justify-center gap-7 pt-1 select-none">
            <button
              type="button"
              disabled={isRecording}
              onClick={() => handleSwitchMode('post')}
              className={`text-xs tracking-widest uppercase transition-all cursor-pointer disabled:opacity-40 ${
                mode === 'post'
                  ? 'text-white font-extrabold scale-110 drop-shadow'
                  : 'text-white/60 font-semibold hover:text-white'
              }`}
            >
              POST
              {mode === 'post' && (
                <span className="w-1 h-1 rounded-full bg-white mx-auto block mt-0.5" />
              )}
            </button>
            <button
              type="button"
              disabled={isRecording}
              onClick={() => handleSwitchMode('story')}
              className={`text-xs tracking-widest uppercase transition-all cursor-pointer disabled:opacity-40 ${
                mode === 'story'
                  ? 'text-white font-extrabold scale-110 drop-shadow'
                  : 'text-white/60 font-semibold hover:text-white'
              }`}
            >
              STORY
              {mode === 'story' && (
                <span className="w-1 h-1 rounded-full bg-white mx-auto block mt-0.5" />
              )}
            </button>
            <button
              type="button"
              disabled={isRecording}
              onClick={() => handleSwitchMode('reel')}
              className={`text-xs tracking-widest uppercase transition-all cursor-pointer disabled:opacity-40 ${
                mode === 'reel'
                  ? 'text-white font-extrabold scale-110 drop-shadow'
                  : 'text-white/60 font-semibold hover:text-white'
              }`}
            >
              REEL
              {mode === 'reel' && (
                <span className="w-1 h-1 rounded-full bg-white mx-auto block mt-0.5" />
              )}
            </button>
          </div>
        </div>

        {/* Camera Quick Settings Modal */}
        {showSettingsModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-xs rounded-2xl bg-zinc-900 border border-zinc-800 p-5 shadow-2xl space-y-4 text-white">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                <span className="font-bold text-sm">Camera Settings</span>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="p-1 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Viewfinder Grid</span>
                  <button
                    type="button"
                    onClick={() => setGridOn((g) => !g)}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      gridOn ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {gridOn ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Self-Timer</span>
                  <button
                    type="button"
                    onClick={cycleTimer}
                    className="px-2.5 py-1 rounded-lg font-semibold bg-zinc-800 text-zinc-200"
                  >
                    {timerSec === 0 ? 'Off' : `${timerSec}s`}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Aspect Ratio</span>
                  <button
                    type="button"
                    onClick={() => setSquareMode((s) => !s)}
                    className="px-2.5 py-1 rounded-lg font-semibold bg-zinc-800 text-zinc-200"
                  >
                    {squareMode ? '1:1 Square' : 'Full (9:16)'}
                  </button>
                </div>

                <div className="pt-2 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettingsModal(false);
                      openBlockedHelp('camera');
                    }}
                    className="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-semibold text-xs text-zinc-200 cursor-pointer"
                  >
                    App &amp; Device Permissions
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* Music Selector Modal (available in camera view) */}
        <MusicSelectorModal
          isOpen={showMusicModal}
          onClose={() => setShowMusicModal(false)}
          currentTrack={selectedMusicTrack}
          onSelectTrack={(track) => {
            setSelectedMusicTrack(track);
            if (track) {
              clearStoryMusic();
              showToast(`Music: ${track.title}`);
            }
          }}
        />
      </div>
    );
  }

  /* ========================================================================= */
  /* STEP 5: PREVIEW & PUBLISH STEP (AFTER CAPTURE / GALLERY PICK)             */
  /* ========================================================================= */
  return (
    <div className="fixed inset-0 w-full h-[100dvh] max-w-none rounded-none z-50 bg-zinc-950 flex flex-col overflow-hidden text-white">
      {/* Top Header Bar */}
      <div className="px-4 sm:px-6 py-3 border-b border-zinc-800 flex items-center justify-between bg-zinc-950 sticky top-0 z-20 shrink-0">
        <button
          type="button"
          onClick={handleDiscardBackToCamera}
          aria-label="Discard shot and return to camera"
          className="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-zinc-900 border border-zinc-800 flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-red-500" />
          <span>Discard</span>
        </button>

        <h2 className="font-display font-bold text-base sm:text-lg text-white truncate">
          New {mode === 'post' ? 'Post' : mode === 'reel' ? 'Reel' : 'Story'}
        </h2>

        <button
          type="button"
          onClick={() => {
            if (mode === 'reel') {
              const formEl = document.getElementById('reel-composer-publish-form') as HTMLFormElement | null;
              formEl?.requestSubmit();
            } else {
              void handleSubmit();
            }
          }}
          disabled={isPublishing || isUploading}
          className="min-h-[38px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 shadow-lg"
        >
          {isPublishing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span>Share</span>
        </button>
      </div>

      {/* Body Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-24 space-y-4 max-w-xl mx-auto w-full">
        {mode === 'reel' ? (
          <ReelComposer
            key={reelResetKey}
            onPublishReel={onPublishReel}
            onDone={executeClose}
            onDiscard={handleDiscardBackToCamera}
            initialMediaUrl={mediaUrl}
            initialMediaType={mediaType}
            initialFileName={uploadedFileName}
            initialIsUploading={isUploading}
            initialFilterId={activeFilter}
            initialMusicTrack={selectedMusicTrack}
          />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs font-medium text-red-400 bg-red-950/50 px-3.5 py-2.5 rounded-xl border border-red-900"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <p className="min-w-0 break-words">{error}</p>
              </div>
            )}

            {/* Media Preview Card */}
            <div className="relative rounded-2xl overflow-hidden bg-black border border-zinc-800 flex items-center justify-center max-h-[420px] aspect-[4/5] mx-auto shadow-2xl">
              {mediaType === 'video' ? (
                <video
                  src={mediaUrl}
                  autoPlay
                  loop
                  playsInline
                  style={{
                    filter:
                      bakedFilterKey === activeFilter
                        ? 'none'
                        : FILTER_PRESETS[activeFilter]?.css || 'none',
                  }}
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={mediaUrl}
                  alt="Captured preview"
                  style={{
                    filter:
                      bakedFilterKey === activeFilter
                        ? 'none'
                        : FILTER_PRESETS[activeFilter]?.css || 'none',
                  }}
                  className="w-full h-full object-contain"
                />
              )}

              {isUploading && (
                <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-white px-3 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                  <span>Uploading to cloud storage...</span>
                </div>
              )}
            </div>

            {/* Horizontal Filter Selector Strip on Media Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="font-medium">Filter</span>
                <span className="text-zinc-200 font-semibold">
                  {FILTER_PRESETS[activeFilter]?.label || 'Normal'}
                </span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {(Object.keys(FILTER_PRESETS) as FilterKey[]).map((fKey) => {
                  const f = FILTER_PRESETS[fKey];
                  const isSelected = activeFilter === fKey;
                  return (
                    <button
                      key={fKey}
                      type="button"
                      onClick={() => setActiveFilter(fKey)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer border ${
                        isSelected
                          ? 'bg-red-600 border-red-600 text-white shadow-md'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white'
                      }`}
                    >
                      <span>{f.emoji}</span>
                      <span>{f.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {uploadedFileName && !isUploading && (
              <p className="text-[11px] text-zinc-400 text-center truncate">
                File: <span className="font-medium text-zinc-200">{uploadedFileName}</span>
              </p>
            )}

            {/* Caption */}
            <div>
              <label
                htmlFor="publish-caption"
                className="block text-xs font-medium text-zinc-400 mb-1.5"
              >
                Caption
              </label>
              <textarea
                id="publish-caption"
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={
                  mode === 'post'
                    ? 'Write a caption for your post...'
                    : 'Add a short note to your story...'
                }
                className="w-full p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-red-600 resize-none"
              />
            </div>

            {/* Location (Post only) */}
            {mode === 'post' && (
              <div>
                <label
                  htmlFor="publish-location"
                  className="block text-xs font-medium text-zinc-400 mb-1.5"
                >
                  Location (optional)
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="publish-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Tokyo, Mumbai, Dolomites..."
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
              </div>
            )}

            {/* Visual Variant (Post only) */}
            {mode === 'post' && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-400">
                  Visual Variant (optional)
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'tokyo-rain', label: 'Tokyo Rain' },
                      { id: 'alpine-ridge', label: 'Alpine' },
                      { id: 'crimson-wave', label: 'Crimson' },
                      { id: 'nocturne-grid', label: 'Nocturne' },
                    ] as const
                  ).map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        setVisualVariant((v) => (v === id ? undefined : id))
                      }
                      className={`min-h-[34px] px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        visualVariant === id
                          ? 'bg-red-600 border-red-600 text-white'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Music & Audio (Post) */}
            {mode === 'post' && (
              <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Music2 className="w-4 h-4 text-red-500" />
                    <span className="text-xs font-bold text-white">Music &amp; Soundtrack</span>
                  </div>
                  {selectedMusicTrack && (
                    <button
                      type="button"
                      onClick={() => setSelectedMusicTrack(null)}
                      className="text-[11px] text-zinc-400 hover:text-red-400 cursor-pointer"
                    >
                      Remove Track
                    </button>
                  )}
                </div>

                {selectedMusicTrack ? (
                  <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-red-600/20 text-red-400 flex items-center justify-center shrink-0">
                        <Music2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {selectedMusicTrack.title}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {selectedMusicTrack.artist}
                          {selectedMusicTrack.musicStartSec
                            ? ` · Starts at 0:${selectedMusicTrack.musicStartSec.toString().padStart(2, '0')}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMusicModal(true)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer shrink-0"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowMusicModal(true)}
                    className="w-full py-2.5 rounded-xl bg-zinc-800/80 hover:bg-zinc-800 text-xs font-semibold text-zinc-200 hover:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer border border-zinc-700/60"
                  >
                    <Plus className="w-3.5 h-3.5 text-red-500" />
                    <span>Add Music to Post</span>
                  </button>
                )}
              </div>
            )}

            {/* Story Music / Expiration (Story only) */}
            {mode === 'story' && (
              <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Music2 className="w-4 h-4 text-red-500" />
                    <span className="text-xs font-bold text-white">Story Soundtrack</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMusicModal(true)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 cursor-pointer"
                    >
                      {selectedMusicTrack ? 'Change Music' : 'Browse Music'}
                    </button>
                    {effectiveStoryMusicPreviewUrl && (
                      <button
                        type="button"
                        onClick={() => setIsStoryMusicPreviewPlaying((p) => !p)}
                        className="px-2 py-1 rounded-md text-[11px] font-semibold bg-zinc-800 text-zinc-200 flex items-center gap-1 cursor-pointer"
                      >
                        {isStoryMusicPreviewPlaying ? (
                          <Pause className="w-3 h-3 text-red-400" />
                        ) : (
                          <Play className="w-3 h-3 text-red-400" />
                        )}
                        <span>{isStoryMusicPreviewPlaying ? 'Pause' : 'Play'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedMusicTrack && (
                  <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Music2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      <span className="text-xs font-semibold text-white truncate">
                        {selectedMusicTrack.audioLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedMusicTrack(null)}
                      className="text-[11px] text-zinc-400 hover:text-red-400 cursor-pointer shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {REEL_MUSIC_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => void handleSelectStoryMusicPreset(preset)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        selectedStoryPresetId === preset.id
                          ? 'bg-red-600 border-red-600 text-white'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white'
                      }`}
                    >
                      {preset.title}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="text-[11px] font-semibold text-red-400 hover:underline cursor-pointer flex items-center gap-1">
                    <Upload className="w-3 h-3" />
                    <span>Upload Custom Audio</span>
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.ogg"
                      onChange={handleStoryMusicFileSelect}
                      className="sr-only"
                    />
                  </label>
                  {effectiveStoryMusicPreviewUrl && (
                    <button
                      type="button"
                      onClick={clearStoryMusic}
                      className="text-[11px] text-zinc-500 hover:text-red-400 cursor-pointer"
                    >
                      Remove Audio
                    </button>
                  )}
                </div>

                {isStoryMusicUploading && (
                  <p className="text-[11px] text-amber-400 flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Uploading soundtrack to cloud storage...</span>
                  </p>
                )}

                <audio
                  ref={storyMusicAudioRef}
                  src={effectiveStoryMusicPreviewUrl}
                  loop
                  onLoadedMetadata={(e) => {
                    const startSec = selectedMusicTrack?.musicStartSec || 0;
                    if (startSec > 0) {
                      try {
                        const dur = e.currentTarget.duration;
                        e.currentTarget.currentTime = Number.isFinite(dur)
                          ? Math.min(startSec, Math.max(0, dur - 0.5))
                          : startSec;
                      } catch {
                        // ignore seek error
                      }
                    }
                  }}
                  hidden
                />
              </div>
            )}

            {mode === 'story' && (
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                <Clock className="w-3.5 h-3.5 shrink-0 text-zinc-500" />
                <span>Stories automatically expire and disappear after 24 hours.</span>
              </p>
            )}

            {/* Bottom Action Row */}
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleDiscardBackToCamera}
                disabled={isPublishing}
                className="h-11 px-4 rounded-xl border border-zinc-800 hover:bg-zinc-900 text-zinc-300 font-semibold text-xs sm:text-sm transition-colors cursor-pointer shrink-0"
              >
                Discard Shot
              </button>
              <button
                type="submit"
                disabled={isUploading || isStoryMusicUploading || isPublishing}
                className="flex-1 h-11 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer shadow-lg"
              >
                {isPublishing
                  ? 'Publishing...'
                  : isUploading
                    ? 'Uploading media...'
                    : isStoryMusicUploading
                      ? 'Uploading soundtrack...'
                      : mode === 'post'
                        ? 'Share Post'
                        : 'Share Story (24h)'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Discard Confirmation Modal */}
      {showDiscardConfirm && (
        <div className="fixed inset-0 z-60 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="w-full max-w-sm rounded-2xl bg-zinc-900 border border-zinc-800 p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150"
            role="dialog"
            aria-modal="true"
            aria-labelledby="discard-dialog-title"
          >
            <div className="space-y-1.5 text-center">
              <h3 id="discard-dialog-title" className="font-display font-bold text-base text-white">
                Discard shot?
              </h3>
              <p className="text-xs text-zinc-400">
                Any unsaved edits will be discarded and you will return to the camera viewfinder.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="min-h-[40px] px-3 rounded-xl border border-zinc-800 hover:bg-zinc-800 text-xs font-semibold text-zinc-300 cursor-pointer transition-colors"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={executeDiscardBackToCamera}
                className="min-h-[40px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Music Selector Modal */}
      <MusicSelectorModal
        isOpen={showMusicModal}
        onClose={() => setShowMusicModal(false)}
        currentTrack={selectedMusicTrack}
        onSelectTrack={(track) => {
          setSelectedMusicTrack(track);
          if (track) {
            clearStoryMusic();
          }
        }}
      />
    </div>
  );
};
