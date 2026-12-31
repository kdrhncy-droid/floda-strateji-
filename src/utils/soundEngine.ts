import type { TickSoundCue } from '../engine/tick/tickContext';
import type { SpeedLevel } from '../types/game';

export const SFX_PATHS = {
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
export type AudioBus = 'UI' | 'ECONOMY' | 'DIPLOMACY' | 'MILITARY';

const SFX_BUS: Record<SfxKey, AudioBus> = {
  click: 'UI',
  select: 'UI',
  march: 'MILITARY',
  build: 'ECONOMY',
  recruit: 'MILITARY',
  treaty: 'DIPLOMACY',
  coin: 'ECONOMY',
  battleClash: 'MILITARY',
  siegeFall: 'MILITARY',
  victory: 'MILITARY',
  defeat: 'MILITARY',
  warDrum: 'MILITARY',
  warHorn: 'MILITARY',
  artillery: 'MILITARY',
  decree: 'DIPLOMACY',
  diplomaticAlert: 'DIPLOMACY',
  navalHorn: 'MILITARY',
  newspaper: 'DIPLOMACY',
  research: 'ECONOMY',
};

export class SoundEngine {
  private _enabled = true;
  private _disabledByZeroVolume = false;
  private masterVolume = 80;
  private sfxVolume = 80;
  private lastPlayedAt = new Map<SfxKey, number>();
  private lastSpatialPlayedAt = new Map<SfxKey, number>();
  private audioCache = new Map<SfxKey, HTMLAudioElement>();
  private activeInstances = new Set<HTMLAudioElement>();
  private audioCtx: AudioContext | null = null;
  private bufferCache = new Map<SfxKey, AudioBuffer>();
  private pendingDecodes = new Map<SfxKey, Promise<void>>();
  private activeBufferSources = new Set<AudioBufferSourceNode>();
  private unlockListenersBound = false;
  private busVolumes: Record<AudioBus, number> = {
    UI: 1,
    ECONOMY: 0.9,
    DIPLOMACY: 1,
    MILITARY: 1,
  };
  private musicDucker?: (durationMs: number, level: number) => void;

  get enabled(): boolean {
    return this._enabled;
  }

  set enabled(val: boolean) {
    this._enabled = Boolean(val);
    this._disabledByZeroVolume = false;
  }

  get activeInstanceCount(): number {
    return this.activeInstances.size + this.activeBufferSources.size;
  }

  get loadedBufferCount(): number {
    return this.bufferCache.size;
  }

  private getOrCreateAudioContext(): AudioContext | null {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      return this.audioCtx;
    }
    const win = window as Window & {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = win.AudioContext || win.webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.audioCtx = new Ctor({ latencyHint: 'interactive' });
      this.bindUnlockListeners();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private bindUnlockListeners(): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    if (typeof window.addEventListener !== 'function') return;
    this.unlockListenersBound = true;
    const unlock = () => {
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      if (this.bufferCache.size < Object.keys(SFX_PATHS).length) {
        this.preloadAll();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('touchstart', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
  }

  private preloadKeyBuffer(key: SfxKey): void {
    if (this.bufferCache.has(key) || this.pendingDecodes.has(key)) return;
    const ctx = this.getOrCreateAudioContext();
    if (!ctx || typeof fetch !== 'function') return;
    const job = fetch(SFX_PATHS[key])
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('sfx_fetch_failed'))))
      .then((arr) => ctx.decodeAudioData(arr.slice(0)))
      .then((decoded) => {
        this.bufferCache.set(key, decoded);
      })
      .catch(() => {
        // Fallback to HTML5 Audio element if Web Audio decode is unavailable
      })
      .finally(() => {
        this.pendingDecodes.delete(key);
      });
    this.pendingDecodes.set(key, job);
  }

  /**
   * Pre-fetches and decodes all SFX assets into Web Audio AudioBuffers during boot
   * so button clicks, notifications, and battle cues play with <5ms latency.
   */
  preloadAll(): void {
    if (typeof window === 'undefined') return;
    const ctx = this.getOrCreateAudioContext();
    const keys = Object.keys(SFX_PATHS) as SfxKey[];
    if (ctx) {
      for (const key of keys) {
        this.preloadKeyBuffer(key);
      }
    } else if (typeof Audio !== 'undefined') {
      for (const key of keys) {
        if (!this.audioCache.has(key)) {
          const el = new Audio(SFX_PATHS[key]);
          el.preload = 'auto';
          this.audioCache.set(key, el);
        }
      }
    }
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

  setBusVolume(bus: AudioBus, volumePct: number): void {
    this.busVolumes[bus] = Math.max(0, Math.min(1, Number(volumePct) / 100));
  }

  setMusicDucker(callback?: (durationMs: number, level: number) => void): void {
    this.musicDucker = callback;
  }

  private playWithWebAudio(
    key: SfxKey,
    effectiveVol: number,
    highPriority: boolean
  ): boolean {
    const ctx = this.getOrCreateAudioContext();
    if (!ctx) return false;
    const buffer = this.bufferCache.get(key);
    if (!buffer) {
      this.preloadKeyBuffer(key);
      return false;
    }
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = effectiveVol;
      source.connect(gain);
      gain.connect(ctx.destination);
      const release = () => {
        this.activeBufferSources.delete(source);
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore disconnect errors
        }
      };
      this.activeBufferSources.add(source);
      source.onended = release;
      source.start(0);
      if (highPriority) this.musicDucker?.(900, 0.55);
      return true;
    } catch {
      return false;
    }
  }

  private playKey(
    key: SfxKey,
    minIntervalMs = 60,
    volumeScale = 1,
    highPriority = false
  ): void {
    if (!this._enabled) return;
    if (typeof window === 'undefined') return;
    if (this.activeInstanceCount >= 8 && !highPriority) return;
    const bus = SFX_BUS[key];
    const effectiveVol = Math.max(
      0,
      Math.min(
        1,
        (this.masterVolume / 100) *
          (this.sfxVolume / 100) *
          this.busVolumes[bus] *
          volumeScale
      )
    );
    if (effectiveVol <= 0.005) return;

    const now = Date.now();
    const prev = this.lastPlayedAt.get(key) ?? 0;
    if (now - prev < minIntervalMs) return;
    this.lastPlayedAt.set(key, now);

    // Primary path: zero-latency decoded Web Audio buffer
    if (this.playWithWebAudio(key, effectiveVol, highPriority)) {
      return;
    }

    // Fallback path: HTML5 Audio element (also used before decode finishes & in mock tests)
    if (typeof Audio === 'undefined') return;
    let instance: HTMLAudioElement | null = null;
    try {
      let base = this.audioCache.get(key);
      if (!base) {
        base = new Audio(SFX_PATHS[key]);
        base.preload = 'auto';
        this.audioCache.set(key, base);
      }
      instance = base.cloneNode(true) as HTMLAudioElement;
      instance.volume = effectiveVol;
      const tracked = instance;
      const releaseInstance = () => {
        this.activeInstances.delete(tracked);
      };
      this.activeInstances.add(tracked);
      tracked.addEventListener('ended', releaseInstance, { once: true });
      tracked.addEventListener('error', releaseInstance, { once: true });
      void Promise.resolve(tracked.play()).catch(releaseInstance);
      if (highPriority) this.musicDucker?.(900, 0.55);
    } catch {
      if (instance) this.activeInstances.delete(instance);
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
    this.playKey('treaty', 250, 0.9, true);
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
    this.playKey('victory', 500, 0.95, true);
  };

  playDefeat = (): void => {
    this.playKey('defeat', 500, 0.95, true);
  };

  playWarDrum = (): void => {
    // WAR_DRUM is emitted for war declarations and major escalations, not every combat tick.
    this.playKey('warDrum', 1400, 0.72);
  };

  playWarHorn = (): void => {
    this.playKey('warHorn', 400, 0.9, true);
  };

  playArtillery = (): void => {
    this.playKey('artillery', 240, 0.85);
  };

  playDecree = (): void => {
    this.playKey('decree', 240, 0.85);
  };

  playDiplomaticAlert = (): void => {
    this.playKey('diplomaticAlert', 2000, 0.7);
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

  private playSynthSequence(
    notes: ReadonlyArray<{ freq: number; endFreq?: number; delay: number; duration: number; type: OscillatorType; gain: number }>,
    bus: AudioBus
  ): void {
    if (!this._enabled || typeof window === 'undefined') return;
    const vol = (this.masterVolume / 100) * (this.sfxVolume / 100) * this.busVolumes[bus];
    if (vol <= 0.005) return;
    const ctx = this.getOrCreateAudioContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      const base = ctx.currentTime + 0.005;
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.freq, base + n.delay);
        if (n.endFreq) osc.frequency.exponentialRampToValueAtTime(n.endFreq, base + n.delay + n.duration);
        g.gain.setValueAtTime(0.0001, base + n.delay);
        g.gain.linearRampToValueAtTime(Math.min(0.45, vol * n.gain), base + n.delay + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, base + n.delay + n.duration);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(base + n.delay);
        osc.stop(base + n.delay + n.duration + 0.02);
      }
    } catch {
      // Ignore Web Audio errors in headless or restricted contexts
    }
  }

  /** Distinct low-pitched muted thud when an action is invalid or unavailable. */
  playDeny = (): void => {
    this.playSynthSequence(
      [
        { freq: 195, endFreq: 145, delay: 0, duration: 0.085, type: 'triangle', gain: 0.28 },
        { freq: 155, endFreq: 118, delay: 0.095, duration: 0.11, type: 'triangle', gain: 0.24 },
      ],
      'UI'
    );
  };

  /** Subtle crisp wooden click when switching HUD or modal tabs. */
  playTabSwitch = (): void => {
    this.playSynthSequence(
      [{ freq: 520, endFreq: 640, delay: 0, duration: 0.05, type: 'sine', gain: 0.16 }],
      'UI'
    );
  };

  /** Warm imperial brass-like triad arpeggio for campaign achievement unlocks. */
  playAchievement = (): void => {
    this.playSynthSequence(
      [
        { freq: 523.25, delay: 0, duration: 0.14, type: 'triangle', gain: 0.24 },
        { freq: 659.25, delay: 0.1, duration: 0.16, type: 'triangle', gain: 0.26 },
        { freq: 783.99, delay: 0.2, duration: 0.22, type: 'triangle', gain: 0.28 },
        { freq: 1046.5, delay: 0.32, duration: 0.42, type: 'sine', gain: 0.25 },
      ],
      'DIPLOMACY'
    );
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

  /** Plays a throttled battle SFX panned left/right relative to the viewport camera. */
  playSpatialBattleCue(
    kind: 'CLASH' | 'SIEGE' | 'ARTILLERY',
    pan: number,
    gainScale: number
  ): void {
    if (!this._enabled || typeof window === 'undefined' || gainScale < 0.08) return;
    const key: SfxKey =
      kind === 'SIEGE' ? 'siegeFall' : kind === 'ARTILLERY' ? 'artillery' : 'battleClash';
    const now = Date.now();
    const prev = this.lastSpatialPlayedAt.get(key) ?? 0;
    if (now - prev < 2400) return;

    const effectiveVol = Math.max(
      0,
      Math.min(
        1,
        (this.masterVolume / 100) *
          (this.sfxVolume / 100) *
          this.busVolumes.MILITARY *
          gainScale
      )
    );
    if (effectiveVol <= 0.01) return;
    this.lastSpatialPlayedAt.set(key, now);

    const ctx = this.getOrCreateAudioContext();
    const buffer = ctx ? this.bufferCache.get(key) : undefined;
    if (ctx && !buffer) {
      this.preloadKeyBuffer(key);
    }
    if (ctx && buffer) {
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = effectiveVol;
        source.connect(gain);
        const clampedPan = Math.max(-0.85, Math.min(0.85, pan));
        if (typeof ctx.createStereoPanner === 'function') {
          const panner = ctx.createStereoPanner();
          panner.pan.value = clampedPan;
          gain.connect(panner);
          panner.connect(ctx.destination);
          source.onended = () => {
            this.activeBufferSources.delete(source);
            try {
              source.disconnect();
              gain.disconnect();
              panner.disconnect();
            } catch {
              // ignore disconnect errors
            }
          };
        } else {
          gain.connect(ctx.destination);
          source.onended = () => {
            this.activeBufferSources.delete(source);
            try {
              source.disconnect();
              gain.disconnect();
            } catch {
              // ignore disconnect errors
            }
          };
        }
        this.activeBufferSources.add(source);
        source.start(0);
        return;
      } catch {
        // fall through to non-spatial buffer playback
      }
    }
    this.playKey(key, 2400, gainScale, false);
  }
}

export const sound = new SoundEngine();
