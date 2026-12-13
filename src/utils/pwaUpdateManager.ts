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

async function defaultUnregisterServiceWorkers(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
}

async function defaultClearCacheBuckets(): Promise<void> {
  if (typeof caches === 'undefined') return;
  const keys = await caches.keys();
  await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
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

  const unregister =
    options.unregisterServiceWorkers ?? defaultUnregisterServiceWorkers;
  const clearCaches = options.clearCacheBuckets ?? defaultClearCacheBuckets;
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

  await unregister();
  await clearCaches();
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
    if (
      typeof data.version === 'string' &&
      data.version.trim().length > 0 &&
      data.version.trim() !== APP_VERSION
    ) {
      await forceRefreshAppCache();
    }
  } catch {
    // Ignore transient network errors when checking version
  } finally {
    versionCheckInFlight = false;
  }
}
