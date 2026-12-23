export type ReelFilterId =
  | 'normal'
  | 'vivid'
  | 'warm'
  | 'cool'
  | 'mono'
  | 'vintage'
  | 'fade';

export interface ReelFilterDef {
  id: ReelFilterId;
  name: string;
  brightness: number;
  contrast: number;
  saturate: number;
  sepia: number;
  grayscale: number;
  hueRotate: number;
  swatchBackground: string;
}

export const REEL_FILTERS: ReelFilterDef[] = [
  {
    id: 'normal',
    name: 'Normal',
    brightness: 1,
    contrast: 1,
    saturate: 1,
    sepia: 0,
    grayscale: 0,
    hueRotate: 0,
    swatchBackground: 'linear-gradient(135deg, #e4e4e7 0%, #a1a1aa 100%)',
  },
  {
    id: 'vivid',
    name: 'Vivid',
    brightness: 1,
    contrast: 1.1,
    saturate: 1.4,
    sepia: 0,
    grayscale: 0,
    hueRotate: 0,
    swatchBackground: 'linear-gradient(135deg, #f43f5e 0%, #f59e0b 100%)',
  },
  {
    id: 'warm',
    name: 'Warm',
    brightness: 1,
    contrast: 1.05,
    saturate: 1.25,
    sepia: 0.3,
    grayscale: 0,
    hueRotate: 0,
    swatchBackground: 'linear-gradient(135deg, #fed7aa 0%, #ea580c 100%)',
  },
  {
    id: 'cool',
    name: 'Cool',
    brightness: 1.02,
    contrast: 1,
    saturate: 1.15,
    sepia: 0,
    grayscale: 0,
    hueRotate: 190,
    swatchBackground: 'linear-gradient(135deg, #7dd3fc 0%, #2563eb 100%)',
  },
  {
    id: 'mono',
    name: 'Mono',
    brightness: 1,
    contrast: 1.25,
    saturate: 1,
    sepia: 0,
    grayscale: 1,
    hueRotate: 0,
    swatchBackground: 'linear-gradient(135deg, #52525b 0%, #09090b 100%)',
  },
  {
    id: 'vintage',
    name: 'Vintage',
    brightness: 1.05,
    contrast: 0.95,
    saturate: 1,
    sepia: 0.4,
    grayscale: 0,
    hueRotate: 0,
    swatchBackground: 'linear-gradient(135deg, #fde68a 0%, #b45309 100%)',
  },
  {
    id: 'fade',
    name: 'Fade',
    brightness: 1.1,
    contrast: 0.85,
    saturate: 0.9,
    sepia: 0,
    grayscale: 0,
    hueRotate: 0,
    swatchBackground: 'linear-gradient(135deg, #f5f5f4 0%, #cbd5e1 100%)',
  },
];

export function buildReelCssFilter(
  filterId: ReelFilterId,
  brightnessPct: number,
  contrastPct: number,
  saturationPct: number
): string {
  const preset = REEL_FILTERS.find((f) => f.id === filterId) || REEL_FILTERS[0];
  const b = Math.max(0.4, Math.min(2, preset.brightness * (brightnessPct / 100)));
  const c = Math.max(0.4, Math.min(2, preset.contrast * (contrastPct / 100)));
  const s = Math.max(0, Math.min(2.5, preset.saturate * (saturationPct / 100)));

  const parts: string[] = [];
  if (Math.abs(b - 1) > 0.005) parts.push(`brightness(${b.toFixed(2)})`);
  if (Math.abs(c - 1) > 0.005) parts.push(`contrast(${c.toFixed(2)})`);
  if (Math.abs(s - 1) > 0.005) parts.push(`saturate(${s.toFixed(2)})`);
  if (preset.sepia > 0) parts.push(`sepia(${preset.sepia.toFixed(2)})`);
  if (preset.grayscale > 0) parts.push(`grayscale(${preset.grayscale.toFixed(2)})`);
  if (preset.hueRotate !== 0) parts.push(`hue-rotate(${preset.hueRotate}deg)`);

  return parts.length > 0 ? parts.join(' ') : 'none';
}

export interface ReelMusicPreset {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  notes: number[];
}

export const REEL_MUSIC_PRESETS: ReelMusicPreset[] = [
  {
    id: 'midnight-lofi',
    title: 'Midnight Lo-Fi',
    artist: 'Rise Studio',
    bpm: 88,
    notes: [220.0, 261.63, 329.63, 392.0],
  },
  {
    id: 'golden-hour',
    title: 'Golden Hour',
    artist: 'Rise Beats',
    bpm: 108,
    notes: [293.66, 369.99, 440.0, 554.37],
  },
  {
    id: 'epic-horizon',
    title: 'Epic Horizon',
    artist: 'Rise Sound',
    bpm: 122,
    notes: [196.0, 246.94, 293.66, 392.0],
  },
  {
    id: 'sunrise-lofi',
    title: 'Sunrise Lo-Fi',
    artist: 'Rise Studio Beats',
    bpm: 92,
    notes: [261.63, 329.63, 392.0, 493.88],
  },
  {
    id: 'midnight-pulse',
    title: 'Midnight Pulse',
    artist: 'Rise Night Synth',
    bpm: 118,
    notes: [220.0, 261.63, 329.63, 440.0],
  },
  {
    id: 'acoustic-breeze',
    title: 'Acoustic Breeze',
    artist: 'Rise Warm Strings',
    bpm: 100,
    notes: [293.66, 369.99, 440.0, 587.33],
  },
];

export function createPresetTrackWavFile(preset: ReelMusicPreset): {
  file: File;
  previewUrl: string;
} {
  const sampleRate = 22050;
  const durationSec = 8;
  const numSamples = sampleRate * durationSec;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const beatDuration = 60 / preset.bpm;
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const beatIndex = Math.floor(t / beatDuration);
    const beatProgress = (t % beatDuration) / beatDuration;
    const freq = preset.notes[beatIndex % preset.notes.length];
    const bassFreq = preset.notes[0] * 0.5;
    const env = Math.exp(-beatProgress * 3.5);
    const pad = Math.sin(2 * Math.PI * freq * t) * 0.22 * env;
    const harmonic = Math.sin(2 * Math.PI * (freq * 1.5) * t) * 0.09 * env;
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * 0.14 * Math.exp(-beatProgress * 5);
    const sample = Math.max(-0.95, Math.min(0.95, pad + harmonic + bass));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const file = new File([blob], `${preset.id}.wav`, { type: 'audio/wav' });
  const previewUrl = URL.createObjectURL(blob);
  return { file, previewUrl };
}
