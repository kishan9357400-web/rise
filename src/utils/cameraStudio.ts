import type { CSSProperties } from 'react';

export type StudioFilterId =
  | 'normal'
  | 'clarendon'
  | 'gingham'
  | 'juno'
  | 'lark'
  | 'moon'
  | 'valencia'
  | 'retro-pop'
  | 'noir'
  | 'warm-glow';

export type StudioTemplateId =
  | 'clean'
  | 'polaroid'
  | 'neon-frame'
  | 'royal-gold'
  | 'film-roll'
  | 'minimal'
  | 'party-mode'
  | 'golden-hour';

export type StudioAspectMode = 'post' | 'story';

export interface StudioFilterDef {
  id: StudioFilterId;
  name: string;
  cssFilter: string;
  overlayColor?: string;
  overlayBlendMode?: GlobalCompositeOperation;
  cssMixBlendMode?: CSSProperties['mixBlendMode'];
  vignetteStrength?: number;
  swatchBackground: string;
}

export interface StudioTemplateDef {
  id: StudioTemplateId;
  name: string;
  accentColor: string;
  swatchStyle: string;
}

export const STUDIO_FILTERS: StudioFilterDef[] = [
  {
    id: 'normal',
    name: 'Normal',
    cssFilter: 'none',
    swatchBackground: 'linear-gradient(135deg, #f4f4f5 0%, #d4d4d8 100%)',
  },
  {
    id: 'clarendon',
    name: 'Clarendon',
    cssFilter: 'contrast(1.22) saturate(1.32) brightness(1.06)',
    overlayColor: 'rgba(127, 187, 227, 0.16)',
    overlayBlendMode: 'overlay',
    cssMixBlendMode: 'overlay',
    swatchBackground: 'linear-gradient(135deg, #38bdf8 0%, #1d4ed8 100%)',
  },
  {
    id: 'gingham',
    name: 'Gingham',
    cssFilter: 'brightness(1.06) contrast(0.92) saturate(0.86) hue-rotate(-8deg)',
    overlayColor: 'rgba(230, 221, 214, 0.24)',
    overlayBlendMode: 'soft-light',
    cssMixBlendMode: 'soft-light',
    swatchBackground: 'linear-gradient(135deg, #f5e6df 0%, #cbd5e1 100%)',
  },
  {
    id: 'juno',
    name: 'Juno',
    cssFilter: 'contrast(1.18) brightness(1.08) saturate(1.42) sepia(0.12)',
    overlayColor: 'rgba(255, 198, 120, 0.14)',
    overlayBlendMode: 'soft-light',
    cssMixBlendMode: 'soft-light',
    swatchBackground: 'linear-gradient(135deg, #fb923c 0%, #ec4899 100%)',
  },
  {
    id: 'lark',
    name: 'Lark',
    cssFilter: 'contrast(0.94) brightness(1.12) saturate(1.14) hue-rotate(6deg)',
    overlayColor: 'rgba(176, 224, 230, 0.16)',
    overlayBlendMode: 'screen',
    cssMixBlendMode: 'screen',
    swatchBackground: 'linear-gradient(135deg, #bae6fd 0%, #a7f3d0 100%)',
  },
  {
    id: 'moon',
    name: 'Moon',
    cssFilter: 'grayscale(1) contrast(1.15) brightness(1.1)',
    overlayColor: 'rgba(190, 200, 215, 0.14)',
    overlayBlendMode: 'soft-light',
    cssMixBlendMode: 'soft-light',
    swatchBackground: 'linear-gradient(135deg, #e4e4e7 0%, #52525b 100%)',
  },
  {
    id: 'valencia',
    name: 'Valencia',
    cssFilter: 'contrast(1.08) brightness(1.08) sepia(0.18) saturate(1.15)',
    overlayColor: 'rgba(227, 178, 111, 0.18)',
    overlayBlendMode: 'soft-light',
    cssMixBlendMode: 'soft-light',
    swatchBackground: 'linear-gradient(135deg, #fde68a 0%, #d97706 100%)',
  },
  {
    id: 'retro-pop',
    name: 'Retro Pop',
    cssFilter: 'contrast(1.26) saturate(1.52) sepia(0.14) hue-rotate(-14deg)',
    overlayColor: 'rgba(244, 63, 94, 0.14)',
    overlayBlendMode: 'overlay',
    cssMixBlendMode: 'overlay',
    vignetteStrength: 0.2,
    swatchBackground: 'linear-gradient(135deg, #f43f5e 0%, #f59e0b 100%)',
  },
  {
    id: 'noir',
    name: 'Noir',
    cssFilter: 'grayscale(1) contrast(1.42) brightness(0.92)',
    vignetteStrength: 0.48,
    swatchBackground: 'linear-gradient(135deg, #3f3f46 0%, #09090b 100%)',
  },
  {
    id: 'warm-glow',
    name: 'Warm Glow',
    cssFilter: 'brightness(1.08) contrast(1.06) saturate(1.28) sepia(0.24)',
    overlayColor: 'rgba(255, 168, 76, 0.22)',
    overlayBlendMode: 'soft-light',
    cssMixBlendMode: 'soft-light',
    vignetteStrength: 0.16,
    swatchBackground: 'linear-gradient(135deg, #fed7aa 0%, #ea580c 100%)',
  },
];

