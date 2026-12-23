export function formatCompactNumber(count: number): string {
  const safe = Math.max(0, Math.floor(Number(count) || 0));
  if (safe < 1000) return safe.toLocaleString();
  if (safe < 1_000_000) {
    const k = safe / 1000;
    return `${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}K`;
  }
  const m = safe / 1_000_000;
  return `${m >= 100 ? Math.round(m) : Number(m.toFixed(1))}M`;
}

export function formatViewsLabel(count: number): string {
  const safe = Math.max(0, Math.floor(Number(count) || 0));
  if (safe === 1) return '1 view';
  return `${formatCompactNumber(safe)} views`;
}

export function timestampToMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (ts instanceof Date) return ts.getTime();
  if (typeof (ts as { toMillis?: () => number })?.toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof (ts as { seconds?: number })?.seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export const ONLINE_FRESHNESS_MS = 65_000;

export function isUserTrulyOnline(
  user?: { isOnline?: boolean; lastSeen?: unknown } | null,
  nowMs: number = Date.now()
): boolean {
  if (!user || user.isOnline !== true) return false;
  const lastSeenMs = timestampToMillis(user.lastSeen);
  if (lastSeenMs <= 0) return false;
  return nowMs - lastSeenMs <= ONLINE_FRESHNESS_MS;
}

export function formatLastSeen(
  user?: { isOnline?: boolean; lastSeen?: unknown } | null,
  nowMs: number = Date.now()
): string {
  if (isUserTrulyOnline(user, nowMs)) return 'Active now';
  const lastSeenMs = timestampToMillis(user?.lastSeen);
  if (lastSeenMs <= 0) return 'Offline';
  const diffSec = Math.max(1, Math.floor((nowMs - lastSeenMs) / 1000));
  if (diffSec < 60) return 'Last seen just now';
  if (diffSec < 3600) return `Last seen ${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `Last seen ${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `Last seen ${Math.floor(diffSec / 86400)}d ago`;
  return `Last seen ${new Date(lastSeenMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

