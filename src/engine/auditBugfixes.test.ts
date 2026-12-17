import test from 'node:test';
import assert from 'node:assert/strict';
import { useGameStore } from '../store/useGameStore';
import { executeDiplomaticActionDomain } from './actions/diplomaticActions';
import {
  batchUpgradeBuildingDomain,
  computeBuildingUpgradeCost,
  startMissionaryDomain,
} from './actions/provinceDevelopmentActions';
import { executeDisembarkFromSeaDomain } from './actions/seaArmyActions';
import {
  executeBatchArmyMoveDomain,
  siegeBombardmentDomain,
} from './actions/armyMovementActions';
import { respondToDiplomaticOfferDomain } from './actions/territorialDiplomacyActions';
import { applyEnemyPeaceDictateDomain } from './ai/aiPeaceSettlements';
import { evaluateAiBorderOffensiveOrBuildup } from './ai/aiDomesticAndEconomy';
import { evacuateInvalidStationedArmies } from './core/stationedArmyHelpers';
import { relationKey } from './core/diplomacyHelpers';
import { calculateNationEconomy } from './simulationEngine';
import { computeGameTick } from './tickEngine';
import { createTacticalBattle, resolveTacticalRound } from './tacticalBattleEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  SeaArmy,
  Territory,
} from '../types/game';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

test('Battle BOMBARD charges 120 gold and is single-use; Siege BOMBARD charges 100 gold with 10-day cooldown', () => {
  const prevState = useGameStore.getState();
  try {
    const natA = mkFaz3Nation('A', { treasury: 500 });
    const natB = mkFaz3Nation('B', { treasury: 500 });
    const tTarget = mkFaz3Territory('T_B', {
      ownerId: 'B',
      garrison: 5000,
      castleWallHp: 100,
      siege: {
        territoryId: 'T_B',
        attackerId: 'A',
        defenderId: 'B',
        attackerTroops: 6000,
        attackerUnits: { infantry: 6000, armor: 0, airDrone: 0 },
        progress: 20,
        wallIntegrity: 100,
        startedTick: 1,
      },
    });
    const battle: ActiveBattle = {
      id: 'btl_test',
      territoryId: 'T_B',
      attackerId: 'A',
      defenderId: 'B',
      attackerTroops: 6000,
      attackerInitialTroops: 6000,
      attackerUnits: { infantry: 6000, armor: 0, airDrone: 0 },
      attackerFrontline: 6000,
      attackerBackline: 0,
      defenderTroops: 5000,
      defenderInitialTroops: 5000,
      defenderUnits: { infantry: 5000, armor: 0, airDrone: 0 },
      defenderFrontline: 5000,
      defenderBackline: 0,
      round: 1,
      combatWidth: 20000,
      attackerMorale: 100,
      defenderMorale: 100,
    };

    useGameStore.setState({
      playerNationId: 'A',
      tick: 50,
      nations: { A: natA, B: natB },
      territories: { T_B: tTarget },
      battles: [battle],
      wars: [
        {
          id: 'w1',
          name: 'A-B',
          attackerId: 'A',
          defenderId: 'B',
          attackers: ['A'],
          defenders: ['B'],
          startedTick: 1,
          attackerWarScore: 0,
          casualtiesAttacker: 0,
          casualtiesDefender: 0,
        },
      ],
    });

    // First battle bombardment succeeds and deducts 120 gold
    useGameStore.getState().applyTacticalOrder('T_B', 'BOMBARD');
    let st = useGameStore.getState();
    assert.equal(st.nations['A'].treasury, 380);
    assert.equal(st.battles[0].attackerBombardUsed, true);
    const defAfterFirst = st.battles[0].defenderTroops;

    // Second battle bombardment is blocked (no gold deducted, no extra damage)
    useGameStore.getState().applyTacticalOrder('T_B', 'BOMBARD');
    st = useGameStore.getState();
    assert.equal(st.nations['A'].treasury, 380);
    assert.equal(st.battles[0].defenderTroops, defAfterFirst);

    // Clear active battle to test siege bombardment cooldown & 100g cost
    useGameStore.setState({ battles: [] });
    useGameStore.getState().applyTacticalOrder('T_B', 'BOMBARD');
    st = useGameStore.getState();
    assert.equal(st.nations['A'].treasury, 280);
    assert.equal(st.territories['T_B'].siege?.lastBombardTick, 50);
    const wallAfterFirst = st.territories['T_B'].castleWallHp;

    // Within 10-day cooldown: blocked
    useGameStore.setState({ tick: 55 });
    useGameStore.getState().applyTacticalOrder('T_B', 'BOMBARD');
    st = useGameStore.getState();
    assert.equal(st.nations['A'].treasury, 280);
    assert.equal(st.territories['T_B'].castleWallHp, wallAfterFirst);

    // After 10 days: allowed again
    useGameStore.setState({ tick: 60 });
    useGameStore.getState().applyTacticalOrder('T_B', 'BOMBARD');
    st = useGameStore.getState();
    assert.equal(st.nations['A'].treasury, 180);
    assert.ok((st.territories['T_B'].castleWallHp ?? 100) < (wallAfterFirst ?? 100));
  } finally {
    useGameStore.setState(prevState);
  }
});

