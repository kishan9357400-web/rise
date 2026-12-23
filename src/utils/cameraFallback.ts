import { EditorialVisualVariant } from '../types/rise';

export interface QuickStudioSample {
  label: string;
  mediaUrl?: string;
  visualVariant?: EditorialVisualVariant;
}

export const QUICK_STUDIO_SAMPLES: QuickStudioSample[] = [
  {
    label: 'Tokyo Rain',
    mediaUrl:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%2309090b"/><circle cx="400" cy="400" r="280" fill="%23dc2626" opacity="0.3"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Tokyo Rain Studio</text></svg>',
  },
  {
    label: 'Alpine Ridge',
    mediaUrl:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%2318181b"/><polygon points="400,200 650,600 150,600" fill="%23ef4444" opacity="0.35"/><text x="400" y="450" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Alpine Ridge</text></svg>',
  },
  {
    label: 'Studio Desk',
    mediaUrl:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%2327272a"/><rect x="200" y="250" width="400" height="300" rx="20" fill="%23dc2626" opacity="0.25"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Studio Desk</text></svg>',
  },
  {
    label: 'Crimson Coupe',
    mediaUrl:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%23000000"/><ellipse cx="400" cy="400" rx="300" ry="180" fill="%23dc2626" opacity="0.4"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Crimson Coupe</text></svg>',
  },
  {
    label: 'Coffee Pour',
    mediaUrl:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="%2318181b"/><circle cx="400" cy="400" r="220" fill="%23f59e0b" opacity="0.35"/><text x="400" y="410" fill="%23ffffff" font-family="sans-serif" font-size="32" font-weight="bold" text-anchor="middle">Coffee Pour</text></svg>',
  },
  { label: 'Editorial Art', visualVariant: 'crimson-wave' },
];

export function isCameraPermissionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  const name = (e.name || '').toLowerCase();
  const message = (e.message || '').toLowerCase();
  return (
    name === 'notallowederror' ||
    name === 'permissiondeniederror' ||
    name === 'securityerror' ||
    /permission denied|not allowed|notallowed|permission dismissed|policy|timed out/.test(message)
  );
}

export function isEmbeddedPreviewFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getCameraPermissionDeniedMessage(): string {
  if (isEmbeddedPreviewFrame()) {
    return 'Live camera unavailable in this browser/app. Please use Upload File or a Quick studio sample.';
  }
  return 'Live camera unavailable in this browser/app. Please use Upload File or a Quick studio sample.';
}

export function getCameraErrorMessage(err: unknown): string {
  if (isCameraPermissionError(err)) {
    return getCameraPermissionDeniedMessage();
  }
  return 'Live camera unavailable in this browser/app. Please use Upload File or a Quick studio sample.';
}
