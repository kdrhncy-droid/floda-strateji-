import { GameModeId, GameScreenState } from '../types/game';
export type MusicTrackId =
  | 'OSS_WESNOTH_KINGDOM'
  | 'OSS_WESNOTH_LOYALISTS'
  | 'OSS_WESNOTH_BATTLE_EPIC'
  | 'OSS_WESNOTH_REVELATION'
  | 'SOURCED_PLEVNE_MARSI'
  | 'SOURCED_MEBUSAN_MARSI'
  | 'CUSTOM_MP3';
export type MusicMood = 'PEACE' | 'WAR';
export interface MusicTrackDefinition {
  id: Exclude<MusicTrackId, 'CUSTOM_MP3'>;
  title: string;
  subtitle: string;
  bpm: number;
  eraTag: string;
  mood: MusicMood;
  audioUrl: string;
}
export const MUSIC_TRACKS: MusicTrackDefinition[] = [
  {
    id: 'OSS_WESNOTH_KINGDOM',
    title: 'Krallık Divanı Senfonisi',
    subtitle: 'Ana Saltanat ve Strateji Orkestra Kaydı (Çevrimdışı MP3)',
    bpm: 108,
    eraTag: 'Barış · Orkestra',
    mood: 'PEACE',
    audioUrl: '/assets/audio/music/wesnoth_main_menu.mp3',
  },
  {
    id: 'OSS_WESNOTH_LOYALISTS',
    title: 'İmparatorluk Muhafızları Marşı',
    subtitle: 'Kraliyet Seferi Orkestra Kaydı (Çevrimdışı MP3)',
    bpm: 116,
    eraTag: 'Barış · Sefer',
    mood: 'PEACE',
    audioUrl: '/assets/audio/music/wesnoth_loyalists.mp3',
  },
  {
    id: 'OSS_WESNOTH_BATTLE_EPIC',
    title: 'Büyük Meydan Muharebesi',
    subtitle: 'Savaş ve Kuşatma Senfonisi (Çevrimdışı MP3)',
    bpm: 128,
    eraTag: 'Savaş · Destansı',
    mood: 'WAR',
    audioUrl: '/assets/audio/music/wesnoth_battle_epic.mp3',
  },
  {
    id: 'OSS_WESNOTH_REVELATION',
    title: 'Keşif ve Diplomasi Prelüdü',
    subtitle: 'Tarihi Harita ve Diplomasi Teması (Çevrimdışı MP3)',
    bpm: 96,
    eraTag: 'Barış · Diplomasi',
    mood: 'PEACE',
    audioUrl: '/assets/audio/music/wesnoth_revelation.mp3',
  },
  {
    id: 'SOURCED_PLEVNE_MARSI',
    title: 'Plevne Marşı — 1910 kayıt',
    subtitle: 'Hazır tarihî kayıt · Wikimedia Commons kamu malı kaydı',
    bpm: 118,
    eraTag: 'Osmanlı · Askerî marş',
    mood: 'WAR',
    audioUrl: '/assets/audio/music/plevne_marsi_1910_source.mp3',
  },
  {
    id: 'SOURCED_MEBUSAN_MARSI',
    title: 'Mebusan Marşı — 1909 kayıt',
    subtitle: 'Mızıka-yı Hümâyun hazır tarihî kaydı · kamu malı',
    bpm: 112,
    eraTag: 'Osmanlı · Meşrutiyet',
    mood: 'PEACE',
    audioUrl: '/assets/audio/music/mebusan_marsi_1909_source.mp3',
  },
];
export interface DynamicMoodResolutionInput {
  isAtWar: boolean;
  gameMode: GameModeId;
  screenState?: GameScreenState;
  currentTrackId: MusicTrackId;
  dynamicEnabled: boolean;
  manualOverrideMood: MusicMood | null;
}
/**
 * Pure resolver determining which orchestral track fits the current campaign state
 * while honoring custom MP3 uploads and per-mood manual track overrides.
 */