test('recruitOrAssignGeneral recruits once with gold and switches activeGeneralId cleanly without double-charging', () => {
  const prevState = useGameStore.getState();
  try {
    const nat = mkFaz3Nation('TUR', {
      treasury: 2000,
      recruitedGeneralIds: ['cmd_mete'],
      activeGeneralId: 'cmd_mete',
    });
    const terr = mkFaz3Territory('ANK', {
      ownerId: 'TUR',
      garrison: 2000,
      units: { infantry: 2000, armor: 0, airDrone: 0 },
    });

    useGameStore.setState({
      gameMode: 'STANDARD_2026',
      playerNationId: 'TUR',
      nations: { TUR: nat },
      territories: { ANK: terr },
    });

    useGameStore.getState().recruitOrAssignGeneral('cmd_selim');
    const afterRecruit = useGameStore.getState().nations['TUR'];
    assert.ok(afterRecruit.recruitedGeneralIds?.includes('cmd_selim'));
    assert.equal(afterRecruit.activeGeneralId, 'cmd_selim');
    const treasuryAfterRecruit = afterRecruit.treasury;
    assert.ok(treasuryAfterRecruit < 2000);

    // Switching back and forth between already-recruited generals charges 0 extra gold
    useGameStore.getState().recruitOrAssignGeneral('cmd_mete');
    useGameStore.getState().recruitOrAssignGeneral('cmd_selim');
    const afterSwitch = useGameStore.getState().nations['TUR'];
    assert.equal(afterSwitch.treasury, treasuryAfterRecruit);
    assert.equal(afterSwitch.activeGeneralId, 'cmd_selim');
  } finally {
    useGameStore.setState(prevState);
  }
});

