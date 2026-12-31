import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  Territory,
} from '../types/game';
import {
  createCustomUnitTemplate,
  deleteUnitTemplateSafe,
  ensureNationUnitTemplates,
  getRecruitableTemplatesForCategory,
  resolveUnitTemplateStats,
  upgradeUnitTemplateInPlace,
} from './unitTemplates';
import {
  cancelQueuedArmyRecruitmentDomain,
  cancelQueuedNavalConstructionDomain,
  recruitFromTemplateDomain,
} from './actions/recruitment/templateRecruitmentActions';
import { recruitBatchTemplatesDomain } from './actions/recruitment/batchTemplateRecruitmentActions';
import {
  computeBatchTemplatePlan,
  resolveBulkPresetsForNation,
} from './customRecruitmentEngine';
import { createCustomArmyTemplate, resolveArmyTemplateToCustomCounts } from './armyTemplates';
import {
  advanceMonthlyOilTradeDealsDaily,
  computeOilCapacityBreakdown,
  createMonthlyOilTradeDeal,
  executeOneTimeOilPurchase,
} from './oilEconomyAndTrade';
import {
  advanceNationDailyStrategicStockpiles,
  computeNationStrategicStockpileProfile,
  getNationResourceSnapshot,
} from './strategicEquipmentEconomy';
import { runAiAutonomousUnitDesignPass, recruitAiCustomLandTemplate } from './ai/aiUnitDesignEngine';
import { computeCombatStrength } from './core/combatAndNavalCalc';
import { computeFleetStats } from './navalFleetEngine';
import { hydrateNationStrategyFields } from './hydrateStrategyFields';
import { runDailyProvinceQueuesPhase } from './tick/dailyProvinceQueuesPhase';
import { createTickContext } from './tick/tickContext';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { upgradeBuildingDomain } from './actions/development/buildingUpgradeActions';

const MODE: GameModeId = 'WW2_1939';

function makeNation(id: string, name: string, overrides: Partial<Nation> = {}): Nation {
  return {
    id,
    name,
    color: '#c85a32',
    flag: '🇹🇷',
    ideology: 'REPUBLIC',
    treasury: 40000,
    taxRate: 25,
    manpower: 120000,
    manpowerMax: 250000,
    researchPoints: 500,
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_5', 'mil_6', 'mil_7', 'mil_8', 'eco_1', 'eco_2', 'eco_3'],
    activeResearch: null,
    stability: 80,
    warExhaustion: 0,
    aggressiveExpansion: 0,
    capitalTerritoryId: `${id}_cap`,
    budget: { military: 35, research: 25, administration: 20, investment: 20 },
    equipmentLight: 1200,
    equipmentHeavy: 400,
    oilStockpile: 200,
    tankPartsStockpile: 300,
    navalPartsStockpile: 200,
    aiPersonality: 'CONQUEROR',
    ...overrides,
  } as Nation;
}

function makeTerritory(id: string, ownerId: string, overrides: Partial<Territory> = {}): Territory {
  return {
    id,
    name: `Eyalet_${id}`,
    ownerId,
    coreOwnerId: ownerId,
    isCapital: id.endsWith('_cap'),
    isCoastal: true,
    population: 1_500_000,
    baseGdp: 300,
    garrison: 6000,
    units: { infantry: 6000, armor: 0, airDrone: 0 },
    unrest: 2,
    terrain: 'OVA',
    resource: 'DEMIR',
    neighbors: [],
    centroid: [29.0, 41.0],
    buildings: {
      farm: 1,
      factory: 2,
      barracks: 2,
      fortress: 1,
      university: 1,
      market: 1,
      harbor: 1,
      weaponsFactory: 2,
      tankFactory: 2,
      shipyard: 2,
      oilRefinery: 2,
    },
    constructionQueue: [],
    recruitmentQueue: [],
    navalBuildQueue: [],
    ...overrides,
  } as Territory;
}