export function resolveDynamicMoodTrack(
  params: DynamicMoodResolutionInput
): MusicTrackId {
  const {
    isAtWar,
    gameMode,
    screenState = 'PLAYING',
    currentTrackId,
    dynamicEnabled,
    manualOverrideMood,
  } = params;
  if (currentTrackId === 'CUSTOM_MP3') return 'CUSTOM_MP3';
  if (!dynamicEnabled) return currentTrackId;
  if (screenState === 'TITLE_MENU') {
    if (manualOverrideMood === 'PEACE') return currentTrackId;
    return 'OSS_WESNOTH_KINGDOM';
  }
  const desiredMood: MusicMood = isAtWar ? 'WAR' : 'PEACE';
  if (manualOverrideMood === desiredMood) {
    return currentTrackId;
  }
  if (desiredMood === 'WAR') {
    // Ottoman/Turkish historical campaigns (1836–1934) use the sourced Ottoman military march;
    // early empires and global/modern wars use the neutral orchestral battle symphony.
    if (
      gameMode === 'WW2_1934' ||
      gameMode === 'VICTORIA_1836' ||
      gameMode === 'SICK_MAN_1876' ||
      gameMode === 'GREAT_WAR_1914'
    ) {
      return 'SOURCED_PLEVNE_MARSI';
    }
    return 'OSS_WESNOTH_BATTLE_EPIC';
  }
  if (gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683') {
    return 'SOURCED_PLEVNE_MARSI';
  }
  if (
    gameMode === 'VICTORIA_1836' ||
    gameMode === 'SICK_MAN_1876' ||
    gameMode === 'GREAT_WAR_1914' ||
    gameMode === 'WW2_1934'
  ) {
    return 'SOURCED_MEBUSAN_MARSI';
  }
  if (gameMode === 'WW2_1939' || gameMode === 'COLD_WAR_1950') {
    return 'OSS_WESNOTH_LOYALISTS';
  }
  if (gameMode === 'POST_SOVIET_1991') {
    return 'OSS_WESNOTH_REVELATION';
  }
  return 'OSS_WESNOTH_KINGDOM';
}
export type BackgroundAudioEvent =
  | 'HIDE'
  | 'SHOW'
  | 'MANUAL_PLAY'
  | 'MANUAL_STOP';
export interface BackgroundAudioState {
  isPlaying: boolean;
  suspendedByBackground: boolean;
}
/**
 * Pure state machine governing automatic audio pause when the app/tab goes
 * into the background and resumption only if it was playing beforehand.
 */