export const STUDIO_TEMPLATES: StudioTemplateDef[] = [
  {
    id: 'clean',
    name: 'Clean',
    accentColor: '#ffffff',
    swatchStyle: 'bg-zinc-900 border-zinc-400 text-white',
  },
  {
    id: 'polaroid',
    name: 'Polaroid',
    accentColor: '#faf8f5',
    swatchStyle: 'bg-[#faf8f5] border-zinc-300 text-zinc-900',
  },
  {
    id: 'neon-frame',
    name: 'Neon Frame',
    accentColor: '#22d3ee',
    swatchStyle: 'bg-zinc-950 border-cyan-400 text-cyan-300',
  },
  {
    id: 'royal-gold',
    name: 'Royal Gold',
    accentColor: '#d4af37',
    swatchStyle: 'bg-[#17120c] border-amber-400 text-amber-200',
  },
  {
    id: 'film-roll',
    name: 'Film Roll',
    accentColor: '#f59e0b',
    swatchStyle: 'bg-zinc-950 border-amber-500/80 text-amber-300',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    accentColor: '#e4e4e7',
    swatchStyle: 'bg-white border-zinc-300 text-zinc-900',
  },
  {
    id: 'party-mode',
    name: 'Party Mode',
    accentColor: '#ec4899',
    swatchStyle: 'bg-gradient-to-br from-fuchsia-600 via-violet-600 to-amber-500 border-pink-300 text-white',
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    accentColor: '#fb923c',
    swatchStyle: 'bg-gradient-to-br from-amber-200 via-orange-300 to-rose-300 border-orange-400 text-amber-950',
  },
];

export function getFilterById(id: StudioFilterId): StudioFilterDef {
  return STUDIO_FILTERS.find((f) => f.id === id) || STUDIO_FILTERS[0];
}

