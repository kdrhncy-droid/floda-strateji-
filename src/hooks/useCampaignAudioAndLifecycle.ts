import { useEffect, useState } from 'react';
import { ActiveWar, GameModeId, GameScreenState, SpeedLevel } from '../types/game';
import { GameSettings } from '../engine/gameSettings';
import { music } from '../services/musicEngine';
import { sound } from '../utils/soundEngine';
import type { FocusCoordsSignal } from './useGameHudNavigation';

export interface UseCampaignAudioAndLifecycleParams {
  screenState: GameScreenState;
  gameMode: GameModeId;
  speed: SpeedLevel;
  wars: ActiveWar[];
  playerNationId: string;
  settings: GameSettings;
  toastMessage: string | null;
  showToast: (msg: string | null) => void;
  isInOnlineMatch: boolean;
  mpFocusCoordsSignal: FocusCoordsSignal | null;
  focusCoords: (coords: [number, number]) => void;
}

/** Synchronizes audio/music moods, body state attributes, toast auto-dismiss, and online unload guard. */
export function useCampaignAudioAndLifecycle({
  screenState,
  gameMode,
  speed,
  wars,
  playerNationId,
  settings,
  toastMessage,
  showToast,
  isInOnlineMatch,
  mpFocusCoordsSignal,
  focusCoords,
}: UseCampaignAudioAndLifecycleParams) {
  const [isMusicPlaying, setIsMusicPlaying] = useState<boolean>(music.isPlaying);

  useEffect(() => {
    if (!mpFocusCoordsSignal) return;
    focusCoords(mpFocusCoordsSignal.coords);
  }, [mpFocusCoordsSignal, focusCoords]);

  useEffect(() => {
    if (!isInOnlineMatch) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue =
        'Online oyun oturumunuz aktif. Sayfayı yenilerseniz veya kapatırsanız odadaki bağlantınız kesilecektir.';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isInOnlineMatch]);

  // Sync game state machine to document.body.dataset.state
  useEffect(() => {
    if (screenState === 'TITLE_MENU') {
      document.body.dataset.state = 'title';
    } else if (speed === 0) {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [screenState, speed]);

  useEffect(() => {
    return music.subscribe(() => {
      setIsMusicPlaying(music.isPlaying);
    });
  }, []);

  // Auto-dismiss floating toast banner in ~3.4s (AoH3 brisk notification style)
  useEffect(() => {
    if (!toastMessage) return;
    const durationMs = Math.min(5_200, Math.max(3_200, toastMessage.length * 36));
    const t = setTimeout(() => showToast(null), durationMs);
    return () => clearTimeout(t);
  }, [toastMessage, showToast]);

  useEffect(() => {
    sound.setVolumes(settings.masterVolume, settings.sfxVolume);
    sound.enabled = settings.soundEnabled;
  }, [settings.masterVolume, settings.sfxVolume, settings.soundEnabled]);

  useEffect(() => {
    music.setVolumes(settings.masterVolume, settings.musicVolume);
  }, [settings.masterVolume, settings.musicVolume]);

  useEffect(() => {
    const dynamicEnabled = settings.dynamicWarMusic ?? true;
    music.setDynamicMoodEnabled(dynamicEnabled);
    const playerInWar = wars.some(
      (w) =>
        w.attackers.includes(playerNationId) ||
        w.defenders.includes(playerNationId)
    );
    music.syncCampaignMood({
      isAtWar: playerInWar,
      gameMode,
      screenState,
    });
  }, [screenState, gameMode, wars, playerNationId, settings.dynamicWarMusic]);

  return { isMusicPlaying };
}
