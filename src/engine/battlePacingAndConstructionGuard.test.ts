import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSideTroopRoutThreshold,
  MAX_LAND_BATTLE_ROUNDS,
  simulateBattleRounds,
} from './tick/combat/battleRoundSimulation';
import {
  computeBuildingUpgradeCost,
  upgradeBuildingDomain,
} from './actions/development/buildingUpgradeActions';
import { computeAffordableBatchPlan } from './constructionBatchHelper';
import { BUILDINGS } from '../data/world2026Data';
import type { ActiveBattle, Nation, Territory } from '../types/game';

function makeNation(overrides: Partial<Nation> & { id: string }): Nation {
  return {
    name: overrides.id,
    color: '#caa15a',
    flagCode: 'TR',
    capitalTerritoryId: 'P1',
    treasury: 5000,
    manpower: 50000,
    maxManpower: 100000,
    stability: 75,
    warExhaustion: 0,
    inflation: 2,
    researchPoints: 0,
    unlockedTechs: [],
    aggressiveExpansion: 0,
    taxRate: 'NORMAL',
    militaryBudget: 'NORMAL',
    researchBudget: 'NORMAL',
    ...overrides,
  } as Nation;
}

function makeTerritory(overrides: Partial<Territory> & { id: string; ownerId: string }): Territory {
  return {
    name: overrides.id,
    centroid: [32, 39],
    neighbors: [],
    population: 400,
    baseGdp: 60,
    garrison: 0,
    units: { infantry: 0, armor: 0, airDrone: 0 },
    buildings: {},
    resource: 'TAHIL',
    terrain: 'OVA',
    unrest: 0,
    isCapital: false,
    isCoastal: false,
    ...overrides,
  } as Territory;
}

test('350 vs 54 skirmish lasts multiple rounds and 350-man attacker wins instead of instant-routing', () => {
  assert.equal(computeSideTroopRoutThreshold(350), 35);
  assert.equal(computeSideTroopRoutThreshold(54), 5);
  assert.equal(computeSideTroopRoutThreshold(10000), 400);

  const att = makeNation({ id: 'ATT' });
  const def = makeNation({ id: 'DEF' });
  const target = makeTerritory({
    id: 'P_TARGET',
    ownerId: 'DEF',
    garrison: 54,
    units: { infantry: 54, armor: 0, airDrone: 0 },
  });

  let btl: ActiveBattle = {
    id: 'btl_350_vs_54',
    territoryId: 'P_TARGET',
    attackerId: 'ATT',
    defenderId: 'DEF',
    attackerTroops: 350,
    attackerInitialTroops: 350,
    attackerUnits: { infantry: 350, armor: 0, airDrone: 0 },
    attackerFrontline: 350,
    attackerBackline: 0,
    attackerMorale: 100,
    defenderTroops: 54,
    defenderInitialTroops: 54,
    defenderUnits: { infantry: 54, armor: 0, airDrone: 0 },
    defenderFrontline: 54,
    defenderBackline: 0,
    defenderMorale: 100,
    combatWidth: 25000,
    round: 0,
  };

  let ticks = 0;
  let finalSim = simulateBattleRounds({
    btl,
    target,
    attackerNation: att,
    defenderNation: def,
    isRebelBattle: false,
    isDefEncircled: false,
    attNationalSupply: null,
    defNationalSupply: null,
    roundsToSimulate: 1,
    nextTick: 11,
    gameMode: 'EMPIRES_1440',
  });
  ticks += 1;

  // Must NOT finish in a single round!
  assert.equal(
    finalSim.battleFinished,
    false,
    '350 vs 54 battle must not end instantaneously on round 1'
  );
  assert.ok(finalSim.attTroops > 300, '350-man attacker should remain strong after round 1');

  while (!finalSim.battleFinished && ticks < MAX_LAND_BATTLE_ROUNDS + 2) {
    btl = {
      ...btl,
      attackerTroops: finalSim.attTroops,
      attackerUnits: finalSim.attUnits,
      attackerMorale: finalSim.attMorale,
      defenderTroops: finalSim.defTroops,
      defenderUnits: finalSim.defUnits,
      defenderMorale: finalSim.defMorale,
      round: finalSim.round,
    };
    finalSim = simulateBattleRounds({
      btl,
      target,
      attackerNation: att,
      defenderNation: def,
      isRebelBattle: false,
      isDefEncircled: false,
      attNationalSupply: null,
      defNationalSupply: null,
      roundsToSimulate: 1,
      nextTick: 11 + ticks,
      gameMode: 'EMPIRES_1440',
    });
    ticks += 1;
  }

  assert.equal(finalSim.battleFinished, true, 'Battle must conclude cleanly');
  assert.ok(ticks >= 3, `Expected multi-round fight (>= 3 rounds), got ${ticks}`);
  assert.ok(
    finalSim.attTroops > finalSim.attRoutThreshold,
    '350-man attacker must not rout against 54 defenders'
  );
  assert.ok(
    finalSim.defTroops <= finalSim.defRoutThreshold || finalSim.defMorale <= 15,
    '54-man defender must break or rout against 350 attackers'
  );
});