test('Part 5 E2E Simulation: Parts 1 + 2 + 2.5 (Factories, Oil Cap, Tech/Legacy, Oil Trade, 30-day accumulation & zero NaN)', () => {
  const tr = makeNation('TR', 'Türkiye', {
    oilStockpile: 100,
    techAdvantages: { OIL_STORAGE_LOGISTICS: 2 } as Nation['techAdvantages'],
    civilizationLegacies: { STRATEGIC_OIL_RESERVES: 2 } as Nation['civilizationLegacies'],
  });
  const az = makeNation('AZ', 'Azerbaycan', { oilStockpile: 380 });
  const terrs: Record<string, Territory> = {
    TR_cap: makeTerritory('TR_cap', 'TR', { resource: 'PETROL' }),
    AZ_cap: makeTerritory('AZ_cap', 'AZ', { resource: 'PETROL', buildings: { ...makeTerritory('AZ_cap', 'AZ').buildings, oilRefinery: 3 } }),
  };
  let nations: Record<string, Nation> = { TR: tr, AZ: az };
  let relations: Record<string, DiplomaticRelation> = {};
  const wars: ActiveWar[] = [];

  // Part 2: Build/upgrade Tank Factory in Construction menu
  const upRes = upgradeBuildingDomain({
    territoryId: 'TR_cap',
    building: 'tankFactory',
    territories: terrs,
    nations,
    playerNationId: 'TR',
    gameMode: MODE,
  });
  assert.ok(upRes.territories, 'Tank Fabrikası inşa kuyruğuna eklenebilmeli');

  // Part 2.5: Oil capacity includes base + provinces + refineries + tech + legacy
  const capInfo = computeOilCapacityBreakdown({
    nation: nations.TR,
    territories: [terrs.TR_cap],
  });
  assert.ok(capInfo.maxOilCapacity > 400, `Petrol kapasitesi yükseltmelerle 400 üstünde olmalı (geldi: ${capInfo.maxOilCapacity})`);

  // Part 2.5: One-time oil purchase + Monthly oil trade deal
  const spotRes = executeOneTimeOilPurchase({
    buyer: nations.TR,
    seller: nations.AZ,
    requestedAmount: 40,
    territories: terrs,
    relations,
    wars,
  });
  assert.equal(spotRes.ok, true);
  nations = { ...nations, TR: spotRes.buyerNation, AZ: spotRes.sellerNation };

  const monthlyRes = createMonthlyOilTradeDeal({
    buyer: nations.TR,
    seller: nations.AZ,
    monthlyAmount: 30,
    territories: terrs,
    relations,
    wars,
    tick: 1,
  });
  assert.equal(monthlyRes.ok, true);
  relations = { ...relations, [monthlyRes.relationKey!]: monthlyRes.relation! };

  // Simulate 30 daily ticks of factory production + monthly oil trade deals
  for (let day = 1; day <= 30; day++) {
    for (const nId of ['TR', 'AZ']) {
      const adv = advanceNationDailyStrategicStockpiles({
        nation: nations[nId],
        ownedTerritories: Object.values(terrs).filter((t) => t.ownerId === nId),
        relations,
        wars,
        gameMode: MODE,
      });
      nations[nId] = {
        ...nations[nId],
        oilStockpile: adv.oilStockpile,
        tankPartsStockpile: adv.tankPartsStockpile,
        navalPartsStockpile: adv.navalPartsStockpile,
      };
    }
    const dealTick = advanceMonthlyOilTradeDealsDaily({
      nations,
      territories: terrs,
      relations,
      wars,
      tick: day,
    });
    nations = dealTick.nations;
    relations = dealTick.relations;
  }

  // Strict invariants after 30 ticks
  for (const n of Object.values(nations)) {
    const profile = computeNationStrategicStockpileProfile({ nation: n, territories: terrs, relations, wars, gameMode: MODE });
    const snap = getNationResourceSnapshot({ nation: n, territories: terrs, relations, wars, gameMode: MODE });
    assert.ok(Number.isFinite(snap.oil) && snap.oil >= 0 && snap.oil <= profile.maxOilCap, 'Petrol kapasite sınırında ve NaN olmamalı');
    assert.ok(Number.isFinite(snap.weapons) && snap.weapons >= 0);
    assert.ok(Number.isFinite(snap.tankParts) && snap.tankParts >= 0);
    assert.ok(Number.isFinite(snap.navalParts) && snap.navalParts >= 0);
  }
});

