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

test('AoH3 alay toparlanması: daily refill comes from national manpower, respects monthly manpower pace and stops at the ceiling', () => {
  const nation = mkFaz3Nation('TUR', { manpower: 100000 });
  // Without dailyManpower override, reserve share + gradual gap rate (0.14) govern recovery; armour/air frames are preserved.
  const day1 = applyRegimentRecoveryDay({
    troops: 1800,
    units: { infantry: 1500, armor: 200, airDrone: 100 },
    recoverTarget: 4600,
    nation,
  });
  assert.equal(day1.recovered, true);
  // gap 2800 → max(2800*0.14=392, 4600*0.02=92) = 392 (below the 4% reserve cap of 4000)
  assert.equal(day1.consumedManpower, 392);
  assert.equal(day1.troops, 2192);
  assert.equal(day1.units.armor, 200);
  assert.equal(day1.units.airDrone, 100);
  assert.equal(day1.units.infantry, 1892);
  assert.equal(day1.units.infantry + day1.units.armor + day1.units.airDrone, day1.troops);

  // When monthly manpower generation is modest (dailyManpower = 80 → 2400/month), recovery is paced by monthly manpower
  const paced = applyRegimentRecoveryDay({
    troops: 1800,
    units: INF,
    recoverTarget: 4600,
    nation,
    dailyManpower: 80,
  });
  assert.equal(paced.consumedManpower, 100); // Math.round(80 * 1.25)
  assert.equal(paced.troops, 1900);

  // Higher monthly manpower (dailyManpower = 240 → 7200/month) allows faster homeland recovery
  const fastPaced = applyRegimentRecoveryDay({
    troops: 1800,
    units: INF,
    recoverTarget: 4600,
    nation,
    dailyManpower: 240,
  });
  assert.ok(fastPaced.consumedManpower > paced.consumedManpower);

  // A tiny manpower pool throttles the refill to RETREAT_MAX_MANPOWER_SHARE_PER_DAY of the pool
  const poorNation = mkFaz3Nation('TUR', { manpower: 2000 });
  const poor = applyRegimentRecoveryDay({
    troops: 1800,
    units: INF,
    recoverTarget: 4600,
    nation: poorNation,
  });
  assert.equal(poor.consumedManpower, Math.floor(2000 * RETREAT_MAX_MANPOWER_SHARE_PER_DAY));
  assert.equal(poor.troops, 1800 + 80);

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

  // Daily recovery in transit does NOT happen on enemy roads; once in friendly P2,
  // troops rebuild gradually over time scaled by monthly manpower until reaching 4,600.
  const onRoad = computeGameTick({
    tick: 11,
    hour: 8,
    hoursStep: 24,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'TUR',
    nations,
    territories,
    relations: {},
    wars: [],
    battles: [],
    movements: [retreatingMovement({ progress: 10, toTerritoryId: 'P2', troops: 2000 })],
    seaArmies: [],
    newsEvents: [],
    settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 },
  });
  const stillMarching = onRoad.movements.find((m) => m.isRetreating);
  assert.ok(stillMarching, 'Retreating army should still be marching at progress < 100');
  assert.equal(stillMarching.troops, 2000, 'Retreating army must NOT gain manpower while still marching on the road');

  let currentTerritories = arrival.territories;
  let currentNations = arrival.nations;
  let currentMovements = arrival.movements;
  const trajectory: number[] = [];
  for (let day = 0; day < 40; day++) {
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
  assert.ok(trajectory.length >= 6 && trajectory.length <= 40, `homeland recovery should be gradual (got ${trajectory.length} days: ${trajectory.join(',')})`);
  for (let i = 1; i < trajectory.length; i++) {
    assert.ok(trajectory[i] > trajectory[i - 1], 'stack must grow every day on friendly soil');
  }
  const finalStack = currentTerritories.P2.ownArmies?.find((s) => s.id === regroupStack.id);
  assert.ok(finalStack);
  assert.equal(finalStack.troops, 4600, `stack must stop exactly at its 55–60% ceiling (got ${finalStack.troops})`);
  assert.equal(finalStack.recoverTargetTroops, undefined, 'marker is cleared once the ceiling is reached');
  assert.equal(finalStack.name, undefined, 'temporary Ricat Alayı tag is cleared so rested troops can rejoin normally');
  assert.equal(currentTerritories.P2.garrison, 3000 + 4600);
  assert.ok(
    currentNations.TUR.manpower < 200000,
    'Regrouping must have consumed national manpower'
  );
});

