import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGameTick, GameTickInput } from '../engine/tickEngine';
import { DEFAULT_GAME_SETTINGS } from '../engine/gameSettings';
import { initializeWorld2026 } from '../engine/worldBuilder';
import {
  applyMirrorDeltaPatch,
  applyRecordDelta,
  buildMirrorDeltaPatch,
  buildTickOutputDelta,
  diffRecordByReference,
  extractMirrorStateFromInput,
  reconstructTickOutput,
} from './simulationWorkerProtocol';
import {
  buildWorldBundleAsync,
  cloneWorldBundleForCampaign,
  getOrBuildWorldBundleSync,
  hasCachedWorldBundle,
} from './worldWorkerClient';
import { useGameStore } from '../store/useGameStore';

test('diffRecordByReference and applyRecordDelta preserve references and apply upserts/removals', () => {
  const a = { id: 'a', v: 1 };
  const b = { id: 'b', v: 2 };
  const c = { id: 'c', v: 3 };
  const prev: Record<string, { id: string; v: number }> = { a, b };

  // Identical reference -> null delta and exact base returned
  assert.equal(diffRecordByReference(prev, prev), null);
  assert.equal(applyRecordDelta(prev, null), prev);

  // Update b, remove a, add c -> untouched keys stay identical, mutations apply cleanly
  const bNext = { id: 'b', v: 20 };
  const next: Record<string, { id: string; v: number }> = { b: bNext, c };
  const delta = diffRecordByReference(prev, next);
  assert.ok(delta);
  assert.deepEqual(delta.remove, ['a']);
  assert.deepEqual(Object.keys(delta.upsert || {}).sort(), ['b', 'c']);

  const reconstructed = applyRecordDelta(prev, delta);
  assert.deepEqual(reconstructed, next);
  assert.equal(reconstructed.b, bNext);
  assert.equal(reconstructed.c, c);
});

test('stateful worker delta protocol matches direct computeGameTick bit-for-bit across hourly and daily ticks', () => {
  const world = initializeWorld2026('EMPIRES_1440');

  let baseInput: GameTickInput = {
    tick: 0,
    hour: 8,
    hoursStep: 4,
    speed: 2,
    gameMode: 'EMPIRES_1440',
    playerNationId: '792',
    nations: world.nations,
    territories: world.territories,
    relations: world.relations,
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    navalFleets: [],
    navalBattles: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
    worldSeed: 14402026,
    campaignDifficulty: 'NORMAL',
  };

  let workerMirror = extractMirrorStateFromInput(baseInput);

  // Run 8 consecutive 4-hour steps (covering both hourly ticks and a full daily wrap)
  for (let step = 0; step < 8; step++) {
    const directOut = computeGameTick(baseInput);

    // Worker-side sync via delta patch from main thread
    const mainMirror = extractMirrorStateFromInput(baseInput);
    const patchToWorker = buildMirrorDeltaPatch(workerMirror, mainMirror);
    workerMirror = applyMirrorDeltaPatch(workerMirror, patchToWorker);

    const workerOut = computeGameTick({
      ...baseInput,
      nations: workerMirror.nations,
      territories: workerMirror.territories,
      relations: workerMirror.relations,
      wars: workerMirror.wars,
      battles: workerMirror.battles,
      movements: workerMirror.movements,
      seaArmies: workerMirror.seaArmies,
      navalFleets: workerMirror.navalFleets,
      navalBattles: workerMirror.navalBattles,
      newsEvents: workerMirror.newsEvents,
    });

    const outputDelta = buildTickOutputDelta(workerMirror, workerOut);

    // Hourly ticks with no battles should ship near-zero territory diffs (massive serialization savings)
    if (!workerOut.dayWrapped) {
      const changedTerrCount = outputDelta.territoriesDelta?.upsert
        ? Object.keys(outputDelta.territoriesDelta.upsert).length
        : 0;
      assert.ok(
        changedTerrCount < 30,
        `Expected minimal hourly territory delta, got ${changedTerrCount}`
      );
    }

    const reconstructedOut = reconstructTickOutput(baseInput, outputDelta);
    assert.deepEqual(reconstructedOut, directOut);

    // Advance worker mirror and next step input
    workerMirror = {
      ...workerMirror,
      nations: workerOut.nations,
      territories: workerOut.territories,
      relations: workerOut.relations,
      wars: workerOut.wars,
      battles: workerOut.battles,
      movements: workerOut.movements,
      seaArmies: workerOut.seaArmies,
      navalFleets: workerOut.navalFleets,
      navalBattles: workerOut.navalBattles,
      newsEvents: workerOut.newsEvents,
    };

    baseInput = {
      ...baseInput,
      tick: reconstructedOut.nextTick,
      hour: reconstructedOut.nextHour,
      nations: reconstructedOut.nations,
      territories: reconstructedOut.territories,
      relations: reconstructedOut.relations,
      wars: reconstructedOut.wars,
      battles: reconstructedOut.battles,
      movements: reconstructedOut.movements,
      seaArmies: reconstructedOut.seaArmies,
      navalFleets: reconstructedOut.navalFleets,
      navalBattles: reconstructedOut.navalBattles,
      newsEvents: reconstructedOut.newsEvents,
    };
  }
});

test('worldWorkerClient caches bundles, shares immutable GeoJSON features, and clones mutable state cleanly', async () => {
  const syncBundle = getOrBuildWorldBundleSync('EMPIRES_1440');
  assert.equal(hasCachedWorldBundle('EMPIRES_1440'), true);

  const asyncBundle = await buildWorldBundleAsync('EMPIRES_1440');
  const clonedBundle = cloneWorldBundleForCampaign(syncBundle);

  // Immutable GeoJSON polygon features are shared by reference (zero geometry duplication)
  assert.equal(asyncBundle.features, syncBundle.features);
  assert.equal(clonedBundle.features, syncBundle.features);

  // Mutable nation/territory state is isolated per campaign
  assert.notEqual(asyncBundle.nations, syncBundle.nations);
  assert.notEqual(asyncBundle.territories, syncBundle.territories);
  const firstTerrId = Object.keys(syncBundle.territories)[0];
  syncBundle.territories[firstTerrId].garrison = 999999;
  assert.notEqual(asyncBundle.territories[firstTerrId].garrison, 999999);
});

test('store selectScenarioModeAsync and advanceGameTickAsync work cleanly with Node fallback', async () => {
  await useGameStore.getState().selectScenarioModeAsync('EMPIRES_1440');
  useGameStore.getState().startNewGame();
  const beforeHour = useGameStore.getState().hour;
  const status = await useGameStore.getState().advanceGameTickAsync();
  assert.equal(status, 'APPLIED');
  assert.notEqual(useGameStore.getState().hour, beforeHour);
});
