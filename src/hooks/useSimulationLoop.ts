import { useEffect, useState } from 'react';
import { getClockSpeedProfile } from '../engine/gameSettings';
import { useGameStore } from '../store/useGameStore';
import { useMultiplayerStore } from '../store/useMultiplayerStore';
import { GameScreenState, SpeedLevel } from '../types/game';
import { performanceTelemetry } from '../utils/performanceTelemetry';

interface UseSimulationLoopParams {
  screenState: GameScreenState;
  speed: SpeedLevel;
  isPausedByModal: boolean;
}

export interface SimulationLoopGateInput {
  isInOnlineMatch: boolean;
  screenState: GameScreenState;
  speed: SpeedLevel;
  isPausedByModal: boolean;
  isDocumentHidden: boolean;
}

/**
 * Pure gate deciding whether the single-player simulation clock should advance.
 * Always halts when the app/tab is hidden in the background so time, AI, and
 * CPU usage freeze cleanly when the player switches apps.
 */
export function shouldRunSimulationLoop(input: SimulationLoopGateInput): boolean {
  if (input.isInOnlineMatch) return false;
  if (input.screenState !== 'PLAYING') return false;
  if (input.speed === 0) return false;
  if (input.isPausedByModal) return false;
  if (input.isDocumentHidden) return false;
  return true;
}

/**
 * Atomic Real-Time with Pause simulation clock loop.
 * Offloads `computeGameTick` into the stateful simulation Web Worker (`advanceGameTickAsync`)
 * with a minimum 16ms browser frame headroom so high speed levels (4x/5x) and large province
 * maps never block canvas rendering or player input.
 * Automatically suspends when the tab/PWA enters the background and resumes cleanly on return.
 * In online multiplayer, the authoritative server runs the clock instead.
 */
export function useSimulationLoop({
  screenState,
  speed,
  isPausedByModal,
}: UseSimulationLoopParams): void {
  const isInOnlineMatch = useMultiplayerStore((s) => s.isInOnlineMatch);
  const [isDocumentHidden, setIsDocumentHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const handleVisibilityChange = () => {
      setIsDocumentHidden(document.visibilityState === 'hidden');
    };
    const handlePageHide = () => {
      setIsDocumentHidden(true);
    };
    const handlePageShow = () => {
      setIsDocumentHidden(document.visibilityState === 'hidden');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  useEffect(() => {
    if (
      !shouldRunSimulationLoop({
        isInOnlineMatch,
        screenState,
        speed,
        isPausedByModal,
        isDocumentHidden,
      })
    ) {
      return;
    }

    const { intervalMs } = getClockSpeedProfile(speed);
    if (intervalMs <= 0) return;

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let rafId: number | null = null;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      timerId = setTimeout(() => {
        if (cancelled) return;
        void runTickStep();
      }, delayMs);
    };

    const runTickStep = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const startedAt = performance.now();
      performanceTelemetry.recordSimulationTick();
      let status: 'APPLIED' | 'STALE' | 'SKIPPED' = 'SKIPPED';
      try {
        status = await useGameStore.getState().advanceGameTickAsync();
      } catch (err) {
        console.error('[Floda SimLoop] Tick failed:', err);
        if (!cancelled) scheduleNext(Math.max(250, intervalMs));
        return;
      }
      if (cancelled) return;
      if (status === 'STALE') {
        // Player executed an action during the off-thread tick: re-sync promptly without thrashing mobile CPU
        scheduleNext(64);
        return;
      }
      // Wait for the browser to paint the current day/hour update before scheduling the next tick,
      // eliminating multi-day catch-up jumps at 5x speed.
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(() => {
          if (cancelled) return;
          const elapsed = performance.now() - startedAt;
          scheduleNext(Math.max(18, intervalMs - elapsed));
        });
      } else {
        const elapsed = performance.now() - startedAt;
        scheduleNext(Math.max(18, intervalMs - elapsed));
      }
    };

    scheduleNext(intervalMs);

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
      if (rafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isInOnlineMatch, screenState, speed, isPausedByModal, isDocumentHidden]);
}
