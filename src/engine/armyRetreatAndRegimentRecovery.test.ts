import test from 'node:test';
import assert from 'node:assert/strict';
import type { ArmyMovement, Nation, Territory } from '../types/game';
import {
  RETREAT_MAX_MANPOWER_SHARE_PER_DAY,
  RETREAT_MIN_SURVIVORS,
  applyRegimentRecoveryDay,
  computeRetreatRecoverTarget,
  computeRetreatSurvivorRatio,
  createRetreatMovement,
  findRetreatDestination,
} from './core/armyRetreatHelpers';
import { deductFromProvinceOwnArmy } from './core/separateArmiesHelpers';
import { computeGameTick } from './tickEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

const INF = { infantry: 1000, armor: 0, airDrone: 0 };

function retreatingMovement(overrides: Partial<ArmyMovement>): ArmyMovement {
  return {
    id: 'mv_ret',
    ownerId: 'TUR',
    fromTerritoryId: 'E1',
    toTerritoryId: 'P1',
    troops: 2000,
    units: { infantry: 2000, armor: 0, airDrone: 0 },
    progress: 0,
    isAttack: false,
    isRetreating: true,
    retreatOriginalTroops: 8000,
    retreatRecoverTarget: 4600,
    ...overrides,
  };
}

test('AoH3 ricat helpers: survivors stay within 20–25% and the regroup ceiling within 55–60%', () => {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  assert.ok(near(computeRetreatSurvivorRatio(0, 10000), 0.2));
  assert.ok(near(computeRetreatSurvivorRatio(1, 10000), 0.2));
  assert.ok(near(computeRetreatSurvivorRatio(10000, 10000), 0.25));
  assert.ok(near(computeRetreatSurvivorRatio(50000, 10000), 0.25));
  for (let lose = 0; lose <= 30000; lose += 1500) {
    const r = computeRetreatSurvivorRatio(lose, 12000);
    assert.ok(r >= 0.2 && r <= 0.25, `survivor ratio ${r} must be within 20–25%`);
  }
  const target = computeRetreatRecoverTarget(8000);
  assert.ok(target >= 0.55 * 8000 && target <= 0.6 * 8000, 'ceiling must be 55–60%');
  assert.equal(computeRetreatRecoverTarget(0), RETREAT_MIN_SURVIVORS);

  // createRetreatMovement refuses to spawn dust
  assert.equal(
    createRetreatMovement({
      beaten: { ownerId: 'TUR', troops: RETREAT_MIN_SURVIVORS - 1, units: INF, originalTroops: 1000 },
      destination: mkFaz3Territory('P1'),
      fromTerritoryId: 'E1',
      id: 'x',
    }),
    null
  );
  const mv = createRetreatMovement({
    beaten: { ownerId: 'TUR', troops: 1800, units: INF, originalTroops: 8000 },
    destination: mkFaz3Territory('P1'),
    fromTerritoryId: 'E1',
    id: 'mv_r',
  });
  assert.ok(mv);
  assert.equal(mv.isRetreating, true);
  assert.equal(mv.isAttack, false);
  assert.equal(mv.troops, 1800);
  assert.equal(mv.retreatOriginalTroops, 8000);
  assert.equal(mv.retreatRecoverTarget, 4600);
});