test('retreating armies remain immune to field interceptions until reaching safe territory', () => {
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
  const turRetreat = caught.movements.find((m) => m.ownerId === 'TUR' && m.isRetreating);
  const turStack = caught.territories.P1.ownArmies?.find(s => s.recoverTargetTroops === 4600);
  const turSurvivors = turRetreat?.troops ?? turStack?.troops ?? 0;
  assert.equal(turSurvivors, 2000, 'retreating stack must not be caught by a field interception');
  assert.equal(turRetreat?.retreatRecoverTarget ?? turStack?.recoverTargetTroops, 4600);
  assert.equal(caught.wars[0].casualtiesDefender, 0);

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
  const byzRetreat = hunter.movements.find((m) => m.ownerId === 'BYZ' && m.isRetreating);
  const byzStack = hunter.territories.E1.ownArmies?.find(s => s.recoverTargetTroops === 4600);
  const byzSurvivors = byzRetreat?.troops ?? byzStack?.troops ?? 0;
  assert.equal(byzSurvivors, 2000, 'enemy retreating stack must receive the same safe-withdrawal protection');
  assert.equal(byzRetreat?.retreatRecoverTarget ?? byzStack?.recoverTargetTroops, 4600);
});

test('a fallen retreat destination reroutes survivors to an adjacent safe province', () => {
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
  assert.equal(out.movements.length, 1);
  assert.equal(out.movements[0].toTerritoryId, 'P2');
  assert.equal(out.movements[0].troops, 2000);
  assert.equal(out.movements[0].retreatRecoverTarget, 4600);
  assert.equal(out.territories.P1.garrison, 3000, 'Remnants must not be added to the enemy-held province');
  assert.equal(out.territories.P1.ownerId, 'BYZ');
  assert.ok(out.toasts.some((t) => t.includes('yönüne çekiliyor')));

  const brokenRoute = computeGameTick({
    tick: 31,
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
    movements: [retreatingMovement({ fromTerritoryId: 'P1', toTerritoryId: 'REMOVED_PROVINCE', progress: 95 })],
    seaArmies: [],
    newsEvents: [],
    settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 },
  });
  assert.equal(brokenRoute.movements.length, 1, 'a missing destination must reroute, not delete the retreating army');
  assert.equal(brokenRoute.movements[0].toTerritoryId, 'P2');
  assert.equal(brokenRoute.movements[0].troops, 2000);
});

test('survivors of a 1,200-strong army can recover to 1,000 but genuinely smaller original armies cannot grow beyond their original size', () => {
  assert.equal(computeRetreatRecoverTarget(1200), 1000);
  assert.equal(computeRetreatRecoverTarget(700), 700);
  const mv = createRetreatMovement({
    beaten: { ownerId: 'TUR', troops: 100, units: { infantry: 100, armor: 0, airDrone: 0 }, originalTroops: 1200 },
    destination: mkFaz3Territory('P1'), fromTerritoryId: 'E1', id: 'survivor',
  });
  assert.equal(mv?.retreatRecoverTarget, 1000);
  assert.equal(mv?.troops, 100);
});

test('multiple recovering armies cannot consume more manpower than the nation has', async () => {
  const { createTickContext } = await import('./tick/tickContext');
  const { runRegimentRecoveryPhase } = await import('./tick/regimentRecoveryPhase');
  const stacks = Array.from({ length: 40 }, (_, i) => ({
    id: `s${i}`, troops: 700, units: { infantry: 700, armor: 0, airDrone: 0 }, recoverTargetTroops: 1000,
  }));
  const territory = mkFaz3Territory('P1', { ownerId: 'TUR', garrison: 28000, units: { infantry: 28000, armor: 0, airDrone: 0 }, ownArmies: stacks });
  const ctx = createTickContext({
    tick: 1, hour: 8, hoursStep: 24, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'TUR',
    nations: { TUR: mkFaz3Nation('TUR', { manpower: 100 }) }, territories: { P1: territory },
    relations: {}, wars: [], battles: [], movements: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS,
  });
  runRegimentRecoveryPhase(ctx);
  const gained = ctx.nextTerritories.P1.garrison - 28000;
  assert.ok(gained > 0 && gained <= 100);
  assert.equal(ctx.nextNations.TUR.manpower, 100 - gained);
});

