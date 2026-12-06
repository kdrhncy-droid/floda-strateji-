import test from 'node:test';
import assert from 'node:assert/strict';
import { computeArmyCombatQualityProfile } from '../core/combatAndNavalCalc';
import { getAffordableCivilizationLegacies } from '../civilizationLegacyEngine';
import { computeGameTick } from '../tickEngine';
import { DEFAULT_GAME_SETTINGS } from '../gameSettings';
import { initializeWorld2026 } from '../worldBuilder';
import {
  MIN_MARCH_TROOPS,
  executeArmyMoveDomain,
  gatherAllArmiesToTerritoryDomain,
  mergeNeighborArmiesDomain,
} from '../actions/armyMovementActions';
import { ActiveBattle, Nation, Territory } from '../../types/game';

test('computeArmyCombatQualityProfile gives elite army strong tech, discipline, and combat power multipliers', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const baseNation = world.nations['792'];

  const eliteNation: Nation = {
    ...baseNation,
    unlockedTechs: [
      'mil_1',
      'mil_2',
      'mil_3',
      'mil_5',
      'mil_6',
      'mil_8',
      'mil_9',
      'mil_11',
    ],
    modernizedArmyTier: 3,
    militaryAcademyTier: 4,
    enactedReforms: ['ref_professional_army'],
    battleTacticId: 'SHOCK_ASSAULT',
    civilizationLegacies: { IMPERIAL_DOCTRINE: 3 },
    techAdvantages: {
      ARMY_DISCIPLINE: 5,
    },
    warExhaustion: 0,
  };

  const conscriptNation: Nation = {
    ...baseNation,
    unlockedTechs: [],
    modernizedArmyTier: 0,
    militaryAcademyTier: 0,
    enactedReforms: [],
    civilizationLegacies: {},
    techAdvantages: {},
    warExhaustion: 45,
  };

  const eliteProfile = computeArmyCombatQualityProfile({
    nation: eliteNation,
    units: { infantry: 4500, armor: 3000, airDrone: 2500 },
    isDefender: false,
    morale: 100,
  });

  const conscriptProfile = computeArmyCombatQualityProfile({
    nation: conscriptNation,
    units: { infantry: 24000, armor: 1000, airDrone: 0 },
    isDefender: true,
    morale: 65,
  });

  assert.ok(eliteProfile.techMultiplier > 2.2, `Expected high tech multiplier, got ${eliteProfile.techMultiplier}`);
  assert.ok(eliteProfile.disciplinePct >= 140, `Expected high discipline %, got ${eliteProfile.disciplinePct}`);
  assert.ok(
    eliteProfile.totalQualityMultiplier > conscriptProfile.totalQualityMultiplier * 4,
    `Expected elite quality (${eliteProfile.totalQualityMultiplier}) to far exceed conscript quality (${conscriptProfile.totalQualityMultiplier})`
  );
});

test('Outnumbered elite army (10,000) defeats a 25,000 low-tech, low-discipline army in battle resolution', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const playerNationId = '792';
  const playerTerrs = Object.values(world.territories).filter((t) => t.ownerId === playerNationId);
  const borderTerr = playerTerrs.find((t) =>
    t.neighbors.some((nbId) => world.territories[nbId] && world.territories[nbId].ownerId !== playerNationId)
  )!;
  const enemyTerrId = borderTerr.neighbors.find(
    (nbId) => world.territories[nbId] && world.territories[nbId].ownerId !== playerNationId
  )!;
  const enemyNationId = world.territories[enemyTerrId].ownerId;

  let nations: Record<string, Nation> = {
    ...world.nations,
    [playerNationId]: {
      ...world.nations[playerNationId],
      unlockedTechs: [
        'mil_1',
        'mil_2',
        'mil_3',
        'mil_5',
        'mil_6',
        'mil_8',
        'mil_9',
        'mil_11',
      ],
      modernizedArmyTier: 3,
      militaryAcademyTier: 4,
      enactedReforms: ['ref_professional_army'],
      battleTacticId: 'SHOCK_ASSAULT',
      civilizationLegacies: { IMPERIAL_DOCTRINE: 3 },
      techAdvantages: {
        ARMY_DISCIPLINE: 5,
      },
      warExhaustion: 0,
    },
    [enemyNationId]: {
      ...world.nations[enemyNationId],
      unlockedTechs: [],
      modernizedArmyTier: 0,
      militaryAcademyTier: 0,
      enactedReforms: [],
      civilizationLegacies: {},
      techAdvantages: {},
      warExhaustion: 35,
    },
  };

  let territories: Record<string, Territory> = {
    ...world.territories,
    [enemyTerrId]: {
      ...world.territories[enemyTerrId],
      garrison: 25000,
      units: { infantry: 24000, armor: 1000, airDrone: 0 },
    },
  };

  let battles: ActiveBattle[] = [
    {
      id: 'bat_test_1',
      territoryId: enemyTerrId,
      fromTerritoryId: borderTerr.id,
      attackerId: playerNationId,
      defenderId: enemyNationId,
      attackerTroops: 10000,
      attackerInitialTroops: 10000,
      attackerUnits: { infantry: 4500, armor: 3000, airDrone: 2500 },
      defenderTroops: 25000,
      defenderInitialTroops: 25000,
      defenderUnits: { infantry: 24000, armor: 1000, airDrone: 0 },
      attackerFrontline: 7000,
      attackerBackline: 3000,
      defenderFrontline: 25000,
      defenderBackline: 0,
      combatWidth: 25000,
      round: 0,
      attackerMorale: 100,
      defenderMorale: 75,
    },
  ];

  let tick = 10;
  let hour = 0;

  for (let step = 0; step < 8 && battles.length > 0; step++) {
    const out = computeGameTick({
      tick,
      hour,
      hoursStep: 24,
      speed: 1,
      gameMode: 'EMPIRES_1440',
      playerNationId,
      nations,
      territories,
      relations: world.relations,
      wars: [
        {
          id: 'war_1',
          name: 'Test Savaşı',
          attackerId: playerNationId,
          defenderId: enemyNationId,
          attackers: [playerNationId],
          defenders: [enemyNationId],
          startedTick: 1,
          attackerWarScore: 0,
          casualtiesAttacker: 0,
          casualtiesDefender: 0,
        },
      ],
      battles,
      movements: [],
      seaArmies: [],
      navalFleets: [],
      navalBattles: [],
      newsEvents: [],
      settings: DEFAULT_GAME_SETTINGS,
    });
    tick = out.nextTick;
    hour = out.nextHour;
    nations = out.nations;
    territories = out.territories;
    battles = out.battles;
  }

  assert.equal(battles.length, 0, 'Battle should conclude within 8 combat rounds');
  const finalEnemyTerr = territories[enemyTerrId];
  assert.ok(
    finalEnemyTerr.ownerId === playerNationId ||
      Boolean(finalEnemyTerr.siege && finalEnemyTerr.siege.attackerId === playerNationId),
    'Outnumbered 10,000 elite army should defeat the 25,000 low-tech army and transition into siege or capture'
  );
  if (finalEnemyTerr.siege) {
    assert.ok(
      finalEnemyTerr.siege.attackerTroops > 6000,
      `Elite army should retain most of its troops after defeating 25,000 low-tech garrison, remaining: ${finalEnemyTerr.siege.attackerTroops}`
    );
  }
});

