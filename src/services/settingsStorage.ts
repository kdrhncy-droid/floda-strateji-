import { normalizeLanguage } from '../i18n/translations';
import { DEFAULT_GAME_SETTINGS, GameSettings } from '../engine/gameSettings';

const SETTINGS_STORAGE_KEY = 'IMPERIUM_2026_SETTINGS_V1';

function clampPct(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function loadGameSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_GAME_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_GAME_SETTINGS,
      ...parsed,
      language: normalizeLanguage(parsed.language),
      masterVolume: clampPct(parsed.masterVolume, DEFAULT_GAME_SETTINGS.masterVolume),
      musicVolume: clampPct(parsed.musicVolume, DEFAULT_GAME_SETTINGS.musicVolume),
      sfxVolume: clampPct(parsed.sfxVolume, DEFAULT_GAME_SETTINGS.sfxVolume),
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_GAME_SETTINGS.soundEnabled,
      dynamicWarMusic:
        typeof parsed.dynamicWarMusic === 'boolean'
          ? parsed.dynamicWarMusic
          : DEFAULT_GAME_SETTINGS.dynamicWarMusic,
      seasonalSnowEnabled:
        typeof parsed.seasonalSnowEnabled === 'boolean'
          ? parsed.seasonalSnowEnabled
          : DEFAULT_GAME_SETTINGS.seasonalSnowEnabled,
      borderGlowEnabled:
        typeof parsed.borderGlowEnabled === 'boolean'
          ? parsed.borderGlowEnabled
          : DEFAULT_GAME_SETTINGS.borderGlowEnabled,
      oceanSunGlintEnabled:
        typeof parsed.oceanSunGlintEnabled === 'boolean'
          ? parsed.oceanSunGlintEnabled
          : DEFAULT_GAME_SETTINGS.oceanSunGlintEnabled,
      autoOpenAnnualNewspaper:
        typeof parsed.autoOpenAnnualNewspaper === 'boolean'
          ? parsed.autoOpenAnnualNewspaper
          : DEFAULT_GAME_SETTINGS.autoOpenAnnualNewspaper,
      compactSingleTopBarEnabled:
        typeof parsed.compactSingleTopBarEnabled === 'boolean'
          ? parsed.compactSingleTopBarEnabled
          : DEFAULT_GAME_SETTINGS.compactSingleTopBarEnabled,
      map25DSoldiersEnabled:
        typeof parsed.map25DSoldiersEnabled === 'boolean'
          ? parsed.map25DSoldiersEnabled
          : DEFAULT_GAME_SETTINGS.map25DSoldiersEnabled,
      map25DCapitalsEnabled:
        typeof parsed.map25DCapitalsEnabled === 'boolean'
          ? parsed.map25DCapitalsEnabled
          : DEFAULT_GAME_SETTINGS.map25DCapitalsEnabled,
      showLiveEventTicker:
        typeof parsed.showLiveEventTicker === 'boolean'
          ? parsed.showLiveEventTicker
          : DEFAULT_GAME_SETTINGS.showLiveEventTicker,
      mountainReliefEnabled:
        typeof parsed.mountainReliefEnabled === 'boolean'
          ? parsed.mountainReliefEnabled
          : DEFAULT_GAME_SETTINGS.mountainReliefEnabled,
      fortificationChainsEnabled:
        typeof parsed.fortificationChainsEnabled === 'boolean'
          ? parsed.fortificationChainsEnabled
          : DEFAULT_GAME_SETTINGS.fortificationChainsEnabled,
      autoQualityBalanceEnabled:
        typeof parsed.autoQualityBalanceEnabled === 'boolean'
          ? parsed.autoQualityBalanceEnabled
          : DEFAULT_GAME_SETTINGS.autoQualityBalanceEnabled,
      spatialCombatAudioEnabled:
        typeof parsed.spatialCombatAudioEnabled === 'boolean'
          ? parsed.spatialCombatAudioEnabled
          : DEFAULT_GAME_SETTINGS.spatialCombatAudioEnabled,
      notifWarEnabled:
        typeof parsed.notifWarEnabled === 'boolean'
          ? parsed.notifWarEnabled
          : DEFAULT_GAME_SETTINGS.notifWarEnabled,
      notifDiplomacyEnabled:
        typeof parsed.notifDiplomacyEnabled === 'boolean'
          ? parsed.notifDiplomacyEnabled
          : DEFAULT_GAME_SETTINGS.notifDiplomacyEnabled,
      notifConstructionEnabled:
        typeof parsed.notifConstructionEnabled === 'boolean'
          ? parsed.notifConstructionEnabled
          : DEFAULT_GAME_SETTINGS.notifConstructionEnabled,
      notifSuccessionEnabled:
        typeof parsed.notifSuccessionEnabled === 'boolean'
          ? parsed.notifSuccessionEnabled
          : DEFAULT_GAME_SETTINGS.notifSuccessionEnabled,
    };
  } catch {
    return DEFAULT_GAME_SETTINGS;
  }
}

export function saveGameSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalizeLanguage(settings.language);
  }
}
