import test from 'node:test';
import assert from 'node:assert/strict';
import type { ArmyMovement, Territory } from '../types/game';
import { mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { resolveInspectedLandArmy } from './useArmyInspection';

const movement: ArmyMovement = {
  id: 'march', ownerId: 'A', fromTerritoryId: 'A', toTerritoryId: 'B',
  troops: 1200, units: { infantry: 1200, armor: 0, airDrone: 0 }, progress: 42, isAttack: false,
};
const province = mkFaz3Territory('A', { ownerId: 'A', garrison: 1000 });

test('inspection follows the live movement and clears a vanished or empty army', () => {
  const selection = { kind: 'MARCHING' as const, movementId: 'march' };
  const updated = { ...movement, progress: 80 };
  assert.deepEqual(resolveInspectedLandArmy(selection, [updated], {}), { kind: 'MARCHING', movement: updated });
  assert.equal(resolveInspectedLandArmy(selection, [], {}), null);
  assert.equal(resolveInspectedLandArmy(selection, [{ ...movement, troops: 0 }], {}), null);
  assert.equal(resolveInspectedLandArmy(null, [movement], {}), null);
});

test('province inspection preserves selected stack and supports stationed troops', () => {
  const own = { kind: 'PROVINCE_STACK' as const, territoryId: 'A', stackId: null };
  assert.deepEqual(resolveInspectedLandArmy(own, [], { A: province }), { kind: 'PROVINCE_STACK', territory: province, stackId: null });
  assert.equal(resolveInspectedLandArmy(own, [], {}), null);
  const stationed = { ...province, garrison: 0, stationedArmies: [{ id: 'aid', ownerId: 'B', troops: 500, units: { infantry: 500, armor: 0, airDrone: 0 } }] } as Territory;
  const selected = { ...own, stackId: 'aid' };
  assert.deepEqual(resolveInspectedLandArmy(selected, [], { A: stationed }), { kind: 'PROVINCE_STACK', territory: stationed, stackId: 'aid' });
  assert.equal(resolveInspectedLandArmy({ ...selected, stackId: 'missing' }, [], { A: stationed }), null);
});