export function computeBackgroundAudioTransition(
  state: BackgroundAudioState,
  event: BackgroundAudioEvent
): {
  next: BackgroundAudioState;
  action: 'NONE' | 'PAUSE' | 'PLAY';
} {
  if (event === 'HIDE') {
    if (state.isPlaying) {
      return {
        next: { isPlaying: false, suspendedByBackground: true },
        action: 'PAUSE',
      };
    }
    return { next: state, action: 'NONE' };
  }
  if (event === 'SHOW') {
    if (state.suspendedByBackground && !state.isPlaying) {
      return {
        next: { isPlaying: true, suspendedByBackground: false },
        action: 'PLAY',
      };
    }
    return {
      next: { ...state, suspendedByBackground: false },
      action: 'NONE',
    };
  }
  if (event === 'MANUAL_PLAY') {
    return {
      next: { isPlaying: true, suspendedByBackground: false },
      action: 'PLAY',
    };
  }
  return {
    next: { isPlaying: false, suspendedByBackground: false },
    action: 'PAUSE',
  };
}
export class NationalMusicEngine {
  private isPlayingState: boolean = false;
  private suspendedByBackground: boolean = false;
  private lifecycleBound: boolean = false;
  private currentTrack: MusicTrackId = 'OSS_WESNOTH_KINGDOM';
  private customTrackName: string = 'Özel Müzik (MP3)';
  private customAudioEl: HTMLAudioElement | null = null;
  private customObjectUrl: string | null = null;
  private bundledAudioEl: HTMLAudioElement | null = null;
  private bundledAudioSrc: string | null = null;
  private musicVolumeScale: number = 0.55;
  private duckTimer: ReturnType<typeof setTimeout> | null = null;
  private audioContext: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private elementGains = new WeakMap<HTMLAudioElement, GainNode>();
  private elementSources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();
  private elementLevels = new WeakMap<HTMLAudioElement, number>();
  private releaseAudioElement(el: HTMLAudioElement | null) {
    if (!el) return;
    try {
      el.pause();
      el.onended = null;
      const srcNode = this.elementSources.get(el);
      if (srcNode) {
        srcNode.disconnect();
        this.elementSources.delete(el);
      }
      const gainNode = this.elementGains.get(el);
      if (gainNode) {
        gainNode.disconnect();
        this.elementGains.delete(el);
      }
      el.removeAttribute('src');
      el.load();
    } catch {
      // ignore cleanup errors on detached media elements
    }
  }
  /** MediaElement.volume is not reliably adjustable on iOS; use a Web Audio gain when available. */
  private prepareAudio(el: HTMLAudioElement) {
    if (typeof window === 'undefined') return;
    try {
      if (!this.audioContext) {
        const AudioCtx = window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.audioContext = new AudioCtx();
        this.masterGain = this.audioContext.createGain();
        this.masterGain.gain.value = this.musicVolumeScale;
        this.masterGain.connect(this.audioContext.destination);
      }
      if (!this.elementGains.has(el) && this.masterGain) {
        const gain = this.audioContext.createGain();
        gain.gain.value = this.elementLevels.get(el) ?? 1;
        const source = this.audioContext.createMediaElementSource(el);
        source.connect(gain);
        gain.connect(this.masterGain);
        this.elementGains.set(el, gain);
        this.elementSources.set(el, source);
        el.volume = 1;
      }
      if (this.audioContext.state === 'suspended') this.audioContext.resume().catch(() => {});
    } catch {
      // Fallback to native HTMLAudioElement volume when Web Audio API is unavailable
    }
  }
  private setElementLevel(el: HTMLAudioElement, level: number) {
    const clamped = Math.max(0, Math.min(1, level));
    this.elementLevels.set(el, clamped);
    const gain = this.elementGains.get(el);
    if (gain) {
      gain.gain.value = clamped;
    } else {
      el.volume = clamped * this.musicVolumeScale;
    }
  }
  private getElementLevel(el: HTMLAudioElement): number {
    return this.elementLevels.get(el) ?? 1;
  }
  private dynamicMoodEnabledState: boolean = true;
  private activeMoodState: MusicMood = 'PEACE';
  private manualOverrideMood: MusicMood | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private playbackRevision = 0;
  private listeners: Set<() => void> = new Set();
  constructor() {
    this.bindBackgroundLifecycle();
  }
  private bindBackgroundLifecycle() {
    if (this.lifecycleBound) return;
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    this.lifecycleBound = true;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        this.suspendForBackground();
      } else {
        this.resumeFromBackground();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', () => {
      this.suspendForBackground();
    });
    window.addEventListener('pageshow', () => {
      if (document.visibilityState === 'visible') {
        this.resumeFromBackground();
      }
    });
  }
  public suspendForBackground() {
    const transition = computeBackgroundAudioTransition(
      {
        isPlaying: this.isPlayingState,
        suspendedByBackground: this.suspendedByBackground,
      },
      'HIDE'
    );
    this.suspendedByBackground = transition.next.suspendedByBackground;
    if (transition.action === 'PAUSE') {
      this.playbackRevision++;
      this.clearFadeTimer();
      this.isPlayingState = false;
      if (this.customAudioEl) {
        this.customAudioEl.pause();
      }
      if (this.bundledAudioEl) {
        this.bundledAudioEl.pause();
      }
      this.notify();
    }
  }
  public resumeFromBackground() {
    const transition = computeBackgroundAudioTransition(
      {
        isPlaying: this.isPlayingState,
        suspendedByBackground: this.suspendedByBackground,
      },
      'SHOW'
    );
    this.suspendedByBackground = transition.next.suspendedByBackground;
    if (transition.action === 'PLAY') {
      this.play();
    }
  }
  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  private notify() {
    this.listeners.forEach((cb) => cb());
  }
  private clearFadeTimer() {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }
  private rampElementVolume(
    el: HTMLAudioElement,
    fromVol: number,
    toVol: number,
    durationMs: number,
    onDone?: () => void
  ) {
    this.clearFadeTimer();
    const clampedFrom = Math.max(0, Math.min(1, fromVol));
    const clampedTo = Math.max(0, Math.min(1, toVol));
    this.setElementLevel(el, clampedFrom);
    if (durationMs <= 0 || typeof setInterval !== 'function' || Math.abs(clampedTo - clampedFrom) < 0.01) {
      this.setElementLevel(el, clampedTo);
      onDone?.();
      return;
    }
    const steps = 10;
    const stepMs = Math.max(25, Math.round(durationMs / steps));
    let step = 0;
    this.fadeTimer = setInterval(() => {
      step += 1;
      const ratio = Math.min(1, step / steps);
      this.setElementLevel(el, clampedFrom + (clampedTo - clampedFrom) * ratio);
      if (step >= steps) {
        this.clearFadeTimer();
        this.setElementLevel(el, clampedTo);
        onDone?.();
      }
    }, stepMs);
  }
  public get isPlaying(): boolean {
    return this.isPlayingState;
  }
  public get activeTrackId(): MusicTrackId {
    return this.currentTrack;
  }
  public get activeMood(): MusicMood {
    return this.activeMoodState;
  }
  public get dynamicMoodEnabled(): boolean {
    return this.dynamicMoodEnabledState;
  }
  public get activeTrackTitle(): string {
    if (this.currentTrack === 'CUSTOM_MP3') {
      return this.customTrackName;
    }
    return (
      MUSIC_TRACKS.find((t) => t.id === this.currentTrack)?.title ||
      MUSIC_TRACKS[0].title
    );
  }
  public setDynamicMoodEnabled(enabled: boolean) {
    if (this.dynamicMoodEnabledState === enabled) return;
    this.dynamicMoodEnabledState = enabled;
    if (enabled) {
      this.manualOverrideMood = null;
    }
    this.notify();
  }
  public setVolumes(masterPct: number, musicPct: number) {
    const m = Math.max(0, Math.min(100, masterPct)) / 100;
    const mu = Math.max(0, Math.min(100, musicPct)) / 100;
    this.musicVolumeScale = Math.max(0, Math.min(1, m * mu));
    if (this.masterGain) this.masterGain.gain.value = this.musicVolumeScale;
    for (const el of [this.customAudioEl, this.bundledAudioEl]) {
      if (el && !this.elementGains.has(el)) this.setElementLevel(el, this.getElementLevel(el));
    }
  }
  /** Temporarily lowers the music bed so a war/diplomacy stinger remains intelligible. */
  public duckFor(durationMs = 900, level = 0.55) {
    if (this.duckTimer !== null) clearTimeout(this.duckTimer);
    const duckedGain = this.musicVolumeScale * Math.max(0, Math.min(1, level));
    if (this.masterGain) this.masterGain.gain.value = duckedGain;
    this.duckTimer = setTimeout(() => {
      this.duckTimer = null;
      if (this.masterGain) this.masterGain.gain.value = this.musicVolumeScale;
    }, Math.max(120, durationMs));
  }
  public selectDefaultTrackForNation(_nationId: string) {
    if (this.currentTrack === 'CUSTOM_MP3') return;
    if (!MUSIC_TRACKS.some((t) => t.id === this.currentTrack)) {
      this.currentTrack = 'OSS_WESNOTH_KINGDOM';
    }
    this.notify();
  }
  public syncCampaignMood(params: {
    isAtWar: boolean;
    gameMode: GameModeId;
    screenState?: GameScreenState;
  }) {
    const nextMood: MusicMood =
      params.screenState !== 'TITLE_MENU' && params.isAtWar ? 'WAR' : 'PEACE';
    const moodChanged = nextMood !== this.activeMoodState;
    this.activeMoodState = nextMood;
    if (moodChanged && this.manualOverrideMood !== nextMood) {
      this.manualOverrideMood = null;
    }
    const nextTrack = resolveDynamicMoodTrack({
      isAtWar: params.isAtWar,
      gameMode: params.gameMode,
      screenState: params.screenState,
      currentTrackId: this.currentTrack,
      dynamicEnabled: this.dynamicMoodEnabledState,
      manualOverrideMood: this.manualOverrideMood,
    });
    if (nextTrack !== this.currentTrack) {
      this.crossfadeToTrack(nextTrack);
    } else if (moodChanged) {
      this.notify();
    }
  }
  private crossfadeToTrack(nextTrack: MusicTrackId) {
    if (!this.isPlayingState || !this.bundledAudioEl || typeof Audio === 'undefined') {
      this.setTrack(nextTrack, false);
      return;
    }
    const revision = ++this.playbackRevision;
    this.currentTrack = nextTrack;
    const oldEl = this.bundledAudioEl;
    const startVol = this.getElementLevel(oldEl);
    this.rampElementVolume(oldEl, startVol, 0, 420, () => {
      if (revision !== this.playbackRevision) return;
      oldEl.pause();
      const activeDef =
        MUSIC_TRACKS.find((t) => t.id === this.currentTrack) || MUSIC_TRACKS[0];
      if (!activeDef?.audioUrl) {
        this.notify();
        return;
      }
      if (this.bundledAudioSrc !== activeDef.audioUrl) {
        this.releaseAudioElement(oldEl);
        const freshEl = new Audio(activeDef.audioUrl);
        freshEl.loop = false;
        freshEl.onended = () => {
          if (this.isPlayingState && this.currentTrack !== 'CUSTOM_MP3') {
            this.nextTrack();
          }
        };
        this.bundledAudioEl = freshEl;
        this.bundledAudioSrc = activeDef.audioUrl;
      }
      const targetEl = this.bundledAudioEl;
      if (!targetEl || !this.isPlayingState) {
        this.notify();
        return;
      }
      this.prepareAudio(targetEl);
      this.setElementLevel(targetEl, 0);
      targetEl
        .play()
        .then(() => {
          if (revision !== this.playbackRevision || !this.isPlayingState || this.bundledAudioEl !== targetEl) {
            if (!this.isPlayingState || this.bundledAudioEl !== targetEl) targetEl.pause();
            return;
          }
          this.rampElementVolume(targetEl, this.getElementLevel(targetEl), 1, 520);
        })
        .catch(() => {
          if (revision !== this.playbackRevision) return;
          this.isPlayingState = false;
          this.notify();
        });
      this.notify();
    });
  }
  public loadCustomMp3File(file: File) {
    this.stop();
    this.releaseAudioElement(this.customAudioEl);
    this.customAudioEl = null;
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
    }
    this.customObjectUrl = URL.createObjectURL(file);
    this.customTrackName = file.name.replace(/\.[^/.]+$/, '');
    this.customAudioEl = new Audio(this.customObjectUrl);
    this.customAudioEl.loop = true;
    this.setElementLevel(this.customAudioEl, 1);
    this.currentTrack = 'CUSTOM_MP3';
    this.play();
  }
  public setTrack(trackId: MusicTrackId, userInitiated: boolean = false) {
    const validId: MusicTrackId =
      trackId === 'CUSTOM_MP3' || MUSIC_TRACKS.some((t) => t.id === trackId)
        ? trackId
        : 'OSS_WESNOTH_KINGDOM';
    if (userInitiated) {
      this.manualOverrideMood = this.activeMoodState;
    }
    const wasPlaying = this.isPlayingState;
    this.stop();
    this.currentTrack = validId;
    if (wasPlaying) {
      this.play();
    } else {
      this.notify();
    }
  }
  public nextTrack() {
    const idx = MUSIC_TRACKS.findIndex((t) => t.id === this.currentTrack);
    const next = MUSIC_TRACKS[(idx + 1) % MUSIC_TRACKS.length];
    this.setTrack(next.id, false);
    if (!this.isPlayingState) {
      this.play();
    }
  }
  public toggle() {
    if (this.isPlayingState) {
      this.stop();
    } else {
      this.play();
    }
  }
  public play() {
    this.suspendedByBackground = false;
    if (this.isPlayingState) return;
    this.isPlayingState = true;
    const revision = ++this.playbackRevision;
    if (this.currentTrack === 'CUSTOM_MP3' && this.customAudioEl) {
      const customEl = this.customAudioEl;
      this.prepareAudio(customEl);
      this.setElementLevel(customEl, 0.05);
      customEl
        .play()
        .then(() => {
          if (revision !== this.playbackRevision || !this.isPlayingState || this.customAudioEl !== customEl) {
            if (!this.isPlayingState || this.customAudioEl !== customEl) customEl.pause();
            return;
          }
          this.rampElementVolume(
            customEl,
            this.getElementLevel(customEl),
            1,
            400
          );
        })
        .catch(() => {
          if (revision !== this.playbackRevision) return;
          this.isPlayingState = false;
          this.notify();
        });
      this.notify();
      return;
    }
    const activeDef =
      MUSIC_TRACKS.find((t) => t.id === this.currentTrack) || MUSIC_TRACKS[0];
    if (activeDef?.audioUrl && typeof Audio !== 'undefined') {
      if (!this.bundledAudioEl || this.bundledAudioSrc !== activeDef.audioUrl) {
        if (this.bundledAudioEl) {
          this.bundledAudioEl.onended = null;
          this.bundledAudioEl.pause();
        }
        const audioEl = new Audio(activeDef.audioUrl);
        audioEl.loop = false;
        audioEl.onended = () => {
          if (this.isPlayingState && this.currentTrack !== 'CUSTOM_MP3') {
            this.nextTrack();
          }
        };
        this.bundledAudioEl = audioEl;
        this.bundledAudioSrc = activeDef.audioUrl;
      }
      const el = this.bundledAudioEl;
      this.prepareAudio(el);
      this.setElementLevel(el, 0.05);
      el.play()
        .then(() => {
          if (revision !== this.playbackRevision || !this.isPlayingState || this.bundledAudioEl !== el) {
            if (!this.isPlayingState || this.bundledAudioEl !== el) el.pause();
            return;
          }
          this.rampElementVolume(el, this.getElementLevel(el), 1, 450);
        })
        .catch(() => {
          if (revision !== this.playbackRevision) return;
          this.isPlayingState = false;
          this.notify();
        });
      this.notify();
      return;
    }
    this.isPlayingState = false;
    this.notify();
  }
  public stop() {
    this.playbackRevision++;
    this.clearFadeTimer();
    this.suspendedByBackground = false;
    this.isPlayingState = false;
    if (this.customAudioEl) {
      this.customAudioEl.pause();
    }
    if (this.bundledAudioEl) {
      this.bundledAudioEl.pause();
    }
    this.notify();
  }
}
export const music = new NationalMusicEngine();
