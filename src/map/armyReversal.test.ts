import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleMovementProgress, syncMovementTweens, type MovementTweenMap } from './armyInterpolation';
import type { ArmyMovement } from '../types/game';

test('reversed marching tween starts at the same displayed position', () => {
  const mv: ArmyMovement = { id: 'm', ownerId: 'A', fromTerritoryId: 'X', toTerritoryId: 'Y', progress: 40, troops: 1000, units: { infantry: 1000, armor: 0, airDrone: 0 }, isAttack: false };
  const tweens: MovementTweenMap = new Map();
  syncMovementTweens(tweens, [mv], 1, 0);
  const before = sampleMovementProgress(tweens.get('m')!, 100, 1);
  syncMovementTweens(tweens, [{ ...mv, fromTerritoryId: 'Y', toTerritoryId: 'X', progress: 60 }], 1, 100);
  const after = sampleMovementProgress(tweens.get('m')!, 100, 1);
  assert.ok(Math.abs(before + after - 100) < 1e-9);
});
