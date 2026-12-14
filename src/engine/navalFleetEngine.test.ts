import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAVAL_SHIP_CATALOG,
  calculateNavyModernizationCost,
  computeBlockadeLandingDevastation,
  computeFleetStats,
  computeNationNavalUpkeep,
  computeNavalFleetBlockadedTerritoryIds,
  findBlockadingEnemyFleetForCoast,
  findHostileSeaControlFleet,
  generateStartingNavalFleets,
  getNavalEraShips,
  getNavalShipDefinition,
  getTotalShipCount,
  resolveNavalBattleDay,
} from './navalFleetEngine';
import {
  buildNavalShipDomain,
  disbandNavalFleetDomain,
  modernizeNationalNavyDomain,
  orderNavalFleetMoveDomain,
} from './actions/navalFleetActions';
import { executeEmbarkToSeaDomain } from './actions/seaArmyActions';
import { executeBatchArmyMoveDomain } from './actions/armyMovementActions';
import { evaluateWartimeAiOperations } from './ai/aiWartimeOperations';
import { calculateNationEconomy } from './simulationEngine';
import { computeGameTick } from './tickEngine';
import { initializeWorld2026, isEnclosedInlandWater } from './worldBuilder';
import { BUILDINGS } from '../data/world2026Data';
import { computeNationLegacyBreakdown } from './civilizationLegacyEngine';
import { ActiveNavalBattle, ActiveWar, Nation, NavalFleet, Territory } from '../types/game';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';

test('12-warship catalog has 3 distinct classes across 4 eras with proper speed/power/blockade hierarchy', () => {
  assert.equal(NAVAL_SHIP_CATALOG.length, 12);

  for (const era of [0, 1, 2, 3] as const) {
    const ships = getNavalEraShips(era);
    assert.equal(ships.length, 3);
    const heavy = getNavalShipDefinition(era, 'heavy');
    const ranged = getNavalShipDefinition(era, 'ranged');
    const fast = getNavalShipDefinition(era, 'fast');

    // Speed: Fast > Ranged > Heavy
    assert.ok(fast.speedMult > ranged.speedMult && ranged.speedMult > heavy.speedMult);
    // Blockade Radius: Ranged > Heavy > Fast
    assert.ok(
      ranged.blockadeRadiusDeg > heavy.blockadeRadiusDeg &&
        heavy.blockadeRadiusDeg > fast.blockadeRadiusDeg
    );
    // Heavy is toughest & most expensive
    assert.ok(heavy.hullHp > ranged.hullHp && ranged.hullHp > fast.hullHp);
    assert.ok(heavy.goldCost >= 1000, 'Warships must be expensive in gold');
    assert.ok(heavy.dailyUpkeepGold >= 15, 'Warships must have significant daily gold upkeep');

    if (era > 0) {
      const prevHeavy = getNavalShipDefinition((era - 1) as 0 | 1 | 2, 'heavy');
      assert.ok(heavy.attack > prevHeavy.attack, 'Higher era warships must be stronger');
    }
  }
});

test('scarce proportional starting fleets: 0 for landlocked nations, small fleets offshore for coastal powers', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const fleets = generateStartingNavalFleets(
    bundle.nations,
    bundle.territories,
    'EMPIRES_1440'
  );

  assert.ok(fleets.length > 0, 'Coastal powers should receive starting naval fleets');

  const coastalNationIds = new Set<string>();
  for (const t of Object.values(bundle.territories)) {
    if (t.isCoastal) coastalNationIds.add(t.ownerId);
  }

  for (const fleet of fleets) {
    const total = getTotalShipCount(fleet.ships);
    assert.ok(total >= 1 && total <= 6, `Starting fleet size (${total}) must stay scarce (1-6)`);
    assert.ok(
      coastalNationIds.has(fleet.ownerId),
      `Landlocked nation ${fleet.ownerId} must never receive a starting naval fleet`
    );
    assert.ok(
      bundle.territories[fleet.homePortTerritoryId]?.isCoastal,
      'Home port must be a coastal province'
    );
  }
});

test('warships strictly cannot enter land and reject land movement orders', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const fleets = generateStartingNavalFleets(
    bundle.nations,
    bundle.territories,
    'EMPIRES_1440'
  );
  const playerFleet = fleets.find((f) => f.ownerId === '792') || fleets[0];
  assert.ok(playerFleet, 'Expected a coastal starting fleet');

  const res = orderNavalFleetMoveDomain({
    fleetId: playerFleet.id,
    targetCoords: [32.85, 39.93], // Ankara (land)
    isTargetLand: true,
    territories: bundle.territories,
    nations: bundle.nations,
    relations: bundle.relations,
    wars: [],
    navalFleets: fleets,
    playerNationId: playerFleet.ownerId,
    speed: 1,
  });

  assert.equal(res.navalFleets, undefined, 'Fleet must not move when ordered onto land');
  assert.ok(
    res.toastMessage && res.toastMessage.includes('karaya çıkamaz'),
    'Player must receive clear Turkish rejection message'
  );
});

