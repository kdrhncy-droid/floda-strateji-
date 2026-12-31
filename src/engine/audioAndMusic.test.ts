import test from 'node:test';
import assert from 'node:assert/strict';
import {
  music,
  MUSIC_TRACKS,
  resolveDynamicMoodTrack,
} from '../services/musicEngine';
import { sound } from '../utils/soundEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';

test('MUSIC_TRACKS classify PEACE and WAR moods and resolveDynamicMoodTrack transitions cleanly', () => {
  assert.ok(MUSIC_TRACKS.some((t) => t.mood === 'WAR'));
  assert.ok(MUSIC_TRACKS.some((t) => t.mood === 'PEACE'));

  assert.equal(
    resolveDynamicMoodTrack({
      isAtWar: false,
      gameMode: 'EMPIRES_1440',
      screenState: 'PLAYING',
      currentTrackId: 'OSS_WESNOTH_BATTLE_EPIC',
      dynamicEnabled: true,
      manualOverrideMood: null,
    }),
    'SOURCED_PLEVNE_MARSI'
  );

  assert.equal(
    resolveDynamicMoodTrack({
      isAtWar: false,
      gameMode: 'STANDARD_2026',
      screenState: 'PLAYING',
      currentTrackId: 'OSS_WESNOTH_BATTLE_EPIC',
      dynamicEnabled: true,
      manualOverrideMood: null,
    }),
    'OSS_WESNOTH_KINGDOM'
  );

  assert.equal(
    resolveDynamicMoodTrack({
      isAtWar: true,
      gameMode: 'EMPIRES_1440',
      screenState: 'PLAYING',
      currentTrackId: 'OSS_WESNOTH_LOYALISTS',
      dynamicEnabled: true,
      manualOverrideMood: null,
    }),
    'OSS_WESNOTH_BATTLE_EPIC'
  );

  // Preserves custom MP3 uploads and disabled dynamic mode
  assert.equal(
    resolveDynamicMoodTrack({
      isAtWar: true,
      gameMode: 'EMPIRES_1440',
      screenState: 'PLAYING',
      currentTrackId: 'CUSTOM_MP3',
      dynamicEnabled: true,
      manualOverrideMood: null,
    }),
    'CUSTOM_MP3'
  );

  assert.equal(
    resolveDynamicMoodTrack({
      isAtWar: true,
      gameMode: 'EMPIRES_1440',
      screenState: 'PLAYING',
      currentTrackId: 'OSS_WESNOTH_REVELATION',
      dynamicEnabled: false,
      manualOverrideMood: null,
    }),
    'OSS_WESNOTH_REVELATION'
  );

  // Honors per-mood manual override during current state
  assert.equal(
    resolveDynamicMoodTrack({
      isAtWar: true,
      gameMode: 'EMPIRES_1440',
      screenState: 'PLAYING',
      currentTrackId: 'OSS_WESNOTH_REVELATION',
      dynamicEnabled: true,
      manualOverrideMood: 'WAR',
    }),
    'OSS_WESNOTH_REVELATION'
  );

  // Era-matched tracks for 1836–1991 campaigns
  assert.equal(
    resolveDynamicMoodTrack({ isAtWar: false, gameMode: 'VICTORIA_1836', screenState: 'PLAYING', currentTrackId: 'OSS_WESNOTH_KINGDOM', dynamicEnabled: true, manualOverrideMood: null }),
    'SOURCED_MEBUSAN_MARSI'
  );
  assert.equal(
    resolveDynamicMoodTrack({ isAtWar: true, gameMode: 'GREAT_WAR_1914', screenState: 'PLAYING', currentTrackId: 'OSS_WESNOTH_LOYALISTS', dynamicEnabled: true, manualOverrideMood: null }),
    'SOURCED_PLEVNE_MARSI'
  );
  assert.equal(
    resolveDynamicMoodTrack({ isAtWar: false, gameMode: 'WW2_1939', screenState: 'PLAYING', currentTrackId: 'OSS_WESNOTH_BATTLE_EPIC', dynamicEnabled: true, manualOverrideMood: null }),
    'OSS_WESNOTH_LOYALISTS'
  );
  assert.equal(
    resolveDynamicMoodTrack({ isAtWar: false, gameMode: 'COLD_WAR_1950', screenState: 'PLAYING', currentTrackId: 'OSS_WESNOTH_BATTLE_EPIC', dynamicEnabled: true, manualOverrideMood: null }),
    'OSS_WESNOTH_LOYALISTS'
  );
  assert.equal(
    resolveDynamicMoodTrack({ isAtWar: false, gameMode: 'POST_SOVIET_1991', screenState: 'PLAYING', currentTrackId: 'OSS_WESNOTH_BATTLE_EPIC', dynamicEnabled: true, manualOverrideMood: null }),
    'OSS_WESNOTH_REVELATION'
  );
  // Leaving war or switching eras must update away from prior march/revelation tracks
  assert.equal(
    resolveDynamicMoodTrack({ isAtWar: false, gameMode: 'GREAT_WAR_1914', screenState: 'PLAYING', currentTrackId: 'SOURCED_PLEVNE_MARSI', dynamicEnabled: true, manualOverrideMood: null }),
    'SOURCED_MEBUSAN_MARSI'
  );
  assert.equal(
    resolveDynamicMoodTrack({ isAtWar: false, gameMode: 'WW2_1939', screenState: 'PLAYING', currentTrackId: 'SOURCED_MEBUSAN_MARSI', dynamicEnabled: true, manualOverrideMood: null }),
    'OSS_WESNOTH_LOYALISTS'
  );
  assert.equal(
    resolveDynamicMoodTrack({ isAtWar: false, gameMode: 'STANDARD_2026', screenState: 'PLAYING', currentTrackId: 'OSS_WESNOTH_REVELATION', dynamicEnabled: true, manualOverrideMood: null }),
    'OSS_WESNOTH_KINGDOM'
  );
});

