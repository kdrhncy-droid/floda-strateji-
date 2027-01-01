import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { RotateCw, Smartphone } from 'lucide-react';
import { readWindowPortraitState } from '../utils/landscapeViewport';

export { isPortraitViewport } from '../utils/landscapeViewport';

/**
 * Enforces landscape-only gameplay:
 * - Attempts native screen.orientation.lock('landscape') on supported mobile/PWA browsers.
 * - Whenever the viewport is in portrait (height > width), passes `blocked = true`
 *   to pause simulation/shortcuts and renders a full-screen rotate-to-landscape overlay.
 */
export function LandscapeGate({ children }: { children: (blocked: boolean) => ReactNode }) {
  const [isPortrait, setIsPortrait] = useState<boolean>(() => readWindowPortraitState());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncOrientation = () => {
      setIsPortrait(readWindowPortraitState());
    };

    const tryLockLandscape = () => {
      if (typeof screen === 'undefined') return;
      const orientation = screen.orientation as
        | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
        | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        void orientation.lock('landscape').catch(() => {});
      }
    };

    syncOrientation();
    tryLockLandscape();

    const handleFirstInteraction = () => {
      tryLockLandscape();
      window.removeEventListener('pointerdown', handleFirstInteraction);
    };

    window.addEventListener('resize', syncOrientation, { passive: true });
    window.addEventListener('orientationchange', syncOrientation, { passive: true });
    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });

    const screenOrientation =
      typeof screen !== 'undefined' ? screen.orientation : undefined;
    screenOrientation?.addEventListener?.('change', syncOrientation);

    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
      window.removeEventListener('pointerdown', handleFirstInteraction);
      screenOrientation?.removeEventListener?.('change', syncOrientation);
    };
  }, []);

  const overlay = isPortrait ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="landscape-gate-title"
      data-testid="landscape-gate-overlay"
      className="fixed inset-0 z-[99999] overflow-hidden flex items-center justify-center bg-[#0d0a07] px-6 py-8 text-center text-[#f4ead5] select-none"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#caa15a]/50 bg-[#17120d] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#e0b86e]/45 bg-[#241b12]">
          <div className="relative flex items-center justify-center">
            <Smartphone className="h-9 w-9 text-[#e0b86e] -rotate-90 transition-transform" />
            <RotateCw className="absolute -right-2 -top-2 h-4 w-4 text-[#f6d992]" />
          </div>
        </div>

        <div lang="en" className="mb-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#caa15a]">
          Floda ReignOf
        </div>
        <h1
          id="landscape-gate-title"
          className="font-display text-xl font-extrabold tracking-tight text-[#fbf3e1]"
        >
          Yatay Ekrana Çevirin
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#cbbda4]">
          Oyun yalnızca yatay ekranda oynanacak şekilde tasarlandı. Devam etmek için cihazınızı yatay konuma getirin.
        </p>
        <div className="mt-4 rounded-xl border border-[#caa15a]/25 bg-[#120e0a] px-3.5 py-2 text-xs text-[#b5a58b]">
          Aktif oyun güvenle duraklatıldı; yatay konuma döndüğünüzde kaldığınız yerden devam edecektir.
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      {children(isPortrait)}
      {overlay && typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay}
    </>
  );
}
