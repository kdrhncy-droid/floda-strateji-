import { sound } from '../utils/soundEngine';
import type { EmpireSoundCue } from '../engine/actions/empireActionTypes';

export function playEmpireSoundCue(cue?: EmpireSoundCue): void {
  if (!cue) return;
  if (cue === 'build') sound.playBuild();
  else if (cue === 'treaty') sound.playTreaty();
  else if (cue === 'recruit') sound.playRecruit();
  // War declarations use one restrained cue for both player and AI actions.
  else if (cue === 'warHorn') sound.playWarDrum();
  else if (cue === 'warDrum') sound.playWarDrum();
  else if (cue === 'march') sound.playMarch();
  else if (cue === 'click') sound.playClick();
  else if (cue === 'coin') sound.playCoin();
  else if (cue === 'victory') sound.playVictory();
  else if (cue === 'defeat') sound.playDefeat();
  else if (cue === 'deny') sound.playDeny();
}

/**
 * Plays any sound cue returned by a pure domain action and strips `soundCue`
 * before merging the patch into the Zustand store.
 */
export function withSoundCue<T extends { soundCue?: EmpireSoundCue }>(
  patch: T
): Omit<T, 'soundCue'> {
  const { soundCue, ...rest } = patch;
  if (soundCue) playEmpireSoundCue(soundCue);
  return rest;
}