test('NationalMusicEngine syncCampaignMood shifts PEACE <-> WAR and clears manual overrides on mood flip', () => {
  music.setDynamicMoodEnabled(true);
  music.setTrack('SOURCED_PLEVNE_MARSI', false);

  music.syncCampaignMood({
    isAtWar: false,
    gameMode: 'EMPIRES_1440',
    screenState: 'PLAYING',
  });
  assert.equal(music.activeMood, 'PEACE');
  assert.equal(music.activeTrackId, 'SOURCED_PLEVNE_MARSI');

  // Entering an Ottoman 1440 campaign war automatically swaps to the battle symphony
  music.syncCampaignMood({
    isAtWar: true,
    gameMode: 'EMPIRES_1440',
    screenState: 'PLAYING',
  });
  assert.equal(music.activeMood, 'WAR');
  assert.equal(music.activeTrackId, 'OSS_WESNOTH_BATTLE_EPIC');

  music.syncCampaignMood({
    isAtWar: true,
    gameMode: 'WW2_1934',
    screenState: 'PLAYING',
  });
  assert.equal(music.activeTrackId, 'SOURCED_PLEVNE_MARSI');

  // Manual track override during war sticks while war continues
  music.setTrack('OSS_WESNOTH_REVELATION', true);
  music.syncCampaignMood({
    isAtWar: true,
    gameMode: 'EMPIRES_1440',
    screenState: 'PLAYING',
  });
  assert.equal(music.activeTrackId, 'OSS_WESNOTH_REVELATION');

  // Returning to peace transitions smoothly back to 1440/2026 peace music
  music.setTrack('OSS_WESNOTH_BATTLE_EPIC', false);
  music.syncCampaignMood({
    isAtWar: false,
    gameMode: 'STANDARD_2026',
    screenState: 'PLAYING',
  });
  assert.equal(music.activeMood, 'PEACE');
  assert.equal(music.activeTrackId, 'OSS_WESNOTH_KINGDOM');
});

test('SoundEngine Faz 5.2 cues and volume clamping run safely in headless Node', () => {
  assert.equal(DEFAULT_GAME_SETTINGS.dynamicWarMusic, true);

  sound.setVolumes(85, 80);
  assert.equal(sound.enabled, true);
  assert.doesNotThrow(() => {
    sound.playWarHorn();
    sound.playBattleClash();
    sound.playSiegeFall();
    sound.playCoin();
    sound.playTreaty();
    sound.playTickCues(['COMBAT_CLASH', 'SIEGE_FALL', 'TAX_COIN'], 4);
    sound.playTickCues(['COMBAT_CLASH', 'SIEGE_FALL', 'WAR_DRUM'], 5);
  });

  sound.setVolumes(0, 80);
  assert.equal(sound.enabled, false);
  sound.setVolumes(85, 80);
  assert.equal(sound.enabled, true);
});

test('war tick cues trigger the real drum asset with throttling', () => {
  const originalPlayWarDrum = sound.playWarDrum;
  let drumCalls = 0;
  sound.playWarDrum = () => { drumCalls += 1; };
  try {
    sound.playTickCues(['WAR_DRUM'], 5);
    assert.equal(drumCalls, 1);
  } finally {
    sound.playWarDrum = originalPlayWarDrum;
  }
});

test('effect toggle remains off when volume changes and recovers after zero volume', () => {
  sound.enabled = false;
  sound.setVolumes(100, 100);
  assert.equal(sound.enabled, false);
  sound.enabled = true;
  sound.setVolumes(100, 0);
  assert.equal(sound.enabled, false);
  sound.setVolumes(100, 50);
  assert.equal(sound.enabled, true);
});

