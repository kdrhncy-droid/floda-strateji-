import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePlayerAiCommander } from '../playerAiCommander';
import { assignAutoMergeOrders } from './armyConsolidationAI';
import { evaluateWartimeAiOperations } from './aiWartimeOperations';
import { computeGameTick } from '../tickEngine';
import { DEFAULT_GAME_SETTINGS } from '../gameSettings';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import type { ActiveWar, Nation, Territory } from '../../types/game';

test('Player AI Commander gathers & merges scattered 0.2K (200-troop) remnants into main frontline stack during war', () => {
  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Osmanlı', capitalTerritoryId: 'MAIN', manpower: 50_000 }),
    ENM: mkFaz3Nation('ENM', { name: 'Düşman', capitalTerritoryId: 'E1', manpower: 50_000 }),
  };
  const territories: Record<string, Territory> = {
    MAIN: mkFaz3Territory('MAIN', {
      ownerId: 'TUR',
      isCapital: true,
      garrison: 5_000,
      units: { infantry: 5_000, armor: 0, airDrone: 0 },
      neighbors: ['R1', 'R2', 'E1'],
      centroid: [30, 39],
    }),
    R1: mkFaz3Territory('R1', {
      ownerId: 'TUR',
      garrison: 200,
      units: { infantry: 200, armor: 0, airDrone: 0 },
      neighbors: ['MAIN'],
      centroid: [29, 39],
    }),
    R2: mkFaz3Territory('R2', {
      ownerId: 'TUR',
      garrison: 180,
      units: { infantry: 180, armor: 0, airDrone: 0 },
      neighbors: ['MAIN'],
      centroid: [29.5, 38.5],
    }),
    E1: mkFaz3Territory('E1', {
      ownerId: 'ENM',
      isCapital: true,
      garrison: 10_000,
      units: { infantry: 10_000, armor: 0, airDrone: 0 },
      neighbors: ['MAIN'],
      centroid: [31, 39],
    }),
  };
  const wars: ActiveWar[] = [
    {
      id: 'w_rem',
      name: 'Test War',
      attackerId: 'TUR',
      defenderId: 'ENM',
      attackers: ['TUR'],
      defenders: ['ENM'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const res = evaluatePlayerAiCommander({
    tick: 15,
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars,
    battles: [],
    movements: [],
    stance: 'BALANCED',
  });

  assert.ok(res, 'AI Commander must issue consolidation orders for 0.2K remnants');
  const mergeMoves = res.newMovements.filter((m) => m.aiMergeIntent && m.mergeOnArrival);
  assert.equal(mergeMoves.length, 2, 'Both 200-troop and 180-troop remnants must march to MAIN');
  for (const mv of mergeMoves) {
    assert.equal(mv.finalDestinationId, 'MAIN');
    assert.equal(mv.isAttack, false);
  }
  assert.equal(res.updatedTerritories.R1.garrison, 0);
  assert.equal(res.updatedTerritories.R2.garrison, 0);
});

test('Player AI Commander gathers 0.2K remnants & merges same-province splinters during peacetime via computeGameTick', () => {
  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Osmanlı', capitalTerritoryId: 'CAP', manpower: 20_000 }),
  };
  const territories: Record<string, Territory> = {
    CAP: mkFaz3Territory('CAP', {
      ownerId: 'TUR',
      isCapital: true,
      garrison: 600,
      units: { infantry: 600, armor: 0, airDrone: 0 },
      ownArmies: [
        { id: 's1', troops: 400, units: { infantry: 400, armor: 0, airDrone: 0 } },
        { id: 's2', troops: 200, units: { infantry: 200, armor: 0, airDrone: 0 } },
      ],
      neighbors: ['TINY'],
      centroid: [30, 39],
    }),
    TINY: mkFaz3Territory('TINY', {
      ownerId: 'TUR',
      garrison: 200,
      units: { infantry: 200, armor: 0, airDrone: 0 },
      neighbors: ['CAP'],
      centroid: [31, 39],
    }),
  };

  // Day wrap triggers peacetime Player AI Commander
  const day1 = computeGameTick({
    tick: 10,
    hour: 22,
    hoursStep: 4,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    aiCommanderEnabled: true,
    settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 },
  });

  // Same-province split in CAP merged into single stack, and TINY (200) dispatched to CAP
  assert.equal(day1.territories.CAP.ownArmies, undefined, 'Split stacks in CAP should merge into a single stack');
  assert.equal(day1.territories.CAP.garrison, 600);
  assert.equal(day1.territories.TINY.garrison, 0);
  const mv = day1.movements.find((m) => m.fromTerritoryId === 'TINY' && m.toTerritoryId === 'CAP');
  assert.ok(mv && mv.mergeOnArrival && mv.troops === 200, '200-troop remnant should march with mergeOnArrival');

  // Arrival completes -> 600 + 200 = 800 in a single clean stack!
  const arrived = computeGameTick({
    tick: 11,
    hour: 4,
    hoursStep: 4,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'TUR',
    nations: day1.nations,
    territories: day1.territories,
    relations: day1.relations,
    wars: [],
    battles: [],
    movements: day1.movements.map((m) => ({ ...m, progress: 99 })),
    seaArmies: [],
    newsEvents: [],
    aiCommanderEnabled: true,
    settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 },
  });

  assert.equal(arrived.movements.length, 0);
  assert.equal(arrived.territories.CAP.garrison, 800);
  assert.equal(arrived.territories.CAP.ownArmies, undefined, 'Merged remnant should collapse cleanly into CAP main stack');
});

