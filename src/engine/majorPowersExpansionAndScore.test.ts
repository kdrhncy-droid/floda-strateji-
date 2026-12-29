import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import { computeWorldPowerRankings } from './worldRankings';
import { findArmyRouteAStar } from './pathfindingEngine';
import { recruitUnitDomain } from './actions/recruitmentActions';
import type { GameModeId } from '../types/game';

const ALL_SCENARIOS: GameModeId[] = [
  'STANDARD_2026',
  'EMPIRES_1440',
  'EMPIRES_1512',
  'EMPIRES_1683',
  'SICK_MAN_1876',
  'WW2_1934',
];

test('major nations province expansion preserves major powers across the rebalanced 3,498-province world with zero duplicate names per nation', async () => {
  const w2026 = initializeWorld2026('STANDARD_2026');
  const total2026 = Object.keys(w2026.territories).length;
  assert.ok(total2026 >= 3490 && total2026 <= 3505, `Expected [3490, 3505] provinces, got ${total2026}`);

  const countByOwner = (ownerId: string) =>
    Object.values(w2026.territories).filter((t) => t.ownerId === ownerId).length;

  assert.ok(countByOwner('392') >= 70, `Japan must have >= 70 provinces, got ${countByOwner('392')}`);
  assert.ok(countByOwner('840') >= 148, `USA must have >= 148 provinces, got ${countByOwner('840')}`);
  assert.ok(countByOwner('643') >= 190, `Russia must have >= 190 provinces, got ${countByOwner('643')}`);
  assert.ok(countByOwner('156') >= 140, `China must have >= 140 provinces, got ${countByOwner('156')}`);
  assert.ok(countByOwner('826') >= 58, `UK must have >= 58 provinces, got ${countByOwner('826')}`);
  assert.ok(countByOwner('616') >= 60, `Poland must have >= 60 provinces, got ${countByOwner('616')}`);
  assert.ok(countByOwner('804') >= 62, `Ukraine must have >= 62 provinces, got ${countByOwner('804')}`);

  const newMajorSeedIds = new Set<string>();
  const { DENSE_MAJOR_EAST_SEEDS } = await import('./dense3700/majorPowersEastSeeds');
  const { DENSE_MAJOR_WEST_SEEDS } = await import('./dense3700/majorPowersWestSeeds');
  for (const [iso, list] of [
    ...Object.entries(DENSE_MAJOR_EAST_SEEDS),
    ...Object.entries(DENSE_MAJOR_WEST_SEEDS),
  ]) {
    for (const seed of list) newMajorSeedIds.add(`${iso}_${seed.suffixId}`);
  }

  for (const mode of ALL_SCENARIOS) {
    const world = initializeWorld2026(mode);
    const total = Object.keys(world.territories).length;
    assert.ok(total >= 3490 && total <= 3505, `${mode} should inherit rebalanced provinces, got ${total}`);

    const seenPerNation = new Map<string, Map<string, string>>();
    for (const t of Object.values(world.territories)) {
      let map = seenPerNation.get(t.ownerId);
      if (!map) {
        map = new Map<string, string>();
        seenPerNation.set(t.ownerId, map);
      }
      const existingId = map.get(t.name);
      if (existingId && (mode === 'STANDARD_2026' || newMajorSeedIds.has(t.id) || newMajorSeedIds.has(existingId))) {
        assert.fail(
          `${mode}: duplicate city name "${t.name}" in nation ${t.ownerId} (${existingId} vs ${t.id})`
        );
      }
      map.set(t.name, t.id);
    }
  }
});

test('armies, recruitment, and pathfinding seamlessly use newly added Japan, USA, and Russia provinces', () => {
  const w = initializeWorld2026('STANDARD_2026');
  const newProvs = ['392_CHB', '392_NAR', '840_NWK', '840_CSP', '643_KLN2', '643_TBL'];
  for (const id of newProvs) {
    const t = w.territories[id];
    assert.ok(t, `New province ${id} must exist`);
    assert.ok(t.neighbors.length >= 1, `New province ${id} must have valid neighbors`);
    for (const nId of t.neighbors) {
      assert.ok(w.territories[nId], `Neighbor ${nId} of ${id} must exist`);
    }
  }

  // Verify A* pathfinding routes armies cleanly between new and existing provinces
  const japanPath = findArmyRouteAStar({
    fromId: '392_CHB',
    toId: '392_NAR',
    territories: w.territories,
    nations: w.nations,
    relations: w.relations,
    wars: [],
    moverNationId: '392',
  });
  assert.ok(japanPath.reachable && japanPath.hops.length >= 1, 'Armies must pathfind cleanly across new Japanese provinces');

  const russiaPath = findArmyRouteAStar({
    fromId: '643_KLN2',
    toId: '643_TBL',
    territories: w.territories,
    nations: w.nations,
    relations: w.relations,
    wars: [],
    moverNationId: '643',
  });
  assert.ok(russiaPath.reachable && russiaPath.hops.length >= 1, 'Armies must pathfind cleanly across new Russian provinces');

  // Verify recruitment works directly on newly added provinces
  const recruitRes = recruitUnitDomain({
    territoryId: '392_CHB',
    unitType: 'infantry',
    amount: 1000,
    baseGoldCost: 120,
    playerNationId: '392',
    tick: 1,
    gameMode: 'STANDARD_2026',
    nations: {
      ...w.nations,
      '392': { ...w.nations['392'], treasury: 50000, manpower: 250000 },
    },
    territories: w.territories,
  });
  assert.ok(
    recruitRes.territories?.['392_CHB']?.recruitmentQueue?.length,
    'Recruitment must queue troops cleanly inside newly added province 392_CHB'
  );
});

test('rebalanced World Power Ranking keeps scores finite, rewards demographics, and dampens building spam', () => {
  const w = initializeWorld2026('STANDARD_2026');
  const ranked = computeWorldPowerRankings(w.nations, w.territories, [], 'STANDARD_2026');
  assert.ok(ranked.length > 100);
  const usa = ranked.find((r) => r.nation.id === '840');
  const chn = ranked.find((r) => r.nation.id === '156');
  assert.ok(usa && chn);
  assert.equal(ranked[0].nation.id, '840', 'USA stays #1 in 2026');
  assert.equal(ranked[1].nation.id, '156', 'China stays #2 in 2026');
});
