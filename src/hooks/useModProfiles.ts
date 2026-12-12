import { useEffect, useState } from 'react';
import {
  getActiveModProfile,
  getContrastingTextColor,
  getInstalledModProfiles,
  MOD_PROFILE_CHANGE_EVENT,
  type ModProfile,
} from '../data/modProfiles';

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

  useEffect(() => {
    const root = document.documentElement;
    if (activeProfile.id === 'original') {
      delete root.dataset.flodaUiMod;
      THEME_VARIABLES.forEach((name) => root.style.removeProperty(name));
      return;
    }

    root.dataset.flodaUiMod = activeProfile.source === 'builtin' ? 'modern' : 'custom';
    root.style.setProperty('--floda-mod-accent', activeProfile.palette.accent);
    root.style.setProperty('--floda-mod-surface', activeProfile.palette.surface);
    root.style.setProperty('--floda-mod-text', activeProfile.palette.text);
    root.style.setProperty(
      '--floda-mod-on-accent',
      getContrastingTextColor(activeProfile.palette.accent)
    );
    root.style.setProperty('--ui-gold', activeProfile.palette.accent);
    root.style.setProperty(
      '--ui-gold-soft',
      `color-mix(in srgb, ${activeProfile.palette.accent} 16%, transparent)`
    );
    root.style.setProperty('--floda-gold', activeProfile.palette.accent);
    root.style.setProperty('--floda-gold-bright', activeProfile.palette.accent);
    root.style.setProperty('--floda-parchment', activeProfile.palette.text);
    root.style.setProperty('--ui-panel', activeProfile.palette.surface);
    root.style.setProperty('--floda-navy', activeProfile.palette.surface);
  }, [activeProfile]);
}
