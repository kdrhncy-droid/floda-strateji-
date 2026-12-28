import React, { useEffect } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { useEconomyInvestUiStore } from '../../store/useEconomyInvestUiStore';
import {
  useDiplomacyWarningStore,
  type DiplomacyWarWarningNotice,
} from '../../store/useDiplomacyWarningStore';
import type {
  EconomyCapWarningNotice,
  SpeedLevel,
  UnlockBannerNotification,
} from '../../types/game';

/** Duration (ms) before the unlock banner auto-dismisses while game time is running. */
export const UNLOCK_BANNER_RUNNING_DISMISS_MS = 1000;

/** Duration (ms) before the compact population-cap economy warning fades away. */
export const ECONOMY_CAP_WARNING_DISMISS_MS = 1800;

/** Duration (ms) before the wartime diplomacy pact rejection warning fades away. */
export const DIPLOMACY_WAR_WARNING_DISMISS_MS = 3200;

/**
 * Pure helper: the top-center unlock banner auto-dismisses ONLY while time is flowing.
 * When the game is paused (`speed === 0`), it remains visible until time resumes or the user dismisses it.
 */
export function shouldAutoDismissUnlockBanner(speed: SpeedLevel): boolean {
  return speed > 0;
}

interface UnlockNotificationBannerProps {
  banner: UnlockBannerNotification | null;
  speed: SpeedLevel;
  onDismiss: () => void;
}

/**
 * Sleek AoH3-inspired top-center gold-framed notification banner rendered right below the
 * top date/speed plaque when unlocking a Civilization Advantage, Civilization Legacy, or
 * earning a new Technology Point.
 */