test('only automated small arrivals consolidate simple stacks; manual and recovery stacks remain separate', () => {
  const units = { infantry: 700, armor: 0, airDrone: 0 };
  const run = (ai: boolean, recovering: boolean) => {
    const target = mkFaz3Territory('P1', {
      ownerId: 'TUR', garrison: 700, units,
      ownArmies: [{ id: 'original', troops: 700, units, ...(recovering ? { recoverTargetTroops: 1000 } : {}) }],
    });
    const mv: ArmyMovement = { id: 'm', ownerId: 'TUR', fromTerritoryId: 'P2', toTerritoryId: 'P1', troops: 500,
      units: { infantry: 500, armor: 0, airDrone: 0 }, progress: 99, isAttack: false, aiConsolidateSmallOnArrival: ai };
    return computeGameTick({ tick: 1, hour: 8, hoursStep: 4, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'TUR',
      nations: { TUR: mkFaz3Nation('TUR') }, territories: { P1: target, P2: mkFaz3Territory('P2', { ownerId: 'TUR' }) },
      relations: {}, wars: [], battles: [], movements: [mv], newsEvents: [], settings: DEFAULT_GAME_SETTINGS }).territories.P1;
  };
  const merged = run(true, false);
  assert.equal(merged.garrison, 1200);
  assert.ok(!merged.ownArmies || merged.ownArmies.length === 1);
  assert.equal(run(false, false).ownArmies?.length, 2);
  const retained = run(true, true);
  assert.equal(retained.ownArmies?.length, 2);
  assert.equal(retained.ownArmies?.[0].recoverTargetTroops, 1000);
});

test('battle recovery honours individual pre-battle stack sizes and does not resurrect annihilated troops', async () => {
  const { markBattleSurvivorsForRecovery } = await import('./core/separateArmiesHelpers');
  const units = (n: number) => ({ infantry: n, armor: 0, airDrone: 0 });
  const split = mkFaz3Territory('P', { garrison: 700, units: units(700), ownArmies: [
    { id: 'a', troops: 500, units: units(500) }, { id: 'b', troops: 500, units: units(500) },
  ] });
  const marked = markBattleSurvivorsForRecovery(split, 1000);
  assert.deepEqual(marked.ownArmies?.map(s => s.recoverTargetTroops), [500, 500]);
  assert.equal(marked.ownArmies?.reduce((n, s) => n + (s.recoverTargetTroops ?? s.troops), 0), 1000);
  const empty = markBattleSurvivorsForRecovery({ ...split, garrison: 0, units: units(0) }, 1000);
  assert.equal(empty.ownArmies, undefined);
});

