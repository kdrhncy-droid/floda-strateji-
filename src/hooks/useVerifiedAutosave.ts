import { useEffect, useRef, useState } from 'react';
import { finalizeVerifiedAutoSave } from '../services/saveManager';
import { subscribeManualSaveSplash } from '../services/manualSaveSplashBus';
import { useGameStore } from '../store/useGameStore';
import { useMultiplayerStore } from '../store/useMultiplayerStore';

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
  const autoTimerRef = useRef<number | null>(null);
  const autoSaveSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (manualTimerRef.current !== null) {
        window.clearTimeout(manualTimerRef.current);
        manualTimerRef.current = null;
      }
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, []);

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
        if (mountedRef.current) setIsAutoSaving(false);
      }, 2200);
    });
  }, []);

  useEffect(() => {
    if (screenState !== 'PLAYING' || tick === 0) {
      lastAutoSavedTickRef.current = 0;
      autoSaveSeqRef.current += 1;
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      setIsAutoSaving(false);
      return;
    }
    if (useMultiplayerStore.getState().isInOnlineMatch) {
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
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      const seq = ++autoSaveSeqRef.current;
      setSaveSplashMode('AUTO');
      setSaveSplashLabel(null);
      setIsAutoSaving(true);
      setAutoSaveVerified(false);
      const meta = saveToSlot('AUTOSAVE');
      const minDisplayPromise = new Promise<void>((resolve) => {
        autoTimerRef.current = window.setTimeout(() => {
          autoTimerRef.current = null;
          resolve();
        }, 3800);
      });
      const verifyPromise = finalizeVerifiedAutoSave(meta)
        .then((ok) => {
          if (mountedRef.current && autoSaveSeqRef.current === seq) {
            setAutoSaveVerified(ok);
          }
        })
        .catch(() => {
          if (mountedRef.current && autoSaveSeqRef.current === seq) {
            setAutoSaveVerified(false);
          }
        });
      void Promise.all([minDisplayPromise, verifyPromise]).finally(() => {
        if (mountedRef.current && autoSaveSeqRef.current === seq) {
          setIsAutoSaving(false);
        }
      });
    }
  }, [screenState, tick, intervalDays, saveToSlot]);

  return { isAutoSaving, autoSaveVerified, saveSplashMode, saveSplashLabel };
}