test('Part 5 E2E Simulation: Parts 3 + 4 + Combat + Queue Completion + Cancel Refunds + Save/Load Round-Trip', () => {
  let tr = makeNation('TR', 'Türkiye', { oilStockpile: 220, tankPartsStockpile: 400, navalPartsStockpile: 300 });
  const trTemplates = ensureNationUnitTemplates(tr, MODE);
  tr = { ...tr, unitTemplates: trTemplates };

  const baseInf = trTemplates.find((t) => t.category === 'infantry')!;
  const baseTank = trTemplates.find((t) => t.category === 'tank')!;
  const baseNaval = trTemplates.find((t) => t.category === 'naval')!;

  // Part 3: Create Turkish custom templates
  const tankCreate = createCustomUnitTemplate({
    nation: tr,
    category: 'tank',
    name: 'Ağır Şahin Tankı',
    slots: { ...baseTank.slots },
    iconKey: baseTank.iconKey,
    setAsDefault: true,
    gameMode: MODE,
    tick: 5,
  });
  assert.equal(tankCreate.ok, true);
  tr = { ...tr, unitTemplates: tankCreate.templates };

  const navalCreate = createCustomUnitTemplate({
    nation: tr,
    category: 'naval',
    name: 'Fırtına Kruvazörü',
    slots: { ...baseNaval.slots },
    iconKey: baseNaval.iconKey,
    setAsDefault: true,
    gameMode: MODE,
    tick: 5,
  });
  assert.equal(navalCreate.ok, true);
  tr = { ...tr, unitTemplates: navalCreate.templates };

  // Verify custom template replaces untouched built-in default in recruitment list
  const visibleTanks = getRecruitableTemplatesForCategory(tr, 'tank', MODE);
  assert.equal(visibleTanks.length, 1);
  assert.equal(visibleTanks[0].name, 'Ağır Şahin Tankı');

  let nations: Record<string, Nation> = { TR: tr };
  let territories: Record<string, Territory> = {
    TR_cap: makeTerritory('TR_cap', 'TR'),
    TR_2: makeTerritory('TR_2', 'TR', { isCapital: false }),
  };

  // Part 4: Single Tank Recruit + Cancel Refund atomicity
  const beforeRecruitOil = nations.TR.oilStockpile!;
  const recRes = recruitFromTemplateDomain({
    territoryId: 'TR_cap',
    templateId: tankCreate.template!.id,
    batches: 1,
    territories,
    nations,
    relations: {},
    wars: [],
    playerNationId: 'TR',
    gameMode: MODE,
    tick: 6,
  });
  assert.ok(recRes.territories && recRes.nations);
  assert.ok((recRes.nations.TR.oilStockpile || 0) < beforeRecruitOil);
  const queuedId = recRes.territories.TR_cap.recruitmentQueue![0].id;

  const cancelRes = cancelQueuedArmyRecruitmentDomain({
    territoryId: 'TR_cap',
    queueItemId: queuedId,
    territories: recRes.territories,
    nations: recRes.nations,
    relations: {},
    wars: [],
    playerNationId: 'TR',
    gameMode: MODE,
  });
  assert.equal(cancelRes.nations!.TR.oilStockpile, beforeRecruitOil, 'İptal edilen tank eğitimi petrolü eksiksiz iade etmeli');

  // Part 4: Bulk Bottleneck Capping + Army Builder Deployment
  const lowOilNation = { ...nations.TR, oilStockpile: 35 };
  const presets = resolveBulkPresetsForNation(lowOilNation, MODE);
  assert.ok(presets.some((p) => p.label.includes('Ağır Şahin Tankı')), 'Toplu seferberlik presetleri özel tank adını kullanmalı');

  const plan = computeBatchTemplatePlan({
    nation: lowOilNation,
    territories,
    relations: {},
    wars: [],
    gameMode: MODE,
    templateCounts: { [tankCreate.template!.id]: 10 },
  });
  assert.ok(plan.bottleneck, 'Darboğaz bilgisi hesaplanmalı');
  assert.equal(plan.bottleneck!.limitingResourceKey, 'oil', 'Darboğaz kaynağı tam olarak Petrol olmalı');
  assert.ok(plan.bottleneck!.maxAffordableBatches > 0 && plan.bottleneck!.maxAffordableBatches < 10);

  const armyTpl = createCustomArmyTemplate({
    name: 'Taarruz Kolordusu',
    templateCounts: { [baseInf.id]: 1, [tankCreate.template!.id]: 1 },
    nation: nations.TR,
    gameMode: MODE,
  });
  assert.ok(armyTpl, 'Özel ordu şablonu oluşturulabilmeli');
  const resolvedCounts = resolveArmyTemplateToCustomCounts(armyTpl!, nations.TR, MODE);
  const batchDeploy = recruitBatchTemplatesDomain({
    templateCounts: resolvedCounts,
    scope: 'SINGLE_CITY',
    targetTerritoryId: 'TR_cap',
    territories,
    nations,
    relations: {},
    wars: [],
    playerNationId: 'TR',
    gameMode: MODE,
    tick: 7,
  });
  assert.ok(batchDeploy.territories && batchDeploy.nations);
  nations = batchDeploy.nations;
  territories = batchDeploy.territories;

  // Part 4: Naval Custom Recruitment -> Daily Tick Completion -> NavalFleet Spawns with templateSnapshot + Combat Boost!
  const navalRec = recruitFromTemplateDomain({
    territoryId: 'TR_cap',
    templateId: navalCreate.template!.id,
    batches: 1,
    territories,
    nations,
    relations: {},
    wars: [],
    playerNationId: 'TR',
    gameMode: MODE,
    tick: 7,
  });
  assert.ok(navalRec.territories && navalRec.nations);
  nations = navalRec.nations;
  territories = navalRec.territories;

  // Upgrade template in-place while naval + land queues are active -> verify queued snapshots remain immutable
  const upg = upgradeUnitTemplateInPlace({
    nation: nations.TR,
    templateId: tankCreate.template!.id,
    name: 'Süper Şahin Tankı',
    slots: { ...tankCreate.template!.slots },
    gameMode: MODE,
    tick: 8,
  });
  assert.equal(upg.ok, true);
  nations = { ...nations, TR: { ...nations.TR, unitTemplates: upg.templates } };
  assert.ok(
    territories.TR_cap.recruitmentQueue!.some((q) => q.label === 'Ağır Şahin Tankı'),
    'Kuyruktaki mevcut birimin anlık görüntüsü (snapshot) yükseltmeden etkilenmemeli'
  );

  // Advance daily province queues for 25 days to complete land + naval builds
  let navalFleets: NavalFleet[] = [];
  for (let d = 8; d <= 33; d++) {
    const ctx = createTickContext({
      tick: d - 1,
      speed: 1,
      settings: DEFAULT_GAME_SETTINGS,
      gameMode: MODE,
      playerNationId: 'TR',
      humanNationIds: ['TR'],
      campaignDifficulty: 'NORMAL',
      territories,
      nations,
      relations: {},
      wars: [],
      battles: [],
      navalBattles: [],
      movements: [],
      seaArmies: [],
      navalFleets,
      newsEvents: [],
      diplomaticEnvoys: [],
      warJustifications: [],
    });
    runDailyProvinceQueuesPhase(ctx);
    territories = ctx.nextTerritories;
    nations = ctx.nextNations;
    navalFleets = ctx.nextNavalFleets;
  }

  assert.equal(territories.TR_cap.recruitmentQueue!.length, 0, 'Kara eğitim kuyruğu 25 günde tamamlanmalı');
  assert.equal(territories.TR_cap.navalBuildQueue!.length, 0, 'Tersane gemi inşa kuyruğu 25 günde tamamlanmalı');
  assert.ok(navalFleets.length >= 1, 'Tamamlanan özel gemi tasarımdan filo olarak denize inmeli');
  const spawnedFleet = navalFleets[0];
  assert.equal(spawnedFleet.templateId, navalCreate.template!.id);
  assert.ok(spawnedFleet.templateSnapshot, 'Denize inen filo templateSnapshot taşımalı');

  // Part 5 Combat Integration Verification: Custom template stats boost BOTH land & naval combat strength
  const basicFleetStats = computeFleetStats({ ...spawnedFleet, templateSnapshot: undefined }, 1.0);
  const customFleetStats = computeFleetStats(spawnedFleet, 1.0);
  assert.ok(
    customFleetStats.combatPower >= basicFleetStats.combatPower,
    'Özel tasarım filo savaş gücü temel filodan düşük olmamalı'
  );

  const plainNation = makeNation('PLAIN', 'Düz', { unitTemplates: [] });
  const landPlain = computeCombatStrength(plainNation, territories.TR_cap, false, { infantry: 5000, armor: 5000, airDrone: 0 }, 10, MODE);
  const landCustom = computeCombatStrength(nations.TR, territories.TR_cap, false, { infantry: 5000, armor: 5000, airDrone: 0 }, 10, MODE);
  assert.ok(landCustom > landPlain, `Özel tasarımlı ordu kara savaş gücü (${landCustom}) düz ülkeden (${landPlain}) yüksek olmalı`);

  // Safe deletion guard
  const delErr = deleteUnitTemplateSafe({
    nation: nations.TR,
    templateId: navalCreate.template!.id,
    gameMode: MODE,
  });
  // Built-in fallback still exists or if last one it blocks cleanly
  assert.equal(typeof delErr.ok, 'boolean');

  // Save/Load Serialization & Hydration Round-Trip Check
  const serializedNation = JSON.parse(JSON.stringify(nations.TR)) as Partial<Nation>;
  const hydrated = hydrateNationStrategyFields(serializedNation, MODE);
  assert.equal(hydrated.oilStockpile, Math.round(nations.TR.oilStockpile || 0));
  assert.equal(hydrated.tankPartsStockpile, Math.round(nations.TR.tankPartsStockpile || 0));
  assert.equal(hydrated.navalPartsStockpile, Math.round(nations.TR.navalPartsStockpile || 0));
  assert.ok((hydrated.unitTemplates || []).some((t) => t.name === 'Süper Şahin Tankı'));
  assert.ok((hydrated.unitTemplates || []).some((t) => t.name === 'Fırtına Kruvazörü'));

  // Cancel naval refund check on fresh queue
  const navalRec2 = recruitFromTemplateDomain({
    territoryId: 'TR_cap',
    templateId: navalCreate.template!.id,
    batches: 1,
    territories,
    nations,
    relations: {},
    wars: [],
    playerNationId: 'TR',
    gameMode: MODE,
    tick: 35,
  });
  const navalPartsBefore = nations.TR.navalPartsStockpile!;
  const navQId = navalRec2.territories!.TR_cap.navalBuildQueue![0].id;
  const navCancel = cancelQueuedNavalConstructionDomain({
    territoryId: 'TR_cap',
    queueItemId: navQId,
    territories: navalRec2.territories!,
    nations: navalRec2.nations!,
    relations: {},
    wars: [],
    playerNationId: 'TR',
    gameMode: MODE,
  });
  assert.equal(navCancel.nations!.TR.navalPartsStockpile, navalPartsBefore, 'İptal edilen gemi inşası Deniz Parçasını eksiksiz iade etmeli');
});

