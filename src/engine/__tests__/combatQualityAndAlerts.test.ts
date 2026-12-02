import test from 'node:test';
import assert from 'node:assert/strict';
import { computeArmyCombatQualityProfile } from '../core/combatAndNavalCalc';
import { getAffordableCivilizationLegacies } from '../civilizationLegacyEngine';
import { computeGameTick } from '../tickEngine';
import { DEFAULT_GAME_SETTINGS } from '../gameSettings';
import { initializeWorld2026 } from '../worldBuilder';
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

  const readyNation = { ...baseNation, legacyPoints: 65, civilizationLegacies: {} };
  const affordable = getAffordableCivilizationLegacies(readyNation);
  assert.ok(affordable.length >= 3, `Expected tier-1 legacies costing <= 65 to be affordable, got ${affordable.length}`);
  assert.equal(affordable[0].cost, 60);
  assert.equal(affordable[0].nextTier, 1);
});