test('Morale drops genuinely each round and higher discipline/morale directly wins equal battles', () => {
  const disciplined = makeNation({
    id: 'DISC',
    stability: 95,
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_5'],
  });
  const undisciplined = makeNation({
    id: 'WEAK',
    stability: 45,
    unlockedTechs: [],
  });

  const target = makeTerritory({
    id: 'P_FIELD',
    ownerId: 'WEAK',
    garrison: 5000,
    units: { infantry: 5000, armor: 0, airDrone: 0 },
  });

  const baseBattle: ActiveBattle = {
    id: 'btl_disc',
    territoryId: 'P_FIELD',
    attackerId: 'DISC',
    defenderId: 'WEAK',
    attackerTroops: 5000,
    attackerInitialTroops: 5000,
    attackerUnits: { infantry: 5000, armor: 0, airDrone: 0 },
    attackerFrontline: 5000,
    attackerBackline: 0,
    attackerMorale: 100,
    defenderTroops: 5000,
    defenderInitialTroops: 5000,
    defenderUnits: { infantry: 5000, armor: 0, airDrone: 0 },
    defenderFrontline: 5000,
    defenderBackline: 0,
    defenderMorale: 100,
    combatWidth: 25000,
    round: 0,
  };

  const r1 = simulateBattleRounds({
    btl: baseBattle,
    target,
    attackerNation: disciplined,
    defenderNation: undisciplined,
    isRebelBattle: false,
    isDefEncircled: false,
    attNationalSupply: null,
    defNationalSupply: null,
    roundsToSimulate: 1,
    nextTick: 11,
    gameMode: 'EMPIRES_1440',
  });

  // Morale genuinely drops for both sides after round 1
  assert.ok(r1.attMorale < 100, 'Attacker morale must decrease during combat');
  assert.ok(r1.defMorale < 100, 'Defender morale must decrease during combat');
  // Higher discipline loses far less morale & troops and inflicts far heavier losses
  assert.ok(
    r1.attMorale > r1.defMorale,
    `Disciplined army morale (${r1.attMorale}) should hold higher than undisciplined (${r1.defMorale})`
  );
  assert.ok(
    r1.attTroops > r1.defTroops,
    `Disciplined army (${r1.attTroops}) should out-trade undisciplined (${r1.defTroops})`
  );

  // Low starting morale directly weakens combat performance
  const lowMoraleSim = simulateBattleRounds({
    btl: { ...baseBattle, attackerMorale: 38 },
    target,
    attackerNation: makeNation({ id: 'DISC' }),
    defenderNation: makeNation({ id: 'WEAK' }),
    isRebelBattle: false,
    isDefEncircled: false,
    attNationalSupply: null,
    defNationalSupply: null,
    roundsToSimulate: 2,
    nextTick: 11,
    gameMode: 'EMPIRES_1440',
  });
  const fullMoraleSim = simulateBattleRounds({
    btl: { ...baseBattle, attackerMorale: 100 },
    target,
    attackerNation: makeNation({ id: 'DISC' }),
    defenderNation: makeNation({ id: 'WEAK' }),
    isRebelBattle: false,
    isDefEncircled: false,
    attNationalSupply: null,
    defNationalSupply: null,
    roundsToSimulate: 2,
    nextTick: 11,
    gameMode: 'EMPIRES_1440',
  });
  assert.ok(
    fullMoraleSim.defTroops < lowMoraleSim.defTroops,
    'Full-morale army must inflict more casualties than a low-morale army'
  );
});

