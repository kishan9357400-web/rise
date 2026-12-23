/**
 * Downloads a Reel with a clean filename without user identifiers.
 * Strips personal user info from the filename, keeping only safe reel ID or timestamp.
 * Attempts a CORS fetch to save as a native blob download; falls back to direct anchor click
 * if cross-origin policy blocks blob creation in iframe sandboxes.
 */
export async function downloadCleanReel(reel?: {
  id?: string;
  videoUrl?: string;
  mediaUrl?: string;
  url?: string;
}): Promise<void> {
  const videoUrl = reel?.videoUrl || reel?.mediaUrl || reel?.url;
  if (!videoUrl) {
    throw new Error("Video URL not found for this reel.");
  }

  // File name contains only clean reel ID or timestamp (no user ID or username)
  const safeId = String(reel?.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, "") || String(Date.now());
  const extension = videoUrl.includes(".webm") ? "webm" : "mp4";
  const fileName = `rise_reel_${safeId}.${extension}`;

  try {
    const response = await fetch(videoUrl, { mode: "cors" });
    if (!response.ok) {
      throw new Error(`Network response was not ok (${response.status})`);
    }

    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // ignore
      }
    }, 2000);
  } catch (_err) {
    // Fallback: If CORS blocks blob fetching, trigger download or direct open safely
    const fallbackLink = document.createElement("a");
    fallbackLink.href = videoUrl;
    fallbackLink.download = fileName;
    fallbackLink.target = "_blank";
    fallbackLink.rel = "noopener noreferrer";
    document.body.appendChild(fallbackLink);
    fallbackLink.click();
    fallbackLink.remove();
  }
}

/**
 * Shares a Reel directly to Stories with enriched metadata.
 */
export async function shareReelToStory({
  reel,
  currentUser,
  addStoryDoc,
}: {
  reel: {
    id: string;
    videoUrl?: string;
    mediaUrl?: string;
    url?: string;
    duration?: number;
    durationSec?: number;
    caption?: string;
    music?: any;
    audioLabel?: string;
    musicUrl?: string;
    musicVolume?: number;
    muteOriginalAudio?: boolean;
  };
  currentUser: {
    uid?: string;
    id?: string;
    username?: string;
    displayName?: string;
    photoURL?: string;
    avatarUrl?: string;
  };
  addStoryDoc: (docData: any) => Promise<any>;
}): Promise<void> {
  const now = Date.now();
  const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
  const rawDuration = reel.durationSec || reel.duration;

  await addStoryDoc({
    uid: currentUser.uid || currentUser.id,
    userId: currentUser.uid || currentUser.id,
    username: currentUser.username || currentUser.displayName || 'user',
    displayName: currentUser.displayName || currentUser.username || 'Creator',
    userAvatar: currentUser.photoURL || currentUser.avatarUrl || '',
    avatarUrl: currentUser.photoURL || currentUser.avatarUrl || '',
    mediaType: 'video',
    isReelStory: true,
    sourceReelId: reel.id,
    mediaUrl: reel.videoUrl || reel.mediaUrl || reel.url,
    duration: typeof rawDuration === 'number' && rawDuration > 0 ? Math.round(rawDuration) : null,
    caption: reel.caption || '',
    music: reel.music || null,
    audioLabel: reel.audioLabel,
    musicUrl: reel.musicUrl,
    musicVolume: reel.musicVolume,
    muteOriginalAudio: reel.muteOriginalAudio,
    createdAtMs: now,
    expiresAtMs: now + TWENTY_FOUR_HOURS,
  });
}
