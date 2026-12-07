import { MediaType } from '../types/rise';

export interface UploadedMediaResult {
  url: string;
  mediaType: MediaType;
  publicId: string;
  provider: 'cloudinary';
}

const CLOUDINARY_UPLOAD_URL = 'https://api.cloudinary.com/v1_1/grb1z8cw/auto/upload';
const CLOUDINARY_UPLOAD_PRESET = 'myrise';

const AUDIO_EXTENSIONS = /\.(mp3|wav|ogg|m4a|aac|flac|weba|opus)(\?|$)/i;
const VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v)(\?|$)/i;

export function detectMediaTypeFromUrl(url: string): MediaType {
  if (AUDIO_EXTENSIONS.test(url)) return 'audio';
  if (VIDEO_EXTENSIONS.test(url)) return 'video';
  return 'image';
}

export async function uploadToCloudinary(file: File): Promise<UploadedMediaResult> {
  if (!file) {
    throw new Error('No file selected.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  const keysSent = Array.from(formData.keys()).join(', ');

  console.info('[Cloudinary Upload Request]', {
    url: CLOUDINARY_UPLOAD_URL,
    upload_preset: CLOUDINARY_UPLOAD_PRESET,
    keysSent,
    fileName: file.name,
    fileType: file.type,
  });

  let response: Response;
  try {
    response = await fetch(CLOUDINARY_UPLOAD_URL, {
      method: 'POST',
      body: formData,
    });
  } catch (networkErr) {
    const netMsg =
      networkErr instanceof Error ? networkErr.message : 'Network error connecting to Cloudinary.';
    console.error('[Cloudinary Upload Network Error]', {
      url: CLOUDINARY_UPLOAD_URL,
      keysSent,
      error: netMsg,
    });
    throw new Error(
      `Cloudinary upload failed: ${netMsg} | Status: network error | upload_preset: ${CLOUDINARY_UPLOAD_PRESET} | Keys sent: ${keysSent}`
    );
  }

  const rawText = await response.text();
  let data: {
    secure_url?: string;
    public_id?: string;
    resource_type?: string;
    format?: string;
    is_audio?: boolean;
    error?: { message?: string };
  } = {};

  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    console.error('[Cloudinary Upload Invalid JSON]', {
      url: CLOUDINARY_UPLOAD_URL,
      status: response.status,
      upload_preset: CLOUDINARY_UPLOAD_PRESET,
      keysSent,
      rawResponse: rawText,
    });
    throw new Error(
      `Cloudinary upload failed | Status: ${response.status} | upload_preset: ${CLOUDINARY_UPLOAD_PRESET} | Keys sent: ${keysSent} | Raw response: ${rawText || '(empty)'}`
    );
  }

  if (!response.ok) {
    console.error('[Cloudinary Upload Error]', {
      url: CLOUDINARY_UPLOAD_URL,
      status: response.status,
      upload_preset: CLOUDINARY_UPLOAD_PRESET,
      keysSent,
      rawResponse: rawText,
    });
    const message = data?.error?.message || `HTTP ${response.status}`;
    throw new Error(
      `Cloudinary upload failed: ${message} | Status: ${response.status} | upload_preset: ${CLOUDINARY_UPLOAD_PRESET} | Keys sent: ${keysSent} | JSON: ${rawText}`
    );
  }

  if (!data.secure_url) {
    console.error('[Cloudinary Upload Missing secure_url]', {
      url: CLOUDINARY_UPLOAD_URL,
      status: response.status,
      upload_preset: CLOUDINARY_UPLOAD_PRESET,
      keysSent,
      rawResponse: rawText,
    });
    throw new Error(
      `Cloudinary response missing secure_url | Status: ${response.status} | upload_preset: ${CLOUDINARY_UPLOAD_PRESET} | Keys sent: ${keysSent} | JSON: ${rawText}`
    );
  }

  const format = String(data.format || '').toLowerCase();
  const isAudioFormat = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'weba', 'opus'].includes(format);
  const isAudio = file.type.startsWith('audio/') || Boolean(data.is_audio) || isAudioFormat;
  const isVideo =
    !isAudio && (file.type.startsWith('video/') || data.resource_type === 'video');

  return {
    url: data.secure_url,
    mediaType: isAudio ? 'audio' : isVideo ? 'video' : 'image',
    publicId: data.public_id || file.name,
    provider: 'cloudinary',
  };
}
