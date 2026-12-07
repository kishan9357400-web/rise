import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Film,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Upload,
  X,
} from 'lucide-react';
import { detectMediaTypeFromUrl, uploadToCloudinary } from '../services/storageService';
import { EditorialVisualVariant, MediaType } from '../types/rise';
import type { CapturedStudioResult } from './CameraStudioModal';
import { MediaRenderer } from './MediaRenderer';
import { ReelComposer, ReelPublishPayload } from './ReelComposer';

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
  }) => Promise<void>;
  onPublishReel: (payload: ReelPublishPayload) => Promise<void>;
  onPublishStory: (payload: {
    mediaUrl?: string;
    mediaType?: MediaType;
    visualVariant?: EditorialVisualVariant;
    caption: string;
  }) => Promise<void>;
}

const STUDIO_PRESETS: Array<{
  label: string;
  mediaUrl?: string;
  visualVariant?: EditorialVisualVariant;
}> = [
  { label: 'Tokyo Rain', mediaUrl: '/src/assets/images/post_tokyo_rain_1796567386099.jpg' },
  { label: 'Alpine Ridge', mediaUrl: '/src/assets/images/post_alpine_ridge_1796567387408.jpg' },
  { label: 'Studio Desk', mediaUrl: '/src/assets/images/post_design_studio_1796567386821.jpg' },
  { label: 'Crimson Coupe', mediaUrl: '/src/assets/images/reel_crimson_coupe_1796567386488.jpg' },
  { label: 'Coffee Pour', mediaUrl: '/src/assets/images/reel_specialty_coffee_1796567386336.jpg' },
  { label: 'Editorial Art', visualVariant: 'crimson-wave' },
];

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
  const [mode, setMode] = useState<'post' | 'reel' | 'story'>(initialMode);
  const [mediaUrl, setMediaUrl] = useState('/src/assets/images/post_design_studio_1796567386821.jpg');
  const [mediaType, setMediaType] = useState<MediaType>('image');
  const [visualVariant, setVisualVariant] = useState<EditorialVisualVariant | undefined>(undefined);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [error, setError] = useState('');
  const studioPreviewUrlRef = useRef<string | null>(null);
  const processedStudioFileRef = useRef<File | null>(null);
  const onClearCapturedMediaRef = useRef(onClearCapturedMedia);
  onClearCapturedMediaRef.current = onClearCapturedMedia;

  useEffect(() => {
    if (isOpen) {
      setMode(initialCapturedMedia ? initialCapturedMedia.targetMode : initialMode);
      setError('');
      if (!initialCapturedMedia) {
        setUploadedFileName(null);
        processedStudioFileRef.current = null;
      }
    }
  }, [initialMode, initialCapturedMedia, isOpen]);

  useEffect(() => {
    if (!isOpen || !initialCapturedMedia) return;
    if (processedStudioFileRef.current === initialCapturedMedia.file) return;
    processedStudioFileRef.current = initialCapturedMedia.file;
    let cancelled = false;

    if (
      studioPreviewUrlRef.current &&
      studioPreviewUrlRef.current !== initialCapturedMedia.previewUrl
    ) {
      URL.revokeObjectURL(studioPreviewUrlRef.current);
    }
    studioPreviewUrlRef.current = initialCapturedMedia.previewUrl;

    setMode(initialCapturedMedia.targetMode);
    setMediaUrl(initialCapturedMedia.previewUrl);
    setMediaType('image');
    setVisualVariant(undefined);
    setUploadedFileName(null);
    setError('');
    if (initialCapturedMedia.suggestedCaption) {
      setCaption(initialCapturedMedia.suggestedCaption);
    }

    setIsUploading(true);
    uploadToCloudinary(initialCapturedMedia.file)
      .then((uploaded) => {
        if (cancelled) return;
        setMediaUrl(uploaded.url);
        setMediaType(uploaded.mediaType);
        setVisualVariant(undefined);
        setUploadedFileName(initialCapturedMedia.file.name);
        if (studioPreviewUrlRef.current) {
          URL.revokeObjectURL(studioPreviewUrlRef.current);
          studioPreviewUrlRef.current = null;
        }
        onClearCapturedMediaRef.current?.();
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Unknown error';
        setError(msg.startsWith('Cloudinary') ? msg : `Cloudinary upload failed: ${msg}`);
      })
      .finally(() => {
        if (!cancelled) setIsUploading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, initialCapturedMedia]);

  useEffect(() => {
    return () => {
      if (studioPreviewUrlRef.current) {
        URL.revokeObjectURL(studioPreviewUrlRef.current);
        studioPreviewUrlRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setUploadedFileName(null);

    const maxBytes = 95 * 1024 * 1024;
    if (file.size > maxBytes) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setError(`File is too large (${sizeMb} MB). Maximum supported upload size is 95 MB.`);
      return;
    }

    setIsUploading(true);
    try {
      const uploaded = await uploadToCloudinary(file);
      setMediaUrl(uploaded.url);
      setMediaType(uploaded.mediaType);
      setVisualVariant(undefined);
      setUploadedFileName(file.name);
      if (uploaded.mediaType === 'audio' && !caption.trim()) {
        setCaption(file.name.replace(/\.[^/.]+$/, ''));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg.startsWith('Cloudinary') ? msg : `Cloudinary upload failed: ${msg}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim()) {
      setError('Please add a caption before publishing.');
      return;
    }
    if (!mediaUrl.trim() && !visualVariant) {
      setError('Please select a photo/audio file, URL, or preset visual.');
      return;
    }
    if (mediaUrl.trim().startsWith('blob:')) {
      setError('Studio photo is still uploading or failed to upload. Please wait or try uploading again.');
      return;
    }

    setError('');
    setIsPublishing(true);
    try {
      if (mode === 'post') {
        await onPublishPost({
          mediaUrl: mediaUrl.trim() || undefined,
          mediaType,
          visualVariant,
          caption: caption.trim(),
          location: location.trim() || undefined,
        });
      } else {
        await onPublishStory({
          mediaUrl: mediaUrl.trim() || undefined,
          mediaType,
          visualVariant,
          caption: caption.trim(),
        });
      }
      setCaption('');
      setLocation('');
      setUploadedFileName(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish to Firestore.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white dark:bg-zinc-900 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-zinc-950 dark:text-zinc-50">
            Create {mode === 'post' ? 'Post' : mode === 'reel' ? 'Reel' : 'Story'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create modal"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Post / Reel / Story Toggle */}
          <div className="grid grid-cols-3 p-1 bg-zinc-100 dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setMode('post')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'post'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              <span>Post</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('reel')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'reel'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Film className="w-4 h-4" />
              <span>Reel</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('story')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'story'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <CircleDot className="w-4 h-4" />
              <span>Story</span>
            </button>
          </div>

          {mode === 'reel' ? (
            <ReelComposer
              onPublishReel={onPublishReel}
              onDone={() => {
                setCaption('');
                setLocation('');
                setUploadedFileName(null);
                onClose();
              }}
            />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              <div className="space-y-1 min-w-0 break-words">
                <p>{error}</p>
                {/unknown api key/i.test(error) && (
                  <p className="text-[11px] opacity-90">
                    Check Cloudinary Dashboard → Settings → Upload → Upload presets: confirm preset &ldquo;myrise&rdquo; under cloud &ldquo;grb1z8cw&rdquo; has Signing Mode set to &ldquo;Unsigned&rdquo;.
                  </p>
                )}
              </div>
            </div>
          )}

          {uploadedFileName && !error && (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Uploaded {mediaType === 'audio' ? 'audio' : mediaType === 'video' ? 'video' : 'photo'} ({uploadedFileName})
              </span>
            </div>
          )}

          {/* Media Preview */}
          <div
            className={`w-full rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200 dark:border-zinc-800 relative ${
              mediaType === 'audio'
                ? 'min-h-[220px]'
                : mode !== 'post'
                  ? 'aspect-[9/10] max-h-64 mx-auto max-w-[260px]'
                  : 'aspect-[16/10]'
            }`}
          >
            <MediaRenderer
              mediaUrl={mediaUrl || undefined}
              mediaType={mediaType}
              visualVariant={visualVariant}
              alt={caption || uploadedFileName || 'Upload preview'}
              videoControls
            />
            {isUploading && (
              <div className="absolute inset-0 bg-black/70 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 text-white text-xs font-semibold">
                <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                <span>Uploading to Cloudinary...</span>
              </div>
            )}
          </div>

          {/* File Upload + URL */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <label
              className={`sm:col-span-5 min-h-[42px] px-3.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-red-500 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 transition-colors ${
                isUploading ? 'opacity-60 cursor-wait' : 'cursor-pointer'
              }`}
            >
              {isUploading ? (
                <Loader2 className="w-4 h-4 text-red-600 animate-spin" />
              ) : (
                <Upload className="w-4 h-4 text-red-600" />
              )}
              <span>{isUploading ? 'Uploading...' : 'Upload File'}</span>
              <input
                type="file"
                accept="image/*,video/*,audio/*"
                disabled={isUploading}
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <input
              type="text"
              value={mediaUrl}
              onChange={(e) => {
                const nextUrl = e.target.value;
                setMediaUrl(nextUrl);
                setVisualVariant(undefined);
                setUploadedFileName(null);
                setMediaType(detectMediaTypeFromUrl(nextUrl));
              }}
              placeholder="Or paste photo, audio, or video URL..."
              className="sm:col-span-7 h-[42px] px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          {/* Quick Studio Presets */}
          <div>
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              Quick studio samples
            </p>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {STUDIO_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setMediaUrl(preset.mediaUrl || '');
                    setVisualVariant(preset.visualVariant);
                    setUploadedFileName(null);
                    setMediaType('image');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Caption */}
          <div>
            <label
              htmlFor="create-caption"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
            >
              Caption
            </label>
            <textarea
              id="create-caption"
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={
                mode === 'post'
                  ? 'Write a caption for your post...'
                  : 'Add a short note to your story...'
              }
              className="w-full p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600 resize-none"
            />
          </div>

          {/* Location or Audio Tag */}
          {mode === 'post' && (
            <div>
              <label
                htmlFor="create-location"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                Location (optional)
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="create-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Tokyo, Mumbai, Dolomites..."
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>
            </div>
          )}

              {/* Publish Button */}
              <button
                type="submit"
                disabled={isUploading || isPublishing}
                className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                {isPublishing
                  ? 'Publishing...'
                  : mode === 'post'
                    ? 'Publish Post'
                    : 'Share Story'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
