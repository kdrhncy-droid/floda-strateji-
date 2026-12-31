import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSpatialBattleAudio } from './spatialCombatAudio';

test('computeSpatialBattleAudio pans left/right and attenuates by distance and zoom', () => {
  const center = computeSpatialBattleAudio({
    screenX: 422,
    screenY: 195,
    viewportWidth: 844,
    viewportHeight: 390,
    zoomK: 3.4,
  });
  assert.equal(center.audible, true);
  assert.equal(center.pan, 0);
  assert.ok(center.gainScale > 0.5);

  const left = computeSpatialBattleAudio({
    screenX: 80,
    screenY: 195,
    viewportWidth: 844,
    viewportHeight: 390,
    zoomK: 3.0,
  });
  assert.ok(left.pan < -0.5, `Expected left pan, got ${left.pan}`);
  assert.equal(left.audible, true);

  const right = computeSpatialBattleAudio({
    screenX: 780,
    screenY: 195,
    viewportWidth: 844,
    viewportHeight: 390,
    zoomK: 3.0,
  });
  assert.ok(right.pan > 0.5, `Expected right pan, got ${right.pan}`);
  assert.ok(right.gainScale < center.gainScale, 'Edge battles should be quieter than centered battles');

  const zoomedOut = computeSpatialBattleAudio({
    screenX: 422,
    screenY: 195,
    viewportWidth: 844,
    viewportHeight: 390,
    zoomK: 1.0,
  });
  assert.equal(zoomedOut.audible, false);

  const offscreen = computeSpatialBattleAudio({
    screenX: 2500,
    screenY: 195,
    viewportWidth: 844,
    viewportHeight: 390,
    zoomK: 4.0,
  });
  assert.equal(offscreen.audible, false);
});

test('resolveSpatialBattleCueKind emits SIEGE on forts, ARTILLERY on bombard/rounds, and CLASH otherwise', async () => {
  const { resolveSpatialBattleCueKind } = await import('../map/spatialBattleSoundTrigger');
  const fortTerr = { id: 'T1', buildings: { fortress: 2 } } as unknown as import('../types/game').Territory;
  const plainTerr = { id: 'T2', buildings: { fortress: 0 } } as unknown as import('../types/game').Territory;

  assert.equal(
    resolveSpatialBattleCueKind({ id: 'b1', territoryId: 'T1', round: 1 } as import('../types/game').ActiveBattle, fortTerr),
    'SIEGE'
  );
  assert.equal(
    resolveSpatialBattleCueKind({ id: 'b2', territoryId: 'T2', round: 2 } as import('../types/game').ActiveBattle, plainTerr),
    'ARTILLERY'
  );
  assert.equal(
    resolveSpatialBattleCueKind({ id: 'b3', territoryId: 'T2', round: 1, attackerBombardUsed: true } as import('../types/game').ActiveBattle, plainTerr),
    'ARTILLERY'
  );
  assert.equal(
    resolveSpatialBattleCueKind({ id: 'b4', territoryId: 'T2', round: 1 } as import('../types/game').ActiveBattle, plainTerr),
    'CLASH'
  );
});

test('maybePlaySpatialBattleSound handles navalBattles and world-wrap offsets cleanly', async () => {
  const { maybePlaySpatialBattleSound, resetSpatialBattleSoundCooldown } = await import('../map/spatialBattleSoundTrigger');
  const { sound } = await import('./soundEngine');
  const origCue = sound.playSpatialBattleCue;
  const origEnabled = sound.enabled;
  const calls: Array<{ kind: string; pan: number; gain: number }> = [];
  sound.enabled = true;
  sound.playSpatialBattleCue = (kind, pan, gain) => {
    calls.push({ kind, pan, gain });
  };
  try {
    resetSpatialBattleSoundCooldown();
    maybePlaySpatialBattleSound({
      enabled: true,
      speed: 2,
      battles: [],
      navalBattles: [{ id: 'n1', coords: [10, 10], round: 1 } as import('../types/game').ActiveNavalBattle],
      territories: {},
      width: 844,
      height: 390,
      transform: { x: 0, y: 0, k: 3 },
      project: () => [-600, 65], // offscreen without wrap, centered with wrapOffset +740
      wrapOffsets: [0, 740],
      nowMs: 10000,
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].kind, 'ARTILLERY');
    assert.ok(calls[0].gain >= 0.08);
  } finally {
    sound.playSpatialBattleCue = origCue;
    sound.enabled = origEnabled;
  }
});
