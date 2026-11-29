import { APP_VERSION } from '../data/versionAndChangelog';

const AUTO_UPDATE_GUARD_KEY = 'floda_auto_updated_target_version';

/**
 * Unregisters all Service Workers and clears CacheStorage buckets while
 * preserving IndexedDB save slots and localStorage user settings, then reloads.
 */
export async function forceRefreshAppCache(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((reg) => reg.unregister().catch(() => false))
      );
    }
  } catch {
    // Ignore SW unregister errors in restricted contexts
  }

  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys.map((key) => window.caches.delete(key).catch(() => false))
      );
    }
  } catch {
    // Ignore CacheStorage errors
  }

  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set('v', `${APP_VERSION}-${Date.now()}`);
  window.location.replace(nextUrl.toString());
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
