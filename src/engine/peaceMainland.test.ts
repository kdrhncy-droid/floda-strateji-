import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateWarPeaceBudget } from './actions/peaceBudgetCalculator';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import type { ActiveWar, Territory } from '../types/game';

test('capital and 75 percent connected mainland unlock budget-limited demands without colonies', () => {
  const nations = { P: mkFaz3Nation('P', { capitalTerritoryId: 'P' }), E: mkFaz3Nation('E', { capitalTerritoryId: 'E3' }) };
  const war: ActiveWar = { id: 'w', name: 'w', attackerId: 'P', defenderId: 'E', attackers: ['P'], defenders: ['E'], startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0, originalCapitalIds: { E: 'E0' } };
  const territories: Record<string, Territory> = { P: mkFaz3Territory('P', { ownerId: 'P' }) };
  for (let i = 0; i < 4; i++) territories[`E${i}`] = mkFaz3Territory(`E${i}`, { ownerId: i < 3 ? 'P' : 'E', coreOwnerId: 'E', occupiedFromId: i < 3 ? 'E' : undefined, isOccupied: i < 3, neighbors: [ ...(i ? [`E${i-1}`] : []), ...(i < 3 ? [`E${i+1}`] : []) ] });
  for (let i = 0; i < 20; i++) territories[`C${i}`] = mkFaz3Territory(`C${i}`, { ownerId: 'E', coreOwnerId: 'E', neighbors: [] });
  const calc = () => calculateWarPeaceBudget(war, 'P', territories, 'E', { nations, gameMode: 'WW2_1934' });
  assert.equal(calc().capitalMainlandControlled, true);
  assert.equal(calc().canDemandTerritory, true);
  assert.ok(calc().warBalanceScore < 25);
  assert.ok(calc().availableBudget < calc().maxBudgetCapacity);
  assert.equal(calc().canFullAnnexUnconditionally, false);
  territories.E2 = { ...territories.E2, ownerId: 'E', isOccupied: false };
  assert.equal(calc().canDemandTerritory, false);
  territories.E2 = { ...territories.E2, ownerId: 'P', isOccupied: true };
  territories.E0 = { ...territories.E0, ownerId: 'E', isOccupied: false };
  assert.equal(calc().canDemandTerritory, false);
});

test('1934 Belgian mainland can be controlled without seizing Congo', async () => {
  const { initializeWorld2026 } = await import('./worldBuilder');
  const world = initializeWorld2026('WW2_1934');
  const war: ActiveWar = { id: 'w', name: 'w', attackerId: '276', defenderId: '056', attackers: ['276'], defenders: ['056'], startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0, originalCapitalIds: { '056': world.nations['056'].capitalTerritoryId } };
  const territories = { ...world.territories };
  const initial = calculateWarPeaceBudget(war, '276', territories, '056', { nations: world.nations, gameMode: 'WW2_1934' });
  assert.ok(initial.enemyMainlandTerritoryIds.length >= 5);
  assert.ok(initial.enemyMainlandTerritoryIds.length < initial.enemyTotalProvinceCount);
  for (const id of initial.enemyMainlandTerritoryIds) territories[id] = { ...territories[id], ownerId: '276', isOccupied: true, occupiedFromId: '056' };
  const relocated = { ...world.nations, '056': { ...world.nations['056'], capitalTerritoryId: '180_MAT3' } };
  const result = calculateWarPeaceBudget(war, '276', territories, '056', { nations: relocated, gameMode: 'WW2_1934' });
  assert.equal(result.capitalMainlandControlled, true);
  assert.equal(result.canDemandTerritory, true);
  assert.equal(result.canFullAnnexUnconditionally, false);
  assert.ok(!result.enemyMainlandTerritoryIds.includes('180_MAT3'));
});
