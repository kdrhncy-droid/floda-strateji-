import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePlayerAiCommander } from '../playerAiCommander';
import { evaluateWartimeAiOperations } from './aiWartimeOperations';
import { computePlayerFrontTheaters } from './playerCommanderTheaters';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import type { ActiveWar, Nation, Territory } from '../../types/game';

/**
 * Builds a realistic East-West empire layout (like Anatolia + Balkans + Caucasus):
 *   WE1(25,40) -- W1(27,40) -- W2(29,40) -- MID(33,39) -- E2(38,39) -- E1(41,39) -- EE1(44,39)
 *   WE2(25,38) -- W3(27,38) -- W2(29,40)                   E2(38,39) -- E3(41,37) -- EE2(44,37)
 * West theater is at lon ~25-27, East theater is at lon ~41-44 (~14 degrees apart).
 */
function buildTwoFrontWorld(opts?: {
  westFriendly?: number;
  eastFriendly?: number;
  centerFriendly?: number;
  westEnemy?: number;
  eastEnemy?: number;
  eastSiegeTroops?: number;
}): {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
} {
  const {
    westFriendly = 40_000,
    eastFriendly = 40_000,
    centerFriendly = 0,
    westEnemy = 18_000,
    eastEnemy = 18_000,
    eastSiegeTroops = 0,
  } = opts || {};

  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Türkiye', capitalTerritoryId: 'MID', manpower: 200_000 }),
    WEST: mkFaz3Nation('WEST', { name: 'Batı Birliği', capitalTerritoryId: 'WE1', manpower: 100_000 }),
    EAST: mkFaz3Nation('EAST', { name: 'Doğu Birliği', capitalTerritoryId: 'EE1', manpower: 100_000 }),
  };

  const territories: Record<string, Territory> = {
    WE1: mkFaz3Territory('WE1', {
      ownerId: 'WEST',
      isCapital: true,
      garrison: westEnemy,
      neighbors: ['W1', 'WE2'],
      centroid: [25, 40],
    }),
    WE2: mkFaz3Territory('WE2', {
      ownerId: 'WEST',
      garrison: westEnemy,
      neighbors: ['W3', 'WE1'],
      centroid: [25, 38],
    }),
    W1: mkFaz3Territory('W1', {
      ownerId: 'TUR',
      garrison: westFriendly,
      neighbors: ['WE1', 'W2', 'W3'],
      centroid: [27, 40],
    }),
    W3: mkFaz3Territory('W3', {
      ownerId: 'TUR',
      garrison: westFriendly,
      neighbors: ['WE2', 'W2', 'W1'],
      centroid: [27, 38],
    }),
    W2: mkFaz3Territory('W2', {
      ownerId: 'TUR',
      garrison: 0,
      neighbors: ['W1', 'W3', 'MID'],
      centroid: [29.5, 39],
    }),
    MID: mkFaz3Territory('MID', {
      ownerId: 'TUR',
      isCapital: true,
      garrison: centerFriendly,
      neighbors: ['W2', 'E2'],
      centroid: [33.5, 39],
    }),
    E2: mkFaz3Territory('E2', {
      ownerId: 'TUR',
      garrison: 0,
      neighbors: ['MID', 'E1', 'E3'],
      centroid: [38, 39],
    }),
    E1: mkFaz3Territory('E1', {
      ownerId: 'TUR',
      garrison: eastFriendly,
      neighbors: ['E2', 'E3', 'EE1'],
      centroid: [41, 40],
      ...(eastSiegeTroops > 0
        ? {
            siege: {
              territoryId: 'E1',
              attackerId: 'EAST',
              defenderId: 'TUR',
              attackerTroops: eastSiegeTroops,
              attackerUnits: { infantry: eastSiegeTroops, armor: 0, airDrone: 0 },
              progress: 35,
              wallIntegrity: 70,
              startedTick: 1,
            },
          }
        : {}),
    }),
    E3: mkFaz3Territory('E3', {
      ownerId: 'TUR',
      garrison: eastFriendly,
      neighbors: ['E2', 'E1', 'EE2'],
      centroid: [41, 38],
    }),
    EE1: mkFaz3Territory('EE1', {
      ownerId: 'EAST',
      isCapital: true,
      garrison: eastEnemy,
      neighbors: ['E1', 'EE2'],
      centroid: [44, 40],
    }),
    EE2: mkFaz3Territory('EE2', {
      ownerId: 'EAST',
      garrison: eastEnemy,
      neighbors: ['E3', 'EE1'],
      centroid: [44, 38],
    }),
  };

  const wars: ActiveWar[] = [
    {
      id: 'w_west',
      name: 'Batı Savaşı',
      attackerId: 'TUR',
      defenderId: 'WEST',
      attackers: ['TUR'],
      defenders: ['WEST'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
    {
      id: 'w_east',
      name: 'Doğu Savaşı',
      attackerId: 'TUR',
      defenderId: 'EAST',
      attackers: ['TUR'],
      defenders: ['EAST'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  return { nations, territories, wars };
}

test('computePlayerFrontTheaters separates West and East fronts into two distinct theaters', () => {
  const { territories } = buildTwoFrontWorld();
  const plan = computePlayerFrontTheaters({
    playerNationId: 'TUR',
    playerTerrIds: ['W1', 'W3', 'W2', 'MID', 'E2', 'E1', 'E3'],
    workingTerritories: territories,
    enemyIds: new Set(['WEST', 'EAST']),
    primaryEnemyIds: new Set(['WEST', 'EAST']),
    hasPrimaryEnemiesRemaining: true,
    battleMap: new Map(),
    movements: [],
  });

  assert.equal(plan.theaters.length, 2, 'West and East fronts must be clustered into 2 distinct theaters');
  const westThId = plan.getTheaterId('W1');
  const eastThId = plan.getTheaterId('E1');
  assert.ok(westThId !== undefined && eastThId !== undefined);
  assert.notEqual(westThId, eastThId, 'West and East provinces must belong to different theaters');
  assert.equal(plan.getTheaterId('W3'), westThId);
  assert.equal(plan.getTheaterId('E3'), eastThId);
});

test('Player AI Commander fights BOTH West and East fronts simultaneously without pulling West armies to East', () => {
  const { nations, territories, wars } = buildTwoFrontWorld({
    westFriendly: 45_000,
    eastFriendly: 45_000,
    westEnemy: 18_000,
    eastEnemy: 18_000,
  });

  const res = evaluatePlayerAiCommander({
    tick: 20,
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars,
    battles: [],
    movements: [],
    stance: 'BALANCED',
  });

  assert.ok(res, 'AI Commander should issue multi-front offensive orders');
  const westAttacks = res.newMovements.filter(
    (m) => m.isAttack && (m.finalDestinationId === 'WE1' || m.finalDestinationId === 'WE2')
  );
  const eastAttacks = res.newMovements.filter(
    (m) => m.isAttack && (m.finalDestinationId === 'EE1' || m.finalDestinationId === 'EE2')
  );
  assert.ok(westAttacks.length >= 1, 'West front armies must attack West enemies');
  assert.ok(eastAttacks.length >= 1, 'East front armies must attack East enemies simultaneously');

  // Verify NO West army marched toward East or vice versa
  const crossTheaterPull = res.newMovements.some(
    (m) =>
      ((m.fromTerritoryId === 'W1' || m.fromTerritoryId === 'W3') &&
        (m.finalDestinationId === 'E1' || m.finalDestinationId === 'E3' || m.finalDestinationId === 'EE1')) ||
      ((m.fromTerritoryId === 'E1' || m.fromTerritoryId === 'E3') &&
        (m.finalDestinationId === 'W1' || m.finalDestinationId === 'W3' || m.finalDestinationId === 'WE1'))
  );
  assert.equal(crossTheaterPull, false, 'Armies must NEVER cross-pull from West to East while their own front has enemies');
});

test('An East Front siege NEVER pulls a West Front army across the country while West still has enemies', () => {
  const { nations, territories, wars } = buildTwoFrontWorld({
    westFriendly: 50_000,
    eastFriendly: 0,
    westEnemy: 22_000,
    eastEnemy: 10_000,
    eastSiegeTroops: 3_500,
  });
  // Put a local East reserve on E3 (40K) so East can relieve itself without touching West
  territories.E3.garrison = 40_000;
  territories.E3.units = { infantry: 40_000, armor: 0, airDrone: 0 };

  const res = evaluatePlayerAiCommander({
    tick: 25,
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars,
    battles: [],
    movements: [],
    stance: 'BALANCED',
  });

  assert.ok(res);
  // Relief for E1 must come from East theater (E3), NOT from West (W1/W3)
  const reliefToE1 = res.newMovements.filter((m) => m.finalDestinationId === 'E1');
  assert.ok(reliefToE1.length >= 1, 'East theater should relieve besieged E1');
  for (const mv of reliefToE1) {
    assert.equal(mv.fromTerritoryId, 'E3', 'Relief must come from local East theater E3, never West');
    // Proportional relief: a 40K army shouldn't abandon its entire stack to clear a 3.5K siege!
    assert.ok(mv.troops < 25_000, `Expected proportional relief detachment (<25K) from 40K stack, got ${mv.troops}`);
  }
  // West armies must NOT be yanked toward East
  const westPulledEast = res.newMovements.some(
    (m) => (m.fromTerritoryId === 'W1' || m.fromTerritoryId === 'W3') && m.finalDestinationId === 'E1'
  );
  assert.equal(westPulledEast, false, 'West armies must stay locked on the West front');
});

test('A single 400K central mega-stack splits proportionally to BOTH West and East theaters instead of dumping 100% to one side', () => {
  const { nations, territories, wars } = buildTwoFrontWorld({
    westFriendly: 0,
    eastFriendly: 0,
    centerFriendly: 400_000,
    westEnemy: 20_000,
    eastEnemy: 20_000,
  });

  const res = evaluatePlayerAiCommander({
    tick: 30,
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars,
    battles: [],
    movements: [],
    stance: 'BALANCED',
  });

  assert.ok(res, 'AI Commander should dispatch split columns from 400K central army');
  const goingWest = res.newMovements.filter(
    (m) => m.fromTerritoryId === 'MID' && (m.finalDestinationId === 'W1' || m.finalDestinationId === 'W3' || m.finalDestinationId === 'WE1' || m.finalDestinationId === 'WE2')
  );
  const goingEast = res.newMovements.filter(
    (m) => m.fromTerritoryId === 'MID' && (m.finalDestinationId === 'E1' || m.finalDestinationId === 'E3' || m.finalDestinationId === 'EE1' || m.finalDestinationId === 'EE2')
  );
  const westTroops = goingWest.reduce((s, m) => s + m.troops, 0);
  const eastTroops = goingEast.reduce((s, m) => s + m.troops, 0);

  assert.ok(westTroops >= 100_000, `Expected substantial column (>=100K) sent West, got ${westTroops}`);
  assert.ok(eastTroops >= 100_000, `Expected substantial column (>=100K) sent East, got ${eastTroops}`);
});

test('Rear reserves near West stay on West front even when East has slightly fewer troops (no garrison-term oscillator)', () => {
  const { nations, territories, wars } = buildTwoFrontWorld({
    westFriendly: 60_000,
    eastFriendly: 5_000,
    westEnemy: 55_000,
    eastEnemy: 20_000,
  });
  // Place a 30K reserve right behind West front (W2) and another 30K reserve right behind East front (E2)
  territories.W2.garrison = 30_000;
  territories.W2.units = { infantry: 30_000, armor: 0, airDrone: 0 };
  territories.E2.garrison = 30_000;
  territories.E2.units = { infantry: 30_000, armor: 0, airDrone: 0 };

  const res = evaluatePlayerAiCommander({
    tick: 35,
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars,
    battles: [],
    movements: [],
    stance: 'BALANCED',
  });

  assert.ok(res);
  const w2Move = res.newMovements.find((m) => m.fromTerritoryId === 'W2');
  const e2Move = res.newMovements.find((m) => m.fromTerritoryId === 'E2');
  assert.ok(w2Move, 'W2 reserve should advance to West front');
  assert.ok(
    ['W1', 'W3', 'WE1', 'WE2'].includes(w2Move!.finalDestinationId || w2Move!.toTerritoryId),
    `W2 reserve must advance to West front, not oscillate to East (got ${w2Move!.finalDestinationId})`
  );
  assert.ok(e2Move, 'E2 reserve should advance to East front');
  assert.ok(
    ['E1', 'E3', 'EE1', 'EE2'].includes(e2Move!.finalDestinationId || e2Move!.toTerritoryId),
    `E2 reserve must advance to East front, not oscillate to West (got ${e2Move!.finalDestinationId})`
  );
});

test('Major enemy AI states do NOT spam tiny 1,500-soldier micro-armies into empty player provinces', () => {
  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Türkiye', capitalTerritoryId: 'P1', treasury: 500, manpower: 500 }),
    ENM: mkFaz3Nation('ENM', { name: 'Büyük Düşman', capitalTerritoryId: 'E_MAIN', treasury: 500, manpower: 500 }),
  };
  // ENM has 65,000 total troops (63,500 in E_MAIN + a tiny 1,500 sliver on border E_TINY next to empty P2).
  // TUR has 5 provinces so this is a real war (not mop-up).
  const territories: Record<string, Territory> = {
    P1: mkFaz3Territory('P1', { ownerId: 'TUR', isCapital: true, garrison: 20_000, neighbors: ['P2', 'P3'], centroid: [30, 39] }),
    P2: mkFaz3Territory('P2', { ownerId: 'TUR', garrison: 0, neighbors: ['P1', 'E_TINY'], centroid: [32, 39] }),
    P3: mkFaz3Territory('P3', { ownerId: 'TUR', garrison: 10_000, neighbors: ['P1', 'P4'], centroid: [28, 39] }),
    P4: mkFaz3Territory('P4', { ownerId: 'TUR', garrison: 10_000, neighbors: ['P3', 'P5'], centroid: [27, 39] }),
    P5: mkFaz3Territory('P5', { ownerId: 'TUR', garrison: 10_000, neighbors: ['P4'], centroid: [26, 39] }),
    E_TINY: mkFaz3Territory('E_TINY', { ownerId: 'ENM', garrison: 1_500, neighbors: ['P2', 'E_MAIN'], centroid: [34, 39] }),
    E_MAIN: mkFaz3Territory('E_MAIN', { ownerId: 'ENM', isCapital: true, garrison: 63_500, neighbors: ['E_TINY', 'E_REAR'], centroid: [36, 39] }),
    E_REAR: mkFaz3Territory('E_REAR', { ownerId: 'ENM', garrison: 1_800, neighbors: ['E_MAIN'], centroid: [38, 39] }),
  };
  const wars: ActiveWar[] = [
    {
      id: 'w_micro',
      name: 'Micro Raid Test',
      attackerId: 'ENM',
      defenderId: 'TUR',
      attackers: ['ENM'],
      defenders: ['TUR'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const res = evaluateWartimeAiOperations({
    nextTick: 15,
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    aiAggressiveness: 'NORMAL',
  });

  const tinyRaid = (res?.newMovements || []).find(
    (m) => m.ownerId === 'ENM' && m.fromTerritoryId === 'E_TINY' && m.troops < 3_000
  );
  assert.equal(tinyRaid, undefined, 'Major 65K AI nation must NOT launch 1,500-soldier mosquito raids into empty player tiles');
});