test('Construction batch planner matches canonical Lv.3+ cost and blocks re-queuing or rebuilding maxed buildings', () => {
  const player = makeNation({
    id: 'TR',
    treasury: 50000,
    unlockedTechs: [
      'eco_2b',
      'adm_1b',
      'sci_4b',
      'sci_6b',
      'sci_11b',
      'eco_3',
      'eco_6',
      'eco_9',
    ],
  });
  const factoryDef = BUILDINGS.find((b) => b.id === 'factory')!;
  const cap = makeTerritory({
    id: 'CAP',
    ownerId: 'TR',
    isCapital: true,
    buildings: {
      factory: 3,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
    },
  });

  // 1. Batch planner must match computeBuildingUpgradeCost exactly even with stacked discounts & Lv.3+ curve
  const canonicalLv4Cost = computeBuildingUpgradeCost(factoryDef.baseCost, 3, player);
  const plan = computeAffordableBatchPlan({
    kind: 'BUILDING',
    buildingType: 'factory',
    playerNation: player,
    ownedTerritories: [cap],
  });
  assert.equal(plan.eligibleCount, 1);
  assert.equal(plan.totalGoldCost, canonicalLv4Cost);

  // 2. Queue factory Lv.4 -> trying to queue again must be rejected with clear toast and no duplicate queue entry
  const res1 = upgradeBuildingDomain({
    territoryId: 'CAP',
    building: 'factory',
    territories: { CAP: cap },
    nations: { TR: player },
    playerNationId: 'TR',
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(res1.territories?.CAP.constructionQueue?.length, 1);

  const resDup = upgradeBuildingDomain({
    territoryId: 'CAP',
    building: 'factory',
    territories: res1.territories!,
    nations: res1.nations!,
    playerNationId: 'TR',
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(resDup.territories, undefined, 'Duplicate build must not mutate territories');
  assert.ok(resDup.toastMessage?.includes('zaten devam ediyor'));

  const planAfterQueue = computeAffordableBatchPlan({
    kind: 'BUILDING',
    buildingType: 'factory',
    playerNation: res1.nations!.TR,
    ownedTerritories: [res1.territories!.CAP],
  });
  assert.equal(planAfterQueue.eligibleCount, 0, 'Queued city must not appear eligible in batch planner');

  // 3. Maxed building must return clear toast and not spend gold
  const maxedCap = makeTerritory({
    id: 'CAP',
    ownerId: 'TR',
    isCapital: true,
    buildings: {
      factory: factoryDef.maxLevel + 5,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
    },
  });
  const resMaxed = upgradeBuildingDomain({
    territoryId: 'CAP',
    building: 'factory',
    territories: { CAP: maxedCap },
    nations: { TR: player },
    playerNationId: 'TR',
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(resMaxed.nations, undefined, 'Maxed building must not deduct treasury');
  assert.ok(
    resMaxed.toastMessage?.includes('azami seviyede'),
    `Expected azami seviyede toast, got: ${resMaxed.toastMessage}`
  );
});