test('AoH3 ricat destination: origin → owned neighbour of the battle → capital → closest own, never besieged/occupied soil', () => {
  const nation = mkFaz3Nation('TUR', { capitalTerritoryId: 'CAP' });
  const territories: Record<string, Territory> = {
    ORIGIN: mkFaz3Territory('ORIGIN', { ownerId: 'TUR', centroid: [30, 39] }),
    BATTLE: mkFaz3Territory('BATTLE', {
      ownerId: 'BYZ',
      neighbors: ['NB_SIEGED', 'NB_OCCUPIED', 'NB_SAFE', 'NB_ENEMY'],
      centroid: [31, 39],
    }),
    NB_SIEGED: mkFaz3Territory('NB_SIEGED', {
      ownerId: 'TUR',
      centroid: [31.05, 39],
      siege: { territoryId: 'NB_SIEGED', attackerId: 'BYZ', defenderId: 'TUR', attackerTroops: 9000, progress: 10, wallIntegrity: 80, startedTick: 1 } as unknown as Territory['siege'],
    }),
    NB_OCCUPIED: mkFaz3Territory('NB_OCCUPIED', { ownerId: 'TUR', isOccupied: true, centroid: [31.02, 39] }),
    NB_SAFE: mkFaz3Territory('NB_SAFE', { ownerId: 'TUR', centroid: [31.2, 39] }),
    NB_ENEMY: mkFaz3Territory('NB_ENEMY', { ownerId: 'BYZ', centroid: [30.9, 39] }),
    CAP: mkFaz3Territory('CAP', { ownerId: 'TUR', isCapital: true, centroid: [35, 40] }),
    FAR: mkFaz3Territory('FAR', { ownerId: 'TUR', centroid: [40, 41] }),
  };

  // 1. Safe origin wins
  assert.equal(
    findRetreatDestination({ ownerId: 'TUR', territories, nation, fromTerritoryId: 'ORIGIN', battleTerritoryId: 'BATTLE' })?.id,
    'ORIGIN'
  );
  // 2. Origin occupied → owned neighbour of the battle province (besieged/occupied/enemy skipped)
  const occupiedOrigin: Record<string, Territory> = {
    ...territories,
    ORIGIN: { ...territories.ORIGIN, isOccupied: true },
  };
  assert.equal(
    findRetreatDestination({ ownerId: 'TUR', territories: occupiedOrigin, nation, fromTerritoryId: 'ORIGIN', battleTerritoryId: 'BATTLE' })?.id,
    'NB_SAFE'
  );
  // 3. No neighbour → capital
  const noNeighbours: Record<string, Territory> = {
    ...territories,
    ORIGIN: { ...territories.ORIGIN, isOccupied: true },
    BATTLE: { ...territories.BATTLE, neighbors: [] },
  };
  assert.equal(
    findRetreatDestination({ ownerId: 'TUR', territories: noNeighbours, nation, fromTerritoryId: 'ORIGIN', battleTerritoryId: 'BATTLE' })?.id,
    'CAP'
  );
  // 4. Capital under siege → closest own province to the battle
  const capitalBesieged: Record<string, Territory> = {
    ...noNeighbours,
    CAP: { ...territories.CAP, isOccupied: true },
  };
  assert.equal(
    findRetreatDestination({ ownerId: 'TUR', territories: capitalBesieged, nation, fromTerritoryId: 'ORIGIN', battleTerritoryId: 'BATTLE' })?.id,
    'NB_SAFE'
  );
  // 5. Nothing left → null (the remnants dissolve)
  assert.equal(
    findRetreatDestination({ ownerId: 'PERS', territories, nation: undefined, battleTerritoryId: 'BATTLE' }),
    null
  );
});