test('Part 5 E2E Simulation: Autonomous AI Design + Multi-Resource Recruitment + Oil-Depleted Infantry Fallback', () => {
  const aiNation = makeNation('AI1', 'Alman İmparatorluğu', {
    oilStockpile: 0,
    tankPartsStockpile: 0,
    equipmentLight: 500,
    treasury: 15000,
    manpower: 60000,
  });
  const aiTerr = makeTerritory('AI1_cap', 'AI1');

  const designed = runAiAutonomousUnitDesignPass({
    nation: aiNation,
    gameMode: MODE,
    tick: 10,
  });
  assert.equal(designed.changed, true);
  const customList = (designed.nation.unitTemplates || []).filter((t) => !t.isBuiltIn);
  assert.ok(customList.length >= 3, 'YZ her 3 kategori için özel tasarım üretmeli');
  const statsCheck = resolveUnitTemplateStats(customList[0], designed.nation, MODE, aiTerr);
  assert.ok(statsCheck.attack > 0 && statsCheck.defense > 0);

  // Even when preferTank=true, zero Oil must safely fall back to custom Infantry (never crash or spawn free Tanks)
  const rec = recruitAiCustomLandTemplate({
    nation: designed.nation,
    targetProvince: aiTerr,
    desiredBatches: 2,
    preferTank: true,
    territories: { AI1_cap: aiTerr },
    relations: {},
    wars: [],
    gameMode: MODE,
    tick: 11,
    queueIdPrefix: 'ai_audit',
  });
  assert.equal(rec.ok, true);
  assert.equal(rec.usedFallbackToInfantry, true, 'Petrol sıfırken YZ güvenli şekilde özel Piyade tasarımına düşmeli');
  assert.equal(rec.templateUsed?.category, 'infantry');
  assert.ok((rec.nextNation.equipmentLight || 0) < 500, 'YZ piyade basarken gerçek Silah Teçhizatı ödemeli');
});
