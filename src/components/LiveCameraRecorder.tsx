import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  RefreshCw,
  Square,
  SwitchCamera,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { usePermissions } from '../context/PermissionsContext';
import {
  QuickStudioSample,
  getCameraErrorMessage,
  isCameraPermissionError,
} from '../utils/cameraFallback';

export interface CapturedMediaFile {
  file: File;
  mediaType: 'image' | 'video';
  durationSec?: number;
}

interface LiveCameraRecorderProps {
  mode: 'post' | 'reel' | 'story';
  allowPhoto?: boolean;
  allowVideo?: boolean;
  initialFacingMode?: 'user' | 'environment';
  initialStream?: MediaStream | null;
  onFacingModeChange?: (facing: 'user' | 'environment') => void;
  onCapture: (result: CapturedMediaFile) => void;
  onClose: () => void;
  onFallbackUploadFile?: (file: File) => void;
  studioSamples?: QuickStudioSample[];
  onSelectStudioSample?: (sample: QuickStudioSample) => void;
}

function getSupportedVideoMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    } catch {
      // ignore unsupported check
    }
  }
  return '';
}

export const LiveCameraRecorder: React.FC<LiveCameraRecorderProps> = ({
  mode,
  allowPhoto = true,
  allowVideo = true,
  initialFacingMode = 'environment',
  initialStream = null,
  onFacingModeChange,
  onCapture,
  onClose,
  onFallbackUploadFile,
  studioSamples,
  onSelectStudioSample,
}) => {
  const { setPermissionStateManually, openBlockedHelp } = usePermissions();
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(initialFacingMode);
  const [status, setStatus] = useState<'starting' | 'ready' | 'error'>(
    initialStream ? 'ready' : 'error'
  );
  const [errorMsg, setErrorMsg] = useState(
    initialStream ? '' : 'Camera not active. Tap "Open Live" to start.'
  );
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef(0);
  const isUnmountedRef = useRef(false);
  const onCaptureRef = useRef(onCapture);
  onCaptureRef.current = onCapture;

  const stopAllMedia = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsRecording(false);
    setRecordSeconds(0);
  }, []);

  const startCamera = useCallback(
    async (targetFacing: 'user' | 'environment') => {
      stopAllMedia();
      setErrorMsg('');
      setStatus('starting');

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setErrorMsg('NotSupportedError: navigator.mediaDevices.getUserMedia is not available.');
        return;
      }

      const isFront = targetFacing === 'user';
      const idealSize = isFront
        ? { width: { ideal: 1280 }, height: { ideal: 720 } }
        : mode === 'post'
          ? { width: { ideal: 1080 }, height: { ideal: 1080 } }
          : { width: { ideal: 1080 }, height: { ideal: 1920 } };

      let timeoutHandle: number | null = null;
      try {
        let stream: MediaStream;
        const getUserMediaWithTimeout = async (constraints: MediaStreamConstraints) => {
          return Promise.race([
            navigator.mediaDevices.getUserMedia(constraints),
            new Promise<MediaStream>((_, reject) => {
              timeoutHandle = window.setTimeout(
                () => reject(new DOMException('Camera request timed out after 5000ms', 'TimeoutError')),
                5000
              );
            }),
          ]);
        };

        const isReelOrVideoAllowed = mode === 'reel' || allowVideo;

        try {
          stream = await getUserMediaWithTimeout({
            video: isFront
              ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
              : { facingMode: { ideal: targetFacing }, ...idealSize },
            audio: isReelOrVideoAllowed,
          });
          setPermissionStateManually('camera', 'granted');
          if (isReelOrVideoAllowed) setPermissionStateManually('microphone', 'granted');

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
        } catch (primaryErr) {
          const errObj = primaryErr as { name?: string; message?: string };
          const errName = errObj.name || 'Error';
          const errMessage = errObj.message || String(primaryErr);

          // If restricted or overconstrained, retry with video: true, audio: false
          if (
            ['notallowederror', 'permissiondeniederror', 'overconstrainederror', 'notfounderror', 'notreadableerror', 'timeouterror'].includes(
              errName.toLowerCase()
            ) ||
            /permission|allowed|constraint|not found|readable|time/i.test(errMessage)
          ) {
            try {
              stream = await getUserMediaWithTimeout({
                video: true,
                audio: false,
              });
              setPermissionStateManually('camera', 'granted');
            } catch (fallbackErr) {
              throw fallbackErr;
            }
          } else {
            throw primaryErr;
          }
        }

        if (timeoutHandle) {
          window.clearTimeout(timeoutHandle);
          timeoutHandle = null;
        }

        if (isUnmountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch (playErr) {
            console.warn('video.play() warning:', playErr);
          }
        }
        setStatus('ready');
      } catch (err) {
        if (timeoutHandle) {
          window.clearTimeout(timeoutHandle);
          timeoutHandle = null;
        }
        const errObj = err as { name?: string; message?: string };
        const errName = errObj.name || 'Error';
        const errMessage = errObj.message || String(err);
        const detailedErrorString = `${errName}: ${errMessage}`;

        const isDenied = isCameraPermissionError(err);
        if (isDenied) {
          setPermissionStateManually('camera', 'denied');
          if (allowVideo) setPermissionStateManually('microphone', 'denied');
        }
        setStatus('error');
        setErrorMsg(detailedErrorString);
      } finally {
        if (timeoutHandle) {
          window.clearTimeout(timeoutHandle);
        }
      }
    },
    [allowVideo, mode, setPermissionStateManually, stopAllMedia]
  );

  useEffect(() => {
    isUnmountedRef.current = false;
    if (initialStream) {
      streamRef.current = initialStream;
      setStatus('ready');
      setErrorMsg('');
      const video = videoRef.current;
      if (video) {
        video.srcObject = initialStream;
        void video.play().catch(() => {});
      }
    }
    return () => {
      isUnmountedRef.current = true;
      stopAllMedia();
    };
  }, [initialStream, stopAllMedia]);

  const handleFlip = () => {
    if (isRecording) return;
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    onFacingModeChange?.(nextFacing);
    if (status === 'ready') {
      void startCamera(nextFacing);
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) {
      setErrorMsg('Camera frame is still initializing. Please try again.');
      return;
    }

    canvas.width = video.videoWidth || 1080;
    canvas.height = video.videoHeight || (mode === 'post' ? 1080 : 1920);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.restore();

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `${mode}_photo_${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopAllMedia();
        onCaptureRef.current({ file: capturedFile, mediaType: 'image' });
      },
      'image/jpeg',
      0.92
    );
  };

  const handleToggleRecordVideo = () => {
    if (!streamRef.current) return;

    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Video recording is not supported in this browser. Use photo capture or Upload File.');
      return;
    }

    if (!isRecording) {
      chunksRef.current = [];
      recordSecondsRef.current = 0;
      setRecordSeconds(0);
      setErrorMsg('');

      const mimeType = getSupportedVideoMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(streamRef.current, { mimeType })
          : new MediaRecorder(streamRef.current);
      } catch {
        setErrorMsg('Unable to start video recorder on this stream.');
        return;
      }

      const resolvedType = recorder.mimeType || mimeType || 'video/webm';
      const ext = resolvedType.includes('mp4') ? 'mp4' : 'webm';

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const blob = new Blob(chunksRef.current, { type: resolvedType });
        if (blob.size === 0) return;
        const recordedFile = new File([blob], `${mode}_video_${Date.now()}.${ext}`, {
          type: resolvedType,
        });
        const capturedDuration = Math.max(1, recordSecondsRef.current || 3);
        stopAllMedia();
        onCaptureRef.current({
          file: recordedFile,
          mediaType: 'video',
          durationSec: capturedDuration,
        });
      };

      recorder.start(250);
      recorderRef.current = recorder;
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } else {
      recorderRef.current?.stop();
      setIsRecording(false);
    }
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const secs = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  return (
    <div className="rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800 shadow-xl space-y-0">
      {/* Camera Stage */}
      <div
        className={`relative w-full bg-black flex items-center justify-center overflow-hidden ${
          mode === 'post' ? 'aspect-square max-h-[340px]' : 'aspect-[9/14] max-h-[360px] mx-auto'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ transform: facingMode === 'user' ? 'scaleX(-1)' : 'none' }}
          className={`w-full h-full object-cover ${status !== 'ready' ? 'hidden' : 'block'}`}
        />
        <canvas ref={canvasRef} hidden />

        {/* Top Bar Overlay */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-2 pointer-events-auto">
            {isRecording && (
              <span className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold tabular-nums flex items-center gap-1.5 shadow">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>REC {formatDuration(recordSeconds)}</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              stopAllMedia();
              onClose();
            }}
            aria-label="Close camera"
            className="pointer-events-auto min-h-[34px] min-w-[34px] rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Starting / Error State Overlay */}
        {status !== 'ready' && (
          <div className="absolute inset-0 bg-zinc-900/95 flex flex-col items-center justify-center p-4 text-center gap-3 overflow-y-auto">
            <div className="w-10 h-10 rounded-2xl bg-zinc-800 text-red-500 flex items-center justify-center shrink-0">
              {status === 'error' ? <AlertCircle className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
            </div>
            <p className="text-xs font-medium text-zinc-100 max-w-xs leading-relaxed">
              {errorMsg}
            </p>
            {status === 'error' && (
              <div className="w-full max-w-xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {onFallbackUploadFile && (
                    <label className="min-h-[36px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Choose from Gallery</span>
                      <input
                        type="file"
                        accept={
                          mode === 'reel'
                            ? 'video/*,image/*,.mp4,.webm,.mov,.m4v,.jpg,.jpeg,.png,.webp'
                            : 'image/*,video/*,audio/*'
                        }
                        onChange={(e) => {
                          const picked = e.target.files?.[0];
                          e.target.value = '';
                          if (!picked) return;
                          stopAllMedia();
                          onFallbackUploadFile(picked);
                        }}
                        className="sr-only"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => void startCamera(facingMode)}
                    className="min-h-[36px] px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Try Camera Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openBlockedHelp('camera')}
                    className="min-h-[36px] px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
                  >
                    Permission Help
                  </button>
                </div>

                {studioSamples && studioSamples.length > 0 && onSelectStudioSample && (
                  <div className="pt-1 border-t border-zinc-800 space-y-1.5">
                    <p className="text-[11px] font-medium text-zinc-400">
                      Or test with Quick studio samples
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {studioSamples.map((sample) => (
                        <button
                          key={sample.label}
                          type="button"
                          onClick={() => {
                            stopAllMedia();
                            onSelectStudioSample(sample);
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
          </div>
        )}
      </div>

      {/* Inline error notice when camera is ready */}
      {status === 'ready' && errorMsg && (
        <div className="px-3 py-2 bg-red-950/70 border-t border-red-900 text-[11px] text-red-200 text-center">
          {errorMsg}
        </div>
      )}

      {/* Camera Action Dock */}
      <div className="px-3 py-2.5 bg-zinc-900 border-t border-zinc-800 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={isRecording}
          onClick={handleFlip}
          aria-label="Switch front or back camera"
          className="min-h-[38px] px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-45 text-zinc-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <SwitchCamera className="w-4 h-4 text-red-400" />
          <span>{facingMode === 'user' ? 'Front Cam' : 'Back Cam'}</span>
        </button>

        <div className="flex items-center gap-2">
          {allowPhoto && (
            <button
              type="button"
              disabled={isRecording || status !== 'ready'}
              onClick={handleCapturePhoto}
              className="min-h-[38px] px-3.5 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-45 text-zinc-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Photo</span>
            </button>
          )}
          {allowVideo && (
            <button
              type="button"
              disabled={status !== 'ready'}
              onClick={handleToggleRecordVideo}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 ${
                isRecording
                  ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop Rec</span>
                </>
              ) : (
                <>
                  <Video className="w-4 h-4 text-red-500" />
                  <span>Record Video</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
