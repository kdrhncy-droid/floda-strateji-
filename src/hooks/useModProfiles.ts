import { useEffect, useState } from 'react';
import {
  getActiveModProfile,
  getContrastingTextColor,
  getInstalledModProfiles,
  MOD_PROFILE_CHANGE_EVENT,
  MODERN_UI_PROFILE_ID,
  type ModProfile,
} from '../data/modProfiles';
import { getModernAccentPreset } from '../data/modernModFeatures';
import { useModernModPrefs } from './useModernModPrefs';

export interface ModProfilesState {
  profiles: ModProfile[];
  activeProfile: ModProfile;
}

export function useModProfiles(): ModProfilesState {
  const [state, setState] = useState<ModProfilesState>(() => ({
    profiles: getInstalledModProfiles(),
    activeProfile: getActiveModProfile(),
  }));

  useEffect(() => {
    const refresh = () => {
      setState({
        profiles: getInstalledModProfiles(),
        activeProfile: getActiveModProfile(),
      });
    };
    window.addEventListener(MOD_PROFILE_CHANGE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(MOD_PROFILE_CHANGE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return state;
}

const THEME_VARIABLES = [
  '--floda-mod-accent',
  '--floda-mod-surface',
  '--floda-mod-text',
  '--floda-mod-on-accent',
  '--floda-mod-bg-deep',
  '--floda-mod-bg-panel',
  '--floda-mod-bg-elevated',
  '--floda-mod-border-steel',
  '--floda-mod-border-gold',
  '--floda-mod-active-fill',
  '--floda-mod-active-ink',
  '--ui-gold',
  '--ui-gold-soft',
  '--floda-gold',
  '--floda-gold-bright',
  '--floda-parchment',
  '--ui-panel',
  '--floda-navy',
] as const;

export function useApplyActiveModTheme(): void {
  const { activeProfile } = useModProfiles();
  const { prefs } = useModernModPrefs();

  useEffect(() => {
    const root = document.documentElement;
    if (activeProfile.id === 'original') {
      delete root.dataset.flodaUiMod;
      delete root.dataset.flodaModernSurface;
      THEME_VARIABLES.forEach((name) => root.style.removeProperty(name));
      return;
    }

    const isModernOverhaul = activeProfile.source === 'builtin';
    const isModernCommand = activeProfile.id === MODERN_UI_PROFILE_ID;
    const accentPreset = isModernCommand ? getModernAccentPreset(prefs.accentId) : null;
    const effectiveAccent = accentPreset?.accent ?? activeProfile.palette.accent;

    root.dataset.flodaUiMod = isModernOverhaul ? 'modern' : 'custom';
    if (isModernCommand) {
      root.dataset.flodaModernSurface = prefs.surfaceMode;
    } else {
      delete root.dataset.flodaModernSurface;
    }

    root.style.setProperty('--floda-mod-accent', effectiveAccent);
    root.style.setProperty('--floda-mod-surface', activeProfile.palette.surface);
    root.style.setProperty('--floda-mod-text', activeProfile.palette.text);
    root.style.setProperty(
      '--floda-mod-on-accent',
      getContrastingTextColor(effectiveAccent)
    );
    root.style.setProperty(
      '--floda-mod-bg-deep',
      isModernOverhaul ? '#0b0c0e' : activeProfile.palette.surface
    );
    root.style.setProperty(
      '--floda-mod-bg-panel',
      isModernOverhaul ? '#141518' : activeProfile.palette.surface
    );
    root.style.setProperty(
      '--floda-mod-bg-elevated',
      isModernOverhaul ? '#1d1f24' : activeProfile.palette.surface
    );
    root.style.setProperty(
      '--floda-mod-border-steel',
      isModernOverhaul ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.16)'
    );
    root.style.setProperty(
      '--floda-mod-border-gold',
      accentPreset?.accentBorder ??
        `color-mix(in srgb, ${effectiveAccent} 44%, transparent)`
    );
    root.style.setProperty('--floda-mod-active-fill', '#f0eadc');
    root.style.setProperty('--floda-mod-active-ink', '#0c0d0f');
    root.style.setProperty('--ui-gold', effectiveAccent);
    root.style.setProperty(
      '--ui-gold-soft',
      `color-mix(in srgb, ${effectiveAccent} 16%, transparent)`
    );
    root.style.setProperty('--floda-gold', effectiveAccent);
    root.style.setProperty('--floda-gold-bright', accentPreset?.accentBright ?? effectiveAccent);
    root.style.setProperty('--floda-parchment', activeProfile.palette.text);
    root.style.setProperty('--ui-panel', activeProfile.palette.surface);
    root.style.setProperty('--floda-navy', activeProfile.palette.surface);
  }, [activeProfile, prefs.accentId, prefs.surfaceMode]);
}