export const UnlockNotificationBanner: React.FC<UnlockNotificationBannerProps> = ({
  banner,
  speed,
  onDismiss,
}) => {
  useEffect(() => {
    if (!banner) return;
    if (!shouldAutoDismissUnlockBanner(speed)) return;

    const timer = globalThis.setTimeout(() => {
      onDismiss();
    }, UNLOCK_BANNER_RUNNING_DISMISS_MS);

    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [banner, speed, onDismiss]);

  if (!banner) return null;

  return (
    <div
      data-testid="unlock-notification-banner"
      data-unlock-kind={banner.kind}
      data-unlock-paused={speed === 0 ? 'true' : 'false'}
      role="status"
      aria-live="polite"
      className="fixed top-[calc(env(safe-area-inset-top,0px)+3.75rem)] sm:top-[64px] [@media(max-height:540px)_and_(orientation:landscape)]:top-[calc(env(safe-area-inset-top,0px)+2.95rem)] left-1/2 -translate-x-1/2 z-[85] pointer-events-auto flex flex-col items-center max-w-[92vw] px-2"
    >
      <button
        type="button"
        onClick={onDismiss}
        title="Bildirimi kapat"
        className="group relative min-w-[248px] sm:min-w-[330px] max-w-[440px] px-5 py-2.5 rounded-[5px] bg-[#101622]/94 border border-[#e0b86e]/90 shadow-[0_12px_32px_rgba(0,0,0,0.78),0_0_16px_rgba(224,184,110,0.22)] text-center cursor-pointer transition-opacity hover:border-[#f6d98e]"
      >
        <div className="font-display text-[13px] sm:text-[14.5px] font-bold tracking-wide text-[#f7eed8] leading-snug">
          {banner.category}
        </div>
        <div
          aria-hidden="true"
          className="my-1.5 mx-auto w-3/4 h-px bg-gradient-to-r from-transparent via-[#caa15a]/55 to-transparent"
        />
        <div className="text-[11.5px] sm:text-[12.5px] font-semibold text-[#c5cedb] leading-snug">
          {banner.title}
        </div>
      </button>

      {banner.subtitle && (
        <div
          data-testid="unlock-notification-subtitle"
          className="mt-1.5 px-3.5 py-0.5 rounded-full bg-[#090d14]/92 border border-[#e0b86e]/75 text-[10.5px] sm:text-[11px] font-extrabold tracking-wide text-[#faf3e3] shadow-lg max-w-[90vw] truncate"
        >
          {banner.subtitle}
        </div>
      )}
    </div>
  );
};

interface EconomyCapWarningToastProps {
  warning: EconomyCapWarningNotice | null;
  onDismiss: () => void;
}

/**
 * Compact red text over semi-transparent black alert shown when attempting to invest
 * in a province that has already reached its population-bound maximum economy cap.
 */
export const EconomyCapWarningToast: React.FC<EconomyCapWarningToastProps> = ({
  warning,
  onDismiss,
}) => {
  useEffect(() => {
    if (!warning) return;
    const timer = globalThis.setTimeout(() => {
      onDismiss();
    }, ECONOMY_CAP_WARNING_DISMISS_MS);
    return () => globalThis.clearTimeout(timer);
  }, [warning, onDismiss]);

  if (!warning) return null;

  return (
    <div
      data-testid="economy-cap-warning-toast"
      role="alert"
      className="fixed top-[calc(env(safe-area-inset-top,0px)+4.1rem)] sm:top-[70px] left-1/2 -translate-x-1/2 z-[86] pointer-events-none px-3 py-1 rounded bg-black/75 border border-rose-500/45 shadow-lg backdrop-blur-[2px]"
    >
      <span className="text-[11.5px] sm:text-[12px] font-bold tracking-tight text-rose-400 whitespace-nowrap">
        {warning.text}
      </span>
    </div>
  );
};

interface DiplomacyWarWarningToastProps {
  warning: DiplomacyWarWarningNotice | null;
  onDismiss: () => void;
}

/**
 * Compact red text over semi-transparent black alert shown at top-center (`z-[95]`)
 * above all diplomacy/proposal modals when a country rejects a pact due to an active war.
 */
export const DiplomacyWarWarningToast: React.FC<DiplomacyWarWarningToastProps> = ({
  warning,
  onDismiss,
}) => {
  useEffect(() => {
    if (!warning) return;
    const timer = globalThis.setTimeout(() => {
      onDismiss();
    }, DIPLOMACY_WAR_WARNING_DISMISS_MS);
    return () => globalThis.clearTimeout(timer);
  }, [warning, onDismiss]);

  if (!warning) return null;

  return (
    <div
      data-testid="diplomacy-war-warning-toast"
      role="alert"
      aria-live="assertive"
      className="fixed top-[calc(env(safe-area-inset-top,0px)+4.1rem)] sm:top-[70px] left-1/2 -translate-x-1/2 z-[95] pointer-events-none max-w-[92vw] px-3 py-1 rounded bg-black/75 border border-rose-500/45 shadow-lg backdrop-blur-[2px] text-center"
    >
      <span className="text-[11.5px] sm:text-[12px] font-bold tracking-tight text-rose-400 leading-snug sm:whitespace-nowrap">
        {warning.text}
      </span>
    </div>
  );
};

/** Store-connected overlay combining the pause-aware unlock banner, economy cap warning, wartime diplomacy alert, and "Bir Eyalet Seç" map prompt. */
export const PlayingUnlockNotificationsOverlay: React.FC = () => {
  const speed = useGameStore((s) => s.speed);
  const activeTab = useGameStore((s) => s.activeTab);
  const activeUnlockBanner = useGameStore((s) => s.activeUnlockBanner);
  const dismissUnlockBanner = useGameStore((s) => s.dismissUnlockBanner);
  const economyCapWarning = useGameStore((s) => s.economyCapWarning);
  const dismissEconomyCapWarning = useGameStore((s) => s.dismissEconomyCapWarning);
  const diplomacyWarWarning = useDiplomacyWarningStore((s) => s.warning);
  const dismissDiplomacyWarWarning = useDiplomacyWarningStore((s) => s.dismissWarning);
  const investMode = useEconomyInvestUiStore((s) => s.mode);

  return (
    <>
      {(activeTab === 'ECONOMY_INVEST' ||
        activeTab === 'POPULATION_GROWTH' ||
        activeTab === 'TAX_EFFICIENCY' ||
        activeTab === 'MANPOWER_INVEST') &&
        !activeUnlockBanner &&
        !economyCapWarning &&
        !diplomacyWarWarning && (
          <div
            data-testid="choose-province-map-banner"
            className="fixed top-[calc(env(safe-area-inset-top,0px)+3.65rem)] sm:top-[62px] [@media(max-height:540px)_and_(orientation:landscape)]:top-[3.15rem] left-1/2 sm:left-[69%] landscape:left-[69%] -translate-x-1/2 z-[45] pointer-events-none px-4 py-1 rounded bg-gradient-to-r from-transparent via-[#0c1018]/88 to-transparent border-y border-[#caa15a]/45 shadow-md"
          >
            <span className="font-display text-[11.5px] sm:text-[13px] font-bold tracking-wide text-[#f6eedc] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] whitespace-nowrap">
              {activeTab === 'ECONOMY_INVEST' && investMode === 'EXPLOIT'
                ? 'Sömürülecek Eyalet Seç'
                : 'Bir Eyalet Seç'}
            </span>
          </div>
        )}
      <UnlockNotificationBanner
        banner={activeUnlockBanner}
        speed={speed}
        onDismiss={dismissUnlockBanner}
      />
      <EconomyCapWarningToast
        warning={economyCapWarning}
        onDismiss={dismissEconomyCapWarning}
      />
      <DiplomacyWarWarningToast
        warning={diplomacyWarWarning}
        onDismiss={dismissDiplomacyWarWarning}
      />
    </>
  );
};