test('AoH3 alay toparlanması: daily refill comes from national manpower, is capped per day and stops at the ceiling', () => {
  const nation = mkFaz3Nation('TUR', { manpower: 100000 });
  // Infantry receives the recruits; armour/air frames are preserved as-is.
  const day1 = applyRegimentRecoveryDay({
    troops: 1800,
    units: { infantry: 1500, armor: 200, airDrone: 100 },
    recoverTarget: 4600,
    nation,
  });
  assert.equal(day1.recovered, true);
  // gap 2800 → max(2800*0.34=952, 4600*0.05=230) = 952 (below the 8% pool cap)
  assert.equal(day1.consumedManpower, 952);
  assert.equal(day1.troops, 2752);
  assert.equal(day1.units.armor, 200);
  assert.equal(day1.units.airDrone, 100);
  assert.equal(day1.units.infantry, 2452);
  assert.equal(day1.units.infantry + day1.units.armor + day1.units.airDrone, day1.troops);

  // A tiny manpower pool throttles the refill to RETREAT_MAX_MANPOWER_SHARE_PER_DAY of the pool
  const poorNation = mkFaz3Nation('TUR', { manpower: 2000 });
  const poor = applyRegimentRecoveryDay({
    troops: 1800,
    units: INF,
    recoverTarget: 4600,
    nation: poorNation,
  });
  assert.equal(poor.consumedManpower, Math.floor(2000 * RETREAT_MAX_MANPOWER_SHARE_PER_DAY));
  assert.equal(poor.troops, 1800 + 160);

  // No manpower → no recovery at all (never a free soldier)
  const broke = applyRegimentRecoveryDay({
    troops: 1800,
    units: INF,
    recoverTarget: 4600,
    nation: mkFaz3Nation('TUR', { manpower: 0 }),
  });
  assert.equal(broke.recovered, false);
  assert.equal(broke.consumedManpower, 0);
  assert.equal(broke.troops, 1800);

  // Already at (or above) the ceiling → nothing happens
  const done = applyRegimentRecoveryDay({ troops: 4600, units: INF, recoverTarget: 4600, nation });
  assert.equal(done.recovered, false);
  assert.equal(done.consumedManpower, 0);
});

test('AoH3 alay toparlanması: splitting a regrouping stack scales its recovery ceiling (no reinforcement multiplication)', () => {
  const territory = mkFaz3Territory('P1', {
    ownerId: 'TUR',
    garrison: 1000,
    units: { infantry: 1000, armor: 0, airDrone: 0 },
    ownArmies: [{ id: 's1', troops: 1000, units: { infantry: 1000, armor: 0, airDrone: 0 }, recoverTargetTroops: 4000 }],
  });
  const res = deductFromProvinceOwnArmy(territory, 500, 's1');
  assert.equal(res.movedTroops, 500);
  const remaining = res.updatedTerritory.ownArmies?.[0];
  assert.ok(remaining);
  assert.equal(remaining.troops, 500);
  assert.equal(remaining.recoverTargetTroops, 2000);
  // Marching out the whole stack drops the marker entirely
  const resAll = deductFromProvinceOwnArmy(territory, 1000, 's1');
  assert.equal(resAll.updatedTerritory.ownArmies ?? undefined, undefined);
});

