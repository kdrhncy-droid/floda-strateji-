import { APP_VERSION } from '../data/versionAndChangelog';

const AUTO_UPDATE_GUARD_KEY = 'floda_auto_updated_target_version';

export type ForceRefreshCacheResult =
  | { ok: true }
  | { ok: false; reason: 'OFFLINE' | 'UNREACHABLE' };

export interface ForceRefreshCacheDeps {
  isNavigatorOnline?: () => boolean;
  fetchImpl?: typeof fetch;
  unregisterServiceWorkers?: () => Promise<void>;
  clearCacheBuckets?: () => Promise<void>;
  replaceLocation?: (url: string) => void;
  currentHref?: string;
}

/**
 * Verifies BOTH `navigator.onLine` and real network reachability to `/version.json`
 * before allowing Service Worker / CacheStorage removal so offline players are
 * never locked out of opening the cached PWA!
 */
export async function verifyLiveUpdateConnectivity(
  deps?: Pick<ForceRefreshCacheDeps, 'isNavigatorOnline' | 'fetchImpl'>
): Promise<{ online: boolean; reason?: 'OFFLINE' | 'UNREACHABLE' }> {
  const navOnline = deps?.isNavigatorOnline
    ? deps.isNavigatorOnline()
    : typeof navigator !== 'undefined'
    ? navigator.onLine
    : false;

  if (!navOnline) {
    return { online: false, reason: 'OFFLINE' };
  }

  const fetchFn =
    deps?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
  if (!fetchFn) {
    return { online: false, reason: 'UNREACHABLE' };
  }

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && typeof setTimeout !== 'undefined'
      ? setTimeout(() => controller.abort(), 4500)
      : null;

  try {
    const response = await fetchFn(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!response.ok) {
      return { online: false, reason: 'UNREACHABLE' };
    }
    return { online: true };
  } catch {
    return { online: false, reason: 'UNREACHABLE' };
  } finally {
    if (timeoutId !== null && typeof clearTimeout !== 'undefined') {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Unregisters all Service Workers and clears CacheStorage buckets while
 * preserving IndexedDB save slots and localStorage user settings, then reloads.
 *
 * CRITICAL OFFLINE GUARD: Never clears Service Workers or CacheStorage when
 * offline or when the server cannot be reached, preventing offline PWA lockout.
 */
export async function forceRefreshAppCache(
  deps?: ForceRefreshCacheDeps
): Promise<ForceRefreshCacheResult> {
  if (typeof window === 'undefined' && !deps) {
    return { ok: false, reason: 'OFFLINE' };
  }

  const connectivity = await verifyLiveUpdateConnectivity(deps);
  if (!connectivity.online) {
    return { ok: false, reason: connectivity.reason ?? 'OFFLINE' };
  }

  try {
    if (deps?.unregisterServiceWorkers) {
      await deps.unregisterServiceWorkers();
    } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((reg) => reg.unregister().catch(() => false))
      );
    }
  } catch {
    // Ignore SW unregister errors in restricted contexts
  }

  try {
    if (deps?.clearCacheBuckets) {
      await deps.clearCacheBuckets();
    } else if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys.map((key) => window.caches.delete(key).catch(() => false))
      );
    }
  } catch {
    // Ignore CacheStorage errors
  }

  const baseHref =
    deps?.currentHref ??
    (typeof window !== 'undefined' ? window.location.href : 'http://localhost/');
  const nextUrl = new URL(baseHref);
  nextUrl.searchParams.set('v', `${APP_VERSION}-${Date.now()}`);
  if (deps?.replaceLocation) {
    deps.replaceLocation(nextUrl.toString());
  } else if (typeof window !== 'undefined') {
    window.location.replace(nextUrl.toString());
  }

  return { ok: true };
}

/**
 * Checks `/version.json` straight from the network (never precached by Workbox).
 * If Vercel has a newer deployed version than the running JS bundle, clears
 * stale Service Worker caches once for that target version and reloads cleanly.
 */
export async function checkAndAutoApplyRemoteVersion(): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !import.meta.env.PROD ||
    !navigator.onLine
  ) {
    return;
  }

  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });
    if (!response.ok) return;

    const payload = (await response.json()) as { version?: string };
    const remoteVersion = payload?.version?.trim();
    if (!remoteVersion || remoteVersion === APP_VERSION) {
      return;
    }

    // Prevent infinite reload loops if CDN propagation is mid-flight
    const alreadyAttempted = window.sessionStorage.getItem(
      AUTO_UPDATE_GUARD_KEY
    );
    if (alreadyAttempted === remoteVersion) {
      return;
    }
    window.sessionStorage.setItem(AUTO_UPDATE_GUARD_KEY, remoteVersion);

    await forceRefreshAppCache();
  } catch {
    // Offline or transient network error — keep running offline seamlessly
  }
}
