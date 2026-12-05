import { useEffect, useState, type ReactNode } from 'react';

// Geçici olarak devre dışı bırakıldı; yeniden etkinleştirmek için true yapın.
const LANDSCAPE_GATE_ENABLED = false;
const PORTRAIT_TOUCH_QUERY = '(orientation: portrait) and (pointer: coarse)';

/** Blocks portrait touch layouts and pauses the underlying single-player simulation. */
export function LandscapeGate({ children }: { children: (blocked: boolean) => ReactNode }) {
  const [portraitBlocked, setPortraitBlocked] = useState(() =>
    LANDSCAPE_GATE_ENABLED &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(PORTRAIT_TOUCH_QUERY).matches
  );

  useEffect(() => {
    if (!LANDSCAPE_GATE_ENABLED || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(PORTRAIT_TOUCH_QUERY);
    const update = () => setPortraitBlocked(query.matches);
    update();
    if (query.addEventListener) {
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, []);

  const isBlocked = LANDSCAPE_GATE_ENABLED && portraitBlocked;

  return (
    <>
      <div inert={isBlocked} aria-hidden={isBlocked || undefined}>
        {children(isBlocked)}
      </div>
      {isBlocked && (
        <div role="alert" data-testid="rotate-device-screen" className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 bg-[#100d09] px-8 text-center text-[#fbf4e4]">
          <span aria-hidden="true" className="text-5xl">↻</span>
          <h1 className="font-display text-xl font-bold text-[#e0b86e]">Telefonunuzu yatay çevirin</h1>
          <p className="max-w-xs text-sm leading-relaxed">Floda yatay ekran için tasarlandı. Devam etmek için cihazınızı yan çevirin ve gerekirse ekran döndürme kilidini kapatın.</p>
          <p className="max-w-xs text-xs text-[#b8a990]">Tek oyunculu oyun bu ekranda duraklar. Çevrim içi oyun devam eder.</p>
        </div>
      )}
    </>
  );
}