test('AoH3 ricat: a retreating stack reaching friendly soil regroups there and refills from manpower day by day', () => {
  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Osmanlı', manpower: 200000, capitalTerritoryId: 'P1' }),
    BYZ: mkFaz3Nation('BYZ', { name: 'Bizans', capitalTerritoryId: 'E1' }),
  };
  const territories: Record<string, Territory> = {
    P1: mkFaz3Territory('P1', { ownerId: 'TUR', isCapital: true, neighbors: ['P2', 'E1'] }),
    P2: mkFaz3Territory('P2', { ownerId: 'TUR', garrison: 3000, neighbors: ['P1', 'E1'], centroid: [31, 39] }),
    E1: mkFaz3Territory('E1', { ownerId: 'BYZ', neighbors: ['P1', 'P2'], centroid: [32, 39] }),
  };

  // Arrival (sub-day tick, no daily phases)
  const arrival = computeGameTick({
    tick: 10,
    hour: 8,
    hoursStep: 4,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars: [],
    battles: [],
    movements: [retreatingMovement({ progress: 95, toTerritoryId: 'P2', troops: 2000 })],
    seaArmies: [],
    newsEvents: [],
    settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 },
  });
  assert.equal(arrival.movements.length, 0, 'Retreating stack must have arrived');
  const p2 = arrival.territories.P2;
  assert.equal(p2.garrison, 5000, 'Retreating stack joins the province garrison (3000 + 2000)');
  const regroupStack = p2.ownArmies?.find((s) => s.recoverTargetTroops === 4600);
  assert.ok(regroupStack, 'Arrived remnants keep their regiment recovery marker');
  assert.equal(regroupStack.troops, 2000);
  assert.ok(
    arrival.toasts.some((t) => t.includes('Ricat tamamlandı') && t.includes('P2')),
    'Player is told the retreat completed and reinforcements are coming'
  );

  // Daily recovery: 2000 → 4600 within a week, marker cleared once the ceiling is reached
  let currentTerritories = arrival.territories;
  let currentNations = arrival.nations;
  let currentMovements = arrival.movements;
  const trajectory: number[] = [];
  for (let day = 0; day < 10; day++) {
    const out = computeGameTick({
      tick: 11 + day,
      hour: 8,
      hoursStep: 24,
      speed: 1,
      gameMode: 'EMPIRES_1440',
      playerNationId: 'TUR',
      nations: currentNations,
      territories: currentTerritories,
      relations: {},
      wars: [],
      battles: [],
      movements: currentMovements,
      seaArmies: [],
      newsEvents: [],
      settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 },
    });
    currentTerritories = out.territories;
    currentNations = out.nations;
    currentMovements = out.movements;
    const stack = out.territories.P2.ownArmies?.find((s) => s.id === regroupStack.id);
    const troops = stack?.troops ?? out.territories.P2.garrison - 3000;
    trajectory.push(troops);
    if (!stack?.recoverTargetTroops) break;
  }
  assert.ok(trajectory.length >= 3 && trajectory.length <= 9, `recovery should take several days (got ${trajectory.join(',')})`);
  for (let i = 1; i < trajectory.length; i++) {
    assert.ok(trajectory[i] > trajectory[i - 1], 'stack must grow every day');
  }
  const finalStack = currentTerritories.P2.ownArmies?.find((s) => s.id === regroupStack.id);
  assert.ok(finalStack);
  assert.equal(finalStack.troops, 4600, `stack must stop exactly at its 55–60% ceiling (got ${finalStack.troops})`);
  assert.equal(finalStack.recoverTargetTroops, undefined, 'marker is cleared once the ceiling is reached');
  assert.equal(currentTerritories.P2.garrison, 3000 + 4600);
  assert.ok(
    currentNations.TUR.manpower < 200000,
    'Regrouping must have consumed national manpower'
  );
});

