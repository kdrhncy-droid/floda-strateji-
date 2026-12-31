import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameModeId, Nation, Territory } from '../types/game';
import {
  createCustomUnitTemplate,
  ensureNationUnitTemplates,
  getRecruitableTemplatesForCategory,
  resolveUnitTemplateStats,
} from './unitTemplates';
import {
  buildResourceRequirementRows,
  computeBatchTemplatePlan,
  computeMaxAffordableTemplateBatches,
  getNationAvailableResourceBundle,
  resolveBulkPresetsForNation,
} from './customRecruitmentEngine';
import { recruitBatchTemplatesDomain } from './actions/recruitment/batchTemplateRecruitmentActions';
import {
  createCustomArmyTemplate,
  resolveArmyTemplateToCustomCounts,
  sanitizeStoredArmyTemplates,
} from './armyTemplates';
import {
  AI_MAX_TEMPLATES_PER_CATEGORY,
  AI_UNIT_DESIGN_INTERVAL_TICKS,
  recruitAiCustomLandTemplate,
  runAiAutonomousUnitDesignPass,
} from './ai/aiUnitDesignEngine';
import { recruitFromTemplateDomain } from './actions/recruitment/templateRecruitmentActions';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'TR',
    name: 'Osmanlı İmparatorluğu',
    color: '#c0392b',
    treasury: 5000,
    manpower: 40000,
    capitalTerritoryId: 'P1',
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_8'],
    equipmentLight: 200,
    oilStockpile: 120,
    tankPartsStockpile: 150,
    navalPartsStockpile: 100,
    ...overrides,
  } as Nation;
}

function makeTerritory(id: string, overrides: Partial<Territory> = {}): Territory {
  return {
    id,
    name: id === 'P1' ? 'İstanbul' : 'Edirne',
    ownerId: 'TR',
    isCoastal: true,
    garrison: 2000,
    population: 120000,
    baseGdp: 120,
    coords: [29.0, 41.0],
    neighbors: id === 'P1' ? ['P2'] : ['P1'],
    buildings: {
      factory: 2,
      barracks: 2,
      armyHearth: 1,
      fortress: 1,
      university: 1,
      tradeHub: 1,
      supplyDepot: 1,
      shipyard: 2,
      armsFactory: 2,
      tankFactory: 2,
      oilRefinery: 2,
    },
    recruitmentQueue: [],
    navalBuildQueue: [],
    ...overrides,
  } as Territory;
}

test('Custom templates replace untouched built-in default in recruitment list', () => {
  const nation = makeNation();
  const res = createCustomUnitTemplate({
    nation,
    category: 'tank',
    name: 'Pro Tank',
    slots: {
      chassis: 'tnk_chs_heavy',
      mainCannon: 'tnk_gun_88mm',
      engineOptics: 'tnk_eng_diesel',
    },
    setAsDefault: true,
    gameMode: 'WW2_1939',
  });
  assert.equal(res.ok, true);
  const updatedNation = { ...nation, unitTemplates: res.templates };

  const activeTanks = getRecruitableTemplatesForCategory(updatedNation, 'tank', 'WW2_1939');
  assert.equal(activeTanks.length, 1);
  assert.equal(activeTanks[0].name, 'Pro Tank');

  // Bulk presets dynamically pick "Pro Tank" instead of generic "Tank"
  const presets = resolveBulkPresetsForNation(updatedNation, 'WW2_1939');
  assert.ok(presets.some((p) => p.label === 'Pro Tank'));
  const mixed = presets.find((p) => p.id === 'MIXED');
  assert.ok(mixed?.subtitle.includes('Pro Tank'));
});