test('music gain controls silence independently and volume changes do not interrupt transitions', async () => {
  const { NationalMusicEngine } = await import('../services/musicEngine');
  const originalAudio = globalThis.Audio;
  const originalWindow = globalThis.window;
  const instances: FakeAudio[] = [];
  const gains: { gain: { value: number }; connect: () => void }[] = [];
  class FakeAudio {
    volume = 1;
    loop = false;
    onended: (() => void) | null = null;
    paused = true;
    constructor(public src: string) { instances.push(this); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  class FakeContext {
    state = 'running';
    destination = {};
    createGain() {
      const gain = { gain: { value: 1 }, connect: () => {} };
      gains.push(gain);
      return gain;
    }
    createMediaElementSource() { return { connect: () => {} }; }
    resume() { return Promise.resolve(); }
  }
  let engine: InstanceType<typeof NationalMusicEngine> | null = null;
  try {
    globalThis.Audio = FakeAudio as unknown as typeof Audio;
    globalThis.window = { AudioContext: FakeContext, addEventListener: () => {} } as unknown as Window & typeof globalThis;
    engine = new NationalMusicEngine();
    engine.setVolumes(100, 0);
    engine.play();
    await Promise.resolve();
    assert.equal(gains[0].gain.value, 0);
    assert.equal(instances[0].volume, 1);
    engine.syncCampaignMood({ isAtWar: true, gameMode: 'EMPIRES_1440', screenState: 'PLAYING' });
    engine.setVolumes(100, 40);
    assert.equal(gains[0].gain.value, 0.4);
    const deadline = Date.now() + 2000;
    while (instances.length < 2 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.equal(engine.activeTrackId, 'OSS_WESNOTH_BATTLE_EPIC');
    assert.equal(instances.length, 2);
    assert.equal(instances[0].paused, true);
    assert.equal(instances[1].paused, false);
    engine.setVolumes(100, 0);
    assert.equal(gains[0].gain.value, 0);
  } finally {
    engine?.stop();
    globalThis.Audio = originalAudio;
    globalThis.window = originalWindow;
  }
});

test('all bundled SFX and music MP3 assets exist on disk and are non-empty real audio files', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { SFX_PATHS } = await import('../utils/soundEngine');

  for (const [key, relPath] of Object.entries(SFX_PATHS)) {
    const absPath = path.join(process.cwd(), 'public', relPath.replace(/^\//, ''));
    assert.ok(fs.existsSync(absPath), `Missing SFX MP3 for ${key}: ${absPath}`);
    const size = fs.statSync(absPath).size;
    assert.ok(size > 1000, `SFX MP3 too small (${size}B) for ${key}`);
  }

  for (const track of MUSIC_TRACKS) {
    if (!track.audioUrl) continue;
    const absPath = path.join(process.cwd(), 'public', track.audioUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(absPath), `Missing music MP3 for ${track.id}: ${absPath}`);
    const size = fs.statSync(absPath).size;
    assert.ok(size > 50_000, `Music MP3 too small (${size}B) for ${track.id}`);
  }
});

test('SoundEngine releases activeInstances on mobile autoplay rejection and throttles rapid spam', async () => {
  const { SoundEngine } = await import('../utils/soundEngine');
  const originalAudio = globalThis.Audio;
  const originalWindow = globalThis.window;

  let playCalls = 0;
  let shouldReject = true;

  class MockSfxAudio {
    preload = '';
    volume = 1;
    private listeners = new Map<string, () => void>();
    constructor(public src: string) {}
    cloneNode() {
      return new MockSfxAudio(this.src);
    }
    addEventListener(type: string, cb: () => void) {
      this.listeners.set(type, cb);
    }
    play() {
      playCalls += 1;
      if (shouldReject) {
        return Promise.reject(new Error('NotAllowedError: autoplay blocked'));
      }
      queueMicrotask(() => this.listeners.get('ended')?.());
      return Promise.resolve();
    }
  }

  try {
    globalThis.Audio = MockSfxAudio as unknown as typeof Audio;
    globalThis.window = {} as Window & typeof globalThis;

    const engine = new SoundEngine();
    engine.setVolumes(100, 100);

    // Saturate the 8-instance cap while mobile autoplay blocks playback
    engine.playClick();
    engine.playSelectTerritory();
    engine.playMarch();
    engine.playBuild();
    engine.playRecruit();
    engine.playCoin();
    engine.playBattleClash();
    engine.playSiegeFall();

    await new Promise((r) => setTimeout(r, 10));
    assert.equal(
      engine.activeInstanceCount,
      0,
      'Rejected autoplay calls must not leak activeInstances and block future SFX'
    );
    assert.equal(playCalls, 8);

    // Subsequent cues must NOT be permanently blocked by the 8-instance cap
    engine.playArtillery();
    engine.playResearch();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(engine.activeInstanceCount, 0);
    assert.equal(playCalls, 10);

    // Immediate rapid duplicate click within 40ms throttle window must be dropped
    shouldReject = false;
    engine.playClick();
    assert.equal(playCalls, 10, 'Duplicate click within throttle window should be suppressed');

    // After throttle window passes, subsequent unlocked playback succeeds cleanly
    await new Promise((r) => setTimeout(r, 50));
    engine.playClick();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(playCalls, 11);
    assert.equal(engine.activeInstanceCount, 0);
  } finally {
    globalThis.Audio = originalAudio;
    globalThis.window = originalWindow;
  }
});