test('AoH3 ricat: a retreating army caught in a field battle is destroyed completely, for either side', () => {
  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Osmanlı', manpower: 200000, capitalTerritoryId: 'P1' }),
    BYZ: mkFaz3Nation('BYZ', { name: 'Bizans', manpower: 200000, capitalTerritoryId: 'E1' }),
  };
  const territories: Record<string, Territory> = {
    P1: mkFaz3Territory('P1', { ownerId: 'TUR', isCapital: true, neighbors: ['E1'], centroid: [30, 39] }),
    E1: mkFaz3Territory('E1', { ownerId: 'BYZ', neighbors: ['P1', 'E2'], centroid: [30.4, 39] }),
    E2: mkFaz3Territory('E2', { ownerId: 'BYZ', neighbors: ['E1'], centroid: [30.8, 39] }),
  };
  const wars = [
    {
      id: 'war_r',
      name: 'Osmanlı-Bizans Savaşı',
      attackerId: 'BYZ',
      defenderId: 'TUR',
      attackers: ['BYZ'],
      defenders: ['TUR'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];
  const base = {
    tick: 20,
    hour: 8,
    hoursStep: 4,
    speed: 1 as const,
    gameMode: 'EMPIRES_1440' as const,
    relations: {},
    wars,
    battles: [],
    seaArmies: [],
    newsEvents: [],
    settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 as const },
  };

  // Player's retreating stack (2000) is caught by a 20000-strong Byzantine column on the same road
  const caught = computeGameTick({
    ...base,
    playerNationId: 'TUR',
    nations,
    territories,
    movements: [
      retreatingMovement({ id: 'mv_tur_ret', progress: 40 }),
      {
        id: 'mv_byz_atk',
        ownerId: 'BYZ',
        fromTerritoryId: 'E1',
        toTerritoryId: 'P1',
        troops: 20000,
        units: { infantry: 18000, armor: 2000, airDrone: 0 },
        progress: 40,
        isAttack: true,
      },
    ],
  });
  assert.equal(caught.movements.filter((m) => m.ownerId === 'TUR').length, 0, 'Caught retreating army must not survive in any form');
  assert.equal(caught.movements.length, 1);
  assert.equal(caught.movements[0].id, 'mv_byz_atk');
  assert.ok(
    caught.toasts.some((t) => t.includes('Ricat eden ordumuz') && t.includes('tamamen imha')),
    `Player must be told the retreating army was annihilated (toasts: ${caught.toasts.join(' | ')})`
  );
  assert.equal(caught.wars[0].casualtiesDefender, 2000, 'Whole retreating stack counts as casualties');

  // Mirror: the player catches an enemy retreating stack
  const hunter = computeGameTick({
    ...base,
    playerNationId: 'TUR',
    nations,
    territories,
    movements: [
      retreatingMovement({ id: 'mv_byz_ret', ownerId: 'BYZ', fromTerritoryId: 'P1', toTerritoryId: 'E1', progress: 40 }),
      {
        id: 'mv_tur_atk',
        ownerId: 'TUR',
        fromTerritoryId: 'E1',
        toTerritoryId: 'P1',
        troops: 20000,
        units: { infantry: 18000, armor: 2000, airDrone: 0 },
        progress: 40,
        isAttack: true,
      },
    ],
  });
  assert.equal(hunter.movements.length, 1);
  assert.equal(hunter.movements[0].id, 'mv_tur_atk');
  assert.ok(
    hunter.toasts.some((t) => t.includes('Ricat eden düşman ordusu yakalanarak tamamen imha edildi')),
    `Player must hear about annihilating the fleeing enemy (toasts: ${hunter.toasts.join(' | ')})`
  );
});

test('AoH3 ricat: when the retreat destination falls to the enemy before arrival the remnants are destroyed', () => {
  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Osmanlı', manpower: 200000, capitalTerritoryId: 'P2' }),
    BYZ: mkFaz3Nation('BYZ', { name: 'Bizans', capitalTerritoryId: 'E1' }),
  };
  const territories: Record<string, Territory> = {
    // P1 was Turkish when the retreat began but has since been occupied by Byzantium
    P1: mkFaz3Territory('P1', { ownerId: 'BYZ', coreOwnerId: 'TUR', isOccupied: true, occupiedFromId: 'TUR', neighbors: ['E1', 'P2'] }),
    P2: mkFaz3Territory('P2', { ownerId: 'TUR', isCapital: true, neighbors: ['P1'] }),
    E1: mkFaz3Territory('E1', { ownerId: 'BYZ', neighbors: ['P1'] }),
  };
  const out = computeGameTick({
    tick: 30,
    hour: 8,
    hoursStep: 4,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars: [],
    battles: [],
    movements: [retreatingMovement({ progress: 95 })],
    seaArmies: [],
    newsEvents: [],
    settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 },
  });
  assert.equal(out.movements.length, 0);
  assert.equal(out.territories.P1.garrison, 3000, 'Remnants must not be added to the enemy-held province');
  assert.equal(out.territories.P1.ownerId, 'BYZ');
  assert.ok(
    out.toasts.some((t) => t.includes('tamamen imha')),
    `Player must be told the remnants were lost (toasts: ${out.toasts.join(' | ')})`
  );
  assert.ok(out.newsEvents.some((n) => n.title.includes('Ricat Birliği İmha Edildi')));
});