test('getAffordableCivilizationLegacies returns affordable legacy tiers when player has enough legacyPoints', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const baseNation = world.nations['792'];

  const poorNation = { ...baseNation, legacyPoints: 30, civilizationLegacies: {} };
  assert.equal(getAffordableCivilizationLegacies(poorNation).length, 0);

  const readyNation = { ...baseNation, legacyPoints: 170, civilizationLegacies: {} };
  const affordable = getAffordableCivilizationLegacies(readyNation);
  assert.ok(affordable.length >= 3, `Expected tier-1 legacies costing <= 170 to be affordable, got ${affordable.length}`);
  assert.equal(affordable[0].cost, 150);
  assert.equal(affordable[0].nextTier, 1);
});

test('Small 0.2 (200-troop) armies can march, merge, and gather via Tümünü Topla without getting stranded', () => {
  assert.equal(MIN_MARCH_TROOPS, 1);
  const world = initializeWorld2026('EMPIRES_1440');
  const playerNationId = '792';
  const owned = Object.values(world.territories).filter((t) => t.ownerId === playerNationId);
  const targetProv = owned[0];
  const neighborProvId = targetProv.neighbors.find(
    (id) => world.territories[id]?.ownerId === playerNationId
  )!;

  // Set all player provinces to 0 except neighborProv which has 200 (0.2) troops
  const customTerritories: Record<string, Territory> = { ...world.territories };
  for (const t of owned) {
    customTerritories[t.id] = {
      ...t,
      garrison: t.id === neighborProvId ? 200 : 0,
      units:
        t.id === neighborProvId
          ? { infantry: 200, armor: 0, airDrone: 0 }
          : { infantry: 0, armor: 0, airDrone: 0 },
    };
  }

  // 1. Gather All Armies ("Tümünü Topla") must collect the 200-troop army
  const gatherPatch = gatherAllArmiesToTerritoryDomain({
    targetTerritoryId: targetProv.id,
    territories: customTerritories,
    nations: world.nations,
    relations: world.relations,
    wars: [],
    battles: [],
    movements: [],
    playerNationId,
    speed: 1,
    moveRatio: 1,
  });
  assert.equal(gatherPatch.movements?.length, 1, 'Tümünü Topla should dispatch the 200-troop army');
  assert.equal(gatherPatch.movements?.[0].troops, 200);
  assert.equal(gatherPatch.territories?.[neighborProvId].garrison, 0);

  // 2. Direct single-army move ("Hareket") must also dispatch the 200-troop army
  const movePatch = executeArmyMoveDomain({
    fromId: neighborProvId,
    toId: targetProv.id,
    territories: customTerritories,
    nations: world.nations,
    relations: world.relations,
    wars: [],
    movements: [],
    playerNationId,
    moveRatio: 1,
    tick: 1,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
    speed: 1,
  });
  assert.equal(movePatch.movements?.length, 1, 'Hareket should dispatch the 200-troop army');
  assert.equal(movePatch.movements?.[0].troops, 200);
  assert.equal(movePatch.territories?.[neighborProvId].garrison, 0);

  // 3. Merge neighbor armies ("Birleştir") must also collect the 200-troop army
  const mergePatch = mergeNeighborArmiesDomain({
    targetTerritoryId: targetProv.id,
    territories: customTerritories,
    wars: [],
    battles: [],
    movements: [],
    playerNationId,
    speed: 1,
  });
  assert.equal(mergePatch.movements?.length, 1, 'Birleştir should dispatch the 200-troop army');
  assert.equal(mergePatch.movements?.[0].troops, 200);
  assert.equal(mergePatch.territories?.[neighborProvId].garrison, 0);
});

