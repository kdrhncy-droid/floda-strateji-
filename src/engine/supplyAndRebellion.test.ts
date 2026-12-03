import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, Nation, StationedArmy, Territory } from '../types/game';
import {
  advanceDailySupplyLineCounters,
  canTraverseSupplyThroughTerritory,
  computeNationSupplyNetwork,
} from './supplyLineEngine';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

/**
 * v1.7.0 Ülkesiz İsyan Sistemi × İkmal: a rebel-held province (owner unchanged, `rebelHeld: true`,
 * garrison = rebel militia) is physically out of the state's hands.
 *   - it is never a supply root (capital/port captured by rebels stops supplying),
 *   - no supply wagons pass through it (corridor cut),
 *   - the owner's suppression army besieging it is fed from an adjacent supplied province,
 *   - the rebel militia itself neither draws from nor starves from the owner's network.
 */
const A = 'A';
const B = 'B';

function mkLine(opts: { rebelIds?: string[] } = {}): Record<string, Territory> {
  const rebel = new Set(opts.rebelIds ?? []);
  const mk = (id: string, neighbors: string[], extra: Partial<Territory> = {}) =>
    mkFaz3Territory(id, {
      ownerId: A,
      coreOwnerId: A,
      garrison: 4000,
      units: { infantry: 4000, armor: 0, airDrone: 0 },
      neighbors,
      buildings: { factory: 0, barracks: 1, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0 },
      ...(rebel.has(id) ? { rebelHeld: true, rebelHeldSinceTick: 10, garrison: 6000, units: { infantry: 6000, armor: 0, airDrone: 0 } } : {}),
      ...extra,
    });
  return {
    A1: mk('A1', ['A2'], { isCapital: true }),
    A2: mk('A2', ['A1', 'A3']),
    A3: mk('A3', ['A2']),
  };
}

const nations: Record<string, Nation> = {
  [A]: mkFaz3Nation(A, { name: 'Devlet A', capitalTerritoryId: 'A1' }),
  [B]: mkFaz3Nation(B, { name: 'Devlet B', capitalTerritoryId: 'B1' }),
};

const war: ActiveWar = {
  id: 'w_ab',
  name: 'A - B Savaşı',
  attackerId: A,
  defenderId: B,
  attackers: [A],
  defenders: [B],
  startedTick: 0,
  attackerWarScore: 0,
  casualtiesAttacker: 0,
  casualtiesDefender: 0,
};

test('İkmal × isyan: a rebel-held capital is never a supply root; the network falls back to the best remaining province', () => {
  const territories = mkLine({ rebelIds: ['A1'] });
  const net = computeNationSupplyNetwork({ nationId: A, territories, nations, relations: {}, wars: [] });
  assert.ok(!net.suppliedTerritoryIds.has('A1'), 'rebel-held capital is not supplied');
  assert.ok(!net.supplyRootIds.includes('A1'), 'rebel-held capital is not a root');
  assert.deepEqual(net.supplyRootIds, ['A2'], 'emergency HQ fallback picks the highest-garrison loyal province');
  assert.ok(net.suppliedTerritoryIds.has('A2') && net.suppliedTerritoryIds.has('A3'), 'the loyal remainder is still supplied');
  // control: without the rebellion the capital is the root
  const calm = computeNationSupplyNetwork({ nationId: A, territories: mkLine(), nations, relations: {}, wars: [] });
  assert.deepEqual(calm.supplyRootIds, ['A1']);
  assert.equal(calm.suppliedTerritoryIds.size, 3);
});

test('İkmal × isyan: no supply passes through a rebel-held province — the corridor behind it is cut', () => {
  const territories = mkLine({ rebelIds: ['A2'] });
  assert.equal(
    canTraverseSupplyThroughTerritory({ nationId: A, territory: territories.A2, nations, relations: {}, wars: [] }),
    false,
    'even the legal owner cannot trace supply through a rebel-held province'
  );
  assert.equal(
    canTraverseSupplyThroughTerritory({ nationId: A, territory: territories.A3, nations, relations: {}, wars: [] }),
    true,
    'loyal own territory remains traversable'
  );
  const net = computeNationSupplyNetwork({ nationId: A, territories, nations, relations: {}, wars: [] });
  assert.ok(net.suppliedTerritoryIds.has('A1'));
  assert.ok(!net.suppliedTerritoryIds.has('A2'));
  assert.ok(!net.suppliedTerritoryIds.has('A3'), 'A3 is behind the rebel-held corridor and is now cut off');
});