test('Single & Bulk recruitment detect exact Oil bottleneck even when Gold allows 10+ batches', () => {
  const nation = makeNation({
    treasury: 50000, // Plenty of gold for 50+ tanks
    manpower: 100000,
    oilStockpile: 36, // Tight oil supply!
    tankPartsStockpile: 500,
  });
  const res = createCustomUnitTemplate({
    nation,
    category: 'tank',
    name: 'Pro Tank',
    slots: {
      chassis: 'tnk_chs_medium',
      mainCannon: 'tnk_gun_75mm',
      engineOptics: 'tnk_eng_diesel',
    },
    setAsDefault: true,
    gameMode: 'WW2_1939',
  });
  assert.equal(res.ok, true);
  const updatedNation = { ...nation, unitTemplates: res.templates };
  const proTank = res.template!;
  const stats = resolveUnitTemplateStats(proTank, updatedNation, 'WW2_1939');
  const oilPerTank = stats.unitCost.oil;
  assert.ok(oilPerTank > 0);
  const expectedMaxByOil = Math.floor(36 / oilPerTank);
  assert.ok(expectedMaxByOil >= 1 && expectedMaxByOil < 10);

  const maxInfo = computeMaxAffordableTemplateBatches({
    template: proTank,
    nation: updatedNation,
    gameMode: 'WW2_1939',
  });
  assert.equal(maxInfo.limitingResourceKey, 'oil');
  assert.equal(maxInfo.maxBatches, expectedMaxByOil);
  assert.ok(maxInfo.goldAllowsBatches > maxInfo.maxBatches);
  assert.ok(maxInfo.bottleneckNoteTr?.includes('Petrol sınırı'));

  // Batch plan requesting 10 Pro Tanks highlights Oil deficit and caps to exact affordable count
  const plan = computeBatchTemplatePlan({
    templateCounts: { [proTank.id]: 10 },
    nation: updatedNation,
    gameMode: 'WW2_1939',
  });
  assert.equal(plan.canAffordAll, false);
  const oilRow = plan.resourceRows.find((r) => r.key === 'oil');
  assert.equal(oilRow?.isSufficient, false);
  assert.equal(plan.bottleneck?.limitingResourceKey, 'oil');
  assert.equal(plan.bottleneck?.cappedTemplateCounts[proTank.id], expectedMaxByOil);

  // Executing with capToAffordable=true atomically queues exact affordable batches
  const p1 = makeTerritory('P1');
  const p2 = makeTerritory('P2');
  const patch = recruitBatchTemplatesDomain({
    templateCounts: { [proTank.id]: 10 },
    scope: 'ALL',
    targetTerritoryId: 'P1',
    spawnTerritoryId: 'P1',
    capToAffordable: true,
    territories: { P1: p1, P2: p2 },
    nations: { TR: updatedNation },
    playerNationId: 'TR',
    gameMode: 'WW2_1939',
    tick: 12,
  });
  assert.ok(patch.territories);
  const queuedTotal =
    (patch.territories!.P1.recruitmentQueue?.length || 0) +
    (patch.territories!.P2.recruitmentQueue?.length || 0);
  assert.equal(queuedTotal, expectedMaxByOil);
  const allQueued = [
    ...(patch.territories!.P1.recruitmentQueue || []),
    ...(patch.territories!.P2.recruitmentQueue || []),
  ];
  assert.ok(allQueued.every((q) => q.label === 'Pro Tank' && q.templateId === proTank.id));
});

test('Army Builder compositions reference custom UnitTemplate IDs and deploy exact custom units', () => {
  const nation = makeNation({
    treasury: 15000,
    manpower: 60000,
    equipmentLight: 400,
    oilStockpile: 300,
    tankPartsStockpile: 300,
  });
  const infCreate = createCustomUnitTemplate({
    nation,
    category: 'infantry',
    name: 'Keskin Nişancı Bölüğü',
    slots: {
      primaryWeapon: 'inf_wpn_sniper',
      supportGear: 'inf_sup_mortar',
      protection: 'inf_pro_steel_helm',
    },
    setAsDefault: true,
    gameMode: 'WW2_1939',
  });
  assert.equal(infCreate.ok, true);
  const tankCreate = createCustomUnitTemplate({
    nation: { ...nation, unitTemplates: infCreate.templates },
    category: 'tank',
    name: 'Ağır Şahin Tankı',
    slots: {
      chassis: 'tnk_chs_heavy',
      mainCannon: 'tnk_gun_88mm',
      engineOptics: 'tnk_eng_diesel',
    },
    setAsDefault: true,
    gameMode: 'WW2_1939',
  });
  assert.equal(tankCreate.ok, true);
  const customNation = { ...nation, unitTemplates: tankCreate.templates };

  const armyTpl = createCustomArmyTemplate({
    name: 'Zırhlı Taarruz Kolordusu',
    templateCounts: {
      [infCreate.template!.id]: 2,
      [tankCreate.template!.id]: 2,
    },
    nation: customNation,
    gameMode: 'WW2_1939',
  });
  assert.ok(armyTpl);
  assert.equal(armyTpl!.templateCounts?.[infCreate.template!.id], 2);
  assert.equal(armyTpl!.templateCounts?.[tankCreate.template!.id], 2);

  // Survives storage sanitization cleanly
  const sanitized = sanitizeStoredArmyTemplates([armyTpl]);
  assert.equal(sanitized.length, 1);
  assert.deepEqual(sanitized[0].templateCounts, armyTpl!.templateCounts);

  const resolvedCounts = resolveArmyTemplateToCustomCounts(
    sanitized[0],
    customNation,
    'WW2_1939'
  );
  const plan = computeBatchTemplatePlan({
    templateCounts: resolvedCounts,
    nation: customNation,
    gameMode: 'WW2_1939',
  });
  assert.equal(plan.canAffordAll, true);
  assert.equal(plan.totalTroops, 4000);
  assert.ok(plan.totalCost.weapons > 0);
  assert.ok(plan.totalCost.oil > 0);
  assert.ok(plan.totalCost.tankParts > 0);

  const p1 = makeTerritory('P1');
  const deployPatch = recruitBatchTemplatesDomain({
    templateCounts: resolvedCounts,
    scope: 'SINGLE_CITY',
    targetTerritoryId: 'P1',
    territories: { P1: p1 },
    nations: { TR: customNation },
    playerNationId: 'TR',
    gameMode: 'WW2_1939',
    tick: 5,
  });
  const q = deployPatch.territories?.P1.recruitmentQueue || [];
  assert.equal(q.length, 2);
  assert.ok(q.some((j) => j.label === 'Keskin Nişancı Bölüğü' && j.templateId === infCreate.template!.id));
  assert.ok(q.some((j) => j.label === 'Ağır Şahin Tankı' && j.templateId === tankCreate.template!.id));
});

