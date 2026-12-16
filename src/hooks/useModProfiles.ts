import { useEffect, useState } from 'react';
import {
  BUILT_IN_MOD_PROFILES,
  getContrastingTextColor,
  getInstalledModProfiles,
  getRuntimeActiveModProfile,
  HOI4_HYBRID_PROFILE_ID,
  MOD_PROFILE_CHANGE_EVENT,
  MODERN_UI_PROFILE_ID,
  UI_MODS_ENABLED,
  type ModProfile,
} from '../data/modProfiles';
import { getModernAccentPreset } from '../data/modernModFeatures';
import { setHoi4HybridMapActive } from '../map/hoi4CartographyMode';
import { useModernModPrefs } from './useModernModPrefs';

export interface ModProfilesState {
  profiles: ModProfile[];
  activeProfile: ModProfile;
}

function readRuntimeModState(): ModProfilesState {
  if (!UI_MODS_ENABLED) {
    return {
      profiles: [BUILT_IN_MOD_PROFILES[0]],
      activeProfile: BUILT_IN_MOD_PROFILES[0],
    };
  }
  return {
    profiles: getInstalledModProfiles(),
    activeProfile: getRuntimeActiveModProfile(),
  };
}

export function useModProfiles(): ModProfilesState {
  const [state, setState] = useState<ModProfilesState>(readRuntimeModState);

  useEffect(() => {
    if (!UI_MODS_ENABLED) return;
    const refresh = () => {
      setState(readRuntimeModState());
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
    const isHoi4Hybrid = activeProfile.id === HOI4_HYBRID_PROFILE_ID;
    setHoi4HybridMapActive(isHoi4Hybrid);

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

    root.dataset.flodaUiMod = isHoi4Hybrid
      ? 'hoi4-hybrid'
      : isModernOverhaul
      ? 'modern'
      : 'custom';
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
      isHoi4Hybrid ? '#0d1117' : isModernOverhaul ? '#0b0c0e' : activeProfile.palette.surface
    );
    root.style.setProperty(
      '--floda-mod-bg-panel',
      isHoi4Hybrid ? '#161b22' : isModernOverhaul ? '#141518' : activeProfile.palette.surface
    );
    root.style.setProperty(
      '--floda-mod-bg-elevated',
      isHoi4Hybrid ? '#1f2631' : isModernOverhaul ? '#1d1f24' : activeProfile.palette.surface
    );
    root.style.setProperty(
      '--floda-mod-border-steel',
      isHoi4Hybrid
        ? 'rgba(148, 163, 184, 0.24)'
        : isModernOverhaul
        ? 'rgba(255, 255, 255, 0.12)'
        : 'rgba(255, 255, 255, 0.16)'
    );
    root.style.setProperty(
      '--floda-mod-border-gold',
      accentPreset?.accentBorder ??
        `color-mix(in srgb, ${effectiveAccent} 44%, transparent)`
    );
    root.style.setProperty('--floda-mod-active-fill', isHoi4Hybrid ? '#38bdf8' : '#f0eadc');
    root.style.setProperty('--floda-mod-active-ink', isHoi4Hybrid ? '#07131a' : '#0c0d0f');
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
