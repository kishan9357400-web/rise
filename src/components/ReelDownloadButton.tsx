import React, { useState } from 'react';
import { Check, Download, Loader2 } from 'lucide-react';
import { ReelItem } from '../types/rise';
import { downloadCleanReel } from '../utils/downloadCleanReel';

interface ReelDownloadButtonProps {
  reel: ReelItem | { id?: string; videoUrl?: string; mediaUrl?: string; url?: string };
  variant?: 'action-rail' | 'button' | 'compact';
  className?: string;
  onError?: (error: Error) => void;
}

export default function ReelDownloadButton({
  reel,
  variant = 'action-rail',
  className = '',
  onError,
}: ReelDownloadButtonProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setErrorMessage('');
    try {
      await downloadCleanReel(reel);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2500);
    } catch (error: any) {
      const err = error instanceof Error ? error : new Error('Unable to download reel right now.');
      setErrorMessage(err.message || 'Unable to download reel right now.');
      onError?.(err);
      setTimeout(() => setErrorMessage(''), 3000);
    } finally {
      setDownloading(false);
    }
  };

  if (variant === 'button') {
    return (
      <div className="relative inline-flex flex-col items-center">
        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={downloading}
          className={`reel-download-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer disabled:opacity-60 ${
            downloaded
              ? 'bg-emerald-600 text-white'
              : 'bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700'
          } ${className}`}
        >
          {downloading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-red-400" />
              <span>Downloading...</span>
            </>
          ) : downloaded ? (
            <>
              <Check className="w-4 h-4 text-emerald-300" />
              <span>Downloaded</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>Download</span>
            </>
          )}
        </button>
        {errorMessage && (
          <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium text-red-400 bg-black/80 px-2 py-0.5 rounded shadow">
            {errorMessage}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center">
      <button
        type="button"
        onClick={() => void handleDownload()}
        disabled={downloading}
        aria-label="Download reel"
        className={`flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center text-white cursor-pointer group disabled:opacity-70 ${className}`}
      >
        <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center hover:bg-black/65 transition-colors">
          {downloading ? (
            <Loader2 className="w-5 h-5 animate-spin text-red-400" />
          ) : downloaded ? (
            <Check className="w-5 h-5 text-emerald-400" />
          ) : (
            <Download className="w-5 h-5 group-hover:scale-110 transition-transform" />
          )}
        </span>
        <span className="text-[11px] font-medium">
          {downloading ? 'Saving...' : downloaded ? 'Saved' : 'Download'}
        </span>
      </button>
      {errorMessage && (
        <span className="absolute -left-12 -top-7 whitespace-nowrap text-[10px] font-semibold text-red-300 bg-zinc-950/90 border border-red-500/30 px-2 py-0.5 rounded-md shadow-lg pointer-events-none z-30">
          {errorMessage}
        </span>
      )}
    </div>
  );
}

export { ReelDownloadButton };
