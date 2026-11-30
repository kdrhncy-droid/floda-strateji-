import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import { computeWorldPowerRankings } from './worldRankings';
import {
  CIVILIZATION_LEGACIES,
  computeBuildingLegacyCost,
  computeCivilizationLegacyModifiers,
  computeNationLegacyBreakdown,
  getNationLegacyPoints,
} from './civilizationLegacyEngine';
import { computeNationDiplomaticQuotas } from './diplomaticRealismEngine';
import { calculateRecruitGoldCost } from './actions/recruitmentActions';
import { computeNationManpowerCap } from './simulationEngine';
import {
  gatherAllArmiesToTerritoryDomain,
  investInCapitalDevelopmentDomain,
  investInLogisticsMobilizationDomain,
  investInMilitaryAcademyDomain,
  investInProvinceEconomyDomain,
  investInResearchAcademyDomain,
  unlockCivilizationLegacyDomain,
  upgradeBuildingDomain,
  upgradeNationalTaxInfrastructureDomain,
} from './empireAndArmyActions';
import { computeCombatStrength } from './core/combatAndNavalCalc';
import {
  calculateProvincePeaceScoreCost,
  resolvePeaceConferenceDomain,
  resolvePeaceDealDomain,
} from './diplomacyAndWarActions';
import { evaluateAiDomesticGovernanceAndBuild, evaluateAiTechAndModernization } from './ai/aiDomesticAndEconomy';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { hydrateSavedPayload } from './saveManager';
import { computeGameTick } from './tickEngine';
import { stationArmyInTerritory } from './core/stationedArmyHelpers';
import { geoMercator } from 'd3-geo';
import {
  getArmyVisibilityZoomThresholds,
  getMapLabelThresholds,
  renderMapLabelsAndBattles,
} from '../map/mapLabelsAndUnitsRenderer';
import {
  renderArmyMovementsLayer,
  renderSeaArmiesLayer,
} from '../map/mapPolygonRenderer';
import { ActiveBattle, ActiveWar } from '../types/game';

test('v1.4.0: Civilization Legacy buildings generate monthly Legacy, Lv.2+ buildings require Gold + Legacy, and EFFICIENT_INFRASTRUCTURE speeds up construction', () => {
  const world = initializeWorld2026('WW2_1934');
  const tur = {
    ...world.nations['792'],
    treasury: 6000,
    legacyPoints: 4, // deliberately below Lv.2 factory cost (5 Legacy)
    civilizationLegacies: {},
  };
  const ankara = {
    ...world.territories['792'],
    constructionQueue: [],
    buildings: {
      ...world.territories['792'].buildings,
      factory: 1, // upgrading Lv.1 -> Lv.2 costs 5 Legacy
      monument: 0,
      nationalMuseum: 0,
    },
  };
  const nations = { ...world.nations, '792': tur };
  const territories = { ...world.territories, '792': ankara };

  assert.equal(computeBuildingLegacyCost('monument', 0), 0);
  assert.equal(computeBuildingLegacyCost('nationalMuseum', 2), 0);
  assert.equal(computeBuildingLegacyCost('factory', 0), 0);
  assert.ok(computeBuildingLegacyCost('factory', 1) >= 5);

  // 1. Insufficient Legacy blocks Lv.2 factory upgrade even with 6000 Gold
  const blockedFactory = upgradeBuildingDomain({
    territoryId: '792',
    building: 'factory',
    territories,
    nations,
    playerNationId: '792',
  });
  assert.equal(blockedFactory.nations, undefined);
  assert.match(blockedFactory.toastMessage || '', /Miras/i);

  // 2. Monument (Legacy generator) costs 0 Legacy and succeeds with only 4 Legacy points!
  const okMonument = upgradeBuildingDomain({
    territoryId: '792',
    building: 'monument',
    territories,
    nations,
    playerNationId: '792',
  });
  assert.ok(okMonument.territories?.['792'].constructionQueue?.length === 1);
  assert.equal(
    getNationLegacyPoints(okMonument.nations?.['792']),
    4,
    'Monument must not deduct Legacy Points'
  );

  // 3. Building Monuments + National Museum increases monthly Legacy generation
  const baseBreak = computeNationLegacyBreakdown(tur, territories);
  const boostedTerrs = {
    ...territories,
    '792': {
      ...ankara,
      buildings: { ...ankara.buildings, monument: 2, nationalMuseum: 1 },
    },
  };
  const boostedBreak = computeNationLegacyBreakdown(tur, boostedTerrs);
  assert.ok(
    boostedBreak.monthlyLegacyGain > baseBreak.monthlyLegacyGain + 2.0,
    `Legacy buildings must raise monthly Legacy (${baseBreak.monthlyLegacyGain} -> ${boostedBreak.monthlyLegacyGain})`
  );

  // 4. Unlocking EFFICIENT_INFRASTRUCTURE reduces construction duration & cost
  const richTur = { ...tur, legacyPoints: 120 };
  const unlock1 = unlockCivilizationLegacyDomain({
    legacyId: 'EFFICIENT_INFRASTRUCTURE',
    nations: { ...nations, '792': richTur },
    playerNationId: '792',
  });
  assert.ok(unlock1.nations?.['792']);
  const modsAfter = computeCivilizationLegacyModifiers(unlock1.nations!['792']);
  assert.ok(modsAfter.buildDurationMult < 1.0 && modsAfter.buildCostMult < 1.0);
});