test('on-map battle keeps all calculated survivors on either side and marks a winning defender to recover', async () => {
  const { createTickContext } = await import('./tick/tickContext');
  const { runCombatAndSiegeTickPhase } = await import('./tick/combatAndSiegeTickPhase');
  const { mkFaz3Nation: nation, mkFaz3Territory: terr } = await import('../testHelpers/mockWorldFactories');
  const units = (n: number) => ({ infantry: n, armor: 0, airDrone: 0 });
  const war = { id: 'w', name: 'war', attackerId: 'A', defenderId: 'B', attackers: ['A'], defenders: ['B'],
    startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };
  const run = (att: number, def: number) => {
    const ctx = createTickContext({ tick: 1, hour: 8, hoursStep: 4, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'A',
      nations: { A: nation('A', { capitalTerritoryId: 'A1' }), B: nation('B', { capitalTerritoryId: 'B2' }) },
      territories: { A1: terr('A1', { ownerId: 'A', neighbors: ['B1'] }),
        B1: terr('B1', { ownerId: 'B', garrison: def, units: units(def), neighbors: ['A1', 'B2'] }),
        B2: terr('B2', { ownerId: 'B', neighbors: ['B1'] }) }, relations: {}, wars: [war],
      battles: [{ id: 'battle', territoryId: 'B1', fromTerritoryId: 'A1', attackerId: 'A', defenderId: 'B',
        attackerTroops: att, attackerInitialTroops: 2000, attackerUnits: units(att),
        defenderTroops: def, defenderInitialTroops: 1000, defenderUnits: units(def), round: 5 }],
      movements: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
    runCombatAndSiegeTickPhase(ctx);
    return ctx;
  };
  const defenderWins = run(300, 700);
  assert.equal(defenderWins.nextTerritories.B1.garrison, 700);
  assert.equal(defenderWins.nextTerritories.B1.ownArmies?.[0].recoverTargetTroops, 1000);
  assert.equal(defenderWins.nextMovements.find(m => m.ownerId === 'A')?.troops, 300);
  const attackerWins = run(700, 300);
  assert.equal(attackerWins.nextTerritories.B1.siege?.attackerTroops, 700);
  assert.equal(attackerWins.nextTerritories.B1.siege?.attackerRecoverTargetTroops, 1000);
  assert.equal(attackerWins.nextMovements.find(m => m.ownerId === 'B')?.troops, 300);
});

test('winning army recovery survives a siege and uses manpower after capture', async () => {
  const { createTickContext } = await import('./tick/tickContext');
  const { runCombatAndSiegeTickPhase } = await import('./tick/combatAndSiegeTickPhase');
  const { runRegimentRecoveryPhase } = await import('./tick/regimentRecoveryPhase');
  const a = mkFaz3Nation('A', { manpower: 10000, capitalTerritoryId: 'A1' });
  const b = mkFaz3Nation('B', { manpower: 10000, capitalTerritoryId: 'B2' });
  const siege = { territoryId: 'B1', fromTerritoryId: 'A1', attackerId: 'A', defenderId: 'B',
    attackerTroops: 700, attackerUnits: { infantry: 500, armor: 100, airDrone: 0, lightCavalry: 100 },
    attackerRecoverTargetTroops: 1000, progress: 99, wallIntegrity: 20, startedTick: 1 };
  const ctx = createTickContext({ tick: 2, hour: 8, hoursStep: 24, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'A',
    nations: { A: a, B: b }, territories: {
      A1: mkFaz3Territory('A1', { ownerId: 'A', neighbors: ['B1'] }),
      B1: mkFaz3Territory('B1', { ownerId: 'B', coreOwnerId: 'B', garrison: 0, siege, neighbors: ['A1', 'B2'] }),
      B2: mkFaz3Territory('B2', { ownerId: 'B', neighbors: ['B1'] }),
    }, relations: {}, wars: [{ id: 'w', name: 'w', attackerId: 'A', defenderId: 'B', attackers: ['A'], defenders: ['B'],
      startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 }],
    battles: [], movements: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
  runCombatAndSiegeTickPhase(ctx);
  assert.equal(ctx.nextTerritories.B1.ownerId, 'A');
  assert.equal(ctx.nextTerritories.B1.garrison, 700, 'capture does not invent a minimum garrison');
  assert.equal(ctx.nextTerritories.B1.ownArmies?.[0].recoverTargetTroops, 1000);
  runRegimentRecoveryPhase(ctx);
  assert.ok(ctx.nextTerritories.B1.garrison > 700 && ctx.nextTerritories.B1.garrison <= 1000);
  assert.equal(ctx.nextNations.A.manpower, 10000 - (ctx.nextTerritories.B1.garrison - 700));
  assert.equal(ctx.nextTerritories.B1.units?.lightCavalry, 100, 'reinforcements must not erase specialised units');
});

test('recovery respects zero manpower and reconciles casualties before adding reinforcements', async () => {
  const { createTickContext } = await import('./tick/tickContext');
  const { runRegimentRecoveryPhase } = await import('./tick/regimentRecoveryPhase');
  const mk = (manpower: number) => {
    const ctx = createTickContext({ tick: 1, hour: 8, hoursStep: 24, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'TUR',
      nations: { TUR: mkFaz3Nation('TUR', { manpower }) }, territories: { P: mkFaz3Territory('P', {
        ownerId: 'TUR', garrison: 600, units: { infantry: 600, armor: 0, airDrone: 0 },
        ownArmies: [{ id: 's', troops: 700, units: { infantry: 700, armor: 0, airDrone: 0 }, recoverTargetTroops: 1000 }],
      }) }, relations: {}, wars: [], battles: [], movements: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
    runRegimentRecoveryPhase(ctx);
    return ctx;
  };
  assert.equal(mk(0).nextTerritories.P.garrison, 600);
  const one = mk(1);
  assert.equal(one.nextTerritories.P.garrison, 601);
  assert.equal(one.nextNations.TUR.manpower, 0);
});

test('tactical battle preserves the reported survivors of winner and loser without a troop floor', async () => {
  const { resolveTacticalBattleOutcomeDomain } = await import('./actions/warActions');
  const nations = { A: mkFaz3Nation('A', { capitalTerritoryId: 'A1' }), B: mkFaz3Nation('B', { capitalTerritoryId: 'B2' }) };
  const territories = { A1: mkFaz3Territory('A1', { ownerId: 'A', neighbors: ['B1'] }),
    B1: mkFaz3Territory('B1', { ownerId: 'B', coreOwnerId: 'B', garrison: 1000, neighbors: ['A1', 'B2'] }),
    B2: mkFaz3Territory('B2', { ownerId: 'B', neighbors: ['B1'] }) };
  const base = { battleId: 'tac', territoryId: 'B1', attackerNationId: 'A', defenderNationId: 'B',
    attackerMaxTroops: 1000, defenderMaxTroops: 1000, attackerUnits: { infantry: 600, armor: 100, airDrone: 0 },
    defenderUnits: { infantry: 300, armor: 0, airDrone: 0 }, castleWallHp: 80 };
  const run = (win: boolean) => resolveTacticalBattleOutcomeDomain({
    finalBattle: { ...base, outcome: { winnerId: win ? 'A' : 'B', loserId: win ? 'B' : 'A',
      attackerSurvivingTroops: win ? 700 : 300, defenderSurvivingTroops: win ? 300 : 700,
      attackerTotalLosses: win ? 300 : 700, defenderTotalLosses: win ? 700 : 300,
      territoryConquered: win, earnedResearch: 0, earnedInfluence: 0 } } as import('../types/game').TacticalBattleState,
    playerNationId: 'A', tick: 2, gameMode: 'EMPIRES_1440', nations, territories, relations: {}, wars: [], newsEvents: [],
  });
  const win = run(true);
  assert.equal(win.territories?.B1.garrison, 700);
  assert.equal(win.territories?.B1.ownArmies?.[0].recoverTargetTroops, 1000);
  assert.equal(win.movements?.find(m => m.ownerId === 'B')?.troops, 300);
  const loss = run(false);
  assert.equal(loss.territories?.B1.garrison, 700);
  assert.equal(loss.territories?.B1.ownArmies?.[0].recoverTargetTroops, 1000);
  assert.equal(loss.movements?.find(m => m.ownerId === 'A')?.troops, 300);
});

test('AI arrivals consolidate ordinary stacks without merging player splits or special armies', () => {
  const units = (n: number) => ({ infantry: n, armor: 0, airDrone: 0 });
  const run = (mode: 'all' | 'single' | undefined, special = false) => {
    const target = mkFaz3Territory('P1', { ownerId: 'TUR', garrison: 3000, units: units(3000), ownArmies: [
      { id: 'a', troops: 1000, units: units(1000), ...(special ? { name: 'Özel' } : {}) },
      { id: 'b', troops: 2000, units: units(2000) },
    ] });
    const mv: ArmyMovement = { id: 'm', ownerId: 'TUR', fromTerritoryId: 'P2', toTerritoryId: 'P1', troops: 1500,
      units: units(1500), progress: 99, isAttack: false, aiConsolidateOnArrival: mode };
    return computeGameTick({ tick: 1, hour: 8, hoursStep: 4, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'TUR',
      nations: { TUR: mkFaz3Nation('TUR') }, territories: { P1: target, P2: mkFaz3Territory('P2', { ownerId: 'TUR' }) },
      relations: {}, wars: [], battles: [], movements: [mv], newsEvents: [], settings: DEFAULT_GAME_SETTINGS }).territories.P1;
  };
  const merged = run('all');
  assert.equal(merged.garrison, 4500);
  assert.equal(merged.units.infantry, 4500);
  assert.ok(!merged.ownArmies || merged.ownArmies.length === 1);
  assert.equal(run('single').ownArmies?.length, 3);
  assert.equal(run(undefined).ownArmies?.length, 3);
  assert.equal(run('all', true).ownArmies?.length, 3);
});

test('weekly AI consolidation preserves troops and leaves human and recovering armies alone', () => {
  const unit = (n: number) => ({ infantry: n, armor: 0, airDrone: 0 });
  const stacks = (special = false) => [
    { id: 'a', troops: 1000, units: unit(1000), ...(special ? { recoverTargetTroops: 1500 } : {}) },
    { id: 'b', troops: 2000, units: unit(2000) },
  ];
  const territory = (id: string, ownerId: string, special = false) => mkFaz3Territory(id, {
    ownerId, coreOwnerId: ownerId, garrison: 3000, units: unit(3000), ownArmies: stacks(special), neighbors: [],
  });
  const out = computeGameTick({ tick: 6, hour: 8, hoursStep: 24, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'P',
    nations: { P: mkFaz3Nation('P'), A: mkFaz3Nation('A') },
    territories: { P: territory('P', 'P'), A: territory('A', 'A'), B: territory('B', 'A', true) },
    relations: {}, wars: [], battles: [], movements: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
  assert.equal(out.territories.A.garrison, 3000);
  assert.equal(out.territories.A.units.infantry, 3000);
  assert.ok(!out.territories.A.ownArmies || out.territories.A.ownArmies.length === 1);
  assert.equal(out.territories.P.ownArmies?.length, 2);
  // v1.7.9: yaralı alay toparlanmasındaki (recoverTargetTroops) AI yığını artık
  // birleşmeyi bloke etmiyor — asker sayısı korunur, hedef birleşik yığının
  // altında kaldığı için dolum işareti düşer.
  // Toparlanma fazı aynı tikte birkaç asker ekleyebilir; toplam korunmalı.
  assert.ok(out.territories.B.garrison >= 3000, `beklenen >= 3000, gelen ${out.territories.B.garrison}`);
  assert.equal(
    out.territories.B.units.infantry + out.territories.B.units.armor + out.territories.B.units.airDrone,
    out.territories.B.garrison
  );
  assert.ok(!out.territories.B.ownArmies || out.territories.B.ownArmies.length === 1);
});

test('beaten army in occupied Levant retreats via physical land hops to nearby safe Anatolia rear province (not distant capital) and rests until recovered', async () => {
  const { evaluatePlayerAiCommander } = await import('./playerAiCommander');
  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Osmanlı', manpower: 150000, capitalTerritoryId: 'EDIRNE' }),
    MAM: mkFaz3Nation('MAM', { name: 'Memlük', manpower: 150000, capitalTerritoryId: 'KUDUS' }),
  };
  const territories: Record<string, Territory> = {
    EDIRNE: mkFaz3Territory('EDIRNE', { ownerId: 'TUR', isCapital: true, garrison: 0, neighbors: ['ANKARA'], centroid: [26.5, 41.6] }),
    ANKARA: mkFaz3Territory('ANKARA', { ownerId: 'TUR', garrison: 0, neighbors: ['EDIRNE', 'ADANA'], centroid: [32.8, 39.9] }),
    ADANA: mkFaz3Territory('ADANA', { ownerId: 'TUR', garrison: 0, neighbors: ['ANKARA', 'HALEP'], centroid: [35.3, 37.0] }),
    HALEP: mkFaz3Territory('HALEP', { ownerId: 'TUR', isOccupied: true, garrison: 0, neighbors: ['ADANA', 'BEYRUT'], centroid: [37.1, 36.2] }),
    BEYRUT: mkFaz3Territory('BEYRUT', { ownerId: 'TUR', isOccupied: true, garrison: 0, neighbors: ['HALEP', 'KUDUS'], centroid: [35.5, 33.9] }),
    KUDUS: mkFaz3Territory('KUDUS', { ownerId: 'MAM', isCapital: true, garrison: 1500, neighbors: ['BEYRUT'], centroid: [35.2, 31.8] }),
  };
  const war = {
    id: 'w_levant', name: 'Osmanlı-Memlük Savaşı', attackerId: 'TUR', defenderId: 'MAM',
    attackers: ['TUR'], defenders: ['MAM'], startedTick: 1, attackerWarScore: 20,
    casualtiesAttacker: 0, casualtiesDefender: 0,
  };

  // 1. Retreating from battle at Kudüs (via occupied Beyrut) picks nearby safe homeland ADANA, NOT distant capital EDIRNE
  const dest = findRetreatDestination({
    ownerId: 'TUR', territories, nation: nations.TUR,
    fromTerritoryId: 'BEYRUT', battleTerritoryId: 'KUDUS',
  });
  assert.equal(dest?.id, 'ADANA', 'Should pick nearby safe rear province ADANA instead of distant capital EDIRNE');

  // 2. Physical land route marches step-by-step BEYRUT -> HALEP -> ADANA (never teleporting across sea)
  const mv = createRetreatMovement({
    beaten: { ownerId: 'TUR', troops: 2000, units: { infantry: 2000, armor: 0, airDrone: 0 }, originalTroops: 8000 },
    destination: dest!,
    fromTerritoryId: 'KUDUS',
    id: 'mv_levant_ret',
    territories,
  });
  assert.ok(mv);
  assert.equal(mv.toTerritoryId, 'BEYRUT');
  assert.deepEqual(mv.routeQueue, ['HALEP', 'ADANA']);
  assert.equal(mv.finalDestinationId, 'ADANA');

  // 3. Step through arrivals along occupied friendly BEYRUT -> HALEP -> ADANA; arrives intact & starts recovery in ADANA
  let curTerrs = territories;
  let curNations = nations;
  let curMovements: ArmyMovement[] = [{ ...mv, progress: 99 }];
  for (let step = 0; step < 3; step++) {
    const out = computeGameTick({
      tick: 10 + step, hour: 8, hoursStep: 4, speed: 1, gameMode: 'EMPIRES_1440',
      playerNationId: 'TUR', nations: curNations, territories: curTerrs,
      relations: {}, wars: [war], battles: [], movements: curMovements,
      seaArmies: [], newsEvents: [], settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 },
    });
    curTerrs = out.territories;
    curNations = out.nations;
    curMovements = out.movements.map((m) => ({ ...m, progress: 99 }));
  }
  assert.equal(curMovements.length, 0, 'Retreating army should finish its 3-hop land march in ADANA');
  assert.equal(curTerrs.ADANA.garrison, 2000);
  const restingStack = curTerrs.ADANA.ownArmies?.[0];
  assert.ok(restingStack && (restingStack.recoverTargetTroops ?? 0) > restingStack.troops);

  // 4. While recovering in ADANA, Player AI Commander lets the battered regiment rest instead of throwing it straight back into battle
  const whileResting = evaluatePlayerAiCommander({
    tick: 20, playerNationId: 'TUR', stance: 'AGGRESSIVE', nations: curNations,
    territories: curTerrs, relations: {}, wars: [war], battles: [], movements: [],
    seaArmies: [], navalFleets: [],
  });
  assert.equal(
    whileResting?.newMovements.some((m) => m.fromTerritoryId === 'ADANA') ?? false,
    false,
    'Recovering regiment in safe rear province must rest until recovery finishes'
  );

  // 5. Once recovery finishes (recoverTargetTroops cleared), AI Commander automatically mobilizes the rested army back to the front!
  const restedTerrs: Record<string, Territory> = {
    ...curTerrs,
    ADANA: {
      ...curTerrs.ADANA,
      garrison: 4600,
      units: { infantry: 4600, armor: 0, airDrone: 0 },
      ownArmies: [{ id: restingStack.id, name: 'Ricat Alayı', troops: 4600, units: { infantry: 4600, armor: 0, airDrone: 0 } }],
    },
  };
  const afterRest = evaluatePlayerAiCommander({
    tick: 26, playerNationId: 'TUR', stance: 'AGGRESSIVE', nations: curNations,
    territories: restedTerrs, relations: {}, wars: [war], battles: [], movements: [],
    seaArmies: [], navalFleets: [],
  });
  assert.ok(
    afterRest?.newMovements.some((m) => m.fromTerritoryId === 'ADANA'),
    'Once rested and recovered, the army should march back toward the war front'
  );
});

test('minimum retreat threshold is 5 soldiers: <5 are annihilated, >=5 retreat intact without mid-battle splinters', async () => {
  const { createTickContext } = await import('./tick/tickContext');
  const { runCombatAndSiegeTickPhase } = await import('./tick/combatAndSiegeTickPhase');
  const { runMovementTickPhase } = await import('./tick/movementTickPhase');
  const units = (n: number) => ({ infantry: n, armor: 0, airDrone: 0 });
  const war = { id: 'w', name: 'war', attackerId: 'A', defenderId: 'B', attackers: ['A'], defenders: ['B'],
    startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };

  assert.equal(RETREAT_MIN_SURVIVORS, 5);

  const runBattleEnd = (att: number, def: number) => {
    const ctx = createTickContext({
      tick: 1, hour: 8, hoursStep: 4, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'A',
      nations: { A: mkFaz3Nation('A', { capitalTerritoryId: 'A1' }), B: mkFaz3Nation('B', { capitalTerritoryId: 'B2' }) },
      territories: {
        A1: mkFaz3Territory('A1', { ownerId: 'A', neighbors: ['B1'] }),
        B1: mkFaz3Territory('B1', { ownerId: 'B', garrison: def, units: units(def), neighbors: ['A1', 'B2'] }),
        B2: mkFaz3Territory('B2', { ownerId: 'B', neighbors: ['B1'] }),
      },
      relations: {}, wars: [war],
      battles: [{
        id: 'btl_min', territoryId: 'B1', fromTerritoryId: 'A1', attackerId: 'A', defenderId: 'B',
        attackerTroops: att, attackerInitialTroops: 600, attackerUnits: units(att),
        defenderTroops: def, defenderInitialTroops: 600, defenderUnits: units(def), round: 5,
      }],
      movements: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS,
    });
    runCombatAndSiegeTickPhase(ctx);
    return ctx;
  };

  // 4 attacker survivors (< 5) -> wiped out, no retreat movement
  const fourSurvivors = runBattleEnd(4, 520);
  assert.equal(fourSurvivors.nextMovements.filter(m => m.isRetreating).length, 0);
  assert.equal(fourSurvivors.nextWars[0].casualtiesAttacker, 600);

  // 5 attacker survivors (>= 5) -> retreats intact as one movement
  const fiveSurvivors = runBattleEnd(5, 520);
  const retFive = fiveSurvivors.nextMovements.filter(m => m.isRetreating);
  assert.equal(retFive.length, 1);
  assert.equal(retFive[0].troops, 5);
  assert.equal(fiveSurvivors.nextWars[0].casualtiesAttacker, 595);

  // Ongoing 500 vs 600 battle never spawns partial splinter retreats while still fighting
  const ongoingCtx = createTickContext({
    tick: 2, hour: 8, hoursStep: 4, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'A',
    nations: { A: mkFaz3Nation('A', { capitalTerritoryId: 'A1' }), B: mkFaz3Nation('B', { capitalTerritoryId: 'B2' }) },
    territories: {
      A1: mkFaz3Territory('A1', { ownerId: 'A', neighbors: ['B1'] }),
      B1: mkFaz3Territory('B1', { ownerId: 'B', garrison: 6000, units: units(6000), neighbors: ['A1', 'B2'] }),
      B2: mkFaz3Territory('B2', { ownerId: 'B', neighbors: ['B1'] }),
    },
    relations: {}, wars: [war],
    battles: [{
      id: 'btl_mid', territoryId: 'B1', fromTerritoryId: 'A1', attackerId: 'A', defenderId: 'B',
      attackerTroops: 5000, attackerInitialTroops: 5000, attackerUnits: units(5000),
      defenderTroops: 6000, defenderInitialTroops: 6000, defenderUnits: units(6000), round: 0,
    }],
    movements: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS,
  });
  runCombatAndSiegeTickPhase(ongoingCtx);
  assert.equal(ongoingCtx.nextBattles.length, 1, 'Ongoing battle continues without mid-battle partial retreats');
  assert.equal(ongoingCtx.nextMovements.filter(m => m.isRetreating).length, 0);

  // Multiple retreating stacks arriving in the same province consolidate into ONE Ricat Alayı instead of splitting
  const destCtx = createTickContext({
    tick: 3, hour: 8, hoursStep: 4, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'TUR',
    nations: { TUR: mkFaz3Nation('TUR', { capitalTerritoryId: 'HOME' }) },
    territories: {
      FRONT: mkFaz3Territory('FRONT', { ownerId: 'BYZ', neighbors: ['HOME'] }),
      HOME: mkFaz3Territory('HOME', {
        ownerId: 'TUR', garrison: 1200, units: units(1200), neighbors: ['FRONT'],
        ownArmies: [
          { id: 'main', troops: 1000, units: units(1000) },
          { id: 'arm_retreat_HOME_1', name: 'Ricat Alayı', troops: 200, units: units(200), recoverTargetTroops: 575 },
        ],
      }),
    },
    relations: {}, wars: [], battles: [],
    movements: [retreatingMovement({ id: 'mv_r2', fromTerritoryId: 'FRONT', toTerritoryId: 'HOME', troops: 150, units: units(150), retreatRecoverTarget: 400, progress: 99 })],
    newsEvents: [], settings: DEFAULT_GAME_SETTINGS,
  });
  runMovementTickPhase(destCtx);
  const ricatStacks = (destCtx.nextTerritories.HOME.ownArmies || []).filter(s => s.name === 'Ricat Alayı');
  assert.equal(ricatStacks.length, 1, 'Second retreating arrival must consolidate into the existing Ricat Alayı');
  assert.equal(ricatStacks[0].troops, 350);
  assert.equal(ricatStacks[0].recoverTargetTroops, 975);
});

