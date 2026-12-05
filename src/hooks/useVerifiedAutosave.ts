import { useEffect, useRef, useState } from 'react';
import { finalizeVerifiedAutoSave } from '../services/saveManager';
import { useGameStore } from '../store/useGameStore';

type GameState = ReturnType<typeof useGameStore.getState>;

/** Save and verify automatic backups while keeping the splash visible. */
export function useVerifiedAutosave({ screenState, tick, intervalDays, saveToSlot }: {
  screenState: GameState['screenState']; tick: number; intervalDays: number; saveToSlot: GameState['saveToSlot'];
}) {
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [autoSaveVerified, setAutoSaveVerified] = useState(false);
  const lastAutoSavedTickRef = useRef(0);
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

  return { isAutoSaving, autoSaveVerified };
}