test('v1.4.0: AoH3 Peace Warscore Cap prevents 100/100 single-war full annexation of Greece (300) while allowing 1-2 province microstates', () => {
  const world = initializeWorld2026('WW2_1934');
  const greIds = Object.values(world.territories)
    .filter((t) => t.ownerId === '300')
    .map((t) => t.id);
  assert.ok(greIds.length >= 10, `Greece should have >=10 provinces in 1934 (got ${greIds.length})`);

  // Occupy 100% of Greece with Turkey at 100/100 warscore
  const occupiedTerrs = { ...world.territories };
  for (const gid of greIds) {
    occupiedTerrs[gid] = {
      ...occupiedTerrs[gid],
      ownerId: '792',
      occupiedFromId: '300',
      coreOwnerId: '300',
      isOccupied: true,
    };
  }

  const warGre: ActiveWar = {
    id: 'war_tur_gre',
    name: 'Türk-Yunan Savaşı',
    attackerId: '792',
    defenderId: '300',
    attackers: ['792'],
    defenders: ['300'],
    startedTick: 1,
    attackerWarScore: 100,
    casualtiesAttacker: 2000,
    casualtiesDefender: 12000,
  };

  // 1. Full annexation via Peace Conference MUST be rejected (exceeds 100 budget!)
  const fullAnnexAttempt = resolvePeaceConferenceDomain({
    request: {
      warId: warGre.id,
      mode: 'PEACE_DEMANDS',
      fullAnnexation: true,
      demandedTerritoryIds: greIds,
    },
    playerNationId: '792',
    tick: 40,
    gameMode: 'WW2_1934',
    nations: world.nations,
    territories: occupiedTerrs,
    relations: world.relations,
    wars: [warGre],
    battles: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(
    fullAnnexAttempt.nations,
    undefined,
    'Full annexation of 11-province Greece in a single war must be rejected even at 100/100 warscore'
  );

  // 2. Quick Peace (`ANNEX_OCCUPIED`) ALSO respects the 100 warscore budget and leaves Greece alive!
  const quickDealRes = resolvePeaceDealDomain({
    warId: warGre.id,
    dealType: 'ANNEX_OCCUPIED',
    playerNationId: '792',
    tick: 40,
    gameMode: 'WW2_1934',
    nations: world.nations,
    territories: occupiedTerrs,
    relations: world.relations,
    wars: [warGre],
    newsEvents: [],
  });
  assert.equal(
    quickDealRes.nations?.['300'].isEliminated,
    false,
    'ANNEX_OCCUPIED quick deal must not eliminate 11-province Greece in one war'
  );
  const annexedByTur = greIds.filter(
    (gid) => quickDealRes.territories?.[gid].ownerId === '792'
  );
  assert.ok(
    annexedByTur.length >= 4 && annexedByTur.length <= 7,
    `Turkey should annex 4..7 Greek provinces at 100 warscore (got ${annexedByTur.length}/${greIds.length})`
  );

  // 3. Unlocking CONQUEST_CLAIMS Tier 3 discounts province peace warscore cost
  const sampleGreProv = occupiedTerrs[greIds[0]];
  const basePeaceCost = calculateProvincePeaceScoreCost(
    sampleGreProv,
    world.nations['300'],
    true,
    {
      victorNation: { ...world.nations['792'], civilizationLegacies: {} },
      victorProvinceCount: 45,
      defeatedProvinceCount: greIds.length,
    }
  );
  const claimPeaceCost = calculateProvincePeaceScoreCost(
    sampleGreProv,
    world.nations['300'],
    true,
    {
      victorNation: {
        ...world.nations['792'],
        civilizationLegacies: { CONQUEST_CLAIMS: 3 },
      },
      victorProvinceCount: 45,
      defeatedProvinceCount: greIds.length,
    }
  );
  assert.ok(
    claimPeaceCost < basePeaceCost,
    `CONQUEST_CLAIMS Tier 3 must reduce province peace cost (${basePeaceCost} -> ${claimPeaceCost})`
  );
});

test('v1.4.0: WW2_1934 Day-0 World Power Rankings place USA/USSR/Germany/UK/France in Top 5 and Turkey outside Top 7', () => {
  const world = initializeWorld2026('WW2_1934');
  const rankings = computeWorldPowerRankings(
    world.nations,
    world.territories,
    [],
    'WW2_1934'
  );
  const top5Ids = new Set(rankings.slice(0, 5).map((r) => r.nation.id));
  for (const gp of ['840', '643', '276', '826', '250']) {
    assert.ok(top5Ids.has(gp), `Great Power ${gp} must be in 1934 Top 5`);
  }
  const turRank = rankings.findIndex((r) => r.nation.id === '792') + 1;
  assert.ok(
    turRank >= 8 && turRank <= 14,
    `Turkey (792) should start as a regional power around #8..#14 in 1934 (got #${turRank})`
  );
});

test('v1.4.0: AoH3 Economy & Research investments enforce caps, and upgraded AI builds Legacy/parallel projects', () => {
  const world = initializeWorld2026('WW2_1934');
  const nations = {
    ...world.nations,
    '792': { ...world.nations['792'], treasury: 8000, legacyPoints: 120 },
  };

  // Province Economy investment
  const inv1 = investInProvinceEconomyDomain({
    territoryId: '792',
    territories: world.territories,
    nations,
    playerNationId: '792',
  });
  assert.ok(
    (inv1.territories?.['792'].economyInvested || 0) > 0 &&
      inv1.territories!['792'].baseGdp > world.territories['792'].baseGdp
  );

  // National Tax & Research investments
  const tax1 = upgradeNationalTaxInfrastructureDomain({
    nations,
    playerNationId: '792',
  });
  assert.equal(
    tax1.nations?.['792'].economyInvestmentTier,
    (nations['792'].economyInvestmentTier || 0) + 1
  );

  const res1 = investInResearchAcademyDomain({
    nations,
    playerNationId: '792',
  });
  assert.equal(
    res1.nations?.['792'].researchInvestmentTier,
    (nations['792'].researchInvestmentTier || 0) + 1
  );

  // Upgraded AI for USA (840, 46 provinces) unlocks Civilization Legacies & queues parallel builds
  const usa = {
    ...world.nations['840'],
    treasury: 6000,
    legacyPoints: 95,
    manpower: 90000,
  };
  const usaProvs = Object.values(world.territories)
    .filter((t) => t.ownerId === '840')
    .map((t) => ({ ...t, garrison: 30000, constructionQueue: [] }));
  const terrMap = { ...world.territories };
  for (const p of usaProvs) terrMap[p.id] = p;

  const techStep = evaluateAiTechAndModernization({
    actorId: '840',
    actorNation: usa,
    nations: { ...world.nations, '840': usa },
    wars: [],
    gameMode: 'WW2_1934',
    aiAggressiveness: 'NORMAL',
    actorPersonality: 'MERCHANT',
  });
  assert.ok(
    computeCivilizationLegacyModifiers(techStep.actorNation)
      .totalUnlockedLegacyTiers >
      computeCivilizationLegacyModifiers(usa).totalUnlockedLegacyTiers,
    'AI with 95 Legacy points must unlock a Civilization Legacy tier'
  );

  const domStep = evaluateAiDomesticGovernanceAndBuild({
    actorId: '840',
    actorNation: techStep.actorNation,
    ownedProvinces: usaProvs,
    nations: { ...world.nations, '840': techStep.actorNation },
    territories: terrMap,
    relations: world.relations,
    wars: [],
    nextTick: 14,
    stepIndex: 0,
    gameMode: 'WW2_1934',
    aiAggressiveness: 'NORMAL',
    actorPersonality: 'MERCHANT',
    actorInAnyWar: false,
  });
  const activeQueues = Object.values(domStep.updatedTerritories || {}).filter(
    (t) =>
      t.ownerId === '840' &&
      (t.constructionQueue?.length || 0) > 0
  );
  assert.ok(
    activeQueues.length >= 2,
    `Major Power AI (USA) with rich treasury should run >=2 concurrent province builds (got ${activeQueues.length})`
  );
});

test('v1.4.0: gatherAllArmiesToTerritoryDomain dispatches all empire armies + allied stationed armies and merges them into one province', () => {
  const world = initializeWorld2026('WW2_1934');
  let territories = { ...world.territories };

  // Seed deterministic garrisons across all Turkish provinces + one allied stationed army in neighboring foreign province
  const turProvs = Object.values(territories).filter((t) => t.ownerId === '792');
  assert.ok(turProvs.length >= 20, 'Turkey should own multiple provinces');

  let expectedTotalTroops = 0;
  for (const tp of turProvs) {
    const troops = tp.id === '792' ? 5000 : 1200;
    expectedTotalTroops += troops;
    territories[tp.id] = {
      ...tp,
      garrison: troops,
      units: { infantry: troops, armor: 0, airDrone: 0 },
      stationedArmies: [],
    };
  }

  // Station a Turkish expeditionary force inside a neighboring foreign province
  const neighborForeign = Object.values(territories).find(
    (t) =>
      t.ownerId !== '792' &&
      (t.neighbors || []).some((nid) => territories[nid]?.ownerId === '792')
  );
  assert.ok(neighborForeign, 'Should find a neighboring foreign province');
  territories[neighborForeign.id] = stationArmyInTerritory(
    territories[neighborForeign.id],
    '792',
    2500,
    { infantry: 2500, armor: 0, airDrone: 0 }
  );
  expectedTotalTroops += 2500;

  // Also verify same-owner guard in stationArmyInTerritory merges directly into garrison
  const mergedOwn = stationArmyInTerritory(territories['792'], '792', 500, {
    infantry: 500,
    armor: 0,
    airDrone: 0,
  });
  assert.equal(mergedOwn.garrison, 5500, 'stationArmyInTerritory on own province must merge directly into garrison');
  assert.equal((mergedOwn.stationedArmies || []).length, 0);

  // Execute 1-click Gather All Armies to Ankara ('792')
  const gatherRes = gatherAllArmiesToTerritoryDomain({
    targetTerritoryId: '792',
    moveRatio: 1,
    territories,
    movements: [],
    battles: [],
    nations: world.nations,
    relations: world.relations,
    wars: [],
    playerNationId: '792',
    speed: 1,
  });

  assert.ok(
    gatherRes.movements && gatherRes.movements.length >= turProvs.length,
    `All non-target provinces + stationed army must march toward Ankara (dispatched ${gatherRes.movements?.length})`
  );

  // Advance simulation ticks until all marching armies arrive & merge in Ankara ('792')
  territories = gatherRes.territories!;
  let movements = gatherRes.movements!;
  let nations = { ...world.nations };
  let relations = { ...world.relations };
  let wars: ActiveWar[] = [];
  let battles: ActiveBattle[] = [];
  let tick = 10;
  let hour = 8;

  for (
    let stepIdx = 0;
    stepIdx < 60 && movements.some((m) => m.ownerId === '792');
    stepIdx++
  ) {
    const step = computeGameTick({
      tick,
      hour,
      hoursStep: 24,
      speed: 1,
      gameMode: 'WW2_1934',
      playerNationId: '792',
      nations,
      territories,
      relations,
      wars,
      battles,
      movements,
      seaArmies: [],
      newsEvents: [],
      settings: { ...DEFAULT_GAME_SETTINGS, aiAggressiveness: 'PASSIVE' },
    });
    tick = step.nextTick;
    hour = step.nextHour;
    territories = step.territories;
    nations = step.nations;
    relations = step.relations;
    wars = step.wars;
    movements = step.movements;
    battles = step.battles;
  }

  assert.equal(
    movements.filter((m) => m.ownerId === '792').length,
    0,
    'All gathered player armies must finish marching to target province'
  );
  assert.ok(
    territories['792'].garrison >= Math.floor(expectedTotalTroops * 0.9),
    `Ankara garrison (${territories['792'].garrison}) should merge all gathered empire armies (~${expectedTotalTroops})`
  );
});

test('v1.4.0: Map hides armies when viewing countries from afar (zoomed-out LOD) and under Fog of War, and saveManager preserves v1.4.0 fields', () => {
  const world = initializeWorld2026('WW2_1934');
  const labelThresholds = getMapLabelThresholds('BALANCED', false);
  const armyThresholds = getArmyVisibilityZoomThresholds(labelThresholds, 'POLITICAL');

  assert.ok(
    armyThresholds.playerArmyMinZoom >= labelThresholds.nationNameMaxZoom,
    'Armies must remain hidden throughout the zoomed-out Country Name overview'
  );

  // Mock 2D canvas tracking roundRect (army shields/plates) vs fillText (country/city labels)
  const makeMockCtx = () => {
    const calls = { roundRects: 0, texts: [] as string[] };
    const gradientStub = { addColorStop: () => {} };
    const ctx = new Proxy(
      {
        save: () => {},
        restore: () => {},
        beginPath: () => {},
        closePath: () => {},
        fill: () => {},
        stroke: () => {},
        clip: () => {},
        arc: () => {},
        rect: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        setLineDash: () => {},
        translate: () => {},
        scale: () => {},
        rotate: () => {},
        roundRect: () => {
          calls.roundRects += 1;
        },
        fillText: (text: string) => {
          calls.texts.push(String(text));
        },
        strokeText: () => {},
        measureText: (text: string) => ({ width: String(text).length * 6 }),
        createLinearGradient: () => gradientStub,
        createRadialGradient: () => gradientStub,
        drawImage: () => {},
      },
      {
        get(target, prop) {
          if (prop in target) return target[prop as keyof typeof target];
          return () => {};
        },
        set(target, prop, val) {
          (target as Record<string, unknown>)[String(prop)] = val;
          return true;
        },
      }
    ) as unknown as CanvasRenderingContext2D;
    return { ctx, calls };
  };

  const projection = geoMercator().scale(220).translate([720, 450]);

  // 1. Zoomed-out strategic Country View (k = 1.45): country names render, ZERO army shields/plates render!
  const zoomedOut = makeMockCtx();
  renderMapLabelsAndBattles({
    ctx: zoomedOut.ctx,
    width: 1440,
    height: 900,
    transform: { x: 0, y: 0, k: 1.45 },
    visibleFeatures: world.features,
    territories: world.territories,
    nations: world.nations,
    relations: world.relations,
    wars: [],
    battles: [],
    projection,
    mapMode: 'POLITICAL',
    mapLabelDensity: 'BALANCED',
    playerNationId: '792',
    selectedTerritoryId: null,
    fogOfWarEnabled: true,
    visibleTerritoryIds: new Set(['792']),
  });
  renderArmyMovementsLayer({
    ctx: zoomedOut.ctx,
    transform: { x: 0, y: 0, k: 1.45 },
    territories: world.territories,
    nations: world.nations,
    relations: world.relations,
    movements: [
      {
        id: 'm1',
        ownerId: '792',
        fromTerritoryId: '792',
        toTerritoryId: '792',
        troops: 12000,
        units: { infantry: 12000, armor: 0, airDrone: 0 },
        progress: 50,
        isAttack: false,
      },
    ],
    projection,
    playerNationId: '792',
    fogOfWarEnabled: true,
    visibleTerritoryIds: new Set(['792']),
    minArmyZoom: armyThresholds.playerArmyMinZoom,
  });
  renderSeaArmiesLayer({
    ctx: zoomedOut.ctx,
    width: 1440,
    height: 900,
    transform: { x: 0, y: 0, k: 1.45 },
    seaArmies: [
      {
        id: 's1',
        ownerId: '840',
        name: 'Atlantic Fleet',
        troops: 15000,
        units: { infantry: 15000, armor: 0, airDrone: 0 },
        coords: [-40, 35],
      },
    ],
    territories: world.territories,
    nations: world.nations,
    relations: world.relations,
    wars: [],
    projection,
    playerNationId: '792',
    selectedSeaArmyId: null,
    fogOfWarEnabled: true,
    visibleTerritoryIds: new Set(['792']),
    minArmyZoom: armyThresholds.playerArmyMinZoom,
    foreignArmyMinZoom: armyThresholds.foreignArmyMinZoom,
  });
  assert.equal(
    zoomedOut.calls.roundRects,
    0,
    'No army shields, movement badges, or fleet counters may be drawn when zoomed out viewing countries from afar'
  );
  assert.ok(
    zoomedOut.calls.texts.length > 0,
    'Country names should still render cleanly when zoomed out'
  );

  // 2. Zoomed-in under Fog of War (k = 2.9): distant USA ('840') sea fleet & armies are hidden
  const zoomedInFow = makeMockCtx();
  renderSeaArmiesLayer({
    ctx: zoomedInFow.ctx,
    width: 1440,
    height: 900,
    transform: { x: 0, y: 0, k: 2.9 },
    seaArmies: [
      {
        id: 's_distant_usa',
        ownerId: '840',
        name: 'US Atlantic Task Force',
        troops: 25000,
        units: { infantry: 25000, armor: 0, airDrone: 0 },
        coords: [-65, 36], // Mid-Atlantic, far outside Turkish FoW
      },
    ],
    territories: world.territories,
    nations: world.nations,
    relations: world.relations,
    wars: [],
    projection,
    playerNationId: '792',
    selectedSeaArmyId: null,
    fogOfWarEnabled: true,
    visibleTerritoryIds: new Set(['792']),
    minArmyZoom: armyThresholds.playerArmyMinZoom,
    foreignArmyMinZoom: armyThresholds.foreignArmyMinZoom,
  });
  assert.equal(
    zoomedInFow.calls.roundRects,
    0,
    'Distant foreign sea fleets outside Fog of War visibility must not be rendered even when zoomed in'
  );

  // 3. Save hydration preserves all v1.4.0 fields and clamps invalid tiers
  const hydrated = hydrateSavedPayload(
    {
      gameMode: 'WW2_1934',
      playerNationId: '792',
      tick: 42,
      territories: {
        ...world.territories,
        '792': {
          ...world.territories['792'],
          economyInvested: 185,
          buildings: {
            ...world.territories['792'].buildings,
            monument: 2,
            nationalMuseum: 1,
          },
        },
      },
      nations: {
        ...world.nations,
        '792': {
          ...world.nations['792'],
          legacyPoints: 345.6,
          economyInvestmentTier: 12,
          researchInvestmentTier: 9,
          civilizationLegacies: {
            EFFICIENT_INFRASTRUCTURE: 3,
            CENTRALIZED_COMMAND: 99, // clamped to 3 (CIVILIZATION_LEGACY_MAX_TIER)
          },
        },
      },
      relations: world.relations,
      wars: [],
      movements: [],
      battles: [],
      newsEvents: [],
    },
    world.nations,
    world.territories
  );
  assert.ok(hydrated, 'Saved v1.4.0 payload must hydrate');
  assert.equal(hydrated.nations['792'].legacyPoints, 345.6);
  assert.equal(hydrated.nations['792'].economyInvestmentTier, 10); // clamped to MAX_NATIONAL_INVESTMENT_TIER (10)
  assert.equal(hydrated.nations['792'].researchInvestmentTier, 9);
  assert.equal(hydrated.nations['792'].civilizationLegacies?.EFFICIENT_INFRASTRUCTURE, 3);
  assert.equal(hydrated.nations['792'].civilizationLegacies?.CENTRALIZED_COMMAND, 3);
  assert.equal(hydrated.territories['792'].economyInvested, 90); // clamped to province max economy investment cap
  assert.equal(hydrated.territories['792'].buildings.monument, 2);
  assert.equal(hydrated.territories['792'].buildings.nationalMuseum, 1);
});

test('Unified Permanent Investments: Capital Development, Military Academy (Attack/Defense), & Logistics Mobilization upgrade tiers, boost modifiers & combat strength, guard insufficient funds/max tier, and hydrate safely', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const ottBase = {
    ...world.nations['792'],
    treasury: 6000,
    legacyPoints: 120,
    capitalInvestmentTier: 0,
    militaryAcademyTier: 0,
    logisticsInvestmentTier: 0,
    civilizationLegacies: {},
  };
  const nations = { ...world.nations, '792': ottBase };

  const baseMods = computeCivilizationLegacyModifiers(ottBase);
  assert.equal(baseMods.combatAttackDelta, 0);
  assert.equal(baseMods.combatDefenseDelta, 0);
  assert.equal(baseMods.combatDisciplineDelta, 0);
  assert.equal(baseMods.siegeSpeedMult, 1);
  assert.equal(baseMods.manpowerRecoveryMult, 1);
  assert.equal(baseMods.armyUpkeepMult, 1);

  const sampleTerr =
    world.territories[ottBase.capitalTerritoryId || '792'] ||
    Object.values(world.territories).find((t) => t.ownerId === '792')!;
  const baseAttackStrength = computeCombatStrength(
    ottBase,
    sampleTerr,
    false,
    undefined,
    0,
    'EMPIRES_1440'
  );
  const baseDefenseStrength = computeCombatStrength(
    ottBase,
    sampleTerr,
    true,
    undefined,
    0,
    'EMPIRES_1440'
  );

  // 1. Military Academy upgrade (+3% Army Attack, +3% Army Defense)
  const milRes = investInMilitaryAcademyDomain({
    nations,
    playerNationId: '792',
  });
  assert.ok(milRes.nations?.['792']);
  assert.equal(milRes.nations!['792'].militaryAcademyTier, 1);
  assert.ok(milRes.nations!['792'].treasury < ottBase.treasury);
  assert.ok(getNationLegacyPoints(milRes.nations!['792']) < 120);
  const afterMilMods = computeCivilizationLegacyModifiers(milRes.nations!['792']);
  assert.equal(afterMilMods.combatAttackDelta, 0.03);
  assert.equal(afterMilMods.combatDefenseDelta, 0.03);

  const upgradedAttackStrength = computeCombatStrength(
    milRes.nations!['792'],
    sampleTerr,
    false,
    undefined,
    0,
    'EMPIRES_1440'
  );
  const upgradedDefenseStrength = computeCombatStrength(
    milRes.nations!['792'],
    sampleTerr,
    true,
    undefined,
    0,
    'EMPIRES_1440'
  );
  assert.ok(
    upgradedAttackStrength > baseAttackStrength,
    'Military Academy must increase army attack combat strength'
  );
  assert.ok(
    upgradedDefenseStrength > baseDefenseStrength,
    'Military Academy must increase army defense combat strength'
  );

  // 2. Logistics & Mobilization upgrade (+4% manpower recovery, -2.5% army upkeep)
  const logRes = investInLogisticsMobilizationDomain({
    nations: milRes.nations!,
    playerNationId: '792',
  });
  assert.ok(logRes.nations?.['792']);
  assert.equal(logRes.nations!['792'].logisticsInvestmentTier, 1);
  const afterLogMods = computeCivilizationLegacyModifiers(logRes.nations!['792']);
  assert.equal(afterLogMods.manpowerRecoveryMult, 1.04);
  assert.equal(afterLogMods.armyUpkeepMult, 0.975);

  // 3. Capital Development upgrade (+0.5/mo Legacy, +1.5% Tax/Prod, +5 Research Cap, +4 Capital GDP, +12 Capital Pop)
  const preCapLegacy = computeNationLegacyBreakdown(
    logRes.nations!['792'],
    world.territories
  ).totalMonthlyLegacy;
  const preCapMods = computeCivilizationLegacyModifiers(logRes.nations!['792']);
  const preCapGdp = sampleTerr.baseGdp || 20;
  const preCapPop = sampleTerr.population || 100;

  const capRes = investInCapitalDevelopmentDomain({
    nations: logRes.nations!,
    territories: world.territories,
    playerNationId: '792',
  });
  assert.ok(capRes.nations?.['792']);
  assert.ok(capRes.territories?.[sampleTerr.id]);
  assert.equal(capRes.nations!['792'].capitalInvestmentTier, 1);
  assert.equal(capRes.territories![sampleTerr.id].baseGdp, preCapGdp + 4);
  assert.equal(capRes.territories![sampleTerr.id].population, preCapPop + 12);

  const postCapLegacy = computeNationLegacyBreakdown(
    capRes.nations!['792'],
    capRes.territories!
  ).totalMonthlyLegacy;
  const postCapMods = computeCivilizationLegacyModifiers(capRes.nations!['792']);
  assert.ok(
    postCapLegacy > preCapLegacy,
    'Capital Development must increase monthly legacy generation'
  );
  assert.equal(
    postCapMods.taxEfficiencyBonusPct,
    preCapMods.taxEfficiencyBonusPct + 1.5
  );
  assert.equal(
    postCapMods.productionTradeBonusPct,
    preCapMods.productionTradeBonusPct + 1.5
  );
  assert.equal(
    postCapMods.researchCapBonus,
    preCapMods.researchCapBonus + 5
  );

  // 4. Guards: insufficient treasury and max tier (10/10)
  const poorAttempt = investInCapitalDevelopmentDomain({
    nations: { ...nations, '792': { ...ottBase, treasury: 50 } },
    territories: world.territories,
    playerNationId: '792',
  });
  assert.equal(poorAttempt.nations, undefined);
  assert.match(poorAttempt.toastMessage || '', /yetersiz hazine/i);

  const maxedAttempt = investInLogisticsMobilizationDomain({
    nations: { ...nations, '792': { ...ottBase, logisticsInvestmentTier: 10 } },
    playerNationId: '792',
  });
  assert.equal(maxedAttempt.nations, undefined);
  assert.match(maxedAttempt.toastMessage || '', /10\/10/);

  // 5. Save hydration preserves & clamps all permanent investment tiers including capitalInvestmentTier
  const hydrated = hydrateSavedPayload(
    {
      gameMode: 'EMPIRES_1440',
      playerNationId: '792',
      tick: 25,
      territories: world.territories,
      nations: {
        ...world.nations,
        '792': {
          ...ottBase,
          capitalInvestmentTier: 18, // clamped to 10
          militaryAcademyTier: 15, // clamped to 10
          logisticsInvestmentTier: 4,
        },
      },
      relations: world.relations,
      wars: [],
      movements: [],
      battles: [],
      newsEvents: [],
    },
    world.nations,
    world.territories
  );
  assert.ok(hydrated);
  assert.equal(hydrated.nations['792'].capitalInvestmentTier, 10);
  assert.equal(hydrated.nations['792'].militaryAcademyTier, 10);
  assert.equal(hydrated.nations['792'].logisticsInvestmentTier, 4);
});

test('v1.6.0: AoH3 16 Civilization Legacies (4 per branch), increased costs, and live modifier wiring', () => {
  assert.equal(CIVILIZATION_LEGACIES.length, 16, 'Must define exactly 16 Civilization Legacies');
  for (const br of ['ADMINISTRATION', 'ECONOMY', 'MILITARY', 'DIPLOMACY'] as const) {
    const count = CIVILIZATION_LEGACIES.filter((l) => l.branch === br).length;
    assert.equal(count, 4, `Branch ${br} must contain 4 legacies`);
  }
  for (const leg of CIVILIZATION_LEGACIES) {
    assert.ok(leg.tierCosts[0] >= 60, `${leg.id} Sv.1 cost must be >= 60 (got ${leg.tierCosts[0]})`);
    assert.ok(leg.tierCosts[1] >= 125, `${leg.id} Sv.2 cost must be >= 125`);
    assert.ok(leg.tierCosts[2] >= 210, `${leg.id} Sv.3 cost must be >= 210`);
  }

  const world = initializeWorld2026('EMPIRES_1440');
  const baseOtt = {
    ...world.nations['792'],
    civilizationLegacies: {},
    legacyPoints: 500,
  };
  const maxedNewOtt = {
    ...baseOtt,
    civilizationLegacies: {
      UNIFIED_BUREAUCRACY: 3,
      IMPERIAL_PROSPERITY: 3,
      AGRICULTURAL_REVOLUTION: 3,
      ECONOMIC_BOOM: 3,
      VETERAN_GENERALS: 3,
      ARMY_TRADITION: 3,
      ALLIANCE_HEGEMONY: 3,
      DIPLOMATIC_DETENTE: 3,
    },
  };

  const baseMods = computeCivilizationLegacyModifiers(baseOtt);
  const newMods = computeCivilizationLegacyModifiers(maxedNewOtt);

  assert.equal(newMods.totalUnlockedLegacyTiers, 24);
  assert.ok(newMods.assimilationSpeedMult > baseMods.assimilationSpeedMult);
  assert.ok(newMods.unrestDriftMult < baseMods.unrestDriftMult);
  assert.ok(newMods.legacyGainMult > baseMods.legacyGainMult);
  assert.ok(newMods.stabilityRecoveryBonus > baseMods.stabilityRecoveryBonus);
  assert.ok(newMods.popGrowthMult > baseMods.popGrowthMult);
  assert.ok(newMods.inflationReliefBonus > baseMods.inflationReliefBonus);
  assert.ok(newMods.combatAttackDelta > baseMods.combatAttackDelta);
  assert.ok(newMods.combatDefenseDelta > baseMods.combatDefenseDelta);
  assert.ok(newMods.manpowerCapMult > baseMods.manpowerCapMult);
  assert.ok(newMods.recruitCostMult < baseMods.recruitCostMult);
  assert.ok(newMods.aeDecayMult > baseMods.aeDecayMult);
  assert.equal(newMods.bonusAlliances, 2);
  assert.equal(newMods.bonusTradePacts, 2);

  // Live system checks
  const baseBreak = computeNationLegacyBreakdown(baseOtt, world.territories);
  const newBreak = computeNationLegacyBreakdown(maxedNewOtt, world.territories);
  assert.ok(newBreak.monthlyLegacyGain > baseBreak.monthlyLegacyGain);

  const baseQuotas = computeNationDiplomaticQuotas(baseOtt, world.territories);
  const newQuotas = computeNationDiplomaticQuotas(maxedNewOtt, world.territories);
  assert.equal(newQuotas.maxAlliances, baseQuotas.maxAlliances + 2);
  assert.equal(newQuotas.maxTradePacts, baseQuotas.maxTradePacts + 2);

  const baseCap = computeNationManpowerCap(baseOtt, world.territories);
  const newCap = computeNationManpowerCap(maxedNewOtt, world.territories);
  assert.ok(newCap > baseCap);

  const baseRecruitCost = calculateRecruitGoldCost('infantry', 1000, baseOtt);
  const newRecruitCost = calculateRecruitGoldCost('infantry', 1000, maxedNewOtt);
  assert.ok(newRecruitCost < baseRecruitCost);
});

