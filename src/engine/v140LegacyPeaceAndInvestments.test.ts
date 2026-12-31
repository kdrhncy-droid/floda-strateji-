import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import { computeWorldPowerRankings } from './worldRankings';
import { applyAiNationalInvestments } from './ai/aiNationalInvestments';
import {
  CIVILIZATION_LEGACIES,
  computeBuildingLegacyCost,
  computeCapitalInvestmentCost,
  computeCivilizationLegacyModifiers,
  computeJusticePalaceInvestmentCost,
  computeNationCrimeProfile,
  computeNationLegacyBreakdown,
  getNationInvestmentMaxTier,
  getNationLegacyPoints,
} from './civilizationLegacyEngine';
import { computeNationDiplomaticQuotas } from './diplomaticRealismEngine';
import { calculateRecruitGoldCost } from './actions/recruitmentActions';
import { calculateNationEconomy, computeNationManpowerCap } from './simulationEngine';
import { spendTechAdvantagePoint } from './researchAndAdvantagesEngine';
import {
  executeArmyMoveDomain,
  executeEmbarkToSeaDomain,
  gatherAllArmiesToTerritoryDomain,
  investInCapitalDevelopmentDomain,
  investInJusticePalaceDomain,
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
  calculateWarPeaceBudget,
  resolvePeaceConferenceDomain,
  resolvePeaceDealDomain,
} from './diplomacyAndWarActions';
import { evaluateAiDomesticGovernanceAndBuild, evaluateAiTechAndModernization } from './ai/aiDomesticAndEconomy';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { hydrateSavedPayload } from '../services/saveManager';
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
  const richTur = { ...tur, legacyPoints: 200 };
  const unlock1 = unlockCivilizationLegacyDomain({
    legacyId: 'EFFICIENT_INFRASTRUCTURE',
    nations: { ...nations, '792': richTur },
    playerNationId: '792',
  });
  assert.ok(unlock1.nations?.['792']);
  const modsAfter = computeCivilizationLegacyModifiers(unlock1.nations!['792']);
  assert.ok(modsAfter.buildDurationMult < 1.0 && modsAfter.buildCostMult < 1.0);
});