test('Naval single recruitment blocks atomically when Naval Parts or Oil are insufficient', () => {
  const nation = makeNation({
    treasury: 20000,
    manpower: 30000,
    oilStockpile: 200,
    navalPartsStockpile: 2, // Insufficient naval parts!
  });
  const templates = ensureNationUnitTemplates(nation, 'WW2_1939');
  const navalTpl = templates.find((t) => t.category === 'naval')!;
  const stats = resolveUnitTemplateStats(navalTpl, nation, 'WW2_1939');
  const avail = getNationAvailableResourceBundle({ nation, gameMode: 'WW2_1939' });
  const rows = buildResourceRequirementRows(stats.unitCost, avail);
  const navalRow = rows.find((r) => r.key === 'navalParts');
  assert.equal(navalRow?.isSufficient, false);

  const port = makeTerritory('P1', { buildings: { shipyard: 2 } as Territory['buildings'] });
  const patch = recruitFromTemplateDomain({
    territoryId: 'P1',
    templateId: navalTpl.id,
    batches: 1,
    territories: { P1: port },
    nations: { TR: { ...nation, unitTemplates: templates } },
    playerNationId: 'TR',
    gameMode: 'WW2_1939',
  });
  assert.equal(patch.nations, undefined);
  assert.ok(patch.toastMessage?.includes('Deniz Parçası'));
});

test('Autonomous AI unit designer generates era templates, respects cap/throttle, and falls back to Infantry when Oil is empty', () => {
  const aiNation = makeNation({
    id: 'DE',
    name: 'Alman İmparatorluğu',
    aiPersonality: 'CONQUEROR',
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_8'],
    treasury: 9000,
    manpower: 35000,
    equipmentLight: 120,
    oilStockpile: 40,
    tankPartsStockpile: 60,
  });

  const firstPass = runAiAutonomousUnitDesignPass({
    nation: aiNation,
    gameMode: 'WW2_1939' as GameModeId,
    tick: 10,
  });
  assert.equal(firstPass.changed, true);
  const designed = firstPass.nation;
  const templates = designed.unitTemplates || [];
  assert.ok(templates.length >= 3);
  for (const cat of ['infantry', 'tank', 'naval'] as const) {
    const count = templates.filter((t) => t.category === cat).length;
    assert.ok(count >= 1 && count <= AI_MAX_TEMPLATES_PER_CATEGORY);
  }
  assert.ok(templates.every((t) => Boolean(t.iconKey) && !t.isBuiltIn));

  // Throttle prevents running again within AI_UNIT_DESIGN_INTERVAL_TICKS without tech unlock
  const throttled = runAiAutonomousUnitDesignPass({
    nation: designed,
    gameMode: 'WW2_1939' as GameModeId,
    tick: 10 + AI_UNIT_DESIGN_INTERVAL_TICKS - 5,
  });
  assert.equal(throttled.changed, false);

  // Tech unlock triggers immediate upgrade check
  const upgraded = runAiAutonomousUnitDesignPass({
    nation: {
      ...designed,
      unlockedTechs: [...(designed.unlockedTechs || []), 'mil_5', 'mil_6', 'mil_9', 'mil_10', 'mil_11', 'mil_12'],
    },
    gameMode: 'WW2_1939' as GameModeId,
    tick: 20,
    forceOnTechUnlock: true,
  });
  assert.equal(upgraded.changed, true);
  const upgradedTank = upgraded.nation.unitTemplates?.find((t) => t.category === 'tank');
  assert.ok((upgradedTank?.version || 1) >= 2);

  // Safe fallback: when AI has 0 Oil, requesting preferTank=true smoothly recruits affordable Infantry!
  const oilStarvedAi: Nation = {
    ...designed,
    oilStockpile: 0,
    tankPartsStockpile: 0,
    equipmentLight: 100,
    treasury: 5000,
    manpower: 20000,
  };
  const aiProv = makeTerritory('P1', { ownerId: 'DE' });
  const recruitRes = recruitAiCustomLandTemplate({
    nation: oilStarvedAi,
    targetProvince: aiProv,
    desiredBatches: 2,
    preferTank: true,
    territories: { P1: aiProv },
    gameMode: 'WW2_1939',
    tick: 25,
    queueIdPrefix: 'ai_test',
  });
  assert.equal(recruitRes.ok, true);
  assert.equal(recruitRes.usedFallbackToInfantry, true);
  assert.equal(recruitRes.templateUsed?.category, 'infantry');
  assert.ok(recruitRes.queuedItem?.templateId);
  assert.ok((recruitRes.nextNation.equipmentLight ?? 0) < (oilStarvedAi.equipmentLight ?? 0));
  assert.equal(recruitRes.nextNation.oilStockpile, 0);
});
