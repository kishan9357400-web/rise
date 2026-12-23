import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Frame,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  SwitchCamera,
  Type,
  X,
} from 'lucide-react';
import {
  STUDIO_FILTERS,
  STUDIO_TEMPLATES,
  StudioAspectMode,
  StudioFilterId,
  StudioTemplateId,
  getFilterById,
  renderStudioPhotoToFile,
} from '../utils/cameraStudio';
import {
  QUICK_STUDIO_SAMPLES,
  getCameraPermissionDeniedMessage,
  isCameraPermissionError,
} from '../utils/cameraFallback';

const STUDIO_SAMPLE_IMAGES = QUICK_STUDIO_SAMPLES.filter((s) => Boolean(s.mediaUrl));

export interface CapturedStudioResult {
  file: File;
  previewUrl: string;
  suggestedCaption: string;
  targetMode: 'post' | 'story';
}

interface CameraStudioModalProps {
  isOpen: boolean;
  initialAspect?: StudioAspectMode;
  onClose: () => void;
  onUsePhoto: (result: CapturedStudioResult) => void;
}

type MobileControlTab = 'filters' | 'frames' | 'caption';

export const CameraStudioModal: React.FC<CameraStudioModalProps> = ({
  isOpen,
  initialAspect = 'post',
  onClose,
  onUsePhoto,
}) => {
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [aspectMode, setAspectMode] = useState<StudioAspectMode>(initialAspect);
  const [filterId, setFilterId] = useState<StudioFilterId>('normal');
  const [templateId, setTemplateId] = useState<StudioTemplateId>('clean');
  const [captionText, setCaptionText] = useState('');
  const [mobileTab, setMobileTab] = useState<MobileControlTab>('filters');

  const [cameraStatus, setCameraStatus] = useState<
    'idle' | 'starting' | 'ready' | 'unavailable'
  >('idle');
  const [cameraError, setCameraError] = useState('');
  const [importedImageUrl, setImportedImageUrl] = useState<string | null>(null);

  const [isCapturing, setIsCapturing] = useState(false);
  const [captured, setCaptured] = useState<{ file: File; previewUrl: string } | null>(null);
  const [captureError, setCaptureError] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const importedImgRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handedOffUrlRef = useRef<string | null>(null);
  const capturedUrlRef = useRef<string | null>(null);
  const importedUrlRef = useRef<string | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCameraStream = useCallback(
    async (mode: 'user' | 'environment') => {
      stopCameraStream();
      setCameraError('');
      setCameraStatus('starting');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('unavailable');
        setCameraError('Camera access is not supported in this browser. You can import a photo below.');
        return;
      }

      try {
        const isFront = mode === 'user';
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: isFront
              ? {
                  facingMode: 'user',
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                }
              : {
                  facingMode: { ideal: 'environment' },
                  width: { ideal: 1280 },
                  height: { ideal: 1600 },
                },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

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
            // ignore zoom adjustment errors
          }
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch {
            // Autoplay promise handled via onLoadedMetadata fallback
          }
        }
        setCameraStatus('ready');
      } catch (err) {
        const message = isCameraPermissionError(err)
          ? getCameraPermissionDeniedMessage()
          : 'No active camera found on this device. Upload a photo or pick a Quick studio sample below.';
        setCameraStatus('unavailable');
        setCameraError(message);
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      if (capturedUrlRef.current && capturedUrlRef.current !== handedOffUrlRef.current) {
        URL.revokeObjectURL(capturedUrlRef.current);
      }
      capturedUrlRef.current = null;
      if (importedUrlRef.current) {
        URL.revokeObjectURL(importedUrlRef.current);
        importedUrlRef.current = null;
      }
      setCaptured(null);
      setImportedImageUrl(null);
      setCaptureError('');
      return;
    }

    handedOffUrlRef.current = null;
    setAspectMode(initialAspect);
    setCaptured(null);
    setCaptureError('');
    void startCameraStream(facingMode);

    return () => {
      stopCameraStream();
    };
  }, [isOpen, initialAspect, facingMode, startCameraStream, stopCameraStream]);

  const activeFilter = useMemo(() => getFilterById(filterId), [filterId]);
  const isMirrored = facingMode === 'user' && !importedImageUrl;

  if (!isOpen) return null;

  const handleFlipCamera = () => {
    if (captured) return;
    setImportedImageUrl(null);
    if (importedUrlRef.current) {
      URL.revokeObjectURL(importedUrlRef.current);
      importedUrlRef.current = null;
    }
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleImportPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCaptureError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    setCaptureError('');
    if (importedUrlRef.current) {
      URL.revokeObjectURL(importedUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    importedUrlRef.current = url;
    setImportedImageUrl(url);
    if (capturedUrlRef.current && capturedUrlRef.current !== handedOffUrlRef.current) {
      URL.revokeObjectURL(capturedUrlRef.current);
    }
    capturedUrlRef.current = null;
    setCaptured(null);
  };

  const handleClearImportedPhoto = () => {
    if (importedUrlRef.current) {
      URL.revokeObjectURL(importedUrlRef.current);
      importedUrlRef.current = null;
    }
    setImportedImageUrl(null);
    if (cameraStatus !== 'ready') {
      void startCameraStream(facingMode);
    }
  };

  const handleCapture = async () => {
    if (isCapturing) return;
    setCaptureError('');

    const source: HTMLVideoElement | HTMLImageElement | null = importedImageUrl
      ? importedImgRef.current
      : videoRef.current;

    if (!source) {
      setCaptureError('Camera feed is not ready yet.');
      return;
    }

    if (
      source instanceof HTMLVideoElement &&
      (source.readyState < 2 || source.videoWidth === 0)
    ) {
      setCaptureError('Waiting for camera frame. Try again in a moment or import a photo.');
      return;
    }

    setIsCapturing(true);
    try {
      const result = await renderStudioPhotoToFile({
        source,
        filterId,
        templateId,
        aspectMode,
        captionText,
        mirror: isMirrored,
      });

      if (capturedUrlRef.current && capturedUrlRef.current !== handedOffUrlRef.current) {
        URL.revokeObjectURL(capturedUrlRef.current);
      }
      capturedUrlRef.current = result.previewUrl;
      setCaptured(result);
    } catch (err) {
      setCaptureError(
        err instanceof Error ? err.message : 'Unable to capture photo from studio.'
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const handleRetake = () => {
    if (capturedUrlRef.current && capturedUrlRef.current !== handedOffUrlRef.current) {
      URL.revokeObjectURL(capturedUrlRef.current);
    }
    capturedUrlRef.current = null;
    setCaptured(null);
    setCaptureError('');
    if (!importedImageUrl && cameraStatus !== 'ready') {
      void startCameraStream(facingMode);
    }
  };

  const handleUseCaptured = (targetMode: 'post' | 'story') => {
    if (!captured) return;
    handedOffUrlRef.current = captured.previewUrl;
    onUsePhoto({
      file: captured.file,
      previewUrl: captured.previewUrl,
      suggestedCaption: captionText.trim(),
      targetMode,
    });
  };

  const handleDownloadCaptured = () => {
    if (!captured) return;
    const anchor = document.createElement('a');
    anchor.href = captured.previewUrl;
    anchor.download = captured.file.name;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  const hasLiveSource = Boolean(importedImageUrl || cameraStatus === 'ready');

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/85 backdrop-blur-md flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Camera Photo Studio"
      onClick={onClose}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[94vh] sm:max-w-5xl bg-zinc-950 text-zinc-50 sm:border sm:border-zinc-800 sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Studio Bar */}
        <header className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close camera studio"
              className="min-h-[44px] min-w-[44px] -ml-1 rounded-full hover:bg-zinc-900 flex items-center justify-center text-zinc-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-white truncate">
                Photo Studio
              </h2>
            </div>
          </div>

          {/* Aspect Framing Switch (Post 4:5 vs Story 9:16) */}
          {!captured && (
            <div className="flex items-center gap-1 p-1 bg-zinc-900 rounded-xl border border-zinc-800 shrink-0">
              <button
                type="button"
                onClick={() => setAspectMode('post')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  aspectMode === 'post'
                    ? 'bg-white text-zinc-950 shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Post 4:5
              </button>
              <button
                type="button"
                onClick={() => setAspectMode('story')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  aspectMode === 'story'
                    ? 'bg-white text-zinc-950 shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Story 9:16
              </button>
            </div>
          )}

          {/* Top Right Tools: Import + Flip */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!captured && (
              <label
                title="Import photo from device"
                className="min-h-[44px] px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center gap-1.5 text-xs font-semibold text-zinc-200 cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="w-4 h-4 text-red-500" />
                <span className="hidden sm:inline">Import Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImportPhoto}
                  className="sr-only"
                />
              </label>
            )}

            {!captured && (
              <button
                type="button"
                onClick={handleFlipCamera}
                aria-label="Flip camera"
                title={facingMode === 'user' ? 'Switch to rear camera' : 'Switch to front camera'}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-200 cursor-pointer whitespace-nowrap"
              >
                <SwitchCamera className="w-4 h-4" />
                <span className="hidden sm:inline">Flip</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Studio Workspace */}
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden">
          {/* Left Stage: Viewfinder / Captured Preview */}
          <div className="lg:col-span-7 flex-1 min-h-0 bg-zinc-950 flex flex-col items-center justify-center p-3 sm:p-5 relative overflow-hidden">
            {captureError && (
              <div
                role="alert"
                className="mb-3 w-full max-w-md px-3.5 py-2.5 rounded-xl bg-red-950/80 border border-red-800 text-xs font-medium text-red-200 text-center"
              >
                {captureError}
              </div>
            )}

            <div
              className={`relative w-full flex items-center justify-center ${
                aspectMode === 'story'
                  ? 'max-w-[290px] sm:max-w-[310px] aspect-[9/16]'
                  : 'max-w-[340px] sm:max-w-[400px] aspect-[4/5]'
              } max-h-full`}
            >
              {captured ? (
                <img
                  src={captured.previewUrl}
                  alt="Captured studio preview"
                  className="w-full h-full object-contain rounded-2xl shadow-2xl border border-zinc-800"
                />
              ) : (
                <LiveTemplateStage
                  templateId={templateId}
                  captionText={captionText}
                  aspectMode={aspectMode}
                >
                  {/* Video element always mounted so stream attaches reliably */}
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={() => {
                      if (videoRef.current) {
                        void videoRef.current.play().catch(() => {});
                        setCameraStatus('ready');
                      }
                    }}
                    style={{
                      filter: activeFilter.cssFilter,
                      transform: isMirrored ? 'scaleX(-1)' : undefined,
                    }}
                    className={`w-full h-full object-cover ${
                      importedImageUrl || cameraStatus !== 'ready' ? 'hidden' : 'block'
                    }`}
                  />

                  {importedImageUrl && (
                    <img
                      ref={importedImgRef}
                      src={importedImageUrl}
                      alt="Imported studio source"
                      style={{ filter: activeFilter.cssFilter }}
                      className="w-full h-full object-cover"
                    />
                  )}

                  {/* Active Filter Color / Blend / Vignette Overlay */}
                  {hasLiveSource && activeFilter.overlayColor && (
                    <div
                      aria-hidden="true"
                      style={{
                        backgroundColor: activeFilter.overlayColor,
                        mixBlendMode: activeFilter.cssMixBlendMode || 'soft-light',
                      }}
                      className="absolute inset-0 pointer-events-none"
                    />
                  )}

                  {hasLiveSource && activeFilter.vignetteStrength && (
                    <div
                      aria-hidden="true"
                      style={{
                        background: `radial-gradient(circle, rgba(0,0,0,0) 42%, rgba(0,0,0,${activeFilter.vignetteStrength}) 100%)`,
                      }}
                      className="absolute inset-0 pointer-events-none"
                    />
                  )}

                  {/* Camera Unavailable / Starting Overlay */}
                  {!importedImageUrl && cameraStatus !== 'ready' && (
                    <div className="absolute inset-0 bg-zinc-900/95 flex flex-col items-center justify-center p-5 text-center gap-3 overflow-y-auto">
                      <div className="w-12 h-12 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-200 shrink-0">
                        <Camera className="w-6 h-6" />
                      </div>
                      <div className="space-y-1 max-w-xs">
                        <p className="text-sm font-semibold text-white">
                          {cameraStatus === 'starting'
                            ? 'Starting camera...'
                            : 'Camera unavailable'}
                        </p>
                        <p className="text-xs text-zinc-300 leading-relaxed">
                          {cameraError ||
                            'Allow camera access in your browser, upload a photo, or pick a Quick studio sample to test all filters and templates.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <label className="min-h-[40px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Upload File</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleImportPhoto}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => void startCameraStream(facingMode)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Retry Camera</span>
                        </button>
                      </div>

                      {cameraStatus === 'unavailable' && (
                        <div className="w-full max-w-xs pt-2 border-t border-zinc-800 space-y-1.5">
                          <p className="text-[11px] font-medium text-zinc-400">
                            Quick studio samples
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            {STUDIO_SAMPLE_IMAGES.map((sample) => (
                              <button
                                key={sample.label}
                                type="button"
                                onClick={() => {
                                  if (!sample.mediaUrl) return;
                                  setCaptureError('');
                                  setImportedImageUrl(sample.mediaUrl);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-semibold text-zinc-100 cursor-pointer"
                              >
                                {sample.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </LiveTemplateStage>
              )}
            </div>

            {importedImageUrl && !captured && (
              <button
                type="button"
                onClick={handleClearImportedPhoto}
                className="mt-2.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-300 cursor-pointer"
              >
                Switch back to live camera
              </button>
            )}
          </div>

          {/* Right Panel (Desktop) / Bottom Ergonomic Controls (Mobile) */}
          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-zinc-800 bg-zinc-900/60 flex flex-col justify-between shrink-0 lg:min-h-0 lg:overflow-y-auto">
            {captured ? (
              /* Post-Capture Decision Panel */
              <div className="p-4 sm:p-6 flex flex-col justify-between gap-5 flex-1">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-zinc-400">
                    {activeFilter.name} · {STUDIO_TEMPLATES.find((t) => t.id === templateId)?.name} ·{' '}
                    {aspectMode === 'story' ? 'Story 9:16' : 'Post 4:5'}
                  </p>
                  <h3 className="font-display text-lg font-bold text-white">
                    Photo captured and ready
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Publish directly as a new Rise Post or Story, or retake to adjust filters, frame, or caption.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => handleUseCaptured('post')}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Use for Post
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUseCaptured('story')}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Use for Story
                  </button>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="min-h-[44px] px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Retake</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCaptured}
                      className="min-h-[44px] px-3 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Save Photo</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Live Studio Controls */
              <>
                <div className="p-3 sm:p-5 space-y-4 overflow-y-auto">
                  {/* Mobile Tab Switcher */}
                  <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-950 rounded-xl border border-zinc-800 lg:hidden">
                    <button
                      type="button"
                      onClick={() => setMobileTab('filters')}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        mobileTab === 'filters'
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Filters</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileTab('frames')}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        mobileTab === 'frames'
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400'
                      }`}
                    >
                      <Frame className="w-3.5 h-3.5" />
                      <span>Frames</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileTab('caption')}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        mobileTab === 'caption'
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400'
                      }`}
                    >
                      <Type className="w-3.5 h-3.5" />
                      <span>Caption</span>
                    </button>
                  </div>

                  {/* Section 1: Live Filters */}
                  <div className={mobileTab === 'filters' ? 'block' : 'hidden lg:block'}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-zinc-300">Live Filter</span>
                      <span className="text-xs text-zinc-400">{activeFilter.name}</span>
                    </div>
                    <div className="flex lg:grid lg:grid-cols-5 gap-2 overflow-x-auto lg:overflow-visible no-scrollbar pb-1">
                      {STUDIO_FILTERS.map((f) => {
                        const isSelected = f.id === filterId;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setFilterId(f.id)}
                            className={`shrink-0 w-[68px] lg:w-auto flex flex-col items-center gap-1.5 p-1.5 rounded-xl border transition-all cursor-pointer ${
                              isSelected
                                ? 'border-red-500 bg-red-500/10'
                                : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                            }`}
                          >
                            <span
                              style={{ background: f.swatchBackground }}
                              className="w-10 h-10 rounded-lg border border-white/15 shadow-inner block"
                            />
                            <span className="text-[11px] font-medium text-zinc-200 truncate w-full text-center">
                              {f.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Section 2: Templates / Frames */}
                  <div className={mobileTab === 'frames' ? 'block' : 'hidden lg:block'}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-zinc-300">Template Frame</span>
                      <span className="text-xs text-zinc-400">
                        {STUDIO_TEMPLATES.find((t) => t.id === templateId)?.name}
                      </span>
                    </div>
                    <div className="flex lg:grid lg:grid-cols-4 gap-2 overflow-x-auto lg:overflow-visible no-scrollbar pb-1">
                      {STUDIO_TEMPLATES.map((tpl) => {
                        const isSelected = tpl.id === templateId;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => setTemplateId(tpl.id)}
                            className={`shrink-0 min-w-[82px] lg:min-w-0 min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center ${
                              isSelected
                                ? 'ring-2 ring-red-500 border-red-500 scale-[1.01]'
                                : 'opacity-85 hover:opacity-100'
                            } ${tpl.swatchStyle}`}
                          >
                            {tpl.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Section 3: Optional Template Caption */}
                  <div className={mobileTab === 'caption' ? 'block' : 'hidden lg:block'}>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="studio-template-caption"
                        className="text-xs font-semibold text-zinc-300"
                      >
                        Template Caption (optional)
                      </label>
                      <span className="text-[11px] text-zinc-500 tabular-nums">
                        {captionText.length}/80
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        id="studio-template-caption"
                        type="text"
                        maxLength={80}
                        value={captionText}
                        onChange={(e) => setCaptionText(e.target.value)}
                        placeholder="Add text onto your frame..."
                        className="w-full h-11 pl-3.5 pr-9 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                      {captionText && (
                        <button
                          type="button"
                          onClick={() => setCaptionText('')}
                          aria-label="Clear template caption"
                          className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] rounded-lg hover:bg-zinc-800 flex items-center justify-center text-zinc-400 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Shutter Dock */}
                <div className="px-4 py-3 sm:py-4 border-t border-zinc-800 bg-zinc-950/90 flex items-center justify-between gap-4 shrink-0">
                  <button
                    type="button"
                    onClick={handleFlipCamera}
                    aria-label="Flip camera"
                    className="min-h-[44px] min-w-[44px] rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-200 cursor-pointer"
                  >
                    <SwitchCamera className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCapture()}
                    disabled={!hasLiveSource || isCapturing}
                    aria-label="Capture photo"
                    className="w-16 h-16 rounded-full p-1 border-[3px] border-white flex items-center justify-center disabled:opacity-40 transition-transform active:scale-95 cursor-pointer"
                  >
                    <span className="w-full h-full rounded-full bg-white hover:bg-zinc-200 transition-colors flex items-center justify-center">
                      {isCapturing && (
                        <span className="w-5 h-5 rounded-full border-2 border-zinc-950 border-t-transparent animate-spin" />
                      )}
                    </span>
                  </button>

                  <label
                    aria-label="Import photo"
                    className="min-h-[44px] min-w-[44px] rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-200 cursor-pointer"
                  >
                    <ImagePlus className="w-5 h-5" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImportPhoto}
                      className="sr-only"
                    />
                  </label>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface LiveTemplateStageProps {
  templateId: StudioTemplateId;
  captionText: string;
  aspectMode: StudioAspectMode;
  children: React.ReactNode;
}

function LiveTemplateStage({
  templateId,
  captionText,
  aspectMode,
  children,
}: LiveTemplateStageProps) {
  const trimmed = captionText.trim();

  if (templateId === 'polaroid') {
    return (
      <div className="w-full h-full bg-[#faf8f5] p-3.5 pb-12 sm:p-4 sm:pb-16 rounded-xl shadow-2xl flex flex-col justify-between relative">
        <div className="relative flex-1 min-h-0 rounded-md overflow-hidden border border-zinc-300/80 bg-zinc-900">
          {children}
        </div>
        <div className="absolute left-4 right-4 bottom-2 sm:bottom-3 h-10 sm:h-11 flex items-center justify-center">
          {trimmed ? (
            <p className="font-serif italic font-semibold text-zinc-900 text-xs sm:text-sm text-center line-clamp-2">
              {trimmed}
            </p>
          ) : (
            <p className="w-full text-right font-mono text-[10px] text-zinc-500">
              {new Date().toLocaleDateString('en-US', {
                month: 'short',
                day: '2-digit',
                year: 'numeric',
              })}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (templateId === 'neon-frame') {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#070913] via-[#0c0818] to-[#070b14] p-3.5 rounded-2xl border-2 border-rose-500/80 shadow-[0_0_24px_rgba(34,211,238,0.28)] flex flex-col gap-2.5">
        <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border-2 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.45)] bg-zinc-950">
          {children}
        </div>
        {trimmed && (
          <p className="text-center font-display font-bold text-xs sm:text-sm text-cyan-100 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)] line-clamp-2 pb-0.5">
            {trimmed}
          </p>
        )}
      </div>
    );
  }

  if (templateId === 'royal-gold') {
    return (
      <div className="w-full h-full bg-gradient-to-b from-[#18120c] via-[#20170f] to-[#120d08] p-3.5 rounded-xl border-2 border-amber-500/80 shadow-2xl flex flex-col gap-2.5 relative">
        <div className="absolute inset-2 rounded-lg border border-amber-300/35 pointer-events-none" />
        <div className="relative flex-1 min-h-0 rounded-md overflow-hidden border border-amber-400/70 bg-zinc-950">
          {children}
        </div>
        <p className="text-center font-serif font-semibold text-xs sm:text-sm text-amber-200 tracking-wide line-clamp-2 pb-0.5">
          {trimmed || 'ROYAL EDITION'}
        </p>
      </div>
    );
  }

  if (templateId === 'film-roll') {
    const sprocketCount = aspectMode === 'story' ? 10 : 8;
    return (
      <div className="w-full h-full bg-[#111114] px-6 py-4 rounded-xl border border-zinc-800 flex flex-col justify-between gap-2 relative overflow-hidden">
        {/* Left & Right 35mm Sprocket Columns */}
        <div
          aria-hidden="true"
          className="absolute left-1.5 top-4 bottom-4 flex flex-col justify-between pointer-events-none"
        >
          {Array.from({ length: sprocketCount }).map((_, idx) => (
            <span key={idx} className="w-2.5 h-3.5 rounded-[2px] bg-zinc-800 block" />
          ))}
        </div>
        <div
          aria-hidden="true"
          className="absolute right-1.5 top-4 bottom-4 flex flex-col justify-between pointer-events-none"
        >
          {Array.from({ length: sprocketCount }).map((_, idx) => (
            <span key={idx} className="w-2.5 h-3.5 rounded-[2px] bg-zinc-800 block" />
          ))}
        </div>

        <div className="flex items-center justify-between text-[9px] font-mono font-semibold text-amber-400 px-1">
          <span>RISE 400 · 35MM</span>
          <span>FRAME 24A</span>
        </div>

        <div className="relative flex-1 min-h-0 rounded-md overflow-hidden border border-amber-500/40 bg-zinc-950">
          {children}
        </div>

        {trimmed && (
          <p className="text-center font-mono text-[11px] sm:text-xs text-amber-100 line-clamp-2">
            {trimmed}
          </p>
        )}
      </div>
    );
  }

  if (templateId === 'minimal') {
    return (
      <div className="w-full h-full bg-white p-4 sm:p-5 rounded-xl shadow-2xl flex flex-col justify-between gap-3">
        <div className="relative flex-1 min-h-0 rounded-[2px] overflow-hidden border border-zinc-200 bg-zinc-900">
          {children}
        </div>
        <p
          className={`text-left text-xs font-medium line-clamp-2 ${
            trimmed ? 'text-zinc-900 font-semibold' : 'text-zinc-500 tracking-wide text-[10px]'
          }`}
        >
          {trimmed || 'RISE STUDIO EDITION'}
        </p>
      </div>
    );
  }

  if (templateId === 'party-mode') {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#1e1035] via-[#3b0d54] to-[#1b1138] p-3.5 rounded-2xl border-2 border-pink-400/70 shadow-2xl flex flex-col gap-2.5 relative overflow-hidden">
        {/* Confetti dots around outer border */}
        <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-rose-500 absolute top-2 left-4" />
        <span aria-hidden="true" className="w-2 h-2 rounded-full bg-amber-400 absolute top-2.5 right-8" />
        <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-cyan-400 absolute bottom-2.5 left-8" />
        <span aria-hidden="true" className="w-2 h-2 rounded-full bg-emerald-400 absolute bottom-3 right-5" />
        <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden border-2 border-amber-300/80 bg-zinc-950">
          {children}
        </div>
        {trimmed && (
          <p className="text-center font-display font-extrabold text-xs sm:text-sm text-white line-clamp-2 pb-0.5">
            {trimmed}
          </p>
        )}
      </div>
    );
  }

  if (templateId === 'golden-hour') {
    return (
      <div className="w-full h-full bg-gradient-to-br from-amber-100 via-orange-300 to-rose-300 p-3.5 rounded-2xl shadow-2xl flex flex-col gap-2.5">
        <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border-2 border-white/75 bg-zinc-900">
          {children}
        </div>
        <p className="text-center font-display font-bold text-xs sm:text-sm text-amber-950 line-clamp-2 pb-0.5">
          {trimmed || 'Golden Hour'}
        </p>
      </div>
    );
  }

  // Clean template
  return (
    <div className="w-full h-full rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 relative shadow-2xl">
      {children}
      {trimmed && (
        <div className="absolute inset-x-0 bottom-0 p-4 pt-10 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none">
          <p className="text-center font-display font-bold text-sm sm:text-base text-white line-clamp-2">
            {trimmed}
          </p>
        </div>
      )}
    </div>
  );
}
