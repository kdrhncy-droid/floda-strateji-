import { useEffect, type ReactNode } from 'react';

const LANDSCAPE_GATE_ENABLED = false;

/**
 * Attempts to lock supported browsers/PWAs into landscape without blocking
 * gameplay with a full-screen portrait rotation overlay.
 */
export function LandscapeGate({ children }: { children: (blocked: boolean) => ReactNode }) {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof screen === 'undefined') return;

    const tryLockLandscape = () => {
      const orientation = screen.orientation as
        | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
        | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        void orientation.lock('landscape').catch(() => {});
      }
    };

    tryLockLandscape();

    const handleFirstInteraction = () => {
      tryLockLandscape();
      window.removeEventListener('pointerdown', handleFirstInteraction);
    };

    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
    };
  }, []);

  return <>{children(LANDSCAPE_GATE_ENABLED)}</>;
}
