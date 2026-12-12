// Authentic Open-Source Recorded Audio Samples (public/assets/audio/sfx/*.mp3) + Haptic Feedback
// Zero procedural/coded Web Audio oscillator tones — every cue maps directly to a real .mp3 file.
// Includes strict per-cue cooldowns and 4x/5x speed tick throttling so sounds never stack or spam.

type SfxKey =
  | 'click'
  | 'select'
  | 'build'
  | 'march'
  | 'cavalryMarch'
  | 'recruit'
  | 'battleClash'
  | 'siegeImpact'
  | 'diplomaticAlert'
  | 'navalHorn'
  | 'victory'
  | 'defeat'
  | 'coin'
  | 'treaty'
  | 'newspaper'
  | 'research'
  | 'decree'
  | 'warHorn'
  | 'warDrum'
  | 'artillery';

const SFX_URLS: Record<SfxKey, string> = {
  click: '/assets/audio/sfx/click.mp3',
  select: '/assets/audio/sfx/select.mp3',
  build: '/assets/audio/sfx/build-realistic.mp3',
  march: '/assets/audio/sfx/march-realistic.mp3',
  cavalryMarch: '/assets/audio/sfx/cavalry-march-realistic.mp3',
  recruit: '/assets/audio/sfx/recruit-realistic.mp3',
  battleClash: '/assets/audio/sfx/battle-clash-realistic.mp3',
  siegeImpact: '/assets/audio/sfx/siege-impact-realistic.mp3',
  diplomaticAlert: '/assets/audio/sfx/diplomatic-alert-realistic.mp3',
  navalHorn: '/assets/audio/sfx/naval-horn-realistic.mp3',
  victory: '/assets/audio/sfx/victory-realistic.mp3',
  defeat: '/assets/audio/sfx/defeat-realistic.mp3',
  coin: '/assets/audio/sfx/coin-realistic.mp3',
  treaty: '/assets/audio/sfx/treaty-realistic.mp3',
  newspaper: '/assets/audio/sfx/newspaper-realistic.mp3',
  research: '/assets/audio/sfx/research-realistic.mp3',
  decree: '/assets/audio/sfx/decree-realistic.mp3',
  warHorn: '/assets/audio/sfx/war-horn-realistic.mp3',
  warDrum: '/assets/audio/sfx/war-drum-realistic.mp3',
  artillery: '/assets/audio/sfx/artillery-realistic.mp3',
};

type CueCategory =
  | 'click'
  | 'select'
  | 'build'
  | 'march'
  | 'recruit'
  | 'treaty'
  | 'coin'
  | 'combatClash'
  | 'siegeFall'
  | 'warHorn'
  | 'warDrum'
  | 'victory'
  | 'defeat'
  | 'newspaper'
  | 'diplomaticAlert'
  | 'navalHorn'
  | 'research'
  | 'decree'
  | 'artillery';