test('Player AI Commander unlocks tiny <350 recovering retreat remnant when manpower is exhausted, but rests when manpower is ample', () => {
  const mkTerrs = (): Record<string, Territory> => ({
    MAIN: mkFaz3Territory('MAIN', {
      ownerId: 'TUR',
      isCapital: true,
      garrison: 4_000,
      units: { infantry: 4_000, armor: 0, airDrone: 0 },
      neighbors: ['RET'],
      centroid: [30, 39],
    }),
    RET: mkFaz3Territory('RET', {
      ownerId: 'TUR',
      garrison: 200,
      units: { infantry: 200, armor: 0, airDrone: 0 },
      ownArmies: [
        {
          id: 'ret_1',
          name: 'Ricat Alayı',
          troops: 200,
          units: { infantry: 200, armor: 0, airDrone: 0 },
          recoverTargetTroops: 800,
        },
      ],
      neighbors: ['MAIN'],
      centroid: [31, 39],
    }),
  });

  // With plenty of manpower, recovering stack stays resting
  const ampleRes = evaluatePlayerAiCommander({
    tick: 20,
    playerNationId: 'TUR',
    nations: { TUR: mkFaz3Nation('TUR', { capitalTerritoryId: 'MAIN', manpower: 50_000 }) },
    territories: mkTerrs(),
    relations: {},
    wars: [],
    battles: [],
    movements: [],
  });
  assert.equal(ampleRes, null, 'Healthy recovering remnant should rest while manpower is available');

  // With exhausted manpower (< 1,500), stuck 200-troop remnant merges into MAIN
  const dryRes = evaluatePlayerAiCommander({
    tick: 20,
    playerNationId: 'TUR',
    nations: { TUR: mkFaz3Nation('TUR', { capitalTerritoryId: 'MAIN', manpower: 400 }) },
    territories: mkTerrs(),
    relations: {},
    wars: [],
    battles: [],
    movements: [],
  });
  assert.ok(
    dryRes?.newMovements.some((m) => m.fromTerritoryId === 'RET' && m.finalDestinationId === 'MAIN' && m.troops === 200),
    'Stuck 200-troop recovery remnant must merge into MAIN when manpower is exhausted'
  );
});

