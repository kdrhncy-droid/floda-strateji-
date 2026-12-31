import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import './styles/modernOverhaulMod.css';
import { APP_VERSION } from './data/versionAndChangelog';
import { useGameStore } from './store/useGameStore';
import { installGlobalCrashHandlers } from './utils/crashDiagnostics';
import { checkAndAutoApplyRemoteVersion } from './utils/pwaUpdateManager';
import { installSafeDomMutationGuard } from './utils/safeDomMutationGuard';

// Guard against Safari/Chrome page translation or extensions mutating React-managed text nodes
installSafeDomMutationGuard();

// Capture uncaught mobile runtime errors & rejected promises into session diagnostic buffer
installGlobalCrashHandlers({
  appVersion: APP_VERSION,
  getContext: () => {
    const st = useGameStore.getState();
    return {
      screenState: st.screenState,
      gameMode: st.gameMode,
      tick: st.tick,
      activeTab: st.activeTab,
      playerNationId: st.playerNationId,
      selectedTerritoryId: st.selectedTerritoryId,
      activeWarModalId: st.activeWarModalId,
    };
  },
});

// Check live /version.json when online so stale PWA caches self-heal automatically
void checkAndAutoApplyRemoteVersion();

// Register VitePWA Workbox Service Worker and broadcast offline-ready status for Vercel/iOS/Android play
if ('serviceWorker' in navigator) {
  const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);
  let hasTriggeredReload = false;

  const isSafeToAutoReload = () => {
    const st = useGameStore.getState();
    return st.screenState !== 'PLAYING';
  };

  const reloadOnceForUpdate = () => {
    if (!import.meta.env.PROD || !navigator.onLine || hasTriggeredReload || !isSafeToAutoReload()) return;
    try {
      const lastReloadAt = Number(
        window.sessionStorage.getItem('floda_sw_reloaded_at') || '0'
      );
      if (Date.now() - lastReloadAt < 10_000) return;
      window.sessionStorage.setItem('floda_sw_reloaded_at', String(Date.now()));
    } catch {
      // ignore storage errors in private browsing
    }
    hasTriggeredReload = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadControllerAtBoot) {
      reloadOnceForUpdate();
    }
  });

  const updateSW = registerSW({
    immediate: true,
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent('floda-pwa-offline-ready'));
    },
    onNeedRefresh() {
      if (navigator.onLine && isSafeToAutoReload()) {
        updateSW(true).catch(() => {});
      }
    },
    onRegisteredSW(swUrl, registration) {
      // Ensure updateViaCache: 'none' so Safari/WebKit never serves /sw.js from HTTP cache
      if (import.meta.env.PROD) {
        navigator.serviceWorker
          .register(swUrl, { scope: '/', updateViaCache: 'none' })
          .then((freshReg) => freshReg.update().catch(() => {}))
          .catch(() => {});
      } else if (registration && navigator.onLine) {
        registration.update().catch(() => {});
      }

      if (registration && import.meta.env.PROD) {
        window.setInterval(() => {
          if (document.visibilityState === 'visible' && navigator.onLine) {
            registration.update().catch(() => {});
            if (isSafeToAutoReload()) {
              void checkAndAutoApplyRemoteVersion();
            }
          }
        }, 60_000);
      }
    },
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      if (isSafeToAutoReload()) {
        void checkAndAutoApplyRemoteVersion();
      }
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          reg?.update().catch(() => {});
        })
        .catch(() => {});
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
