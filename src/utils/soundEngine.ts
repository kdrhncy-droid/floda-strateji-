import type { TickSoundCue } from '../engine/tick/tickContext';
import type { SpeedLevel } from '../types/game';

const SFX_PATHS = {
  click: '/assets/audio/sfx/click.mp3',
  select: '/assets/audio/sfx/select.mp3',
  march: '/assets/audio/sfx/march-realistic.mp3',
  build: '/assets/audio/sfx/build-realistic.mp3',
  recruit: '/assets/audio/sfx/recruit-realistic.mp3',
  treaty: '/assets/audio/sfx/treaty-realistic.mp3',
  coin: '/assets/audio/sfx/coin-realistic.mp3',
  battleClash: '/assets/audio/sfx/battle-clash-realistic.mp3',
  siegeFall: '/assets/audio/sfx/siege-impact-realistic.mp3',
  victory: '/assets/audio/sfx/victory-realistic.mp3',
  defeat: '/assets/audio/sfx/defeat-realistic.mp3',
  warDrum: '/assets/audio/sfx/war-drum-realistic.mp3',
  warHorn: '/assets/audio/sfx/war-horn-realistic.mp3',
  artillery: '/assets/audio/sfx/artillery-realistic.mp3',
  decree: '/assets/audio/sfx/decree-realistic.mp3',
  diplomaticAlert: '/assets/audio/sfx/diplomatic-alert-realistic.mp3',
  navalHorn: '/assets/audio/sfx/naval-horn-realistic.mp3',
  newspaper: '/assets/audio/sfx/newspaper-realistic.mp3',
  research: '/assets/audio/sfx/research-realistic.mp3',
} as const;

type SfxKey = keyof typeof SFX_PATHS;

class SoundEngine {
  private _enabled = true;
  private _disabledByZeroVolume = false;
  private masterVolume = 80;
  private sfxVolume = 80;
  private lastPlayedAt = new Map<SfxKey, number>();
  private audioCache = new Map<SfxKey, HTMLAudioElement>();

  get enabled(): boolean {
    return this._enabled;
  }

  set enabled(val: boolean) {
    this._enabled = Boolean(val);
    this._disabledByZeroVolume = false;
  }

  setVolumes(masterVolume: number, sfxVolume: number): void {
    this.masterVolume = Math.max(0, Math.min(100, Number(masterVolume) || 0));
    this.sfxVolume = Math.max(0, Math.min(100, Number(sfxVolume) || 0));
    if (this.masterVolume <= 0 || this.sfxVolume <= 0) {
      if (this._enabled) {
        this._enabled = false;
        this._disabledByZeroVolume = true;
      }
    } else if (this._disabledByZeroVolume) {
      this._enabled = true;
      this._disabledByZeroVolume = false;
    }
  }

  private playKey(key: SfxKey, minIntervalMs = 60, volumeScale = 1): void {
    if (!this._enabled) return;
    if (typeof Audio === 'undefined' || typeof window === 'undefined') return;
    const effectiveVol = Math.max(
      0,
      Math.min(1, (this.masterVolume / 100) * (this.sfxVolume / 100) * volumeScale)
    );
    if (effectiveVol <= 0.005) return;

    const now = Date.now();
    const prev = this.lastPlayedAt.get(key) ?? 0;
    if (now - prev < minIntervalMs) return;
    this.lastPlayedAt.set(key, now);

    try {
      let base = this.audioCache.get(key);
      if (!base) {
        base = new Audio(SFX_PATHS[key]);
        base.preload = 'auto';
        this.audioCache.set(key, base);
      }
      const instance = base.cloneNode(true) as HTMLAudioElement;
      instance.volume = effectiveVol;
      void instance.play().catch(() => {});
    } catch {
      // Ignore browser autoplay restrictions or headless audio errors
    }
  }

  playClick = (): void => {
    this.playKey('click', 40, 0.7);
  };

  playSelectTerritory = (): void => {
    this.playKey('select', 55, 0.65);
  };

  playMarch = (): void => {
    this.playKey('march', 180, 0.8);
  };

  playBuild = (): void => {
    this.playKey('build', 160, 0.85);
  };

  playRecruit = (): void => {
    this.playKey('recruit', 140, 0.85);
  };

  playTreaty = (): void => {
    this.playKey('treaty', 250, 0.9);
  };

  playCoin = (): void => {
    this.playKey('coin', 140, 0.8);
  };

  playBattleClash = (): void => {
    this.playKey('battleClash', 260, 0.75);
  };

  playSiegeFall = (): void => {
    this.playKey('siegeFall', 300, 0.9);
  };

  playVictory = (): void => {
    this.playKey('victory', 500, 0.95);
  };

  playDefeat = (): void => {
    this.playKey('defeat', 500, 0.95);
  };

  playWarDrum = (): void => {
    // WAR_DRUM is emitted for war declarations and major escalations, not every combat tick.
    this.playKey('warDrum', 1400, 0.72);
  };

  playWarHorn = (): void => {
    this.playKey('warHorn', 400, 0.9);
  };

  playArtillery = (): void => {
    this.playKey('artillery', 240, 0.85);
  };

  playDecree = (): void => {
    this.playKey('decree', 240, 0.85);
  };

  playDiplomaticAlert = (): void => {
    this.playKey('diplomaticAlert', 250, 0.85);
  };

  playNavalHorn = (): void => {
    this.playKey('navalHorn', 260, 0.85);
  };

  playNewspaper = (): void => {
    this.playKey('newspaper', 300, 0.85);
  };

  playResearch = (): void => {
    this.playKey('research', 220, 0.85);
  };

  playTickCues(cues: TickSoundCue[], speed: SpeedLevel): void {
    if (!this._enabled || !cues || cues.length === 0) return;
    const throttleScale = speed >= 4 ? 0.65 : 1;
    const unique = new Set(cues);

    if (unique.has('VICTORY')) {
      this.playVictory();
      return;
    }
    if (unique.has('DEFEAT')) {
      this.playDefeat();
      return;
    }
    if (unique.has('WAR_HORN')) {
      this.playWarHorn();
    }
    if (unique.has('TREATY')) {
      this.playTreaty();
    }
    if (unique.has('SIEGE_FALL')) {
      this.playSiegeFall();
    }
    if (unique.has('COMBAT_CLASH') && throttleScale > 0) {
      this.playBattleClash();
    }
    if (unique.has('BUILD')) {
      this.playBuild();
    }
    if (unique.has('RECRUIT')) {
      this.playRecruit();
    }
    if (unique.has('MARCH') && speed <= 3) {
      this.playMarch();
    }
    if (unique.has('TAX_COIN') && speed <= 3) {
      this.playCoin();
    }
    if (unique.has('SELECT_TERRITORY')) {
      this.playSelectTerritory();
    }
    // The engine emits this cue only for declarations/escalations; play it with a longer
    // throttle so the real MP3 asset remains impactful without becoming background spam.
    if (unique.has('WAR_DRUM')) {
      this.playWarDrum();
    }
  }
}

export const sound = new SoundEngine();