test('AI nations pull helpless 0.2K (200-troop) frontline slivers into nearest main army instead of freezing behind stay-behind floor', () => {
  const main = mkFaz3Territory('M1', {
    ownerId: 'AAA',
    garrison: 25_000,
    neighbors: ['S1', 'E1'],
    centroid: [30, 39],
  });
  const sliver = mkFaz3Territory('S1', {
    ownerId: 'AAA',
    garrison: 200,
    neighbors: ['M1', 'E1'],
    centroid: [30.5, 39],
    ownArmies: [{ id: 'sliv', troops: 200, units: { infantry: 200, armor: 0, airDrone: 0 } }],
  });
  const enemy = mkFaz3Territory('E1', {
    ownerId: 'ENM',
    garrison: 8_000,
    neighbors: ['M1', 'S1'],
    centroid: [31, 39],
  });
  const territories = { M1: main, S1: sliver, E1: enemy };
  const nations = { AAA: mkFaz3Nation('AAA'), ENM: mkFaz3Nation('ENM') };
  const written: Territory[] = [];

  const result = assignAutoMergeOrders({
    tick: 50,
    territories,
    nations,
    movements: [],
    relations: {},
    wars: [
      {
        id: 'w_sliv',
        name: 'Frontline Sliver War',
        attackerId: 'ENM',
        defenderId: 'AAA',
        attackers: ['ENM'],
        defenders: ['AAA'],
        startedTick: 1,
        attackerWarScore: 0,
        casualtiesAttacker: 0,
        casualtiesDefender: 0,
      },
    ],
    humanNationIds: new Set(),
    writeTerritory: (t) => written.push(t),
  });

  const moved = result.newMovements.find((m) => m.fromTerritoryId === 'S1');
  assert.ok(moved, '200-troop frontline sliver must march to M1 instead of freezing');
  assert.equal(moved!.troops, 200);
  assert.equal(moved!.finalDestinationId, 'M1');
  assert.equal(written.find((t) => t.id === 'S1')?.garrison, 0);
});

test('REALISTIC wartime AI coordinates 2-province pincer assault against defended border city without suicidal solo attacks', () => {
  const nations: Record<string, Nation> = {
    AI: mkFaz3Nation('AI', { name: 'AI', capitalTerritoryId: 'A1', treasury: 500, manpower: 500 }),
    ENM: mkFaz3Nation('ENM', { name: 'ENM', capitalTerritoryId: 'E1', treasury: 500, manpower: 500 }),
    P: mkFaz3Nation('P', { name: 'P', capitalTerritoryId: 'P1' }),
  };
  // Each AI province has 4,200 troops (below 6,500 solo sortie threshold & below 5,000 * 1.04 alone),
  // but together they pool (4200 - 900) * 2 = 6,600 >= 5,000 * 1.08 = 5,400!
  // ENM has 5 provinces so isEnemyMopUp is FALSE.
  const territories: Record<string, Territory> = {
    A1: mkFaz3Territory('A1', { ownerId: 'AI', isCapital: true, garrison: 4_200, neighbors: ['E1'], centroid: [30, 39] }),
    A2: mkFaz3Territory('A2', { ownerId: 'AI', garrison: 4_200, neighbors: ['E1'], centroid: [30, 40] }),
    E1: mkFaz3Territory('E1', { ownerId: 'ENM', isCapital: true, garrison: 5_000, neighbors: ['A1', 'A2', 'E2'], centroid: [31, 39.5] }),
    E2: mkFaz3Territory('E2', { ownerId: 'ENM', garrison: 3_000, neighbors: ['E1', 'E3'], centroid: [32, 39.5] }),
    E3: mkFaz3Territory('E3', { ownerId: 'ENM', garrison: 3_000, neighbors: ['E2', 'E4'], centroid: [33, 39.5] }),
    E4: mkFaz3Territory('E4', { ownerId: 'ENM', garrison: 3_000, neighbors: ['E3', 'E5'], centroid: [34, 39.5] }),
    E5: mkFaz3Territory('E5', { ownerId: 'ENM', garrison: 3_000, neighbors: ['E4'], centroid: [35, 39.5] }),
    P1: mkFaz3Territory('P1', { ownerId: 'P', isCapital: true, garrison: 5_000, neighbors: [], centroid: [10, 10] }),
  };
  const wars: ActiveWar[] = [
    {
      id: 'w_pincer',
      name: 'Realistic Pincer War',
      attackerId: 'AI',
      defenderId: 'ENM',
      attackers: ['AI'],
      defenders: ['ENM'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const res = evaluateWartimeAiOperations({
    nextTick: 12,
    playerNationId: 'P',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    aiAggressiveness: 'REALISTIC',
    campaignDifficulty: 'REALISTIC',
  });

  const pincerMoves = (res?.newMovements || []).filter(
    (m) => m.ownerId === 'AI' && m.toTerritoryId === 'E1' && m.isAttack
  );
  assert.equal(pincerMoves.length, 2, 'Realistic AI must coordinate both bordering armies in a pincer attack');
  const totalSent = pincerMoves.reduce((s, m) => s + m.troops, 0);
  assert.ok(totalSent >= 5_400, `Expected coordinated pincer >= 5,400 troops, got ${totalSent}`);
});