test('İkmal × isyan: the owner besieging its rebel-held province is fed from the adjacent supplied province; the rebel militia does not starve from the owner’s network', () => {
  const territories = mkLine({ rebelIds: ['A2'] });
  const siegeArmy: StationedArmy = { id: 'st_siege', ownerId: A, troops: 5000, units: { infantry: 5000, armor: 0, airDrone: 0 } };
  const foreignArmy: StationedArmy = { id: 'st_foreign', ownerId: B, troops: 2000, units: { infantry: 2000, armor: 0, airDrone: 0 } };
  territories.A2 = { ...territories.A2, stationedArmies: [siegeArmy, foreignArmy] };

  let current = territories;
  for (let day = 0; day < 12; day++) {
    // far beyond the 5-day grace: an unsupplied army at war would be starving and losing troops by now
    current = advanceDailySupplyLineCounters({
      territories: current,
      nations,
      relations: {},
      wars: [war],
      seaArmies: [],
      playerNationId: A,
    }).territories;
  }

  const a2 = current.A2;
  const siege = a2.stationedArmies!.find((s) => s.id === 'st_siege')!;
  assert.equal(siege.troops, 5000, 'the suppression army loses no troops while a friendly neighbour (A1) is supplied');
  assert.ok(!siege.unsuppliedDays, `siege army never counted as cut off (unsuppliedDays=${siege.unsuppliedDays})`);
  const foreign = a2.stationedArmies!.find((s) => s.id === 'st_foreign')!;
  assert.ok((foreign.unsuppliedDays ?? 0) >= 12, 'a foreign army in the rebel-held province is cut off as usual');
  assert.equal(a2.garrison, 6000, 'the rebel militia is not attrited by the legal owner’s supply status');
  assert.ok(!a2.unsuppliedDays, 'rebel-held province keeps a clean supply counter');
});

test('İkmal × isyan: with no supplied neighbour the besieging army IS cut off (sieges must be supported)', () => {
  const territories = mkLine({ rebelIds: ['A1', 'A2'] }); // capital + corridor rebel-held → A3 alone is the HQ, not adjacent to A2? A3 neighbours A2 only
  const siegeArmy: StationedArmy = { id: 'st_siege', ownerId: A, troops: 5000, units: { infantry: 5000, armor: 0, airDrone: 0 } };
  territories.A2 = { ...territories.A2, stationedArmies: [siegeArmy] };
  const res = advanceDailySupplyLineCounters({
    territories,
    nations,
    relations: {},
    wars: [],
    seaArmies: [],
    playerNationId: A,
  });
  const siege = res.territories.A2.stationedArmies!.find((s) => s.id === 'st_siege')!;
  // A3 (fallback HQ) is supplied and adjacent to A2 → still fed. Remove the adjacency and it must starve.
  assert.ok(!siege.unsuppliedDays, 'fed from adjacent fallback HQ A3');
  const isolated = mkLine({ rebelIds: ['A1', 'A2'] });
  isolated.A3 = { ...isolated.A3, neighbors: [] }; // no link at all
  isolated.A2 = { ...isolated.A2, neighbors: ['A1'], stationedArmies: [siegeArmy] };
  isolated.A1 = { ...isolated.A1, neighbors: ['A2'] };
  const res2 = advanceDailySupplyLineCounters({
    territories: isolated,
    nations,
    relations: {},
    wars: [],
    seaArmies: [],
    playerNationId: A,
  });
  const siege2 = res2.territories.A2.stationedArmies!.find((s) => s.id === 'st_siege')!;
  assert.equal(siege2.unsuppliedDays, 1, 'no supplied neighbour → cut off counter starts');
});
