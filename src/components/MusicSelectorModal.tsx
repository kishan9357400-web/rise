import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Disc,
  Link2,
  Loader2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sliders,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { REEL_MUSIC_PRESETS, ReelMusicPreset, createPresetTrackWavFile } from '../utils/reelStudio';
import { uploadToCloudinary } from '../services/storageService';

export interface SelectedMusicTrack {
  id: string;
  title: string;
  artist: string;
  audioLabel: string;
  musicUrl?: string;
  musicStartSec?: number;
  durationSec?: number;
}

interface MusicSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTrack?: SelectedMusicTrack | null;
  onSelectTrack: (track: SelectedMusicTrack | null) => void;
}

interface LibraryTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  durationSec: number;
  preset?: ReelMusicPreset;
  url?: string;
}

const EXTENDED_LIBRARY: LibraryTrack[] = [
  {
    id: 'midnight-lofi',
    title: 'Midnight Lo-Fi',
    artist: 'Rise Beats',
    genre: 'Chill / Lo-Fi',
    durationSec: 60,
    preset: REEL_MUSIC_PRESETS[0],
  },
  {
    id: 'golden-hour',
    title: 'Golden Hour Glow',
    artist: 'Aura Collective',
    genre: 'Indie Pop',
    durationSec: 60,
    preset: REEL_MUSIC_PRESETS[1],
  },
  {
    id: 'epic-horizon',
    title: 'Epic Horizon',
    artist: 'Rise Soundlab',
    genre: 'Cinematic',
    durationSec: 60,
    preset: REEL_MUSIC_PRESETS[2],
  },
  {
    id: 'sunrise-lofi',
    title: 'Sunrise Lo-Fi',
    artist: 'Rise Studio',
    genre: 'Acoustic / Warm',
    durationSec: 60,
    preset: REEL_MUSIC_PRESETS[3],
  },
  {
    id: 'midnight-pulse',
    title: 'Midnight Pulse',
    artist: 'Night Synth',
    genre: 'Synthwave / Retro',
    durationSec: 60,
    preset: REEL_MUSIC_PRESETS[4],
  },
  {
    id: 'acoustic-breeze',
    title: 'Acoustic Breeze',
    artist: 'Warm Strings',
    genre: 'Folk / Acoustic',
    durationSec: 60,
    preset: REEL_MUSIC_PRESETS[5],
  },
  {
    id: 'urban-groove',
    title: 'Urban Groove',
    artist: 'Metro Bass',
    genre: 'Hip-Hop / Trap',
    durationSec: 60,
    preset: {
      id: 'urban-groove',
      title: 'Urban Groove',
      artist: 'Metro Bass',
      bpm: 128,
      notes: [174.61, 207.65, 261.63, 311.13],
    },
  },
  {
    id: 'desi-dholak',
    title: 'Desi Dholak Beats',
    artist: 'Rhythm Punjab',
    genre: 'Desi / Pop',
    durationSec: 60,
    preset: {
      id: 'desi-dholak',
      title: 'Desi Dholak Beats',
      artist: 'Rhythm Punjab',
      bpm: 110,
      notes: [220.0, 293.66, 329.63, 440.0],
    },
  },
];

