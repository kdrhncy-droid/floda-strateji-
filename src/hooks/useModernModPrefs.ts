import { useCallback, useEffect, useState } from 'react';
import {
  loadModernModPrefs,
  MODERN_PREFS_CHANGE_EVENT,
  saveModernModPrefs,
  type ModernModPrefs,
} from '../data/modernModFeatures';

export function useModernModPrefs(): {
  prefs: ModernModPrefs;
  updatePrefs: (partial: Partial<ModernModPrefs>) => void;
} {
  const [prefs, setPrefs] = useState<ModernModPrefs>(() => loadModernModPrefs());

  useEffect(() => {
    const refresh = () => setPrefs(loadModernModPrefs());
    window.addEventListener(MODERN_PREFS_CHANGE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(MODERN_PREFS_CHANGE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const updatePrefs = useCallback((partial: Partial<ModernModPrefs>) => {
    const next = saveModernModPrefs(partial);
    setPrefs(next);
  }, []);

  return { prefs, updatePrefs };
}
