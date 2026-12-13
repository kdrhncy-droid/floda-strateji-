import { APP_VERSION } from '../data/versionAndChangelog';

export interface ForceRefreshOptions {
  isNavigatorOnline?: () => boolean;
  fetchImpl?: typeof fetch;
  unregisterServiceWorkers?: () => Promise<void>;
  clearCacheBuckets?: () => Promise<void>;
  replaceLocation?: (url: string) => void;
  currentHref?: string;
}

export type ForceRefreshResult =
  | { ok: true }
  | { ok: false; reason: 'OFFLINE' | 'UNREACHABLE' };

let versionCheckInFlight = false;

function compareVersionStrings(left: string, right: string): number {
  const parse = (value: string) => value.split('.').map((part) => Number.parseInt(part, 10));
  const a = parse(left);
  const b = parse(right);
  if (a.some((part) => !Number.isFinite(part)) || b.some((part) => !Number.isFinite(part))) {
    return 0;
  }
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const leftPart = a[index] ?? 0;
    const rightPart = b[index] ?? 0;
    if (leftPart !== rightPart) return leftPart > rightPart ? 1 : -1;
  }
  return 0;
}

async function requestServiceWorkerUpdate(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  await registration?.update().catch(() => {});
}

function buildCacheBustUrl(currentHref: string): string {
  const stamp = `${APP_VERSION}-${Date.now()}`;
  try {
    const parsed = new URL(currentHref);
    parsed.searchParams.set('v', stamp);
    return parsed.toString();
  } catch {
    const sep = currentHref.includes('?') ? '&' : '?';
    return `${currentHref}${sep}v=${encodeURIComponent(stamp)}`;
  }
}

export async function forceRefreshAppCache(
  options: ForceRefreshOptions = {}
): Promise<ForceRefreshResult> {
  const isOnline =
    options.isNavigatorOnline ??
    (() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  if (!isOnline()) {
    return { ok: false, reason: 'OFFLINE' };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const res = await fetchImpl(`/version.json?ts=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, reason: 'UNREACHABLE' };
    }
  } catch {
    return { ok: false, reason: 'UNREACHABLE' };
  }

  const replaceLocation =
    options.replaceLocation ??
    ((url: string) => {
      if (typeof window !== 'undefined') {
        window.location.replace(url);
      }
    });
  const currentHref =
    options.currentHref ??
    (typeof window !== 'undefined' ? window.location.href : '/');

  // Workbox entries are revisioned by content hash. Keep the active worker and
  // existing buckets so unchanged assets stay available offline. The optional
  // callbacks remain available to explicit recovery tooling and tests, but the
  // normal Update Center path is incremental and non-destructive.
  await requestServiceWorkerUpdate();
  if (options.unregisterServiceWorkers) {
    await options.unregisterServiceWorkers();
  }
  if (options.clearCacheBuckets) {
    await options.clearCacheBuckets();
  }
  replaceLocation(buildCacheBustUrl(currentHref));
  return { ok: true };
}

export async function checkAndAutoApplyRemoteVersion(): Promise<void> {
  if (versionCheckInFlight) return;
  if (typeof window === 'undefined' || !import.meta.env.PROD) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  versionCheckInFlight = true;
  try {
    const res = await fetch(`/version.json?ts=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return;
    const data = (await res.json()) as { version?: unknown };
    // Only a genuinely newer server build may trigger an automatic refresh.
    // An older/stale version.json must never reload a newer client forever.
    if (
      typeof data.version === 'string' &&
      data.version.trim().length > 0 &&
      compareVersionStrings(data.version.trim(), APP_VERSION) > 0
    ) {
      await forceRefreshAppCache();
    }
  } catch {
    // Ignore transient network errors when checking version
  } finally {
    versionCheckInFlight = false;
  }
}