export const MusicSelectorModal: React.FC<MusicSelectorModalProps> = ({
  isOpen,
  onClose,
  currentTrack,
  onSelectTrack,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'trending' | 'upload'>('trending');
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(
    currentTrack?.id || null
  );
  const [selectedTrackData, setSelectedTrackData] = useState<SelectedMusicTrack | null>(
    currentTrack || null
  );
  const [startSec, setStartSec] = useState<number>(currentTrack?.musicStartSec || 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isAttaching, setIsAttaching] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [customFileTrack, setCustomFileTrack] = useState<SelectedMusicTrack | null>(null);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [customUrlTitle, setCustomUrlTitle] = useState('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingStartSecRef = useRef<number>(currentTrack?.musicStartSec || 0);
  const cachedUrlsRef = useRef<Record<string, string>>({});
  const cachedFilesRef = useRef<Record<string, File>>({});
  const uploadedCloudUrlsRef = useRef<Record<string, string>>({});

  // Sync incoming track
  useEffect(() => {
    if (isOpen) {
      if (currentTrack) {
        setSelectedTrackId(currentTrack.id);
        setSelectedTrackData(currentTrack);
        setStartSec(currentTrack.musicStartSec || 0);
      } else {
        setSelectedTrackId(null);
        setSelectedTrackData(null);
        setStartSec(0);
      }
      setIsPlaying(false);
    } else {
      stopAudio();
    }
  }, [isOpen, currentTrack]);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  };

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      stopAudio();
      Object.values(cachedUrlsRef.current).forEach((url) => {
        if (url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      });
    };
  }, []);

  const getAudioUrlForTrack = (track: LibraryTrack): string => {
    if (track.url) return track.url;
    if (uploadedCloudUrlsRef.current[track.id]) {
      return uploadedCloudUrlsRef.current[track.id];
    }
    if (cachedUrlsRef.current[track.id]) {
      return cachedUrlsRef.current[track.id];
    }
    if (track.preset) {
      const generated = createPresetTrackWavFile(track.preset);
      cachedUrlsRef.current[track.id] = generated.previewUrl;
      cachedFilesRef.current[track.id] = generated.file;
      return generated.previewUrl;
    }
    return '';
  };

  const filteredTracks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return EXTENDED_LIBRARY;
    return EXTENDED_LIBRARY.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const playAudioFromStart = (audioUrl: string, seekSec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    pendingStartSecRef.current = Math.max(0, seekSec);
    if (audio.src !== audioUrl) {
      audio.src = audioUrl;
    } else if (audio.readyState >= 1) {
      try {
        const dur = audio.duration;
        audio.currentTime = Number.isFinite(dur)
          ? Math.min(seekSec, Math.max(0, dur - 0.5))
          : seekSec;
      } catch {
        // ignore seek error
      }
    }
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  };

  const handlePlayToggle = (track: LibraryTrack) => {
    const audioUrl = getAudioUrlForTrack(track);
    if (!audioUrl) return;

    if (selectedTrackId === track.id && isPlaying) {
      stopAudio();
      return;
    }

    setUploadError('');
    setSelectedTrackId(track.id);
    const audioLabel = `${track.title} · ${track.artist}`;
    const newTrackData: SelectedMusicTrack = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      audioLabel,
      musicUrl: audioUrl,
      musicStartSec: startSec,
      durationSec: track.durationSec,
    };
    setSelectedTrackData(newTrackData);
    playAudioFromStart(audioUrl, startSec);
  };

  const handleSelectLibraryItem = (track: LibraryTrack) => {
    setUploadError('');
    setSelectedTrackId(track.id);
    const audioUrl = getAudioUrlForTrack(track);
    const audioLabel = `${track.title} · ${track.artist}`;
    const newTrackData: SelectedMusicTrack = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      audioLabel,
      musicUrl: audioUrl,
      musicStartSec: startSec,
      durationSec: track.durationSec,
    };
    setSelectedTrackData(newTrackData);
    playAudioFromStart(audioUrl, startSec);
  };

  const handleScrubberChange = (sec: number) => {
    setStartSec(sec);
    pendingStartSecRef.current = sec;
    if (selectedTrackData) {
      setSelectedTrackData({
        ...selectedTrackData,
        musicStartSec: sec,
      });
    }
    if (audioRef.current) {
      if (audioRef.current.readyState >= 1) {
        try {
          const dur = audioRef.current.duration;
          audioRef.current.currentTime = Number.isFinite(dur)
            ? Math.min(sec, Math.max(0, dur - 0.5))
            : sec;
        } catch {
          // ignore seek error
        }
      }
      if (!isPlaying) {
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {});
      }
    }
  };

  const handleCustomAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 40 * 1024 * 1024) {
      setUploadError('Audio file is too large (max 40 MB).');
      return;
    }

    setUploadError('');
    setIsUploading(true);

    try {
      const trackId = `custom-${Date.now()}`;
      const blobUrl = URL.createObjectURL(file);
      cachedUrlsRef.current[trackId] = blobUrl;
      cachedFilesRef.current[trackId] = file;

      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').slice(0, 32) || 'Custom Audio';
      const customTrack: SelectedMusicTrack = {
        id: trackId,
        title: cleanTitle,
        artist: 'Original Audio',
        audioLabel: `${cleanTitle} · Original Audio`,
        musicUrl: blobUrl,
        musicStartSec: 0,
        durationSec: 60,
      };

      setCustomFileTrack(customTrack);
      setSelectedTrackId(customTrack.id);
      setSelectedTrackData(customTrack);
      setStartSec(0);
      playAudioFromStart(blobUrl, 0);

      // Upload to Cloudinary in background for persistent public URL
      try {
        const uploaded = await uploadToCloudinary(file);
        if (uploaded?.url) {
          uploadedCloudUrlsRef.current[trackId] = uploaded.url;
          const updatedTrack: SelectedMusicTrack = { ...customTrack, musicUrl: uploaded.url };
          setCustomFileTrack((prev) => (prev?.id === trackId ? updatedTrack : prev));
          setSelectedTrackData((prev) => (prev?.id === trackId ? updatedTrack : prev));
        }
      } catch (uploadErr) {
        const msg = uploadErr instanceof Error ? uploadErr.message : 'Upload failed';
        setUploadError(
          msg.startsWith('Cloudinary')
            ? msg
            : `Audio upload failed (${msg}). Click Attach Track to retry.`
        );
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to read audio file.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleUseCustomUrl = () => {
    const url = customUrlInput.trim();
    if (!url) return;
    if (!/^https?:\/\/\S+$/i.test(url) || url.length > 2048) {
      setUploadError('Please enter a valid http:// or https:// audio URL (max 2048 characters).');
      return;
    }
    setUploadError('');
    const title = customUrlTitle.trim() || 'Custom Audio Track';
    const urlTrack: SelectedMusicTrack = {
      id: `url-${Date.now()}`,
      title,
      artist: 'Custom URL',
      audioLabel: `${title} · Custom URL`,
      musicUrl: url,
      musicStartSec: startSec,
      durationSec: 60,
    };
    setCustomFileTrack(urlTrack);
    setSelectedTrackId(urlTrack.id);
    setSelectedTrackData(urlTrack);
    playAudioFromStart(url, startSec);
  };

  const handleAttachTrack = async () => {
    stopAudio();
    if (!selectedTrackData) {
      onSelectTrack(null);
      onClose();
      return;
    }

    setUploadError('');
    let finalUrl = selectedTrackData.musicUrl;
    const sourceFile = cachedFilesRef.current[selectedTrackData.id];
    if (finalUrl?.startsWith('blob:') && uploadedCloudUrlsRef.current[selectedTrackData.id]) {
      finalUrl = uploadedCloudUrlsRef.current[selectedTrackData.id];
    } else if (finalUrl?.startsWith('blob:') && sourceFile) {
      setIsAttaching(true);
      try {
        const uploaded = await uploadToCloudinary(sourceFile);
        if (uploaded?.url) {
          uploadedCloudUrlsRef.current[selectedTrackData.id] = uploaded.url;
          finalUrl = uploaded.url;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed';
        setUploadError(
          msg.startsWith('Cloudinary')
            ? msg
            : `Failed to upload soundtrack (${msg}). Please try again or use a track URL.`
        );
        return;
      } finally {
        setIsAttaching(false);
      }
    }

    if (!finalUrl || finalUrl.startsWith('blob:')) {
      setUploadError('Soundtrack URL is not ready yet. Please retry uploading or choose another track.');
      return;
    }

    onSelectTrack({
      ...selectedTrackData,
      musicUrl: finalUrl,
      musicStartSec: startSec,
    });
    onClose();
  };

  const handleRemoveTrack = () => {
    stopAudio();
    setSelectedTrackId(null);
    setSelectedTrackData(null);
    setStartSec(0);
    onSelectTrack(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md flex items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={() => {
        stopAudio();
        onClose();
      }}
    >
      <audio
        ref={audioRef}
        onLoadedMetadata={(e) => {
          const seekTarget = pendingStartSecRef.current;
          if (seekTarget > 0) {
            try {
              const dur = e.currentTarget.duration;
              e.currentTarget.currentTime = Number.isFinite(dur)
                ? Math.min(seekTarget, Math.max(0, dur - 0.5))
                : seekTarget;
            } catch {
              // ignore seek error
            }
          }
        }}
        onEnded={() => setIsPlaying(false)}
        className="hidden"
      />

      <div
        className="w-full h-full sm:h-auto sm:max-h-[85vh] sm:max-w-md bg-zinc-950 border-0 sm:border border-zinc-800 sm:rounded-3xl flex flex-col overflow-hidden text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3 shrink-0 bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-600/20 text-red-500 flex items-center justify-center">
              <Music2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold">Add Music</h2>
              <p className="text-[11px] text-zinc-400">Attach sound to your Post, Reel or Story</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onClose();
            }}
            aria-label="Close music selector"
            className="w-8 h-8 rounded-full hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar & Tab row */}
        <div className="p-4 space-y-3 shrink-0 border-b border-zinc-900 bg-zinc-950">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search songs, artists, or genres..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-600 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('trending')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'trending'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Trending Library
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Upload / URL
            </button>
          </div>
        </div>

        {/* Scrollable Track List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {activeTab === 'trending' ? (
            filteredTracks.length === 0 ? (
              <div className="text-center py-10 text-zinc-500 text-xs">
                No tracks match &quot;{searchQuery}&quot;. Try a different keyword.
              </div>
            ) : (
              filteredTracks.map((track) => {
                const isSelected = selectedTrackId === track.id;
                const isCurrentlyPlaying = isSelected && isPlaying;

                return (
                  <div
                    key={track.id}
                    onClick={() => handleSelectLibraryItem(track)}
                    className={`flex items-center justify-between gap-3 p-3 rounded-2xl transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-red-950/30 border-red-600/60 ring-1 ring-red-600/30'
                        : 'bg-zinc-900/60 hover:bg-zinc-900 border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Play/Pause Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlayToggle(track);
                        }}
                        aria-label={isCurrentlyPlaying ? 'Pause audio' : 'Play audio'}
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
                          isCurrentlyPlaying
                            ? 'bg-red-600 text-white'
                            : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                        }`}
                      >
                        {isCurrentlyPlaying ? (
                          <Pause className="w-4 h-4 fill-white" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-white truncate">{track.title}</p>
                          {isSelected && (
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {track.artist} · <span className="text-zinc-500">{track.genre}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isSelected ? (
                        <div className="w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      ) : (
                        <span className="text-[11px] text-zinc-500 font-mono">0:60</span>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : (
            /* Upload Custom Audio or Paste Audio URL Tab */
            <div className="space-y-4 py-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleCustomAudioUpload}
                className="hidden"
              />

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-zinc-800 hover:border-red-500/60 rounded-3xl p-5 text-center transition-colors cursor-pointer bg-zinc-900/40 hover:bg-zinc-900/80 group"
              >
                <div className="w-11 h-11 rounded-2xl bg-zinc-800 text-zinc-400 group-hover:text-red-400 flex items-center justify-center mx-auto mb-2.5 transition-colors">
                  <Upload className="w-5 h-5" />
                </div>
                <h3 className="text-xs font-bold text-white">Choose Audio File</h3>
                <p className="text-[11px] text-zinc-400 mt-1 max-w-xs mx-auto">
                  Supports MP3, WAV, AAC, M4A from your device.
                </p>
                {isUploading && (
                  <p className="text-xs text-red-400 mt-2 font-medium animate-pulse">
                    Uploading track...
                  </p>
                )}
              </div>

              {/* Custom Audio / Preview URL */}
              <div className="p-3.5 rounded-2xl bg-zinc-900/70 border border-zinc-800 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-200">
                  <Link2 className="w-3.5 h-3.5 text-red-400" />
                  <span>Or Paste Audio / Preview URL</span>
                </div>
                <input
                  type="text"
                  value={customUrlTitle}
                  onChange={(e) => setCustomUrlTitle(e.target.value)}
                  placeholder="Track title (e.g., Sunset Groove)"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-600"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={customUrlInput}
                    onChange={(e) => setCustomUrlInput(e.target.value)}
                    placeholder="https://example.com/track.mp3"
                    className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-600"
                  />
                  <button
                    type="button"
                    onClick={handleUseCustomUrl}
                    disabled={!customUrlInput.trim()}
                    className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-red-600 disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
                  >
                    Load
                  </button>
                </div>
              </div>

              {uploadError && (
                <p className="text-xs text-red-400 text-center">{uploadError}</p>
              )}

              {customFileTrack && (
                <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (isPlaying) {
                          stopAudio();
                        } else if (customFileTrack.musicUrl) {
                          playAudioFromStart(customFileTrack.musicUrl, startSec);
                        }
                      }}
                      className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
                    </button>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{customFileTrack.title}</p>
                      <p className="text-[11px] text-zinc-400 truncate">{customFileTrack.artist}</p>
                    </div>
                  </div>
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Selected Track Segment Scrubber */}
        {selectedTrackData && (
          <div className="p-4 bg-zinc-900/90 border-t border-zinc-800 space-y-3 shrink-0">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Music2 className="w-3.5 h-3.5 text-red-400 shrink-0 animate-pulse" />
                <span className="font-semibold text-white truncate max-w-[200px]">
                  {selectedTrackData.title}
                </span>
              </div>
              <span className="text-[11px] text-zinc-400 font-mono">
                Start: 0:{startSec.toString().padStart(2, '0')}
              </span>
            </div>

            {/* Segment Slider */}
            <div className="space-y-1">
              <input
                type="range"
                min={0}
                max={45}
                step={1}
                value={startSec}
                onChange={(e) => handleScrubberChange(Number(e.target.value))}
                className="w-full accent-red-600 cursor-pointer h-1.5 bg-zinc-800 rounded-lg appearance-none"
              />
              <div className="flex justify-between text-[10px] text-zinc-500 font-mono">
                <span>0:00</span>
                <span>0:15</span>
                <span>0:30</span>
                <span>0:45</span>
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="p-4 border-t border-zinc-800 bg-zinc-950 flex items-center justify-between gap-3 shrink-0">
          {currentTrack || selectedTrackData ? (
            <button
              type="button"
              onClick={handleRemoveTrack}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-red-400 hover:text-red-300 hover:bg-red-950/30 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopAudio();
                onClose();
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleAttachTrack()}
              disabled={!selectedTrackData || isAttaching || isUploading}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white transition-colors cursor-pointer flex items-center gap-1.5 shadow-lg shadow-red-600/20"
            >
              {isAttaching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{isAttaching ? 'Preparing...' : 'Attach Track'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