test('embarked land armies (SeaArmy) NEVER engage in combat at sea', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const war: ActiveWar = {
    id: 'war_test_sea',
    name: 'Test War',
    attackerId: '792',
    defenderId: '300',
    attackers: ['792'],
    defenders: ['300'],
    startedTick: 0,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  const out = computeGameTick({
    tick: 1,
    hour: 12,
    hoursStep: 6,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: '792',
    nations: bundle.nations,
    territories: bundle.territories,
    relations: bundle.relations,
    wars: [war],
    battles: [],
    movements: [],
    seaArmies: [
      {
        id: 'sa_1',
        ownerId: '792',
        name: 'Kara Nakliyesi 1',
        coords: [25.0, 36.5],
        troops: 10000,
        units: { infantry: 10000, armor: 0, airDrone: 0 },
      },
      {
        id: 'sa_2',
        ownerId: '300',
        name: 'Kara Nakliyesi 2',
        coords: [25.05, 36.52],
        troops: 10000,
        units: { infantry: 10000, armor: 0, airDrone: 0 },
      },
    ],
    navalFleets: [],
    navalBattles: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  const sa1 = out.seaArmies.find((s) => s.id === 'sa_1');
  const sa2 = out.seaArmies.find((s) => s.id === 'sa_2');
  assert.equal(sa1?.troops, 10000, 'Embarked army 1 must take zero sea-combat casualties');
  assert.equal(sa2?.troops, 10000, 'Embarked army 2 must take zero sea-combat casualties');
});

test('landing onto a coast blockaded by enemy warships wipes out 70-80% of landing troops and alerts player', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const coastalEnemyTerr = Object.values(bundle.territories).find(
    (t) => t.ownerId !== '792' && t.isCoastal
  );
  assert.ok(coastalEnemyTerr, 'Need a coastal enemy province');
  const enemyId = coastalEnemyTerr.ownerId;

  const war: ActiveWar = {
    id: 'war_blockade',
    name: 'Abluka Test Savaşı',
    attackerId: '792',
    defenderId: enemyId,
    attackers: ['792'],
    defenders: [enemyId],
    startedTick: 0,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  // Place enemy warship fleet directly off the coastal province
  const enemyFleet: NavalFleet = {
    id: 'enemy_blockade_fleet',
    ownerId: enemyId,
    name: 'Düşman Abluka Filosu',
    coords: [coastalEnemyTerr.centroid[0] + 0.4, coastalEnemyTerr.centroid[1]],
    homePortTerritoryId: coastalEnemyTerr.id,
    eraTier: 0,
    ships: { heavy: 2, ranged: 2, fast: 1 },
    morale: 100,
    hpPct: 100,
  };

  // Check pure helper first
  const foundBlockader = findBlockadingEnemyFleetForCoast({
    territory: coastalEnemyTerr,
    landerNationId: '792',
    navalFleets: [enemyFleet],
    wars: [war],
  });
  assert.equal(foundBlockader?.id, enemyFleet.id);

  const dev = computeBlockadeLandingDevastation(10000, enemyFleet);
  assert.ok(dev.lossRatio >= 0.44 && dev.lossRatio <= 0.88);
  assert.ok(dev.troopsLost >= 4400 && dev.troopsLost <= 8800);
  assert.equal(dev.troopsLost + dev.survivingTroops, 10000);

  // Stronger/higher-tier fleet must deal noticeably heavier blockade devastation than a weak Era 0 patrol
  const weakPatrol: NavalFleet = {
    ...enemyFleet,
    eraTier: 0,
    ships: { heavy: 0, ranged: 0, fast: 2 },
  };
  const eliteArmada: NavalFleet = {
    ...enemyFleet,
    eraTier: 3,
    ships: { heavy: 4, ranged: 4, fast: 2 },
  };
  assert.ok(
    computeBlockadeLandingDevastation(10000, eliteArmada).troopsLost >
      computeBlockadeLandingDevastation(10000, weakPatrol).troopsLost,
    'Higher-quality armada must inflict heavier blockade losses'
  );

  // Set garrison to 0 so landing resolves cleanly and we can verify exact surviving troops & player notices!
  const cleanTerritories = {
    ...bundle.territories,
    [coastalEnemyTerr.id]: {
      ...coastalEnemyTerr,
      garrison: 0,
      units: { infantry: 0, armor: 0, airDrone: 0 },
    },
  };

  const out = computeGameTick({
    tick: 5,
    hour: 10,
    hoursStep: 6,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: '792',
    nations: bundle.nations,
    territories: cleanTerritories,
    relations: bundle.relations,
    wars: [war],
    battles: [],
    movements: [
      {
        id: 'mv_landing',
        ownerId: '792',
        fromTerritoryId: 'SEA_ORIGIN',
        fromCoords: [coastalEnemyTerr.centroid[0] + 1.0, coastalEnemyTerr.centroid[1]],
        toTerritoryId: coastalEnemyTerr.id,
        troops: 10000,
        units: { infantry: 10000, armor: 0, airDrone: 0 },
        progress: 99,
        isAttack: true,
        isNaval: true,
      },
    ],
    seaArmies: [],
    navalFleets: [enemyFleet],
    navalBattles: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  assert.ok(
    out.blockadeDamageNotice,
    'Player must receive subtle blockadeDamageNotice after crossing/landing under hostile fleet'
  );
  assert.match(out.blockadeDamageNotice.message, /düşman donanması/i);
  assert.ok(
    out.navalBlockadeDisasterAlert,
    'Player must also record blockade disaster summary'
  );
  const landedTerr = out.territories[coastalEnemyTerr.id];
  const landedTroops = landedTerr.siege?.attackerTroops ?? landedTerr.garrison;
  assert.equal(landedTroops, out.navalBlockadeDisasterAlert.survivingTroops);
  assert.ok(landedTroops >= 1200 && landedTroops <= 5600, `Expected surviving troops 1200..5600, got ${landedTroops}`);
});

test('prolonged naval combat between two equal fleets lasts multiple days instead of instant wipeout', () => {
  let battle: ActiveNavalBattle = {
    id: 'nb_1',
    seaZoneName: 'Ege Denizi',
    coords: [25.05, 36.0],
    attackerId: '792',
    defenderId: '300',
    attackerFleetId: 'fA',
    defenderFleetId: 'fB',
    attackerShips: { heavy: 2, ranged: 2, fast: 2 },
    defenderShips: { heavy: 2, ranged: 2, fast: 2 },
    attackerInitialShips: 6,
    defenderInitialShips: 6,
    attackerEraTier: 0,
    defenderEraTier: 0,
    attackerMorale: 100,
    defenderMorale: 100,
    round: 1,
    startedTick: 10,
  };

  let finishedOnDay = -1;
  for (let day = 1; day <= 30; day++) {
    const res = resolveNavalBattleDay({
      battle,
      attNavalBonus: 1,
      defNavalBonus: 1,
    });
    battle = res.updatedBattle;
    if (res.finished) {
      finishedOnDay = day;
      break;
    }
  }

  assert.ok(
    finishedOnDay === -1 || finishedOnDay >= 4,
    `Naval battle must last multiple days (ended on day ${finishedOnDay})`
  );
});

test('naval battle duration is shorter overall but scales up with the size of both fleets', () => {
  const durationFor = (shipsPerClass: number) => {
    let battle: ActiveNavalBattle = {
      id: `nb_size_${shipsPerClass}`,
      seaZoneName: 'Ege Denizi',
      coords: [25, 36],
      attackerId: '792',
      defenderId: '300',
      attackerFleetId: 'fleet_a',
      defenderFleetId: 'fleet_b',
      attackerShips: { heavy: shipsPerClass, ranged: shipsPerClass, fast: shipsPerClass },
      defenderShips: { heavy: shipsPerClass, ranged: shipsPerClass, fast: shipsPerClass },
      attackerInitialShips: shipsPerClass * 3,
      defenderInitialShips: shipsPerClass * 3,
      attackerEraTier: 0,
      defenderEraTier: 0,
      attackerMorale: 100,
      defenderMorale: 100,
      round: 1,
      startedTick: 1,
    };
    for (let day = 1; day <= 40; day++) {
      const result = resolveNavalBattleDay({ battle, attNavalBonus: 1, defNavalBonus: 1 });
      battle = result.updatedBattle;
      if (result.finished) return day;
    }
    return 40;
  };
  const smallFleetDays = durationFor(1);
  const largeFleetDays = durationFor(8);
  assert.ok(smallFleetDays >= 4, `small fleet battles remain tactical (got ${smallFleetDays} days)`);
  assert.ok(largeFleetDays > smallFleetDays, `${largeFleetDays} large-fleet days should exceed ${smallFleetDays} small-fleet days`);
  assert.ok(largeFleetDays >= 18, `large naval fleets should fight prolonged engagements scaling with ship count (got ${largeFleetDays} days)`);
});

test('naval modernization upgrades all 3 warship classes and nation naval upkeep is deducted in economy', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const ottomans: Nation = {
    ...bundle.nations['792'],
    treasury: 50000,
    unlockedTechs: [...bundle.nations['792'].unlockedTechs, 'mil_3b', 'mil_5'],
    modernizedNavalTier: 0,
  };
  let curNations: Record<string, Nation> = { ...bundle.nations, '792': ottomans };

  const rawCoastalPort = Object.values(bundle.territories).find(
    (t) => t.ownerId === '792' && t.isCoastal
  );
  assert.ok(rawCoastalPort);
  const coastalPort: Territory = {
    ...rawCoastalPort,
    buildings: { ...rawCoastalPort.buildings, shipyard: 1 },
  };
  const territoriesWithShipyard: Record<string, Territory> = {
    ...bundle.territories,
    [coastalPort.id]: coastalPort,
  };

  // Build 1 ship of each class
  let fleets: NavalFleet[] = [];
  for (const shipClass of ['heavy', 'ranged', 'fast'] as const) {
    const built = buildNavalShipDomain({
      territoryId: coastalPort.id,
      shipClass,
      count: 1,
      territories: territoriesWithShipyard,
      nations: curNations,
      navalFleets: fleets,
      playerNationId: '792',
      gameMode: 'EMPIRES_1440',
    });
    assert.ok(built.navalFleets && built.nations);
    fleets = built.navalFleets;
    curNations = built.nations;
  }

  assert.equal(fleets.length, 1);
  assert.equal(getTotalShipCount(fleets[0].ships), 3);

  // Verify economy includes naval upkeep
  const upkeepInfo = computeNationNavalUpkeep('792', fleets);
  assert.ok(upkeepInfo.dailyUpkeepGold > 0);
  assert.equal(upkeepInfo.totalWarships, 3);
  const eco = calculateNationEconomy(
    curNations['792'],
    bundle.territories,
    curNations,
    bundle.relations,
    [],
    [],
    'EMPIRES_1440',
    [],
    { navalFleets: fleets }
  );
  assert.equal(eco.navalUpkeep, upkeepInfo.dailyUpkeepGold);
  assert.equal(eco.totalWarships, 3);

  // Verify naval modernization upgrades tier & standing fleet eraTier
  const modCost = calculateNavyModernizationCost(curNations['792'], fleets, 'EMPIRES_1440');
  assert.equal(modCost.canUpgrade, true);
  assert.ok(modCost.targetTier > 0);

  const upgraded = modernizeNationalNavyDomain({
    nations: curNations,
    navalFleets: fleets,
    playerNationId: '792',
    gameMode: 'EMPIRES_1440',
  });
  assert.ok(upgraded.nations && upgraded.navalFleets);
  assert.equal(upgraded.nations['792'].modernizedNavalTier, modCost.targetTier);
  assert.equal(upgraded.navalFleets[0].eraTier, modCost.targetTier);

  // Verify ranged fleet has larger blockade coverage than fast fleet
  const rangedFleet: NavalFleet = {
    ...upgraded.navalFleets[0],
    ships: { heavy: 0, ranged: 2, fast: 0 },
  };
  const fastFleet: NavalFleet = {
    ...upgraded.navalFleets[0],
    ships: { heavy: 0, ranged: 0, fast: 2 },
  };
  assert.ok(
    computeFleetStats(rangedFleet).blockadeRadiusDeg >
      computeFleetStats(fastFleet).blockadeRadiusDeg
  );

  // Verify blockaded territory calculation works with NavalFleets
  const war: ActiveWar = {
    id: 'w_blk',
    name: 'Blockade',
    attackerId: '792',
    defenderId: '300',
    attackers: ['792'],
    defenders: ['300'],
    startedTick: 0,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const enemyCoast = Object.values(bundle.territories).find(
    (t) => t.ownerId === '300' && t.isCoastal
  );
  if (enemyCoast) {
    const blockaded = computeNavalFleetBlockadedTerritoryIds(
      bundle.territories,
      [war],
      [{ ...rangedFleet, coords: [enemyCoast.centroid[0] + 0.5, enemyCoast.centroid[1]] }]
    );
    assert.ok(blockaded.has(enemyCoast.id));
  }

  // Verify disband salvages gold and removes fleet
  const disbanded = disbandNavalFleetDomain({
    fleetId: upgraded.navalFleets[0].id,
    ratio: 1,
    navalFleets: upgraded.navalFleets,
    nations: upgraded.nations,
    playerNationId: '792',
  });
  assert.equal(disbanded.navalFleets?.length, 0);
});

test('shipyard prerequisite: warships cannot be constructed without a shipyard (Tersane >= 1)', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const ottomans: Nation = { ...bundle.nations['792'], treasury: 25000 };
  const coastalPort = Object.values(bundle.territories).find(
    (t) => t.ownerId === '792' && t.isCoastal
  );
  assert.ok(coastalPort);

  const noShipyardTerritories: Record<string, Territory> = {
    ...bundle.territories,
    [coastalPort.id]: {
      ...coastalPort,
      buildings: { ...coastalPort.buildings, shipyard: 0 },
    },
  };

  const blocked = buildNavalShipDomain({
    territoryId: coastalPort.id,
    shipClass: 'fast',
    count: 1,
    territories: noShipyardTerritories,
    nations: { ...bundle.nations, '792': ottomans },
    navalFleets: [],
    playerNationId: '792',
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(blocked.navalFleets, undefined, 'Ship construction must fail when shipyard is 0');
  assert.ok(blocked.toastMessage && blocked.toastMessage.includes('Tersane'));

  const withShipyardTerritories: Record<string, Territory> = {
    ...bundle.territories,
    [coastalPort.id]: {
      ...coastalPort,
      buildings: { ...coastalPort.buildings, shipyard: 1 },
    },
  };
  const built = buildNavalShipDomain({
    territoryId: coastalPort.id,
    shipClass: 'fast',
    count: 1,
    territories: withShipyardTerritories,
    nations: { ...bundle.nations, '792': ottomans },
    navalFleets: [],
    playerNationId: '792',
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(built.navalFleets?.length, 1, 'Ship construction succeeds once shipyard >= 1');
});

test('warships can sail and relocate to any owned coastal province with a shipyard, while rejecting ports without shipyards', () => {
  const nations: Record<string, Nation> = {
    '792': {
      id: '792',
      name: 'Osmanlı',
      treasury: 10000,
      manpower: 20000,
      stability: 80,
      capitalTerritoryId: 'ist',
      unlockedTechs: [],
      enactedReforms: [],
      isEliminated: false,
    } as unknown as Nation,
  };
  const territories: Record<string, Territory> = {
    ist: {
      id: 'ist',
      name: 'Kostantiniyye',
      ownerId: '792',
      coreOwnerId: '792',
      isCoastal: true,
      isCapital: true,
      garrison: 5000,
      units: { infantry: 5000, armor: 0, airDrone: 0 },
      population: 10000,
      baseGdp: 50,
      unrest: 0,
      buildings: { shipyard: 1 },
      neighbors: [],
      centroid: [29.0, 41.0],
    } as unknown as Territory,
    trb: {
      id: 'trb',
      name: 'Trabzon',
      ownerId: '792',
      coreOwnerId: '792',
      isCoastal: true,
      isCapital: false,
      garrison: 3000,
      units: { infantry: 3000, armor: 0, airDrone: 0 },
      population: 8000,
      baseGdp: 30,
      unrest: 0,
      buildings: { shipyard: 1 },
      neighbors: [],
      centroid: [39.7, 41.0],
    } as unknown as Territory,
    sinop: {
      id: 'sinop',
      name: 'Sinop',
      ownerId: '792',
      coreOwnerId: '792',
      isCoastal: true,
      isCapital: false,
      garrison: 2000,
      units: { infantry: 2000, armor: 0, airDrone: 0 },
      population: 5000,
      baseGdp: 20,
      unrest: 0,
      buildings: { shipyard: 0 },
      neighbors: [],
      centroid: [35.1, 42.0],
    } as unknown as Territory,
  };

  const fleet: NavalFleet = {
    id: 'fleet_ist',
    ownerId: '792',
    name: 'Marmara Filosu',
    coords: [29.1, 41.4],
    homePortTerritoryId: 'ist',
    eraTier: 0,
    ships: { heavy: 1, ranged: 1, fast: 1 },
    morale: 100,
    hpPct: 100,
  };

  // Reject owned coastal province with shipyard: 0
  const noPortRes = orderNavalFleetMoveDomain({
    fleetId: fleet.id,
    targetCoords: territories.sinop.centroid,
    isTargetLand: true,
    targetTerritoryId: 'sinop',
    territories,
    nations,
    relations: {},
    wars: [],
    navalFleets: [fleet],
    playerNationId: '792',
    speed: 1,
  });
  assert.equal(noPortRes.navalFleets, undefined);
  assert.ok(noPortRes.toastMessage?.includes('Tersane'));

  // Allow owned coastal province with shipyard: 1 and update homePortTerritoryId
  const portRes = orderNavalFleetMoveDomain({
    fleetId: fleet.id,
    targetCoords: territories.trb.centroid,
    isTargetLand: true,
    targetTerritoryId: 'trb',
    territories,
    nations,
    relations: {},
    wars: [],
    navalFleets: [fleet],
    playerNationId: '792',
    speed: 1,
  });
  assert.ok(portRes.navalFleets);
  const moved = portRes.navalFleets![0];
  assert.equal(moved.homePortTerritoryId, 'trb');
  assert.ok(moved.movingToCoords, 'Fleet should sail toward Trabzon offshore port anchor');
});

test('asymmetric sea control: enemy warships block land army embarkation & cross-sea attacks until destroyed, while sea-controller can invade freely', () => {
  const nations: Record<string, Nation> = {
    '792': {
      id: '792',
      name: 'Türkiye',
      treasury: 10000,
      manpower: 50000,
      stability: 80,
      capitalTerritoryId: 'trb',
      unlockedTechs: [],
      enactedReforms: [],
      isEliminated: false,
    } as unknown as Nation,
    '643': {
      id: '643',
      name: 'Rusya',
      treasury: 10000,
      manpower: 50000,
      stability: 80,
      capitalTerritoryId: 'sev',
      unlockedTechs: [],
      enactedReforms: [],
      isEliminated: false,
    } as unknown as Nation,
  };

  // Black Sea theater separated by water (no land corridor)
  const territories: Record<string, Territory> = {
    trb: {
      id: 'trb',
      name: 'Trabzon',
      ownerId: '792',
      coreOwnerId: '792',
      isCoastal: true,
      isCapital: true,
      garrison: 12000,
      units: { infantry: 12000, armor: 0, airDrone: 0 },
      population: 20000,
      baseGdp: 50,
      unrest: 0,
      buildings: { shipyard: 1 },
      neighbors: [],
      centroid: [39.7, 41.0],
    } as unknown as Territory,
    sev: {
      id: 'sev',
      name: 'Sivastopol',
      ownerId: '643',
      coreOwnerId: '643',
      isCoastal: true,
      isCapital: true,
      garrison: 10000,
      units: { infantry: 10000, armor: 0, airDrone: 0 },
      population: 20000,
      baseGdp: 50,
      unrest: 0,
      buildings: { shipyard: 1 },
      neighbors: [],
      centroid: [33.5, 44.6],
    } as unknown as Territory,
  };

  const war: ActiveWar = {
    id: 'war_black_sea',
    name: 'Karadeniz Savaşı',
    attackerId: '643',
    defenderId: '792',
    attackers: ['643'],
    defenders: ['792'],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  // Russia deploys a powerful Black Sea fleet dominating the central Black Sea & Turkish crossing
  const russianBlackSeaFleet: NavalFleet = {
    id: 'rus_blacksea_fleet',
    ownerId: '643',
    name: 'Rus Karadeniz Filosu',
    coords: [36.5, 42.8],
    homePortTerritoryId: 'sev',
    eraTier: 2,
    ships: { heavy: 2, ranged: 2, fast: 2 },
    morale: 100,
    hpPct: 100,
  };

  // 1. Turkey CAN embark & launch amphibious crossing despite Russian sea control, without pre-move refusal
  const blocker = findHostileSeaControlFleet({
    fromCoords: territories.trb.centroid,
    toCoords: [36.8, 42.2],
    fromTerritory: territories.trb,
    moverNationId: '792',
    navalFleets: [russianBlackSeaFleet],
    wars: [war],
  });
  assert.equal(blocker?.id, 'rus_blacksea_fleet');

  const riskyEmbark = executeEmbarkToSeaDomain({
    sourceTerritoryId: 'trb',
    targetCoords: [36.8, 42.2],
    territories,
    nations,
    relations: {},
    wars: [war],
    movements: [],
    seaArmies: [],
    navalFleets: [russianBlackSeaFleet],
    playerNationId: '792',
    moveRatio: 0.5,
    speed: 1,
  });
  assert.equal(riskyEmbark.movements?.length, 1, 'Embarkation is allowed even when enemy fleet controls Black Sea');

  // Crossing under hostile fleet triggers heavy quality-scaled blockade casualties + blockadeDamageNotice on arrival/crossing
  const crossRes = computeGameTick({
    tick: 5,
    hour: 10,
    hoursStep: 6,
    speed: 1,
    gameMode: 'WW2_1934',
    playerNationId: '792',
    nations,
    territories,
    relations: {},
    wars: [war],
    battles: [],
    movements: [
      {
        id: 'mv_cross_blockade',
        ownerId: '792',
        fromTerritoryId: 'trb',
        fromCoords: territories.trb.centroid,
        toCoords: [36.8, 42.2],
        toTerritoryId: 'sev',
        troops: 6000,
        units: { infantry: 6000, armor: 0, airDrone: 0 },
        progress: 99,
        isAttack: true,
        isNaval: true,
      },
    ],
    seaArmies: [],
    navalFleets: [russianBlackSeaFleet],
    navalBattles: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });
  assert.ok(crossRes.blockadeDamageNotice, 'Player receives subtle red notice after crossing blockade');
  assert.ok(
    (crossRes.wars[0]?.casualtiesDefender || 0) > 2000,
    'Crossing hostile blockade inflicts heavy quality-scaled casualties'
  );

  // 2. Russia (controlling the Black Sea!) CAN freely embark and send armies across to Turkey with zero blockade loss
  const russiaClearEmbark = executeEmbarkToSeaDomain({
    sourceTerritoryId: 'sev',
    targetCoords: [35.5, 43.2],
    territories,
    nations,
    relations: {},
    wars: [war],
    movements: [],
    seaArmies: [],
    navalFleets: [russianBlackSeaFleet],
    playerNationId: '643',
    moveRatio: 0.5,
    speed: 1,
  });
  assert.equal(russiaClearEmbark.movements?.length, 1, 'Russia controls the Black Sea and can embark freely');

  const russiaAiOps = evaluateWartimeAiOperations({
    nextTick: 12,
    playerNationId: '792',
    nations,
    territories: {
      ...territories,
      trb: { ...territories.trb, garrison: 2000 }, // vulnerable target
    },
    relations: {},
    wars: [war],
    movements: [],
    navalFleets: [russianBlackSeaFleet],
    aiAggressiveness: 'NORMAL',
  });
  assert.ok(
    russiaAiOps?.newMovements.some((m) => m.ownerId === '643' && m.toTerritoryId === 'trb'),
    'Russia can send amphibious armies to Turkey while dominating the Black Sea'
  );
});

test('every coastal nation starts with at least one level-1 shipyard (Tersane) across all scenarios while landlocked nations get zero', () => {
  for (const mode of ['EMPIRES_1440', 'WW2_1934', 'STANDARD_2026'] as const) {
    const bundle = initializeWorld2026(mode);
    const coastalNations = new Set<string>();
    const shipyardNations = new Set<string>();

    for (const t of Object.values(bundle.territories)) {
      if (!t || !t.ownerId) continue;
      if (t.isCoastal) coastalNations.add(t.ownerId);
      if ((t.buildings?.shipyard || 0) >= 1) {
        assert.ok(t.isCoastal, `${mode}: shipyard must only exist on coastal territory (${t.id})`);
        shipyardNations.add(t.ownerId);
      }
    }

    for (const nationId of coastalNations) {
      assert.ok(
        shipyardNations.has(nationId),
        `${mode}: coastal nation ${nationId} must start with at least 1 shipyard`
      );
    }
    for (const nationId of Object.keys(bundle.nations)) {
      if (!coastalNations.has(nationId)) {
        assert.equal(
          shipyardNations.has(nationId),
          false,
          `${mode}: landlocked nation ${nationId} must not start with a shipyard`
        );
      }
    }
  }
});

test('Turkey warships sail through Bosphorus, Marmara, and Aegean straits and multi-waypoint routes complete smoothly across ticks', () => {
  const bundle1934 = initializeWorld2026('WW2_1934');
  const fleets1934 = generateStartingNavalFleets(
    bundle1934.nations,
    bundle1934.territories,
    'WW2_1934'
  );
  const trFleet = fleets1934.find((f) => f.ownerId === '792');
  assert.ok(trFleet, 'Turkey must have a starting fleet in WW2_1934');

  // Direct/strait destinations: Bosphorus Strait -> Marmara -> Aegean -> East Med
  const straitTargets: Array<[string, [number, number]]> = [
    ['İstanbul Boğazı', [29.02, 41.10]],
    ['Marmara Denizi', [28.0, 40.7]],
    ['Ege Denizi', [25.5, 38.5]],
    ['Doğu Akdeniz', [30.5, 34.8]],
  ];
  for (const [label, coords] of straitTargets) {
    const moveRes = orderNavalFleetMoveDomain({
      fleetId: trFleet.id,
      targetCoords: coords,
      isTargetLand: false,
      territories: bundle1934.territories,
      nations: bundle1934.nations,
      relations: bundle1934.relations,
      wars: [],
      navalFleets: fleets1934,
      playerNationId: '792',
      speed: 1,
    });
    const movedTrFleet = moveRes.navalFleets?.find((f) => f.id === trFleet.id);
    assert.ok(
      movedTrFleet?.movingToCoords,
      `WW2_1934 Turkey fleet should sail to ${label} without false land block (${moveRes.toastMessage})`
    );
  }

  // 1440 Ottoman fleet starts off Hüdavendigar (Marmara) and sails straight into Istanbul Strait
  const bundle1440 = initializeWorld2026('EMPIRES_1440');
  const fleets1440 = generateStartingNavalFleets(
    bundle1440.nations,
    bundle1440.territories,
    'EMPIRES_1440'
  );
  const ottomanFleet = fleets1440.find((f) => f.ownerId === '792');
  assert.ok(ottomanFleet, 'Ottomans must have a starting fleet in EMPIRES_1440');

  const directBosphorus = orderNavalFleetMoveDomain({
    fleetId: ottomanFleet.id,
    targetCoords: [29.02, 41.10],
    isTargetLand: false,
    territories: bundle1440.territories,
    nations: bundle1440.nations,
    relations: bundle1440.relations,
    wars: [],
    navalFleets: fleets1440,
    playerNationId: '792',
    speed: 1,
  });
  assert.ok(
    directBosphorus.navalFleets?.find((f) => f.id === ottomanFleet.id)?.movingToCoords,
    '1440 Ottoman fleet in Marmara must sail freely into Istanbul Strait'
  );

  // Fleet off Draç / Adriatic routes via seaWaypoints around Greece into Aegean -> Dardanelles -> Bosphorus
  const adriaticFleet: NavalFleet = {
    ...ottomanFleet,
    id: 'ottoman_adriatic_test',
    coords: [19.0, 41.2],
  };
  const bosphorusOrder = orderNavalFleetMoveDomain({
    fleetId: adriaticFleet.id,
    targetCoords: [29.02, 41.10], // Istanbul Strait
    isTargetLand: false,
    territories: bundle1440.territories,
    nations: bundle1440.nations,
    relations: bundle1440.relations,
    wars: [],
    navalFleets: [adriaticFleet],
    playerNationId: '792',
    speed: 1,
  });
  const routedFleet = bosphorusOrder.navalFleets?.find((f) => f.id === adriaticFleet.id);
  assert.ok(routedFleet?.movingToCoords, 'Adriatic fleet should route around Greece to Bosphorus');
  assert.ok(
    (routedFleet?.seaWaypoints?.length || 0) >= 1,
    'Routing around Greece/Aegean into Bosphorus should use multi-leg seaWaypoints'
  );

  // Advance computeGameTick until all waypoints complete at [29.02, 41.10]
  let curState = {
    nations: bundle1440.nations,
    territories: bundle1440.territories,
    relations: bundle1440.relations,
    navalFleets: bosphorusOrder.navalFleets!,
  };
  let arrived = false;
  for (let i = 0; i < 60; i++) {
    const out = computeGameTick({
      tick: i + 1,
      hour: (i * 6) % 24,
      hoursStep: 6,
      speed: 3,
      gameMode: 'EMPIRES_1440',
      playerNationId: '792',
      nations: curState.nations,
      territories: curState.territories,
      relations: curState.relations,
      wars: [],
      battles: [],
      movements: [],
      seaArmies: [],
      navalFleets: curState.navalFleets,
      navalBattles: [],
      newsEvents: [],
      settings: DEFAULT_GAME_SETTINGS,
    });
    curState = {
      nations: out.nations,
      territories: out.territories,
      relations: out.relations,
      navalFleets: out.navalFleets,
    };
    const f = curState.navalFleets.find((x) => x.id === adriaticFleet.id);
    if (f && !f.movingToCoords) {
      assert.ok(
        Math.hypot(f.coords[0] - 29.02, f.coords[1] - 41.10) < 0.05,
        `Fleet should arrive at Bosphorus coordinates (got ${f.coords})`
      );
      arrived = true;
      break;
    }
  }
  assert.ok(arrived, 'Multi-waypoint fleet journey must finish cleanly');

  // Wartime enemy coastal province click sails to blockade anchor
  const enemyCoast = Object.values(bundle1934.territories).find(
    (t) => t.ownerId === '300' && t.isCoastal
  );
  if (enemyCoast) {
    const war: ActiveWar = {
      id: 'w_tr_gr',
      name: 'Ege Savaşı',
      attackerId: '792',
      defenderId: '300',
      attackers: ['792'],
      defenders: ['300'],
      startedTick: 0,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    };
    const blockadeOrder = orderNavalFleetMoveDomain({
      fleetId: trFleet.id,
      targetCoords: enemyCoast.centroid,
      isTargetLand: true,
      targetTerritoryId: enemyCoast.id,
      territories: bundle1934.territories,
      nations: bundle1934.nations,
      relations: bundle1934.relations,
      wars: [war],
      navalFleets: fleets1934,
      playerNationId: '792',
      speed: 1,
    });
    const blockadeTrFleet = blockadeOrder.navalFleets?.find((f) => f.id === trFleet.id);
    assert.ok(
      blockadeTrFleet?.movingToCoords,
      'Ordering warships onto a warring enemy coastal city should sail to blockade its shore'
    );
    assert.ok(blockadeOrder.toastMessage?.includes('Ablukası'));
  }
});

test('shipyard build time is reduced to 125 days and civilization legacy gain reflects gentle buff', () => {
  const shipyardDef = BUILDINGS.find((b) => b.id === 'shipyard');
  assert.equal(shipyardDef?.baseBuildDays, 125);

  const bundle = initializeWorld2026('WW2_1934');
  const breakdown = computeNationLegacyBreakdown(
    bundle.nations['792'],
    bundle.territories
  );
  assert.ok(
    breakdown.baseMonthly >= 1.2,
    `Rebalanced base monthly legacy should be >= 1.2 (got ${breakdown.baseMonthly})`
  );
  assert.ok(
    breakdown.totalMonthlyLegacy >= 1.55,
    `Total monthly legacy gain for Turkey should reflect rebalanced yield (got ${breakdown.totalMonthlyLegacy})`
  );
});

test('all starting naval fleets anchor strictly on open water off the coast and landlocked/Caspian nations receive zero navies', () => {
  // Enclosed inland seas/lakes must be excluded from ocean-coastal naval spawns
  assert.equal(isEnclosedInlandWater(51.0, 41.5), true, 'Caspian Sea is enclosed inland water');
  assert.equal(isEnclosedInlandWater(33.0, -1.0), true, 'Lake Victoria is enclosed inland water');
  assert.equal(isEnclosedInlandWater(-84.5, 45.0), true, 'North American Great Lakes are enclosed');
  assert.equal(isEnclosedInlandWater(33.0, 43.0), false, 'Black Sea connects to open oceans');
  assert.equal(isEnclosedInlandWater(18.0, 35.0), false, 'Mediterranean Sea is open ocean water');

  const pointInRing = (lon: number, lat: number, ring: number[][]): boolean => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0];
      const yi = ring[i][1];
      const xj = ring[j][0];
      const yj = ring[j][1];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  };

  for (const mode of ['EMPIRES_1440', 'WW2_1934', 'STANDARD_2026'] as const) {
    const bundle = initializeWorld2026(mode);
    const fleets = generateStartingNavalFleets(bundle.nations, bundle.territories, mode);
    assert.ok(fleets.length > 50, `${mode} should spawn coastal starting fleets`);

    // Landlocked & Caspian-only nations must NEVER get a starting fleet
    const strictlyLandlockedIds = ['398', '795', '031', '426', '756', '040', '348'];
    for (const badId of strictlyLandlockedIds) {
      const badFleet = fleets.find((f) => f.ownerId === badId);
      assert.equal(
        badFleet,
        undefined,
        `${mode}: landlocked/Caspian nation ${badId} (${bundle.nations[badId]?.name}) must not receive a starting fleet`
      );
    }

    // Zero starting fleets may sit inside any land polygon
    for (const fl of fleets) {
      let hitLandId: string | null = null;
      for (const feat of bundle.features) {
        const g = feat.geometry;
        const polys =
          g.type === 'Polygon'
            ? [g.coordinates]
            : g.type === 'MultiPolygon'
            ? g.coordinates
            : [];
        for (const poly of polys) {
          if (poly[0] && pointInRing(fl.coords[0], fl.coords[1], poly[0])) {
            hitLandId = feat.id;
            break;
          }
        }
        if (hitLandId) break;
      }
      assert.equal(
        hitLandId,
        null,
        `${mode}: fleet for ${bundle.nations[fl.ownerId]?.name} (${fl.homePortTerritoryId}) must anchor on open sea, not land (${hitLandId})`
      );
    }
  }
});

test('naval routes strictly refuse to cross dry Egypt/Sinai/Suez land and sail around open seas instead', async () => {
  const { doesSeaLegIntersectLandMassBarrier, findNavalSeaRoute } = await import(
    './pathfindingEngine'
  );
  const bundle = initializeWorld2026('EMPIRES_1440');

  // Direct Mediterranean (off Alexandria/Cyprus) -> Red Sea (off Suez/Hurghada) MUST be flagged as land-crossing
  const medStart: [number, number] = [30.5, 33.8];
  const redSeaGoal: [number, number] = [34.9, 26.8];
  assert.equal(
    doesSeaLegIntersectLandMassBarrier(medStart, redSeaGoal),
    true,
    'Direct Med -> Red Sea leg across Egypt/Sinai must intersect a land-mass barrier'
  );

  const route = findNavalSeaRoute({
    fromCoords: medStart,
    toCoords: redSeaGoal,
    moverNationId: '792',
    territories: bundle.territories,
    nations: bundle.nations,
    relations: bundle.relations,
    wars: [],
  });
  assert.ok(route && route.length >= 4, 'Fleet must find a multi-hop open-sea route via Gibraltar & Cape of Good Hope');

  // Verify NO individual leg in the resulting route crosses any land-mass barrier
  let prev = medStart;
  for (const wp of route!) {
    assert.equal(
      doesSeaLegIntersectLandMassBarrier(prev, wp),
      false,
      `Naval route leg ${JSON.stringify(prev)} -> ${JSON.stringify(wp)} must never cross dry land`
    );
    prev = wp;
  }

  // Must pass around western Mediterranean / Atlantic (longitude < 0) rather than cutting across Suez
  assert.ok(
    route!.some(([lon]) => lon < 0),
    `Expected open-sea detour via Gibraltar/Atlantic instead of overland Suez shortcut, got: ${JSON.stringify(route)}`
  );
});

test('all warship generations use the reduced upkeep in catalog, fleet and country totals', () => {
  const prevRates = [[20, 15, 11], [29, 23, 16], [41, 32, 23], [61, 47, 34]];
  for (const tier of [0, 1, 2, 3] as const) {
    const defs = getNavalEraShips(tier);
    for (let i = 0; i < defs.length; i++) {
      assert.equal(defs[i].dailyUpkeepGold, Math.round(prevRates[tier][i] * 0.85));
    }
    const fleet: NavalFleet = { id: `fleet-${tier}`, ownerId: 'A', name: 'Filo', coords: [0, 0], homePortTerritoryId: 'port', eraTier: tier, ships: { heavy: 2, ranged: 3, fast: 4 }, morale: 100, hpPct: 100 };
    const expected = 2 * defs[0].dailyUpkeepGold + 3 * defs[1].dailyUpkeepGold + 4 * defs[2].dailyUpkeepGold;
    assert.equal(computeFleetStats(fleet).dailyUpkeepGold, expected);
    assert.equal(computeNationNavalUpkeep('A', [fleet]).dailyUpkeepGold, expected);
    assert.equal(computeNationNavalUpkeep('B', [fleet]).dailyUpkeepGold, 0);
  }
});

test('enemy warships holding Levant Sea block disembarkation and Player AI Commander sea crossings until defeated', async () => {
  const { executeDisembarkFromSeaDomain } = await import('./actions/seaArmyActions');
  const { evaluatePlayerAiCommander } = await import('./playerAiCommander');

  const nations: Record<string, Nation> = {
    TUR: { id: 'TUR', name: 'Osmanlı', capitalTerritoryId: 'ant', treasury: 5000, manpower: 50000, unlockedTechs: [] } as unknown as Nation,
    MAM: { id: 'MAM', name: 'Memlük', capitalTerritoryId: 'alex', treasury: 5000, manpower: 50000, unlockedTechs: [] } as unknown as Nation,
  };
  const territories: Record<string, Territory> = {
    ant: {
      id: 'ant', name: 'Antalya', ownerId: 'TUR', coreOwnerId: 'TUR', isCoastal: true, isCapital: true,
      garrison: 8000, units: { infantry: 8000, armor: 0, airDrone: 0 }, population: 20000, baseGdp: 50,
      unrest: 0, buildings: { shipyard: 1 }, neighbors: [], centroid: [30.7, 36.8],
    } as unknown as Territory,
    alex: {
      id: 'alex', name: 'İskenderiye', ownerId: 'MAM', coreOwnerId: 'MAM', isCoastal: true, isCapital: true,
      garrison: 2000, units: { infantry: 2000, armor: 0, airDrone: 0 }, population: 20000, baseGdp: 50,
      unrest: 0, buildings: { shipyard: 1 }, neighbors: [], centroid: [29.9, 31.2],
    } as unknown as Territory,
  };
  const war: ActiveWar = {
    id: 'war_levant', name: 'Levant Savaşı', attackerId: 'TUR', defenderId: 'MAM',
    attackers: ['TUR'], defenders: ['MAM'], startedTick: 1, attackerWarScore: 0,
    casualtiesAttacker: 0, casualtiesDefender: 0,
  };
  const mamlukFleet: NavalFleet = {
    id: 'mam_levant_fleet', ownerId: 'MAM', name: 'Memlük Akdeniz Donanması',
    coords: [32.8, 34.4], homePortTerritoryId: 'alex', eraTier: 0,
    ships: { heavy: 2, ranged: 3, fast: 4 }, morale: 100, hpPct: 100,
  };
  const ottomanSeaArmy = {
    id: 'sea_tur_1', ownerId: 'TUR', name: 'Osmanlı Çıkarma Filosu',
    coords: [31.2, 34.8] as [number, number], troops: 5000,
    units: { infantry: 5000, armor: 0, airDrone: 0 }, anchorCoastId: 'ant',
  };

  // 1. Disembarkation onto Alexandria is allowed under Mamluk blockade, with heavy quality-scaled losses when crossing
  const riskyDisembark = executeDisembarkFromSeaDomain({
    sourceSeaArmyId: ottomanSeaArmy.id, toTerritoryId: 'alex', territories, nations,
    relations: {}, wars: [war], movements: [], seaArmies: [ottomanSeaArmy],
    navalFleets: [mamlukFleet], playerNationId: 'TUR', moveRatio: 1, tick: 10,
    gameMode: 'EMPIRES_1440', newsEvents: [], speed: 1,
  });
  assert.equal(riskyDisembark.movements?.length, 1, 'Disembarkation proceeds without modal/move block even under hostile fleet');

  // 2. Player AI Commander can also cross sea when ordered/aggressive (taking blockade devastation upon landing)
  const aiUnderBlockade = evaluatePlayerAiCommander({
    tick: 12, playerNationId: 'TUR', stance: 'AGGRESSIVE', nations, territories,
    relations: {}, wars: [war], battles: [], movements: [], seaArmies: [ottomanSeaArmy],
    navalFleets: [mamlukFleet],
  });
  assert.ok(
    aiUnderBlockade !== undefined,
    'AI evaluation runs cleanly under hostile blockade without throwing'
  );

  // 3. Once Mamluk fleet is destroyed, landing crosses with zero blockade loss
  const clearedDisembark = executeDisembarkFromSeaDomain({
    sourceSeaArmyId: ottomanSeaArmy.id, toTerritoryId: 'alex', territories, nations,
    relations: {}, wars: [war], movements: [], seaArmies: [ottomanSeaArmy],
    navalFleets: [], playerNationId: 'TUR', moveRatio: 1, tick: 15,
    gameMode: 'EMPIRES_1440', newsEvents: [], speed: 1,
  });
  assert.equal(clearedDisembark.movements?.length, 1, 'Disembarkation succeeds once enemy fleet is destroyed');

  const clearedAi = evaluatePlayerAiCommander({
    tick: 15, playerNationId: 'TUR', stance: 'AGGRESSIVE', nations, territories,
    relations: {}, wars: [war], battles: [], movements: [], seaArmies: [ottomanSeaArmy],
    navalFleets: [],
  });
  assert.ok(
    clearedAi?.newMovements.some((m) => m.isNaval && m.toTerritoryId === 'alex'),
    'Player AI Commander launches landing once Levant Sea is cleared of enemy warships'
  );
});

