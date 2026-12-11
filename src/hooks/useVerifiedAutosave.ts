import { useEffect, useRef, useState } from 'react';
import { finalizeVerifiedAutoSave } from '../services/saveManager';
import { subscribeManualSaveSplash } from '../services/manualSaveSplashBus';
import { useGameStore } from '../store/useGameStore';

type GameState = ReturnType<typeof useGameStore.getState>;

/** Save and verify automatic and manual saves while displaying the illustrated splash. */
export function useVerifiedAutosave({ screenState, tick, intervalDays, saveToSlot }: {
  screenState: GameState['screenState']; tick: number; intervalDays: number; saveToSlot: GameState['saveToSlot'];
}) {
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [autoSaveVerified, setAutoSaveVerified] = useState(false);
  const [saveSplashMode, setSaveSplashMode] = useState<'AUTO' | 'MANUAL'>('AUTO');
  const [saveSplashLabel, setSaveSplashLabel] = useState<string | null>(null);
  const lastAutoSavedTickRef = useRef(0);
  const manualTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return subscribeManualSaveSplash(({ label }) => {
      if (manualTimerRef.current !== null) {
        window.clearTimeout(manualTimerRef.current);
      }
      setSaveSplashMode('MANUAL');
      setSaveSplashLabel(label);
      setAutoSaveVerified(true);
      setIsAutoSaving(true);
      manualTimerRef.current = window.setTimeout(() => {
        manualTimerRef.current = null;
        setIsAutoSaving(false);
      }, 2200);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (manualTimerRef.current !== null) {
        window.clearTimeout(manualTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (screenState !== 'PLAYING' || tick === 0) {
      lastAutoSavedTickRef.current = 0;
      return;
    }
    if (
      intervalDays > 0 &&
      tick > 0 &&
      tick % intervalDays === 0 &&
      lastAutoSavedTickRef.current !== tick
    ) {
      lastAutoSavedTickRef.current = tick;
      if (manualTimerRef.current !== null) {
        window.clearTimeout(manualTimerRef.current);
        manualTimerRef.current = null;
      }
      setSaveSplashMode('AUTO');
      setSaveSplashLabel(null);
      setIsAutoSaving(true);
      setAutoSaveVerified(false);
      const meta = saveToSlot('AUTOSAVE');
      let cancelled = false;
      const minDisplayPromise = new Promise<void>((resolve) => {
        window.setTimeout(resolve, 3800);
      });
      const verifyPromise = finalizeVerifiedAutoSave(meta).then((ok) => {
        if (!cancelled) {
          setAutoSaveVerified(ok);
        }
      });
      Promise.all([minDisplayPromise, verifyPromise]).finally(() => {
        if (!cancelled) {
          setIsAutoSaving(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [screenState, tick, intervalDays, saveToSlot]);

  return { isAutoSaving, autoSaveVerified, saveSplashMode, saveSplashLabel };
}