export type TickCueType =
  | 'SELECT_TERRITORY'
  | 'MARCH'
  | 'BUILD'
  | 'RECRUIT'
  | 'TREATY'
  | 'TAX_COIN'
  | 'COMBAT_CLASH'
  | 'SIEGE_FALL'
  | 'VICTORY'
  | 'DEFEAT'
  | 'WAR_DRUM'
  | 'WAR_HORN';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volumeScale: number = 0.68;
  private buffers: Map<SfxKey, AudioBuffer> = new Map();
  private preloadStarted: boolean = false;
  private lastCueAtMs: Record<CueCategory, number> = {
    click: 0,
    select: 0,
    build: 0,
    march: 0,
    recruit: 0,
    treaty: 0,
    coin: 0,
    combatClash: 0,
    siegeFall: 0,
    warHorn: 0,
    warDrum: 0,
    victory: 0,
    defeat: 0,
    newspaper: 0,
    diplomaticAlert: 0,
    navalHorn: 0,
    research: 0,
    decree: 0,
    artillery: 0,
  };
  private lastTickCueAtMs = 0;
  private manuallyEnabled = true;

  public get enabled(): boolean {
    return this.manuallyEnabled && this.volumeScale > 0.005;
  }

  public set enabled(value: boolean) {
    this.manuallyEnabled = value;
  }

  public setVolumes(masterPct: number, sfxPct: number) {
    const m = Math.max(0, Math.min(100, masterPct)) / 100;
    const s = Math.max(0, Math.min(100, sfxPct)) / 100;
    this.volumeScale = m * s;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.volumeScale,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  private canPlayCue(key: CueCategory, minGapMs: number): boolean {
    const nowMs = Date.now();
    if (nowMs - this.lastCueAtMs[key] < minGapMs) return false;
    this.lastCueAtMs[key] = nowMs;
    return true;
  }

  private getOutputNode(): AudioNode | null {
    if (!this.ctx) return null;
    if (!this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volumeScale, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    return this.masterGain;
  }

  private preloadSamples() {
    if (
      this.preloadStarted ||
      !this.ctx ||
      typeof window === 'undefined' ||
      typeof fetch !== 'function'
    ) {
      return;
    }
    this.preloadStarted = true;
    const ctx = this.ctx;
    (Object.keys(SFX_URLS) as SfxKey[]).forEach((key) => {
      fetch(SFX_URLS[key])
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject()))
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => {
          this.buffers.set(key, decoded);
        })
        .catch(() => {
          // Non-fatal in headless or test environments without audio decoding
        });
    });
  }

  private init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.getOutputNode();
    this.preloadSamples();
  }

  private playSample(
    key: SfxKey,
    gainLevel: number = 0.65,
    playbackRate: number = 1.0
  ): boolean {
    if (typeof window === 'undefined') return false;
    const buffer = this.buffers.get(key);
    if (this.ctx && buffer) {
      try {
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.setValueAtTime(playbackRate, this.ctx.currentTime);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(gainLevel, this.ctx.currentTime);
        source.connect(gain);
        gain.connect(this.getOutputNode() || this.ctx.destination);
        source.start(0);
        return true;
      } catch {
        // Fall through to HTMLAudioElement
      }
    }

    if (typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(SFX_URLS[key]);
        audio.volume = Math.max(0, Math.min(1, gainLevel * this.volumeScale));
        audio.playbackRate = playbackRate;
        audio.play().catch(() => {});
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private vibrate(pattern: number | number[]) {
    if (!this.enabled || typeof navigator === 'undefined') return;
    try {
      if ('vibrate' in navigator) {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore if unsupported
    }
  }

  /**
   * Plays at most one deduplicated background simulation cue per tick,
   * with strict rate-limiting at high speeds (4x / 5x) to prevent audio spam.
   */
  public playTickCues(cues: readonly TickCueType[], speed: number) {
    if (!this.enabled || cues.length === 0) return;

    const unique = new Set(cues);
    const minTickGapMs = speed >= 5 ? 2400 : speed >= 4 ? 1600 : 650;
    const nowMs = Date.now();
    if (nowMs - this.lastTickCueAtMs < minTickGapMs) return;

    let chosen: Exclude<TickCueType, 'WAR_DRUM'> | null = null;
    if (unique.has('VICTORY')) chosen = 'VICTORY';
    else if (unique.has('DEFEAT')) chosen = 'DEFEAT';
    else if (unique.has('SIEGE_FALL')) chosen = 'SIEGE_FALL';
    else if (unique.has('TREATY')) chosen = 'TREATY';
    else if (unique.has('TAX_COIN') && speed <= 3) chosen = 'TAX_COIN';
    else if (unique.has('BUILD') && speed <= 2) chosen = 'BUILD';
    else if (unique.has('RECRUIT')) chosen = 'RECRUIT';
    else if (unique.has('MARCH') && speed <= 3) chosen = 'MARCH';
    else if (unique.has('SELECT_TERRITORY') && speed <= 3)
      chosen = 'SELECT_TERRITORY';

    if (!chosen) return;
    this.lastTickCueAtMs = nowMs;

    if (chosen === 'VICTORY') this.playVictory();
    else if (chosen === 'DEFEAT') this.playDefeat();
    else if (chosen === 'SIEGE_FALL') this.playSiegeFall();
    else if (chosen === 'TREATY') this.playTreaty();
    else if (chosen === 'TAX_COIN') this.playCoin();
    else if (chosen === 'BUILD') this.playBuildSoftTick();
    else if (chosen === 'RECRUIT') this.playRecruit();
    else if (chosen === 'MARCH') this.playMarch();
    else if (chosen === 'SELECT_TERRITORY') this.playSelectTerritory();
  }

  public playClick() {
    if (!this.enabled || !this.canPlayCue('click', 45)) return;
    this.vibrate(8);
    this.init();
    this.playSample('click', 0.44, 1.04);
  }

  public playSelectTerritory() {
    if (!this.enabled || !this.canPlayCue('select', 90)) return;
    this.vibrate(10);
    this.init();
    this.playSample('select', 0.46, 1.0);
  }

  public playBuild() {
    if (!this.enabled || !this.canPlayCue('build', 450)) return;
    this.vibrate(10);
    this.init();
    this.playSample('build', 0.56, 1.0);
  }

  private playBuildSoftTick() {
    if (!this.enabled || !this.canPlayCue('build', 2800)) return;
    this.init();
    this.playSample('build', 0.34, 0.96);
  }

  public playMarch() {
    if (!this.enabled || !this.canPlayCue('march', 350)) return;
    this.vibrate(10);
    this.init();
    this.playSample('march', 0.54, 1.0);
  }

  public playWarHorn() {
    if (!this.enabled || !this.canPlayCue('warHorn', 800)) return;
    this.vibrate([12, 18, 12]);
    this.init();
    this.playSample('warHorn', 0.58, 1.0);
  }

  public playBattleClash() {
    if (!this.enabled || !this.canPlayCue('combatClash', 2600)) return;
    this.init();
    this.playSample('battleClash', 0.45, 1.0);
  }

  public playSiegeFall() {
    if (!this.enabled || !this.canPlayCue('siegeFall', 1500)) return;
    this.vibrate([14, 20, 18]);
    this.init();
    this.playSample('siegeImpact', 0.68, 1.0);
  }

  public playArtillery() {
    if (!this.enabled || !this.canPlayCue('artillery', 900)) return;
    this.vibrate([16, 20, 14]);
    this.init();
    this.playSample('artillery', 0.62, 1.0);
  }

  public playCoin() {
    if (!this.enabled || !this.canPlayCue('coin', 500)) return;
    this.vibrate(9);
    this.init();
    this.playSample('coin', 0.56, 1.0);
  }

  public playWarDrum() {
    if (!this.enabled || !this.canPlayCue('warDrum', 900)) return;
    this.vibrate([10, 15, 10]);
    this.init();
    this.playSample('warDrum', 0.52, 1.0);
  }

  public playTreaty() {
    if (!this.enabled || !this.canPlayCue('treaty', 750)) return;
    this.vibrate(10);
    this.init();
    this.playSample('treaty', 0.56, 1.0);
  }

  public playDecree() {
    if (!this.enabled || !this.canPlayCue('decree', 850)) return;
    this.vibrate([10, 16, 14]);
    this.init();
    this.playSample('decree', 0.58, 1.0);
  }

  public playResearch() {
    if (!this.enabled || !this.canPlayCue('research', 600)) return;
    this.vibrate(10);
    this.init();
    this.playSample('research', 0.55, 1.0);
  }

  public playVictory() {
    if (!this.enabled || !this.canPlayCue('victory', 1500)) return;
    this.vibrate([14, 24, 16]);
    this.init();
    this.playSample('victory', 0.64, 1.0);
  }

  public playDefeat() {
    if (!this.enabled || !this.canPlayCue('defeat', 1500)) return;
    this.vibrate([18, 22, 18]);
    this.init();
    this.playSample('defeat', 0.62, 1.0);
  }

  public playRecruit() {
    if (!this.enabled || !this.canPlayCue('recruit', 350)) return;
    this.vibrate([10, 16, 14]);
    this.init();
    this.playSample('recruit', 0.58, 1.0);
  }

  public playNewspaper() {
    if (!this.enabled || !this.canPlayCue('newspaper', 600)) return;
    this.vibrate(10);
    this.init();
    this.playSample('newspaper', 0.56, 1.0);
  }

  public playDiplomaticAlert() {
    if (!this.enabled || !this.canPlayCue('diplomaticAlert', 900)) return;
    this.vibrate([8, 14]);
    this.init();
    this.playSample('diplomaticAlert', 0.52, 1.0);
  }

  public playNavalHorn() {
    if (!this.enabled || !this.canPlayCue('navalHorn', 550)) return;
    this.vibrate(12);
    this.init();
    this.playSample('navalHorn', 0.56, 1.0);
  }
}

export const sound = new SoundEngine();