test('v1.7.0 Hibrit Barış: 100% occupation lets Turkey fully annex 11-province Greece (<=32 provinces) in ONE war via Peace Conference or quick deal, huge empires stay chunked', () => {
  const world = initializeWorld2026('WW2_1934');
  const greIds = Object.values(world.territories)
    // Dense sub-districts are administrative children, not separate sovereign
    // provinces for the small-state hybrid full-annexation rule.
    .filter((t) => t.ownerId === '300' && !t.isDenseSubDistrict)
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

  // 0. Hybrid budget info: Greece is 100% occupied with <= 32 provinces -> unconditional full annexation unlocked,
  //    and the WW2_1934 era capacity exceeds the classic 100-point wall.
  const hybridBudget = calculateWarPeaceBudget(
    warGre,
    '792',
    occupiedTerrs,
    '300',
    { nations: world.nations, gameMode: 'WW2_1934' }
  );
  assert.equal(hybridBudget.allEnemyOccupied, true);
  assert.equal(hybridBudget.canFullAnnexUnconditionally, true);
  assert.ok(
    hybridBudget.enemyTotalProvinceCount >= greIds.length,
    'Peace budget must count dense map sub-districts in the full enemy territory set'
  );
  assert.ok(
    hybridBudget.maxBudgetCapacity >= 160 && hybridBudget.availableBudget === hybridBudget.maxBudgetCapacity,
    `1934 full-occupation budget should use the era capacity (>=160), got capacity ${hybridBudget.maxBudgetCapacity} / budget ${hybridBudget.availableBudget}`
  );
  // Legacy call signature (no nations/gameMode) keeps the classic 100 budget at 100% occupation
  assert.equal(
    calculateWarPeaceBudget(warGre, '792', occupiedTerrs, '300').availableBudget,
    100
  );

  // 1. Full annexation via Peace Conference at 100% occupation is ALLOWED for a <=32-province nation (Kayıtsız Şartsız Teslimiyet)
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
  assert.ok(fullAnnexAttempt.nations, 'Full annexation of 11-province Greece at 100% occupation must be accepted');
  assert.equal(
    fullAnnexAttempt.nations?.['300'].isEliminated,
    true,
    'Greece must be eliminated by the single-war full annexation'
  );
  assert.equal(
    greIds.every((gid) => fullAnnexAttempt.territories?.[gid].ownerId === '792'),
    true,
    'Every Greek province must transfer to Turkey'
  );

  // 2. Quick Peace (`ANNEX_OCCUPIED`) at 100% occupation annexes the whole <=32-province nation too.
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
  const annexedByTur = greIds.filter(
    (gid) => quickDealRes.territories?.[gid].ownerId === '792'
  );
  assert.equal(
    annexedByTur.length,
    greIds.length,
    `ANNEX_OCCUPIED quick deal must annex all ${greIds.length} Greek provinces at 100% occupation (got ${annexedByTur.length})`
  );
  assert.equal(
    quickDealRes.nations?.['300'].isEliminated,
    true,
    'Greece must be eliminated by the hybrid quick deal'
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
    legacyPoints: 200,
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
    'AI with 200 Legacy points must unlock a Civilization Legacy tier'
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
            CENTRALIZED_COMMAND: 99, // clamped to 5 (CIVILIZATION_LEGACY_MAX_TIER)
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
  assert.equal(hydrated.nations['792'].civilizationLegacies?.CENTRALIZED_COMMAND, 5);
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

  // 3. Capital Development upgrade (+0.5/mo Legacy, +1.5% Tax/Prod, +4 Capital GDP, +12 Capital Pop)
  //    — araştırma tavanı katkısı kaldırıldı (2026-12-17): yatırım tavan vermez, hız verir.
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
    Number((preCapMods.taxEfficiencyBonusPct + 0.8).toFixed(2))
  );
  assert.equal(
    postCapMods.productionTradeBonusPct,
    Number((preCapMods.productionTradeBonusPct + 0.8).toFixed(2))
  );
  // Tavan kısıtı (2026-12-17): başkent yatırımı artık aylık araştırma tavanını değiştirmiyor.
  assert.equal(
    postCapMods.researchCapBonus,
    preCapMods.researchCapBonus,
    'Capital Development must no longer raise the research cap'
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

test('v1.6.0: AoH3 24 Civilization Legacies (6 per branch), increased costs, and live modifier wiring', () => {
  assert.equal(CIVILIZATION_LEGACIES.length, 25, 'Must define exactly 25 Civilization Legacies');
  for (const br of ['ADMINISTRATION', 'ECONOMY', 'MILITARY', 'DIPLOMACY'] as const) {
    const count = CIVILIZATION_LEGACIES.filter((l) => l.branch === br).length;
    const expected = br === 'ECONOMY' ? 7 : 6;
    assert.equal(count, expected, `Branch ${br} must contain ${expected} legacies`);
  }
  for (const leg of CIVILIZATION_LEGACIES) {
    assert.ok(leg.tierCosts[0] >= 150 && leg.tierCosts[0] <= 200, `${leg.id} Sv.1 cost must be 150-200 (got ${leg.tierCosts[0]})`);
    assert.ok(leg.tierCosts[1] >= 450 && leg.tierCosts[1] <= 600, `${leg.id} Sv.2 cost must be 450-600 (got ${leg.tierCosts[1]})`);
    assert.ok(leg.tierCosts[2] >= 1200 && leg.tierCosts[2] <= 1500, `${leg.id} Sv.3 cost must be 1200-1500 (got ${leg.tierCosts[2]})`);
    assert.equal(leg.tierCosts[3], 2000, `${leg.id} Sv.4 cost must be 2000`);
    assert.equal(leg.tierCosts[4], 2500, `${leg.id} Sv.5 cost must be 2500`);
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

test('v1.7.0: Adalet Sarayı reduces national Crime Rate & recovers economy, costs escalate steeply, Tech Advantages raise investment caps (10 -> 20), and AI invests', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const ottBase = {
    ...world.nations['792'],
    treasury: 50000,
    legacyPoints: 500,
    justicePalaceTier: 0,
    capitalInvestmentTier: 10,
    techAdvantagePoints: 4,
    techAdvantages: {},
  };
  const nations = { ...world.nations, '792': ottBase };

  // 1. Crime Rate hurts economy; upgrading Adalet Sarayı reduces Crime Rate & increases net tax+production income
  const crimeBefore = computeNationCrimeProfile(ottBase, world.territories);
  assert.ok(crimeBefore.crimeRatePct > 5, `Expected non-zero baseline crime rate (got ${crimeBefore.crimeRatePct})`);
  assert.ok(crimeBefore.crimeEconomyPenaltyPct > 0);
  const econBefore = calculateNationEconomy(
    ottBase,
    world.territories,
    nations,
    world.relations,
    [],
    [],
    'EMPIRES_1440'
  );
  assert.ok(econBefore.crimeGoldLoss > 0, 'Crime must reduce daily tax/production income');

  const justRes1 = investInJusticePalaceDomain({
    nations,
    territories: world.territories,
    playerNationId: '792',
  });
  assert.ok(justRes1.nations?.['792']);
  assert.equal(justRes1.nations!['792'].justicePalaceTier, 1);

  const crimeAfter1 = computeNationCrimeProfile(
    justRes1.nations!['792'],
    justRes1.territories || world.territories
  );
  assert.ok(
    crimeAfter1.crimeRatePct < crimeBefore.crimeRatePct,
    `Adalet Sarayı must reduce Crime Rate (${crimeBefore.crimeRatePct} -> ${crimeAfter1.crimeRatePct})`
  );
  const econAfter1 = calculateNationEconomy(
    justRes1.nations!['792'],
    justRes1.territories || world.territories,
    justRes1.nations!,
    world.relations,
    [],
    [],
    'EMPIRES_1440'
  );
  assert.ok(
    econAfter1.taxIncome + econAfter1.productionIncome >
      econBefore.taxIncome + econBefore.productionIncome,
    'Reducing crime via Adalet Sarayı must increase tax & production income'
  );

  // 2. Steep progressive cost curve (not cheap, escalates strongly per tier)
  const costTier0 = computeJusticePalaceInvestmentCost({ ...ottBase, justicePalaceTier: 0 });
  const costTier1 = computeJusticePalaceInvestmentCost({ ...ottBase, justicePalaceTier: 1 });
  const costTier5 = computeJusticePalaceInvestmentCost({ ...ottBase, justicePalaceTier: 5 });
  assert.ok(costTier0.goldCost >= 1000, `Tier 0->1 must not be cheap (got ${costTier0.goldCost})`);
  assert.ok(costTier1.goldCost > costTier0.goldCost * 1.4, 'Tier 1->2 must cost significantly more than Tier 0->1');
  assert.ok(costTier5.goldCost > costTier1.goldCost * 3, 'Tier 5->6 must scale steeply');

  // 3. Tech Advantages expand max tiers for Capital, Military Academy, Logistics & Justice Palace beyond 10
  assert.equal(getNationInvestmentMaxTier(ottBase, 'capital'), 10);
  const blockedCapAt10 = investInCapitalDevelopmentDomain({
    nations,
    territories: world.territories,
    playerNationId: '792',
  });
  assert.equal(blockedCapAt10.nations, undefined, 'Capital must stop at 10 without Tech Advantage');

  const advCap = spendTechAdvantagePoint(ottBase, 'MAX_CAPITAL_LEVEL');
  assert.equal(advCap.ok, true);
  if (advCap.ok) {
    assert.equal(getNationInvestmentMaxTier(advCap.nation, 'capital'), 12);
    const expandedCost = computeCapitalInvestmentCost(advCap.nation);
    assert.equal(expandedCost.maxTier, 12);
    const upgradedTo11 = investInCapitalDevelopmentDomain({
      nations: { ...nations, '792': { ...advCap.nation, treasury: 90000, legacyPoints: 400 } },
      territories: world.territories,
      playerNationId: '792',
    });
    assert.equal(upgradedTo11.nations?.['792'].capitalInvestmentTier, 11);

    // Hydration preserves tier 11 when MAX_CAPITAL_LEVEL tech advantage is active
    const hydrated = hydrateSavedPayload(
      {
        gameMode: 'EMPIRES_1440',
        playerNationId: '792',
        tick: 15,
        nations: upgradedTo11.nations!,
        territories: upgradedTo11.territories || world.territories,
        relations: world.relations,
        wars: [],
        battles: [],
        movements: [],
        newsEvents: [],
      },
      world.nations,
      world.territories
    );
    assert.equal(hydrated.nations['792'].capitalInvestmentTier, 11);
  }

  // 4. AI nations perform permanent national investments when they have surplus treasury & legacy
  const aiNations = { ...world.nations };
  aiNations['250'] = {
    ...aiNations['250'],
    treasury: 18000,
    legacyPoints: 120,
    justicePalaceTier: 0,
    capitalInvestmentTier: 0,
    economyInvestmentTier: 0,
  };
  const aiChanged = applyAiNationalInvestments(aiNations, world.territories, '792');
  assert.equal(aiChanged, true);
  const fraSum =
    (aiNations['250'].justicePalaceTier || 0) +
    (aiNations['250'].capitalInvestmentTier || 0) +
    (aiNations['250'].economyInvestmentTier || 0) +
    (aiNations['250'].researchInvestmentTier || 0) +
    (aiNations['250'].militaryAcademyTier || 0) +
    (aiNations['250'].logisticsInvestmentTier || 0);
  assert.ok(fraSum >= 1, 'AI France must upgrade at least one permanent national institution');
});

test('v1.7.0: Ming rename, WW2 USSR red color, Aegean & world islands, and sea-split / multi-hop sea-crossing troop conservation', () => {
  // 1. Ming rename & islands in 1440 + WW2 1934 USSR crimson red color
  const w1440 = initializeWorld2026('EMPIRES_1440');
  assert.equal(w1440.nations['156'].name, 'Ming Hanedanı');
  assert.ok(!w1440.nations['156'].name.includes('Çin'), 'Ming name must not contain (Çin)');

  for (const islandId of ['300_RHO', '300_LES', '300_CHI', '300_CYC', '724_PMI', '470', '702', '048', '292']) {
    assert.ok(w1440.territories[islandId], `Island territory ${islandId} must exist`);
    assert.equal(w1440.territories[islandId].isCoastal, true, `Island ${islandId} must be coastal`);
    assert.ok(
      (w1440.territories[islandId].neighbors || []).length >= 1,
      `Island ${islandId} must have at least one maritime neighbor link`
    );
  }

  const w1934 = initializeWorld2026('WW2_1934');
  assert.equal(w1934.nations['643'].color, '#B91C1C', '1934 USSR must be authentic crimson red (#B91C1C)');

  // 2. Sea army splitting conserves 100% troops and does NOT re-merge into source fleet
  const sourceFleet = {
    id: 'fleet_test_1',
    ownerId: '792',
    name: 'Ege Filosu',
    coords: [25.5, 38.0] as [number, number],
    troops: 10000,
    units: { infantry: 8000, armor: 1500, airDrone: 500 },
  };
  const splitRes = executeEmbarkToSeaDomain({
    sourceTerritoryId: null,
    sourceSeaArmyId: sourceFleet.id,
    targetCoords: [26.2, 38.4], // close by — previously triggered proximity auto-merge back into sourceFleet!
    targetSeaArmyId: null,
    moveRatio: 0.5,
    playerNationId: '792',
    territories: w1440.territories,
    nations: w1440.nations,
    seaArmies: [sourceFleet],
    movements: [],
    speed: 1,
  });
  assert.equal(splitRes.seaArmies?.length, 1);
  assert.equal(splitRes.seaArmies![0].troops, 5000);
  assert.equal(splitRes.movements?.length, 1);
  assert.equal(splitRes.movements![0].troops, 5000);

  let tick = 10;
  let hour = 8;
  let territories = w1440.territories;
  let nations = w1440.nations;
  let relations = w1440.relations;
  let wars: ActiveWar[] = [];
  let battles: ActiveBattle[] = [];
  let movements = splitRes.movements!;
  let seaArmies = splitRes.seaArmies!;
  for (let i = 0; i < 15 && movements.length > 0; i++) {
    const step = computeGameTick({
      tick,
      hour,
      hoursStep: 24,
      speed: 1,
      gameMode: 'EMPIRES_1440',
      playerNationId: '792',
      nations,
      territories,
      relations,
      wars,
      battles,
      movements,
      seaArmies,
      newsEvents: [],
      settings: { ...DEFAULT_GAME_SETTINGS, aiAggressiveness: 'PASSIVE' },
    });
    tick = step.nextTick;
    hour = step.nextHour;
    territories = step.territories;
    nations = step.nations;
    relations = step.relations;
    wars = step.wars;
    battles = step.battles;
    movements = step.movements;
    seaArmies = step.seaArmies;
  }
  const turFleets = seaArmies.filter((s) => s.ownerId === '792');
  assert.equal(turFleets.length, 2, 'Split fleet must remain 2 distinct fleets instead of re-merging into source fleet');
  assert.equal(
    turFleets.reduce((sum, s) => sum + s.troops, 0),
    10000,
    'Total troops across split fleets must be conserved 100%'
  );

  // 3. Multi-hop land -> sea crossing arrives intact at destination coastal city with zero troop loss
  // Start from an inland Ottoman province, march through a friendly coastal province, and cross sea to Rhodes (owned by player here)
  const testTerrs = { ...w1440.territories };
  // Ensure 792_BUR (coastal) and 300_RHO (island) are owned by 792, and start from 792 (inland Ankara) -> 792_IZM -> 300_RHO
  const originId = '792';
  const coastalId = '792_IZM';
  const islandDestId = '300_RHO';
  testTerrs[originId] = {
    ...testTerrs[originId],
    ownerId: '792',
    garrison: 12000,
    units: { infantry: 12000, armor: 0, airDrone: 0 },
  };
  testTerrs[coastalId] = {
    ...testTerrs[coastalId],
    ownerId: '792',
    garrison: 0,
    units: { infantry: 0, armor: 0, airDrone: 0 },
  };
  testTerrs[islandDestId] = {
    ...testTerrs[islandDestId],
    ownerId: '792',
    garrison: 0,
    units: { infantry: 0, armor: 0, airDrone: 0 },
  };

  const multiHopRes = executeArmyMoveDomain({
    fromId: originId,
    toId: islandDestId,
    playerNationId: '792',
    nations: w1440.nations,
    territories: testTerrs,
    relations: w1440.relations,
    wars: [],
    movements: [],
    newsEvents: [],
    moveRatio: 0.5, // send half (6000) across land + sea to Rhodes
    tick: 120, // spring clear weather — unblockaded land + sea crossing must conserve all 6000 troops!
    gameMode: 'EMPIRES_1440',
    speed: 1,
    forceDeclareWar: false,
  });
  assert.equal(multiHopRes.movements?.length, 1);
  assert.equal(multiHopRes.movements![0].troops, 6000);

  let mhTerrs = multiHopRes.territories!;
  let mhMoves = multiHopRes.movements!;
  let mhSea: typeof seaArmies = [];
  let mhTick = 120;
  let mhHour = 8;
  for (let i = 0; i < 40 && mhMoves.some((m) => m.ownerId === '792'); i++) {
    const step = computeGameTick({
      tick: mhTick,
      hour: mhHour,
      hoursStep: 24,
      speed: 1,
      gameMode: 'EMPIRES_1440',
      playerNationId: '792',
      nations: w1440.nations,
      territories: mhTerrs,
      relations: w1440.relations,
      wars: [],
      battles: [],
      movements: mhMoves,
      seaArmies: mhSea,
      newsEvents: [],
      settings: { ...DEFAULT_GAME_SETTINGS, aiAggressiveness: 'PASSIVE' },
    });
    mhTick = step.nextTick;
    mhHour = step.nextHour;
    mhTerrs = step.territories;
    mhMoves = step.movements;
    mhSea = step.seaArmies;
  }
  assert.equal(
    mhMoves.filter((m) => m.ownerId === '792').length,
    0,
    'Multi-hop land-to-sea army must complete its journey'
  );
  assert.equal(
    mhSea.filter((s) => s.ownerId === '792').length,
    0,
    'Land-to-sea city transfer must NOT get hijacked into a stranded SeaArmy'
  );
  assert.equal(
    mhTerrs[islandDestId].garrison,
    6000,
    'All 6000 troops must arrive intact at Rhodes with zero disappearance or peaceful-transit attrition'
  );
});

test('v1.6.4: computeWorldPowerRankings calculates legacies, tech advantages, 6 institutions, province economy investments, buildings, regiment limit, and monthly science', () => {
  const world = initializeWorld2026('WW2_1934');
  const turId = '792';
  const baseRankings = computeWorldPowerRankings(
    world.nations,
    world.territories,
    [],
    'WW2_1934',
    'SCORE'
  );
  const baseTur = baseRankings.find((r) => r.nation.id === turId)!;
  assert.ok(baseTur, 'Turkey must exist in WW2_1934 rankings');
  assert.equal(baseTur.maxLegacyTiers, 125);
  assert.equal(baseTur.maxTechAdvantageTiers, 93);
  assert.ok(baseTur.regimentLimit >= 1, 'Regiment limit must be calculated');
  assert.ok(baseTur.monthlyResearch >= 0, 'Monthly research must be calculated');

  // Determinism & ordering invariants: repeated run produces identical order and scores
  const repeatRankings = computeWorldPowerRankings(
    world.nations,
    world.territories,
    [],
    'WW2_1934',
    'SCORE'
  );
  assert.deepEqual(
    repeatRankings.slice(0, 10).map((r) => [r.nation.id, r.score]),
    baseRankings.slice(0, 10).map((r) => [r.nation.id, r.score]),
    'World power rankings must be deterministic for identical state'
  );
  for (let i = 1; i < baseRankings.length; i++) {
    assert.ok(
      baseRankings[i - 1].score >= baseRankings[i].score,
      'Rankings must be sorted non-increasing by score'
    );
  }
  assert.ok(
    baseRankings[0].score > baseRankings[baseRankings.length - 1].score,
    'Major powers must outscore minor nations'
  );

  // Upgrade Turkey across all pillars: Legacies, Tech Advantages, 6 Institutions, Buildings, and Provincial Economy
  const upgradedNation = {
    ...world.nations[turId],
    civilizationLegacies: {
      CENTRALIZED_COMMAND: 3,
      INNOVATION_HUBS: 2,
    },
    techAdvantages: {
      RESEARCH_CAP: 3,
      TAX_PRODUCTION: 2,
    },
    techAdvantagePoints: 2,
    capitalInvestmentTier: 2,
    justicePalaceTier: 2,
    economyInvestmentTier: 2,
    researchInvestmentTier: 2,
    militaryAcademyTier: 2,
    logisticsInvestmentTier: 2,
    enactedReforms: ['ref_welfare_state', 'ref_free_trade_zones'],
  };

  const capId = upgradedNation.capitalTerritoryId || turId;
  const upgradedCap = {
    ...world.territories[capId],
    economyInvested: (world.territories[capId].economyInvested || 0) + 12,
    buildings: {
      ...world.territories[capId].buildings,
      university: (world.territories[capId].buildings.university || 0) + 3,
      factory: (world.territories[capId].buildings.factory || 0) + 2,
      barracks: (world.territories[capId].buildings.barracks || 0) + 2,
    },
  };

  const nextRankings = computeWorldPowerRankings(
    { ...world.nations, [turId]: upgradedNation },
    { ...world.territories, [capId]: upgradedCap },
    [],
    'WW2_1934',
    'SCORE'
  );
  const upTur = nextRankings.find((r) => r.nation.id === turId)!;

  assert.equal(upTur.unlockedLegacyTiers, 5);
  assert.ok(
    upTur.unlockedLegacies.some((l) => l.id === 'CENTRALIZED_COMMAND' && l.tier === 3),
    'Breakdown must list unlocked Civilization Legacies with exact tier'
  );
  assert.equal(upTur.techAdvantageTiers, 5);
  assert.equal(upTur.techAdvantagePoints, 2);
  assert.ok(
    upTur.unlockedAdvantages.some((a) => a.id === 'RESEARCH_CAP' && a.tier === 3),
    'Breakdown must list unlocked Tech Advantages with exact tier'
  );
  assert.equal(upTur.totalNationalInvestmentTiers, 12);
  assert.equal(upTur.investmentBreakdown.researchInvestmentTier, 2);
  assert.equal(upTur.investmentBreakdown.justicePalaceTier, 2);
  assert.ok(upTur.totalProvinceEconomyInvested >= 12);
  assert.equal(upTur.enactedReformsCount, 2);
  assert.ok(upTur.totalBuildings >= baseTur.totalBuildings + 7);
  assert.ok(upTur.scienceBuildingLevels >= baseTur.scienceBuildingLevels + 3);
  assert.ok(upTur.monthlyResearch > baseTur.monthlyResearch, 'Science upgrades must boost monthlyResearch');
  assert.ok(upTur.regimentLimit > baseTur.regimentLimit, 'Military Academy/Legacy upgrades must boost regimentLimit');
  assert.ok(upTur.score > baseTur.score, 'Multi-pillar upgrades must strictly raise total power score');

  const sortedByLegacy = computeWorldPowerRankings(
    { ...world.nations, [turId]: upgradedNation },
    { ...world.territories, [capId]: upgradedCap },
    [],
    'WW2_1934',
    'LEGACY'
  );
  assert.ok(sortedByLegacy[0].unlockedLegacyTiers >= sortedByLegacy[1].unlockedLegacyTiers);

  const sortedByBuildings = computeWorldPowerRankings(
    { ...world.nations, [turId]: upgradedNation },
    { ...world.territories, [capId]: upgradedCap },
    [],
    'WW2_1934',
    'BUILDINGS'
  );
  assert.ok(sortedByBuildings[0].totalBuildings >= sortedByBuildings[1].totalBuildings);
});

test('v1.6.4: Peacetime AI hires & promotes Court Advisors, enacts State Reforms, and invests in rich non-capital provinces when capital is capped', async () => {
  const { applyAiAdvisorsAndReforms } = await import('./ai/aiDomesticAndEconomy');
  const world = initializeWorld2026('WW2_1934');
  const aiId = '250'; // France (AI)
  const aiNation = {
    ...world.nations[aiId],
    treasury: 12000,
    legacyPoints: 180,
    researchPoints: 350,
    enactedReforms: [],
    advisors: {},
  };
  const nationsCopy: typeof world.nations = {
    ...world.nations,
    [aiId]: aiNation,
  };

  // Week 1: AI hires first advisor and enacts a State Reform
  const changedWeek1 = applyAiAdvisorsAndReforms({
    nations: nationsCopy,
    wars: [],
    playerNationId: '792',
    tick: 7,
    gameMode: 'WW2_1934',
  });
  assert.equal(changedWeek1, true);
  assert.equal(Object.keys(nationsCopy[aiId].advisors || {}).length, 1);
  assert.equal((nationsCopy[aiId].enactedReforms || []).length, 1);

  // Simulate 5 more weeks -> fills all 4 advisor slots & promotes at least 1 advisor
  for (let w = 2; w <= 6; w++) {
    nationsCopy[aiId] = {
      ...nationsCopy[aiId],
      treasury: 12000,
      legacyPoints: 180,
      researchPoints: 350,
    };
    applyAiAdvisorsAndReforms({
      nations: nationsCopy,
      wars: [],
      playerNationId: '792',
      tick: w * 7,
      gameMode: 'WW2_1934',
    });
  }
  const advisorsObj = nationsCopy[aiId].advisors || {};
  assert.equal(Object.keys(advisorsObj).length, 4, 'AI must fill all 4 Court Advisor slots over time');
  assert.ok(
    Object.values(advisorsObj).some((a) => (a?.skillLevel || 1) >= 2),
    'AI must promote hired Court Advisors with surplus Gold & Legacy'
  );
  assert.ok(
    (nationsCopy[aiId].enactedReforms || []).length >= 3,
    'AI must enact State Reforms when holding surplus Gold & Research Points'
  );

  // Verify non-capital economy investment fallback when AI capital economyInvested is already capped
  const ownedAiProvs = Object.values(world.territories).filter((p) => p.ownerId === aiId);
  assert.ok(ownedAiProvs.length >= 2);
  const capId = nationsCopy[aiId].capitalTerritoryId || ownedAiProvs[0].id;
  const patchedTerrs = { ...world.territories };
  for (const p of ownedAiProvs) {
    patchedTerrs[p.id] = {
      ...patchedTerrs[p.id],
      unrest: 0,
      coreOwnerId: aiId,
      garrison: Math.max(12000, patchedTerrs[p.id].garrison),
    };
  }
  patchedTerrs[capId] = {
    ...patchedTerrs[capId],
    isCapital: true,
    economyInvested: 9999, // capped above maxCap
  };
  const secondaryProv = ownedAiProvs
    .filter((p) => p.id !== capId)
    .sort((a, b) => (b.baseGdp || 0) - (a.baseGdp || 0))[0];
  const prevSecInvested = patchedTerrs[secondaryProv.id].economyInvested || 0;

  const domRes = evaluateAiDomesticGovernanceAndBuild({
    actorId: aiId,
    actorNation: {
      ...nationsCopy[aiId],
      treasury: 6000,
      legacyPoints: 120,
      manpower: 40000,
    },
    ownedProvinces: ownedAiProvs.map((p) => patchedTerrs[p.id]),
    nations: nationsCopy,
    territories: patchedTerrs,
    relations: world.relations,
    wars: [],
    nextTick: 18,
    stepIndex: 0, // MERCHANT/DEFENDER peacetime econ turn
    gameMode: 'WW2_1934',
    aiAggressiveness: 'NORMAL',
    actorPersonality: 'MERCHANT',
    actorInAnyWar: false,
  });
  assert.ok(
    (domRes.updatedTerritories?.[secondaryProv.id]?.economyInvested || 0) > prevSecInvested,
    'AI must invest in richest non-capital province economy once capital is capped'
  );
});