test('Diplomatic pact cancellations apply penalties and lifting embargo improves score without clearing unrelated flags', () => {
  const nations = {
    A: mkFaz3Nation('A', { diplomacyPoints: 100 }),
    B: mkFaz3Nation('B', { diplomacyPoints: 100 }),
  };
  const baseRel: DiplomaticRelation = {
    nationA: 'A',
    nationB: 'B',
    score: 20,
    isAllied: false,
    allianceType: null,
    hasNonAggression: true,
    hasTradeAgreement: true,
    hasEmbargo: true,
    hasMilitaryAccess: false,
    truceUntilTick: 0,
  };
  const relAB = relationKey('A', 'B');
  const relations = { [relAB]: baseRel };

  const napCancel = executeDiplomaticActionDomain({
    targetNationId: 'B',
    action: 'NON_AGGRESSION',
    playerNationId: 'A',
    totalPlayerGarrison: 5000,
    tick: 10,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: {},
    relations,
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(napCancel.relations?.[relAB].hasNonAggression, false);
  assert.equal(napCancel.relations?.[relAB].score, 12); // 20 - 8

  const tradeCancel = executeDiplomaticActionDomain({
    targetNationId: 'B',
    action: 'TRADE',
    playerNationId: 'A',
    totalPlayerGarrison: 5000,
    tick: 10,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: {},
    relations,
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(tradeCancel.relations?.[relAB].hasTradeAgreement, false);
  assert.equal(tradeCancel.relations?.[relAB].hasEmbargo, true); // untouched!
  assert.equal(tradeCancel.relations?.[relAB].score, 15); // 20 - 5

  const embargoLift = executeDiplomaticActionDomain({
    targetNationId: 'B',
    action: 'EMBARGO',
    playerNationId: 'A',
    totalPlayerGarrison: 5000,
    tick: 10,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: {},
    relations,
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(embargoLift.relations?.[relAB].hasEmbargo, false);
  assert.equal(embargoLift.relations?.[relAB].score, 30); // 20 + 10
});

test('Espionage intelligence spy SEND_SPY and RECALL_SPY manage network without altering enemy garrison or treasury', () => {
  const nations = {
    A: mkFaz3Nation('A', { treasury: 1000, diplomacyPoints: 100 }),
    B: mkFaz3Nation('B', { treasury: 50 }),
  };
  const territories = {
    T_B: mkFaz3Territory('T_B', {
      ownerId: 'B',
      garrison: 200,
      units: { infantry: 200, armor: 0, airDrone: 0 },
      buildings: { factory: 0, barracks: 0, fortress: 2, university: 0, tradeHub: 0, supplyDepot: 0 },
    }),
  };

  const sent = executeDiplomaticActionDomain({
    targetNationId: 'B',
    action: 'SEND_SPY',
    playerNationId: 'A',
    totalPlayerGarrison: 5000,
    tick: 10,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations: {},
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.ok(sent.nations?.A.spyNetworks?.B);
  assert.equal(sent.territories, undefined);
  assert.equal(sent.nations?.B.treasury, 50);

  const recalled = executeDiplomaticActionDomain({
    targetNationId: 'B',
    action: 'RECALL_SPY',
    playerNationId: 'A',
    totalPlayerGarrison: 5000,
    tick: 12,
    gameMode: 'EMPIRES_1440',
    nations: sent.nations!,
    territories,
    relations: {},
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(recalled.nations?.A.spyNetworks?.B, undefined);
});

test('applyEnemyPeaceDictateDomain returns surviving armies from restored cities, cancelled sieges, battles, and movements', () => {
  const nations = {
    P: mkFaz3Nation('P', { capitalTerritoryId: 'P1' }),
    E: mkFaz3Nation('E', { capitalTerritoryId: 'E1' }),
  };
  const territories: Record<string, Territory> = {
    P1: mkFaz3Territory('P1', { ownerId: 'P', coreOwnerId: 'P', isCapital: true, garrison: 2000 }),
    P2: mkFaz3Territory('P2', {
      ownerId: 'E',
      coreOwnerId: 'P',
      isOccupied: true,
      occupiedFromId: 'P',
      garrison: 3000,
      units: { infantry: 3000, armor: 0, airDrone: 0 },
    }),
    E1: mkFaz3Territory('E1', {
      ownerId: 'E',
      coreOwnerId: 'E',
      isCapital: true,
      garrison: 4000,
      siege: {
        territoryId: 'E1',
        attackerId: 'P',
        defenderId: 'E',
        attackerTroops: 2500,
        attackerUnits: { infantry: 2500, armor: 0, airDrone: 0 },
        progress: 40,
        wallIntegrity: 80,
        startedTick: 1,
      },
    }),
  };
  const war: ActiveWar = {
    id: 'w_dictate',
    name: 'E - P Savaşı',
    attackerId: 'E',
    defenderId: 'P',
    attackers: ['E'],
    defenders: ['P'],
    startedTick: 1,
    attackerWarScore: 80,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const movements: ArmyMovement[] = [
    {
      id: 'mv1',
      ownerId: 'P',
      fromTerritoryId: 'P1',
      toTerritoryId: 'E1',
      troops: 1500,
      units: { infantry: 1500, armor: 0, airDrone: 0 },
      progress: 50,
      isAttack: true,
    },
  ];

  const res = applyEnemyPeaceDictateDomain({
    offer: {
      id: 'dict1',
      warId: 'w_dictate',
      warName: 'E - P Savaşı',
      winnerNationId: 'E',
      annexedTerritoryIds: [],
      annexedTerritoryNames: [],
      goldReparations: 0,
      vassalizePlayer: false,
      playerRemainingProvincesAfter: 2,
      createdTick: 20,
    },
    playerNationId: 'P',
    tick: 20,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations: {},
    wars: [war],
    movements,
    battles: [],
    newsEvents: [],
  });

  // Player gets P1 (2000) + siege return (2500) + movement return (1500) = 6000!
  assert.equal(res.territories['P1'].garrison, 6000);
  // Enemy gets E1 (4000) + evacuated occupier garrison from P2 (3000) = 7000!
  assert.equal(res.territories['E1'].garrison, 7000);
  assert.equal(res.territories['P2'].ownerId, 'P');
  assert.equal(res.movements.length, 0);
});

test('Allied siege relief victory keeps relief force in stationedArmies instead of donating to ally garrison', () => {
  const nations = {
    P: mkFaz3Nation('P', { capitalTerritoryId: 'P1' }),
    ALLY: mkFaz3Nation('ALLY', { capitalTerritoryId: 'A1' }),
    ENEMY: mkFaz3Nation('ENEMY', { capitalTerritoryId: 'E1' }),
  };
  const territories: Record<string, Territory> = {
    P1: mkFaz3Territory('P1', { ownerId: 'P', neighbors: ['A1'], garrison: 5000 }),
    A1: mkFaz3Territory('A1', {
      ownerId: 'ALLY',
      neighbors: ['P1', 'E1'],
      garrison: 200,
      units: { infantry: 200, armor: 0, airDrone: 0 },
      siege: {
        territoryId: 'A1',
        attackerId: 'ENEMY',
        defenderId: 'ALLY',
        attackerTroops: 1200,
        attackerUnits: { infantry: 1200, armor: 0, airDrone: 0 },
        progress: 35,
        wallIntegrity: 90,
        startedTick: 1,
      },
    }),
    E1: mkFaz3Territory('E1', { ownerId: 'ENEMY', neighbors: ['A1'], garrison: 4000 }),
  };
  const relations: Record<string, DiplomaticRelation> = {
    [relationKey('ALLY', 'P')]: {
      nationA: 'ALLY',
      nationB: 'P',
      score: 80,
      isAllied: true,
      allianceType: 'DEFENSIVE',
      hasNonAggression: true,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: true,
      truceUntilTick: 0,
    },
  };
  const wars: ActiveWar[] = [
    {
      id: 'w_rel',
      name: 'ENEMY - ALLY',
      attackerId: 'ENEMY',
      defenderId: 'ALLY',
      attackers: ['ENEMY'],
      defenders: ['ALLY', 'P'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];
  const movements: ArmyMovement[] = [
    {
      id: 'mv_relief',
      ownerId: 'P',
      fromTerritoryId: 'P1',
      toTerritoryId: 'A1',
      finalDestinationId: 'A1',
      troops: 15000,
      units: { infantry: 15000, armor: 0, airDrone: 0 },
      progress: 95,
      isAttack: false,
    },
  ];

  // Run hourly ticks (without triggering daily AI recruitment) until the relief battle finishes
  let state = computeGameTick({
    tick: 10,
    hour: 6,
    hoursStep: 6,
    speed: 3,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'P',
    nations,
    territories,
    relations,
    wars,
    battles: [],
    movements,
    seaArmies: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  for (let step = 0; step < 3 && state.battles.length > 0; step++) {
    state = computeGameTick({
      tick: state.nextTick,
      hour: state.nextHour,
      hoursStep: 6,
      speed: 3,
      gameMode: 'EMPIRES_1440',
      playerNationId: 'P',
      nations: state.nations,
      territories: state.territories,
      relations: state.relations,
      wars: state.wars,
      battles: state.battles,
      movements: state.movements,
      seaArmies: state.seaArmies,
      newsEvents: state.newsEvents,
      settings: DEFAULT_GAME_SETTINGS,
    });
  }

  const a1 = state.territories['A1'];
  assert.equal(a1.siege, null);
  const playerStationed = a1.stationedArmies?.find((st) => st.ownerId === 'P');
  assert.ok(playerStationed && playerStationed.troops > 8000, 'Player relief army must stay owned by P in stationedArmies');
  assert.ok(a1.garrison < 500, 'Ally local garrison must NOT absorb the 15k player relief army');
});

test('Zero-infantry armor-only stationed army evacuation does not synthesize ghost infantry', () => {
  const nations = {
    A: mkFaz3Nation('A', { capitalTerritoryId: 'A1' }),
    B: mkFaz3Nation('B', { capitalTerritoryId: 'B1' }),
  };
  const territories: Record<string, Territory> = {
    A1: mkFaz3Territory('A1', {
      ownerId: 'A',
      garrison: 1000,
      units: { infantry: 0, armor: 1000, airDrone: 0 },
    }),
    B1: mkFaz3Territory('B1', {
      ownerId: 'B',
      garrison: 1000,
      stationedArmies: [
        {
          id: 'stn_armor',
          ownerId: 'A',
          troops: 2000,
          units: { infantry: 0, armor: 2000, airDrone: 0 },
        },
      ],
    }),
  };

  evacuateInvalidStationedArmies({
    territories,
    nations,
    relations: {},
    wars: [],
  });

  assert.equal(territories['A1'].garrison, 3000);
  assert.equal(territories['A1'].units.infantry, 0);
  assert.equal(territories['A1'].units.armor, 3000);
});

test('batchUpgradeBuildingDomain enforces requiredTechId and startMissionaryDomain blocks occupied cities', () => {
  const nations = {
    A: mkFaz3Nation('A', { treasury: 5000, unlockedTechs: [] }),
  };
  const territories = {
    T1: mkFaz3Territory('T1', { ownerId: 'A', isOccupied: false }),
    T2: mkFaz3Territory('T2', { ownerId: 'A', isOccupied: true, religion: 'CHRISTIAN_ORTHODOX' }),
  };

  // highSchool requires sci_6
  const batchRes = batchUpgradeBuildingDomain({
    territories,
    nations,
    playerNationId: 'A',
    building: 'highSchool',
  });
  assert.equal(batchRes.territories, undefined);
  assert.match(batchRes.toastMessage || '', /teknolojisini/);

  const missRes = startMissionaryDomain({
    territoryId: 'T2',
    territories,
    nations,
    playerNationId: 'A',
  });
  assert.equal(missRes.territories, undefined);
  assert.match(missRes.toastMessage || '', /geçici savaş işgalinde/);

  // Shared computeBuildingUpgradeCost applies tech discounts consistently
  const discountedNation = mkFaz3Nation('A', { unlockedTechs: ['eco_2b', 'adm_1b'] });
  const baseCost = computeBuildingUpgradeCost(300, 0, mkFaz3Nation('A'));
  const discCost = computeBuildingUpgradeCost(300, 0, discountedNation);
  assert.ok(discCost < baseCost);
});

test('executeDisembarkFromSeaDomain respects truces, updates relations & AE, and starts progress at 0', () => {
  const nations = {
    A: mkFaz3Nation('A', { capitalTerritoryId: 'A1', aggressiveExpansion: 0 }),
    B: mkFaz3Nation('B', { capitalTerritoryId: 'B1' }),
  };
  const territories = {
    A1: mkFaz3Territory('A1', { ownerId: 'A', isCoastal: true }),
    B1: mkFaz3Territory('B1', { ownerId: 'B', isCoastal: true }),
  };
  const fleet: SeaArmy = {
    id: 'sea1',
    ownerId: 'A',
    name: 'Akdeniz Filosu',
    coords: [28, 36],
    troops: 4000,
    units: { infantry: 4000, armor: 0, airDrone: 0 },
    anchorCoastId: 'A1',
  };
  const truceRel: Record<string, DiplomaticRelation> = {
    [relationKey('A', 'B')]: {
      nationA: 'A',
      nationB: 'B',
      score: -20,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 50,
    },
  };

  // Blocked by truce
  const blocked = executeDisembarkFromSeaDomain({
    sourceSeaArmyId: 'sea1',
    toTerritoryId: 'B1',
    territories,
    nations,
    relations: truceRel,
    wars: [],
    movements: [],
    seaArmies: [fleet],
    playerNationId: 'A',
    moveRatio: 1,
    tick: 20,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
    speed: 1,
    forceDeclareWar: true,
  });
  assert.equal(blocked.wars, undefined);
  assert.match(blocked.toastMessage || '', /ateşkes/);

  // Allowed after truce expires -> updates relations, adds AE, progress=0
  const allowed = executeDisembarkFromSeaDomain({
    sourceSeaArmyId: 'sea1',
    toTerritoryId: 'B1',
    territories,
    nations,
    relations: {},
    wars: [],
    movements: [],
    seaArmies: [fleet],
    playerNationId: 'A',
    moveRatio: 1,
    tick: 60,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
    speed: 1,
    forceDeclareWar: true,
  });
  assert.equal(allowed.wars?.length, 1);
  assert.ok((allowed.nations?.['A'].aggressiveExpansion ?? 0) > 0);
  assert.equal(allowed.relations?.[relationKey('A', 'B')].score, -85);
  assert.equal(allowed.movements?.[0].progress, 0);
});

test('executeBatchArmyMoveDomain adds AE/relations on war declaration and siegeBombardmentDomain guards peacetime', () => {
  const nations = {
    A: mkFaz3Nation('A', { treasury: 1000, aggressiveExpansion: 0 }),
    B: mkFaz3Nation('B', { treasury: 1000 }),
  };
  const territories = {
    A1: mkFaz3Territory('A1', { ownerId: 'A', neighbors: ['B1'], garrison: 5000 }),
    B1: mkFaz3Territory('B1', { ownerId: 'B', neighbors: ['A1'], garrison: 3000, castleWallHp: 100 }),
  };

  const peaceBombard = siegeBombardmentDomain({
    territoryId: 'B1',
    method: 'ARTILLERY',
    territories,
    nations,
    wars: [],
    playerNationId: 'A',
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(peaceBombard.territories, undefined);
  assert.match(peaceBombard.toastMessage || '', /aktif savaşınız bulunmuyor/);

  const batchWar = executeBatchArmyMoveDomain({
    sourceIds: ['A1'],
    toId: 'B1',
    territories,
    nations,
    relations: {},
    wars: [],
    movements: [],
    playerNationId: 'A',
    moveRatio: 1,
    tick: 15,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
    speed: 1,
    forceDeclareWar: true,
  });
  assert.equal(batchWar.wars?.length, 1);
  assert.ok((batchWar.nations?.['A'].aggressiveExpansion ?? 0) > 0);
  assert.equal(batchWar.relations?.[relationKey('A', 'B')].score, -85);
});

test('calculateNationEconomy counts stationedArmies in upkeep and totalUnits', () => {
  const natA = mkFaz3Nation('A', { capitalTerritoryId: 'A1' });
  const natB = mkFaz3Nation('B', { capitalTerritoryId: 'B1' });
  const baseTerrs = {
    A1: mkFaz3Territory('A1', { ownerId: 'A', garrison: 2000 }),
    B1: mkFaz3Territory('B1', { ownerId: 'B', garrison: 2000 }),
  };
  const stationedTerrs = {
    ...baseTerrs,
    B1: {
      ...baseTerrs.B1,
      stationedArmies: [
        {
          id: 'stn1',
          ownerId: 'A',
          troops: 20000,
          units: { infantry: 15000, armor: 5000, airDrone: 0 },
        },
      ],
    },
  };

  const baseEcon = calculateNationEconomy(natA, baseTerrs, { A: natA, B: natB }, {}, []);
  const stationedEcon = calculateNationEconomy(natA, stationedTerrs, { A: natA, B: natB }, {}, []);
  assert.ok(stationedEcon.militaryUpkeep > baseEcon.militaryUpkeep);
  assert.equal(stationedEcon.totalUnits.armor, baseEcon.totalUnits.armor + 5000);
});

test('ALL_OUT_CHARGE negative casualtyReductionPct increases attacker casualties instead of clamping to 0', () => {
  const att = mkFaz3Nation('A');
  const def = mkFaz3Nation('B');
  const t = mkFaz3Territory('T1', {
    ownerId: 'B',
    garrison: 10000,
    units: { infantry: 10000, armor: 0, airDrone: 0 },
  });
  const battle = createTacticalBattle({
    battleId: 'btl_tact',
    territory: t,
    attackerNation: att,
    defenderNation: def,
    attackerTroops: 10000,
    attackerUnits: { infantry: 10000, armor: 0, airDrone: 0 },
  });

  // Compare attacker casualties with ALL_OUT_CHARGE (casualtyReductionPct: -10) vs FLANK_PENETRATION (+8)
  const chargeRes = resolveTacticalRound(battle, 'ALL_OUT_CHARGE', true, att, def);
  const flankRes = resolveTacticalRound(battle, 'FLANK_PENETRATION', true, att, def);
  const chargeAttLoss = battle.attackerTroops - chargeRes.attackerTroops;
  const flankAttLoss = battle.attackerTroops - flankRes.attackerTroops;
  // ALL_OUT_CHARGE has -10% casualty reduction (more incoming casualties) compared to FLANK_PENETRATION (+8%)
  assert.ok(chargeAttLoss > flankAttLoss, `Expected ALL_OUT_CHARGE loss (${chargeAttLoss}) > FLANK_PENETRATION loss (${flankAttLoss})`);
});

test('AI border buildup splits units 0.58/0.42 matching troop ratio and starts at progress 0', () => {
  const nations = {
    AI: mkFaz3Nation('AI', { capitalTerritoryId: 'P_INT' }),
    P: mkFaz3Nation('P', { capitalTerritoryId: 'P_EN' }),
  };
  const territories = {
    P_INT: mkFaz3Territory('P_INT', {
      ownerId: 'AI',
      neighbors: ['P_FR'],
      garrison: 20000,
      units: { infantry: 20000, armor: 0, airDrone: 0 },
    }),
    P_FR: mkFaz3Territory('P_FR', {
      ownerId: 'AI',
      neighbors: ['P_INT', 'P_EN'],
      garrison: 2000,
      units: { infantry: 2000, armor: 0, airDrone: 0 },
    }),
    P_EN: mkFaz3Territory('P_EN', {
      ownerId: 'P',
      neighbors: ['P_FR'],
      garrison: 5000,
    }),
  };

  const res = evaluateAiBorderOffensiveOrBuildup({
    actorId: 'AI',
    actorNation: nations.AI,
    playerNationId: 'P',
    ownedProvinces: [territories.P_INT, territories.P_FR],
    activeTerrs: territories,
    nations,
    relations: {},
    wars: [],
    nextTick: 10,
    actorPersonality: 'CONQUEROR',
    actorInAnyWar: false,
  });

  assert.ok(res?.newMovement);
  assert.equal(res!.newMovement!.progress, 0);
  assert.equal(res!.newMovement!.troops, 8400);
  assert.equal(res!.newMovement!.units.infantry, 8400);
  assert.equal(res!.updatedTerritories!['P_INT'].garrison, 11600);
  assert.equal(res!.updatedTerritories!['P_INT'].units.infantry, 11600);
});

test('Rejecting defensive call-to-arms breaks alliance and evacuates stationed armies', () => {
  const nations = {
    P: mkFaz3Nation('P', { capitalTerritoryId: 'P1' }),
    ALLY: mkFaz3Nation('ALLY', { capitalTerritoryId: 'A1' }),
  };
  const territories: Record<string, Territory> = {
    P1: mkFaz3Territory('P1', { ownerId: 'P', garrison: 2000 }),
    A1: mkFaz3Territory('A1', {
      ownerId: 'ALLY',
      garrison: 2000,
      stationedArmies: [
        {
          id: 'stn_p',
          ownerId: 'P',
          troops: 5000,
          units: { infantry: 5000, armor: 0, airDrone: 0 },
        },
      ],
    }),
  };
  const relKey = relationKey('ALLY', 'P');
  const relations: Record<string, DiplomaticRelation> = {
    [relKey]: {
      nationA: 'ALLY',
      nationB: 'P',
      score: 60,
      isAllied: true,
      allianceType: 'DEFENSIVE',
      hasNonAggression: true,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };

  const patch = respondToDiplomaticOfferDomain({
    offer: {
      id: 'off1',
      fromNationId: 'ALLY',
      kind: 'CALL_TO_ARMS_DEFENSIVE',
      createdTick: 10,
      expiresTick: 25,
      message: 'Yardım',
    },
    accept: false,
    playerNationId: 'P',
    tick: 10,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations,
    wars: [],
    newsEvents: [],
  });

  assert.equal(patch.relations?.[relKey].isAllied, false);
  assert.equal(patch.territories?.['A1'].stationedArmies, undefined);
  assert.equal(patch.territories?.['P1'].garrison, 7000);
});

test('Allied AI armies stationed in player territory automatically withdraw home when no siege or battle is active, while player armies in allied territory stay under player control', () => {
  const nations = {
    P: mkFaz3Nation('P', { capitalTerritoryId: 'P1' }),
    ALLY: mkFaz3Nation('ALLY', { capitalTerritoryId: 'A1' }),
  };
  const territories: Record<string, Territory> = {
    P1: mkFaz3Territory('P1', {
      ownerId: 'P',
      garrison: 2500,
      stationedArmies: [
        {
          id: 'stn_ally_in_player',
          ownerId: 'ALLY',
          troops: 6000,
          units: { infantry: 5000, armor: 1000, airDrone: 0 },
        },
      ],
    }),
    A1: mkFaz3Territory('A1', {
      ownerId: 'ALLY',
      garrison: 3000,
      stationedArmies: [
        {
          id: 'stn_player_in_ally',
          ownerId: 'P',
          troops: 4000,
          units: { infantry: 4000, armor: 0, airDrone: 0 },
        },
      ],
    }),
  };
  const relKey = relationKey('ALLY', 'P');
  const relations: Record<string, DiplomaticRelation> = {
    [relKey]: {
      nationA: 'ALLY',
      nationB: 'P',
      score: 75,
      isAllied: true,
      allianceType: 'DEFENSIVE',
      hasNonAggression: true,
      hasTradeAgreement: true,
      hasEmbargo: false,
      hasMilitaryAccess: true,
      truceUntilTick: 0,
    },
  };

  const next = computeGameTick({
    tick: 10,
    hour: 0,
    hoursStep: 6,
    speed: 3,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'P',
    nations,
    territories,
    relations,
    wars: [],
    battles: [],
    movements: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  // Allied AI army inside player's province P1 is automatically returned to ALLY's home province A1
  assert.equal(next.territories['P1'].stationedArmies, undefined);
  assert.equal(next.territories['A1'].garrison, 3000 + 6000);
  // Player's own stationed army inside allied province A1 remains untouched under player control
  assert.equal(next.territories['A1'].stationedArmies?.length, 1);
  assert.equal(next.territories['A1'].stationedArmies?.[0].ownerId, 'P');
  assert.equal(next.territories['A1'].stationedArmies?.[0].troops, 4000);
});


test('AI soft army target sends the whole interior reserve without discarding troops', () => {
  const nations = { AI: mkFaz3Nation('AI', { capitalTerritoryId: 'CAP' }), P: mkFaz3Nation('P') };
  const src = mkFaz3Territory('INT', { ownerId: 'AI', neighbors: ['FR'], garrison: 20000, units: { infantry: 15000, armor: 5000, airDrone: 0 } });
  const front = mkFaz3Territory('FR', { ownerId: 'AI', neighbors: ['INT', 'EN'], garrison: 2000 });
  const extra = Object.fromEntries(Array.from({ length: 8 }, (_, i) => {
    const id = `X${i}`; return [id, mkFaz3Territory(id, { ownerId: 'AI', garrison: 1000 })];
  }));
  const territories = { INT: src, FR: front, EN: mkFaz3Territory('EN', { ownerId: 'P', neighbors: ['FR'], garrison: 5000 }), ...extra };
  const res = evaluateAiBorderOffensiveOrBuildup({ actorId: 'AI', actorNation: nations.AI, playerNationId: 'P',
    ownedProvinces: [src, front, ...Object.values(extra)], activeTerrs: territories, nations, relations: {}, wars: [],
    nextTick: 10, actorPersonality: 'CONQUEROR', actorInAnyWar: false });
  assert.equal(res?.newMovement?.troops, 20000);
  assert.deepEqual(res?.newMovement?.units, src.units);
  assert.equal(res?.updatedTerritories?.INT.garrison, 0);
  assert.equal(res?.newMovement?.aiConsolidateOnArrival, 'all');
});
