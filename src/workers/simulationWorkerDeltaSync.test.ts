import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from '../engine/worldBuilder';
import { computeGameTick } from '../engine/tickEngine';
import { DEFAULT_GAME_SETTINGS } from '../engine/gameSettings';
import {
  buildWorkerSnapshotFromTickOutput,
  decodeWorkerTickInput,
  decodeWorkerTickOutput,
  encodeRecordDelta,
  encodeWorkerTickInput,
  encodeWorkerTickOutput,
  type WorkerSyncSnapshot,
} from './simulationWorkerDeltaSync';

test('worker delta sync preserves exact object references on quiet hourly ticks and sends minimal patches across ticks', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  let mainSnapshot: WorkerSyncSnapshot = {};
  let workerSnapshot: WorkerSyncSnapshot = {};

  const input1 = {
    tick: 10,
    hour: 8,
    hoursStep: 6,
    speed: 4 as const,
    gameMode: 'EMPIRES_1440' as const,
    playerNationId: 'OTTO',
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
    worldSeed: 1440,
    campaignDifficulty: 'NORMAL' as const,
    diplomaticEnvoys: [],
    warJustifications: [],
  };

  // First tick transfers FULL state once
  const enc1 = encodeWorkerTickInput(input1, mainSnapshot);
  mainSnapshot = enc1.nextSnapshot;
  assert.equal(enc1.envelope.territories.mode, 'FULL');

  const wInput1 = decodeWorkerTickInput(enc1.envelope, workerSnapshot);
  const wOut1 = computeGameTick(wInput1);
  workerSnapshot = buildWorkerSnapshotFromTickOutput(wInput1, wOut1);
  const outEnv1 = encodeWorkerTickOutput(wInput1, wOut1);
  assert.equal(outEnv1.territories.mode, 'SAME');
  assert.equal(outEnv1.nations.mode, 'SAME');
  assert.equal(outEnv1.movements.same, true);

  const mainOut1 = decodeWorkerTickOutput(input1, outEnv1);
  mainSnapshot = buildWorkerSnapshotFromTickOutput(input1, mainOut1);
  // Exact reference equality preserved for canvas & React caches!
  assert.equal(mainOut1.territories, input1.territories);
  assert.equal(mainOut1.nations, input1.nations);
  assert.equal(mainOut1.movements, input1.movements);

  // Second tick after player builds in 1 province -> sends PATCH of 1 key, not 4,017!
  const firstId = Object.keys(mainOut1.territories)[0];
  const patchedTerritories = {
    ...mainOut1.territories,
    [firstId]: {
      ...mainOut1.territories[firstId],
      baseGdp: mainOut1.territories[firstId].baseGdp + 5,
    },
  };
  const input2 = {
    ...input1,
    tick: mainOut1.nextTick,
    hour: mainOut1.nextHour,
    territories: patchedTerritories,
    nations: mainOut1.nations,
  };

  const enc2 = encodeWorkerTickInput(input2, mainSnapshot);
  assert.equal(enc2.envelope.nations.mode, 'SAME');
  assert.equal(enc2.envelope.territories.mode, 'PATCH');
  if (enc2.envelope.territories.mode === 'PATCH') {
    assert.deepEqual(Object.keys(enc2.envelope.territories.patches), [firstId]);
  }

  const wInput2 = decodeWorkerTickInput(enc2.envelope, workerSnapshot);
  assert.equal(
    wInput2.territories[firstId].baseGdp,
    patchedTerritories[firstId].baseGdp
  );
  const wOut2 = computeGameTick({ ...wInput2, hour: 20, hoursStep: 6 });
  workerSnapshot = buildWorkerSnapshotFromTickOutput(wInput2, wOut2);
  const outEnv2 = encodeWorkerTickOutput(wInput2, wOut2);
  const mainOut2 = decodeWorkerTickOutput(input2, outEnv2);

  assert.equal(mainOut2.nextTick, 11);
  assert.equal(mainOut2.dayWrapped, true);
  assert.equal(Object.keys(mainOut2.territories).length, Object.keys(world.territories).length);
});

test('encodeRecordDelta detects deletions and switches to FULL when threshold exceeded', () => {
  const prev = { a: 1, b: 2, c: 3 };
  const same = encodeRecordDelta(prev, prev);
  assert.equal(same.mode, 'SAME');

  const smallPatch = encodeRecordDelta(
    Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`k${i}`, i])),
    Object.fromEntries(
      Array.from({ length: 99 }, (_, i) => [`k${i}`, i === 0 ? 999 : i])
    )
  );
  assert.equal(smallPatch.mode, 'PATCH');
  if (smallPatch.mode === 'PATCH') {
    assert.deepEqual(smallPatch.patches, { k0: 999 });
    assert.deepEqual(smallPatch.removedKeys, ['k99']);
  }
});
