import { useEffect } from 'react';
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

/**
 * Atomic Real-Time with Pause simulation clock loop.
 * Uses adaptive setTimeout scheduling with a minimum 16ms browser frame headroom
 * so high speed levels (4x/5x) never starve input or canvas rendering.
 * In online multiplayer, the authoritative server runs the clock instead.
 */
export function useSimulationLoop({
  screenState,
  speed,
  isPausedByModal,
}: UseSimulationLoopParams): void {
  const isInOnlineMatch = useMultiplayerStore((s) => s.isInOnlineMatch);

  useEffect(() => {
    if (
      isInOnlineMatch ||
      screenState !== 'PLAYING' ||
      speed === 0 ||
      isPausedByModal
    ) {
      return;
    }

    const { intervalMs } = getClockSpeedProfile(speed);
    if (intervalMs <= 0) return;

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      timerId = setTimeout(() => {
        if (cancelled) return;
        const startedAt = performance.now();
        performanceTelemetry.recordSimulationTick();
        useGameStore.getState().advanceGameTick();
        const elapsed = performance.now() - startedAt;
        scheduleNext(Math.max(16, intervalMs - elapsed));
      }, delayMs);
    };

    scheduleNext(intervalMs);

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [isInOnlineMatch, screenState, speed, isPausedByModal]);
}