export function getTemplateById(id: StudioTemplateId): StudioTemplateDef {
  return STUDIO_TEMPLATES.find((t) => t.id === id) || STUDIO_TEMPLATES[0];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        // Append remaining words truncated cleanly if needed
        const rest = words.slice(i).join(' ');
        let clipped = rest;
        while (ctx.measureText(clipped).width > maxWidth && clipped.length > 3) {
          clipped = `${clipped.slice(0, -4)}...`;
        }
        lines.push(clipped);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function drawCoverSource(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirror: boolean
) {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth || source.width;
  const srcHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight || source.height;
  if (!srcWidth || !srcHeight) return;

  const srcAspect = srcWidth / srcHeight;
  const dstAspect = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = srcWidth;
  let sh = srcHeight;

  if (srcAspect > dstAspect) {
    sw = srcHeight * dstAspect;
    sx = (srcWidth - sw) / 2;
  } else {
    sh = srcWidth / dstAspect;
    sy = (srcHeight - sh) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
  } else {
    ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

export interface CaptureCompositionOptions {
  source: HTMLVideoElement | HTMLImageElement;
  filterId: StudioFilterId;
  templateId: StudioTemplateId;
  aspectMode: StudioAspectMode;
  captionText: string;
  mirror: boolean;
}

export async function renderStudioPhotoToFile(
  options: CaptureCompositionOptions
): Promise<{ file: File; previewUrl: string }> {
  const { source, filterId, templateId, aspectMode, captionText, mirror } = options;
  const filter = getFilterById(filterId);

  const canvasWidth = 1080;
  const canvasHeight = aspectMode === 'story' ? 1920 : 1350;

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available in this browser.');
  }

  // Compute photo viewport box inside template
  let photoX = 0;
  let photoY = 0;
  let photoW = canvasWidth;
  let photoH = canvasHeight;
  let photoRadius = 0;

  if (templateId === 'polaroid') {
    const pad = 68;
    const bottomChin = aspectMode === 'story' ? 320 : 255;
    photoX = pad;
    photoY = 74;
    photoW = canvasWidth - pad * 2;
    photoH = canvasHeight - photoY - bottomChin;
    photoRadius = 10;
  } else if (templateId === 'neon-frame') {
    const pad = 64;
    const bottomBar = captionText.trim() ? 185 : 96;
    photoX = pad;
    photoY = 72;
    photoW = canvasWidth - pad * 2;
    photoH = canvasHeight - photoY - bottomBar;
    photoRadius = 26;
  } else if (templateId === 'royal-gold') {
    const pad = 74;
    const bottomBar = captionText.trim() ? 200 : 120;
    photoX = pad;
    photoY = 88;
    photoW = canvasWidth - pad * 2;
    photoH = canvasHeight - photoY - bottomBar;
    photoRadius = 12;
  } else if (templateId === 'film-roll') {
    const side = 112;
    const topPad = 92;
    const bottomPad = captionText.trim() ? 190 : 120;
    photoX = side;
    photoY = topPad;
    photoW = canvasWidth - side * 2;
    photoH = canvasHeight - topPad - bottomPad;
    photoRadius = 14;
  } else if (templateId === 'minimal') {
    const pad = 88;
    const bottomPad = captionText.trim() ? 220 : 130;
    photoX = pad;
    photoY = 92;
    photoW = canvasWidth - pad * 2;
    photoH = canvasHeight - photoY - bottomPad;
    photoRadius = 4;
  } else if (templateId === 'party-mode') {
    const pad = 64;
    const bottomPad = captionText.trim() ? 195 : 108;
    photoX = pad;
    photoY = 76;
    photoW = canvasWidth - pad * 2;
    photoH = canvasHeight - photoY - bottomPad;
    photoRadius = 32;
  } else if (templateId === 'golden-hour') {
    const pad = 68;
    const bottomPad = captionText.trim() ? 210 : 120;
    photoX = pad;
    photoY = 76;
    photoW = canvasWidth - pad * 2;
    photoH = canvasHeight - photoY - bottomPad;
    photoRadius = 28;
  }

  // 1. Paint template outer backdrop
  if (templateId === 'polaroid') {
    ctx.fillStyle = '#faf8f5';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    ctx.fillStyle = 'rgba(24, 24, 27, 0.04)';
    ctx.fillRect(photoX - 4, photoY - 4, photoW + 8, photoH + 8);
  } else if (templateId === 'neon-frame') {
    const bg = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight);
    bg.addColorStop(0, '#070913');
    bg.addColorStop(0.5, '#0c0818');
    bg.addColorStop(1, '#070b14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  } else if (templateId === 'royal-gold') {
    const bg = ctx.createLinearGradient(0, 0, 0, canvasHeight);
    bg.addColorStop(0, '#18120c');
    bg.addColorStop(0.5, '#20170f');
    bg.addColorStop(1, '#120d08');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  } else if (templateId === 'film-roll') {
    ctx.fillStyle = '#111114';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  } else if (templateId === 'minimal') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  } else if (templateId === 'party-mode') {
    const bg = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight);
    bg.addColorStop(0, '#1e1035');
    bg.addColorStop(0.5, '#3b0d54');
    bg.addColorStop(1, '#1b1138');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  } else if (templateId === 'golden-hour') {
    const bg = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight);
    bg.addColorStop(0, '#fef3c7');
    bg.addColorStop(0.45, '#fdba74');
    bg.addColorStop(1, '#fda4af');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  } else {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }

  // 2. Draw filtered photo clipped to frame viewport
  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, photoRadius);
  ctx.clip();

  ctx.filter = filter.cssFilter;
  drawCoverSource(ctx, source, photoX, photoY, photoW, photoH, mirror);
  ctx.filter = 'none';

  if (filter.overlayColor) {
    ctx.save();
    ctx.globalCompositeOperation = filter.overlayBlendMode || 'soft-light';
    ctx.fillStyle = filter.overlayColor;
    ctx.fillRect(photoX, photoY, photoW, photoH);
    ctx.restore();
  }

  if (filter.vignetteStrength) {
    const cx = photoX + photoW / 2;
    const cy = photoY + photoH / 2;
    const outerR = Math.hypot(photoW, photoH) * 0.56;
    const vignette = ctx.createRadialGradient(cx, cy, outerR * 0.35, cx, cy, outerR);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, `rgba(0,0,0,${filter.vignetteStrength})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(photoX, photoY, photoW, photoH);
  }

  ctx.restore();

  // 3. Paint decorative template overlays, borders, and captions
  const trimmedCaption = captionText.trim();

  if (templateId === 'clean') {
    if (trimmedCaption) {
      const scrim = ctx.createLinearGradient(0, canvasHeight - 280, 0, canvasHeight);
      scrim.addColorStop(0, 'rgba(0,0,0,0)');
      scrim.addColorStop(1, 'rgba(0,0,0,0.72)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, canvasHeight - 280, canvasWidth, 280);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 42px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapTextLines(ctx, trimmedCaption, canvasWidth - 140, 2);
      const startY = canvasHeight - 96 - (lines.length - 1) * 26;
      lines.forEach((line, idx) => {
        ctx.fillText(line, canvasWidth / 2, startY + idx * 54);
      });
    }
  } else if (templateId === 'polaroid') {
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.12)';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, photoX, photoY, photoW, photoH, photoRadius);
    ctx.stroke();

    const chinTop = photoY + photoH;
    const chinH = canvasHeight - chinTop;
    if (trimmedCaption) {
      ctx.fillStyle = '#18181b';
      ctx.font = 'italic 600 40px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapTextLines(ctx, trimmedCaption, photoW - 40, 2);
      const baseY = chinTop + chinH / 2 - (lines.length - 1) * 24;
      lines.forEach((line, idx) => {
        ctx.fillText(line, canvasWidth / 2, baseY + idx * 50);
      });
    } else {
      ctx.fillStyle = '#71717a';
      ctx.font = '500 24px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const dateStamp = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      });
      ctx.fillText(dateStamp, photoX + photoW - 8, chinTop + chinH / 2);
    }
  } else if (templateId === 'neon-frame') {
    ctx.save();
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 28;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, photoX - 6, photoY - 6, photoW + 12, photoH + 12, photoRadius + 4);
    ctx.stroke();

    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 20;
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 26, 26, canvasWidth - 52, canvasHeight - 52, 34);
    ctx.stroke();
    ctx.restore();

    if (trimmedCaption) {
      const footerY = photoY + photoH + (canvasHeight - (photoY + photoH)) / 2;
      ctx.fillStyle = '#ecfeff';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 14;
      ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapTextLines(ctx, trimmedCaption, photoW - 36, 2);
      const startY = footerY - (lines.length - 1) * 22;
      lines.forEach((line, idx) => {
        ctx.fillText(line, canvasWidth / 2, startY + idx * 46);
      });
      ctx.shadowBlur = 0;
    }
  } else if (templateId === 'royal-gold') {
    const goldGrad = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight);
    goldGrad.addColorStop(0, '#b48327');
    goldGrad.addColorStop(0.35, '#fde68a');
    goldGrad.addColorStop(0.65, '#d4af37');
    goldGrad.addColorStop(1, '#9a6b16');

    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, 28, 28, canvasWidth - 56, canvasHeight - 56, 18);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, 44, 44, canvasWidth - 88, canvasHeight - 88, 12);
    ctx.stroke();

    ctx.lineWidth = 4;
    drawRoundedRect(ctx, photoX - 4, photoY - 4, photoW + 8, photoH + 8, photoRadius + 2);
    ctx.stroke();

    // Corner filigree accents
    const corners: Array<[number, number, number, number]> = [
      [58, 58, 1, 1],
      [canvasWidth - 58, 58, -1, 1],
      [58, canvasHeight - 58, 1, -1],
      [canvasWidth - 58, canvasHeight - 58, -1, -1],
    ];
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 4;
    corners.forEach(([cx, cy, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + 32 * sy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + 32 * sx, cy);
      ctx.stroke();
    });

    const footerY = photoY + photoH + (canvasHeight - (photoY + photoH)) / 2;
    ctx.fillStyle = '#fde68a';
    ctx.font = '600 36px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textToDraw = trimmedCaption || 'ROYAL EDITION';
    const lines = wrapTextLines(ctx, textToDraw, photoW - 36, 2);
    const startY = footerY - (lines.length - 1) * 22;
    lines.forEach((line, idx) => {
      ctx.fillText(line, canvasWidth / 2, startY + idx * 46);
    });
  } else if (templateId === 'film-roll') {
    // Left and right 35mm sprocket perforations
    const holeW = 42;
    const holeH = 56;
    const holeRadius = 10;
    const step = 112;
    ctx.fillStyle = '#27272a';
    for (let y = 52; y < canvasHeight - 60; y += step) {
      drawRoundedRect(ctx, 34, y, holeW, holeH, holeRadius);
      ctx.fill();
      drawRoundedRect(ctx, canvasWidth - 34 - holeW, y, holeW, holeH, holeRadius);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, photoX - 2, photoY - 2, photoW + 4, photoH + 4, photoRadius);
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('RISE 400 · 35MM', photoX, 50);
    ctx.textAlign = 'right';
    ctx.fillText('FRAME 24A', photoX + photoW, 50);

    if (trimmedCaption) {
      const footerY = photoY + photoH + (canvasHeight - (photoY + photoH)) / 2;
      ctx.fillStyle = '#fef3c7';
      ctx.font = '500 32px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapTextLines(ctx, trimmedCaption, photoW - 24, 2);
      const startY = footerY - (lines.length - 1) * 20;
      lines.forEach((line, idx) => {
        ctx.fillText(line, canvasWidth / 2, startY + idx * 42);
      });
    }
  } else if (templateId === 'minimal') {
    ctx.strokeStyle = '#e4e4e7';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, photoX, photoY, photoW, photoH, photoRadius);
    ctx.stroke();

    const footerTop = photoY + photoH;
    const footerH = canvasHeight - footerTop;
    if (trimmedCaption) {
      ctx.fillStyle = '#18181b';
      ctx.font = '600 34px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const lines = wrapTextLines(ctx, trimmedCaption, photoW, 2);
      const startY = footerTop + footerH / 2 - (lines.length - 1) * 22;
      lines.forEach((line, idx) => {
        ctx.fillText(line, photoX, startY + idx * 44);
      });
    } else {
      ctx.fillStyle = '#71717a';
      ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('RISE STUDIO EDITION', photoX, footerTop + footerH / 2);
    }
  } else if (templateId === 'party-mode') {
    // Festive confetti geometric shapes along border
    const confettiPalette = ['#f43f5e', '#f59e0b', '#22d3ee', '#a855f7', '#4ade80'];
    const dots: Array<[number, number, number]> = [
      [34, 48, 12],
      [180, 34, 9],
      [420, 40, 11],
      [690, 36, 10],
      [940, 44, 13],
      [1044, 160, 10],
      [34, 340, 11],
      [1046, 520, 12],
      [32, 760, 10],
      [1044, 920, 11],
      [42, 1080, 12],
      [1036, 1220, 10],
    ];
    dots.forEach(([x, y, r], idx) => {
      if (y >= canvasHeight - 20) return;
      ctx.fillStyle = confettiPalette[idx % confettiPalette.length];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });

    const borderGrad = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight);
    borderGrad.addColorStop(0, '#f43f5e');
    borderGrad.addColorStop(0.5, '#f59e0b');
    borderGrad.addColorStop(1, '#22d3ee');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 8;
    drawRoundedRect(ctx, photoX - 4, photoY - 4, photoW + 8, photoH + 8, photoRadius + 3);
    ctx.stroke();

    if (trimmedCaption) {
      const footerY = photoY + photoH + (canvasHeight - (photoY + photoH)) / 2;
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 40px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapTextLines(ctx, trimmedCaption, photoW - 28, 2);
      const startY = footerY - (lines.length - 1) * 23;
      lines.forEach((line, idx) => {
        ctx.fillText(line, canvasWidth / 2, startY + idx * 48);
      });
    }
  } else if (templateId === 'golden-hour') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, photoX - 3, photoY - 3, photoW + 6, photoH + 6, photoRadius + 2);
    ctx.stroke();

    const footerY = photoY + photoH + (canvasHeight - (photoY + photoH)) / 2;
    ctx.fillStyle = '#7c2d12';
    ctx.font = '700 36px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textToDraw = trimmedCaption || 'Golden Hour';
    const lines = wrapTextLines(ctx, textToDraw, photoW - 36, 2);
    const startY = footerY - (lines.length - 1) * 22;
    lines.forEach((line, idx) => {
      ctx.fillText(line, canvasWidth / 2, startY + idx * 46);
    });
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Failed to encode captured studio photo.'));
      },
      'image/jpeg',
      0.92
    );
  });

  const fileName = `rise_studio_${Date.now()}.jpg`;
  const file = new File([blob], fileName, { type: 'image/jpeg' });
  const previewUrl = URL.createObjectURL(blob);
  return { file, previewUrl };
}
