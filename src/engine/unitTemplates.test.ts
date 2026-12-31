import assert from 'node:assert/strict';
import test from 'node:test';
import type { Nation, Territory } from '../types/game';
import {
  UNIT_EQUIPMENT_MODULE_BY_ID,
  isEquipmentModuleUnlocked,
} from '../data/unitEquipmentCatalog';
import {
  createCustomUnitTemplate,
  deleteUnitTemplateSafe,
  ensureNationUnitTemplates,
  getDefaultTemplatesForNation,
  getRecruitableTemplatesForCategory,
  resolveUnitTemplateStats,
  sanitizeStoredUnitTemplates,
  sanitizeUnitTemplateName,
  setDefaultUnitTemplate,
  upgradeUnitTemplateInPlace,
  validateUnitTemplateName,
} from './unitTemplates';
import {
  cancelQueuedArmyRecruitmentDomain,
  cancelQueuedNavalConstructionDomain,
  recruitFromTemplateDomain,
} from './actions/recruitmentActions';
import { hydrateNationStrategyFields } from './hydrateStrategyFields';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'TR',
    name: 'Türkiye',
    color: '#c0392b',
    capitalTerritoryId: 'tr_ist',
    treasury: 50000,
    manpower: 250000,
    stability: 80,
    inflation: 1.5,
    warExhaustion: 0,
    taxRate: 30,
    ideology: 'REPUBLIC',
    unlockedTechs: [],
    enactedReforms: [],
    budget: { military: 50, infrastructure: 50, research: 50 },
    equipmentLight: 500,
    oilStockpile: 500,
    tankPartsStockpile: 500,
    navalPartsStockpile: 500,
    isEliminated: false,
    ...overrides,
  } as Nation;
}

function makeTerritory(overrides: Partial<Territory> = {}): Territory {
  return {
    id: 'tr_ist',
    name: 'İstanbul',
    ownerId: 'TR',
    coreOwnerId: 'TR',
    isCapital: true,
    isOccupied: false,
    isCoastal: true,
    population: 1200000,
    baseGdp: 200,
    garrison: 10000,
    units: { infantry: 8000, armor: 2000, airDrone: 0 },
    unrest: 0,
    assimilation: 100,
    terrain: 'OVA',
    resource: 'DEMIR_CELIK',
    neighbors: [],
    buildings: {
      factory: 3,
      industrialComplex: 2,
      shipyard: 2,
      barracks: 2,
    },
    recruitmentQueue: [],
    navalBuildQueue: [],
    ...overrides,
  } as Territory;
}

test('every nation receives era-appropriate default templates across infantry, tank, and naval', () => {
  const eras = ['EMPIRES_1440', 'SICK_MAN_1876', 'WW2_1934', 'STANDARD_2026'] as const;
  for (const era of eras) {
    const defaults = getDefaultTemplatesForNation(makeNation(), era);
    assert.ok(defaults.some((t) => t.category === 'infantry' && t.isDefault));
    assert.ok(defaults.some((t) => t.category === 'tank' && t.isDefault));
    assert.ok(defaults.some((t) => t.category === 'naval' && t.isDefault));
  }
});

test('category resource purity is strictly enforced for infantry, tank, and naval', () => {
  const nation = makeNation({ unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_3b'] });
  const templates = ensureNationUnitTemplates(nation, 'WW2_1939');

  const inf = templates.find((t) => t.category === 'infantry')!;
  const infStats = resolveUnitTemplateStats(inf, nation, 'WW2_1939');
  assert.ok(infStats.unitCost.gold > 0);
  assert.ok(infStats.unitCost.manpower > 0);
  assert.ok(infStats.unitCost.weapons > 0);
  assert.equal(infStats.unitCost.oil, 0);
  assert.equal(infStats.unitCost.tankParts, 0);
  assert.equal(infStats.unitCost.navalParts, 0);

  const tank = templates.find((t) => t.category === 'tank')!;
  const tankStats = resolveUnitTemplateStats(tank, nation, 'WW2_1939');
  assert.ok(tankStats.unitCost.gold > 0);
  assert.ok(tankStats.unitCost.manpower > 0);
  assert.ok(tankStats.unitCost.oil > 0);
  assert.ok(tankStats.unitCost.tankParts > 0);
  assert.equal(tankStats.unitCost.weapons, 0);
  assert.equal(tankStats.unitCost.navalParts, 0);

  const naval = templates.find((t) => t.category === 'naval')!;
  const navalStats = resolveUnitTemplateStats(naval, nation, 'WW2_1939');
  assert.ok(navalStats.unitCost.gold > 0);
  assert.ok(navalStats.unitCost.manpower > 0);
  assert.ok(navalStats.unitCost.oil > 0);
  assert.ok(navalStats.unitCost.navalParts > 0);
  assert.equal(navalStats.unitCost.weapons, 0);
  assert.equal(navalStats.unitCost.tankParts, 0);
});

test('tech-gated infantry modules progress from Bolt-Action -> Keskin Nişancı -> Gelişmiş Nişancı -> Modern Tüfek', () => {
  const bolt = UNIT_EQUIPMENT_MODULE_BY_ID.inf_wpn_bolt_action;
  const sniper = UNIT_EQUIPMENT_MODULE_BY_ID.inf_wpn_sniper;
  const advSniper = UNIT_EQUIPMENT_MODULE_BY_ID.inf_wpn_advanced_sniper;
  const modern = UNIT_EQUIPMENT_MODULE_BY_ID.inf_wpn_modern_rifle;

  const noTechNation = makeNation({ unlockedTechs: [] });
  assert.equal(isEquipmentModuleUnlocked(bolt, noTechNation, 'EMPIRES_1440'), false);
  assert.equal(isEquipmentModuleUnlocked(sniper, noTechNation, 'EMPIRES_1440'), false);

  const earlyTech = makeNation({ unlockedTechs: ['mil_1'] });
  assert.equal(isEquipmentModuleUnlocked(bolt, earlyTech, 'EMPIRES_1440'), true);
  assert.equal(isEquipmentModuleUnlocked(sniper, earlyTech, 'EMPIRES_1440'), false);

  const sniperTech = makeNation({ unlockedTechs: ['mil_1', 'mil_2'] });
  assert.equal(isEquipmentModuleUnlocked(sniper, sniperTech, 'EMPIRES_1440'), true);

  const fullTech = makeNation({ unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_7', 'mil_8', 'mil_9', 'mil_10'] });
  assert.equal(isEquipmentModuleUnlocked(advSniper, fullTech, 'STANDARD_2026'), true);
  assert.equal(isEquipmentModuleUnlocked(modern, fullTech, 'STANDARD_2026'), true);
});

test('Turkish custom naming, multiple templates per category, and default replacement work cleanly', () => {
  assert.equal(
    sanitizeUnitTemplateName('  Ağır Şahin-İleri ğüşöçı<>#  '),
    'Ağır Şahin-İleri ğüşöçı'
  );
  assert.equal(validateUnitTemplateName('A').ok, false);
  assert.equal(
    sanitizeUnitTemplateName('Çok Uzun Türkçe Birlik Şablon Adı Denemesi 12345').length,
    32
  );

  const nation = makeNation({ unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_8'] });
  const lightRes = createCustomUnitTemplate({
    nation,
    category: 'tank',
    name: 'Hafif Tank',
    slots: {
      chassis: 'tnk_chs_light',
      mainCannon: 'tnk_gun_37mm',
      engineOptics: 'tnk_eng_basic',
    },
    gameMode: 'WW2_1939',
  });
  assert.equal(lightRes.ok, true);

  const heavyRes = createCustomUnitTemplate({
    nation: { ...nation, unitTemplates: lightRes.templates },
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
  assert.equal(heavyRes.ok, true);
  assert.equal(heavyRes.template?.name, 'Ağır Şahin Tankı');
  assert.equal(heavyRes.template?.isDefault, true);

  const tankList = getRecruitableTemplatesForCategory(
    { ...nation, unitTemplates: heavyRes.templates },
    'tank',
    'WW2_1939'
  );
  assert.ok(tankList.some((t) => t.name === 'Hafif Tank'));
  assert.ok(tankList.some((t) => t.name === 'Ağır Şahin Tankı' && t.isDefault));
  assert.equal(tankList.filter((t) => t.isDefault).length, 1);

  const switchDef = setDefaultUnitTemplate({
    nation: { ...nation, unitTemplates: heavyRes.templates },
    templateId: lightRes.template!.id,
    gameMode: 'WW2_1939',
  });
  assert.equal(switchDef.ok, true);
  assert.equal(
    switchDef.templates.find((t) => t.id === lightRes.template!.id)?.isDefault,
    true
  );
  assert.equal(
    switchDef.templates.find((t) => t.id === heavyRes.template!.id)?.isDefault,
    false
  );
});

test('Clean Upgrade Rule replaces template in-place while keeping queued snapshots immutable', () => {
  const nation = makeNation({ unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4'] });
  const initTemplates = ensureNationUnitTemplates(nation, 'WW2_1939');
  const infTpl = initTemplates.find((t) => t.category === 'infantry')!;
  const beforeCount = initTemplates.filter((t) => t.category === 'infantry').length;

  const baseTerr = makeTerritory();
  const terr = {
    ...baseTerr,
    resource: 'PETROL' as const,
    buildings: { ...baseTerr.buildings, oilRefinery: 5 },
  };
  const recPatch = recruitFromTemplateDomain({
    territoryId: terr.id,
    templateId: infTpl.id,
    batches: 1,
    territories: { [terr.id]: terr },
    nations: { TR: { ...nation, unitTemplates: initTemplates } },
    playerNationId: 'TR',
    gameMode: 'WW2_1939',
  });
  assert.ok(recPatch.territories?.[terr.id].recruitmentQueue?.length === 1);
  const queuedBefore = recPatch.territories![terr.id].recruitmentQueue![0];
  const oldSnapshotWeapon = queuedBefore.templateSnapshot?.slots.primaryWeapon;

  // Upgrade template in-place to Sniper Rifle
  const upgradeRes = upgradeUnitTemplateInPlace({
    nation: { ...nation, unitTemplates: initTemplates },
    templateId: infTpl.id,
    name: 'Nişancı Piyade',
    slots: {
      primaryWeapon: 'inf_wpn_sniper',
      supportGear: 'inf_sup_mortar',
      protection: 'inf_pro_steel_helm',
    },
    gameMode: 'WW2_1939',
  });

  assert.equal(upgradeRes.ok, true);
  // In-place: same count, same id, incremented version
  const afterCount = upgradeRes.templates.filter((t) => t.category === 'infantry').length;
  assert.equal(afterCount, beforeCount);
  assert.equal(upgradeRes.template?.id, infTpl.id);
  assert.equal(upgradeRes.template?.version, infTpl.version + 1);
  assert.equal(upgradeRes.template?.slots.primaryWeapon, 'inf_wpn_sniper');
  // Existing queued snapshot remains untouched
  assert.equal(queuedBefore.templateSnapshot?.slots.primaryWeapon, oldSnapshotWeapon);
});

test('Safe Deletion prevents deleting last template and promotes fallback when deleting default', () => {
  const nation = makeNation({ unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4'] });
  const base = ensureNationUnitTemplates(nation, 'WW2_1939');
  const onlyInf = base.filter((t) => t.category === 'infantry');
  assert.equal(onlyInf.length, 1);

  const blocked = deleteUnitTemplateSafe({
    nation: { ...nation, unitTemplates: base },
    templateId: onlyInf[0].id,
    gameMode: 'WW2_1939',
  });
  assert.equal(blocked.ok, false);
  assert.ok(blocked.errorMessage?.includes('son geçerli şablon'));

  const extra = createCustomUnitTemplate({
    nation: { ...nation, unitTemplates: base },
    category: 'infantry',
    name: 'Yedek Piyade',
    slots: onlyInf[0].slots,
    setAsDefault: true,
    gameMode: 'WW2_1939',
  });
  assert.equal(extra.ok, true);

  const deletedDefault = deleteUnitTemplateSafe({
    nation: { ...nation, unitTemplates: extra.templates },
    templateId: extra.template!.id,
    gameMode: 'WW2_1939',
  });
  assert.equal(deletedDefault.ok, true);
  const remainingInf = deletedDefault.templates.filter((t) => t.category === 'infantry');
  assert.equal(remainingInf.length, 1);
  assert.equal(remainingInf[0].isDefault, true);
});

test('atomic template recruitment and cancel refund work end-to-end for tank and naval queues', () => {
  const nation = makeNation({
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_3b', 'mil_6b', 'mil_7b'],
    treasury: 10000,
    manpower: 50000,
    oilStockpile: 500,
    tankPartsStockpile: 500,
    navalPartsStockpile: 500,
  });
  const templates = ensureNationUnitTemplates(nation, 'WW2_1939');
  const tankTpl = templates.find((t) => t.category === 'tank')!;
  const navalTpl = templates.find((t) => t.category === 'naval')!;
  const baseTerr = makeTerritory();
  const terr = {
    ...baseTerr,
    resource: 'PETROL' as const,
    buildings: { ...baseTerr.buildings, oilRefinery: 5 },
  };

  // Recruit tank
  const tankPatch = recruitFromTemplateDomain({
    territoryId: terr.id,
    templateId: tankTpl.id,
    batches: 2,
    territories: { [terr.id]: terr },
    nations: { TR: { ...nation, unitTemplates: templates } },
    playerNationId: 'TR',
    gameMode: 'WW2_1939',
  });
  assert.ok(tankPatch.nations && tankPatch.territories);
  const afterTankNation = tankPatch.nations!.TR;
  const afterTankTerr = tankPatch.territories![terr.id];
  assert.ok(afterTankNation.oilStockpile! < 500);
  assert.ok(afterTankNation.tankPartsStockpile! < 500);
  assert.equal(afterTankTerr.recruitmentQueue!.length, 1);

  // Cancel tank at progress 0 -> 100% refund
  const cancelTank = cancelQueuedArmyRecruitmentDomain({
    territoryId: terr.id,
    queueItemId: afterTankTerr.recruitmentQueue![0].id,
    territories: tankPatch.territories!,
    nations: tankPatch.nations!,
    playerNationId: 'TR',
    gameMode: 'WW2_1939',
  });
  assert.equal(cancelTank.nations!.TR.treasury, nation.treasury);
  assert.equal(cancelTank.nations!.TR.manpower, nation.manpower);
  assert.equal(cancelTank.nations!.TR.oilStockpile, nation.oilStockpile);
  assert.equal(cancelTank.nations!.TR.tankPartsStockpile, nation.tankPartsStockpile);
  assert.equal(cancelTank.territories![terr.id].recruitmentQueue!.length, 0);

  // Recruit naval
  const navalPatch = recruitFromTemplateDomain({
    territoryId: terr.id,
    templateId: navalTpl.id,
    batches: 1,
    territories: { [terr.id]: terr },
    nations: { TR: { ...nation, unitTemplates: templates } },
    playerNationId: 'TR',
    gameMode: 'WW2_1939',
  });
  assert.ok(navalPatch.nations && navalPatch.territories);
  const afterNavalNation = navalPatch.nations!.TR;
  const afterNavalTerr = navalPatch.territories![terr.id];
  assert.ok(afterNavalNation.oilStockpile! < 500);
  assert.ok(afterNavalNation.navalPartsStockpile! < 500);
  assert.equal(afterNavalTerr.navalBuildQueue!.length, 1);

  // Cancel naval at 0 progress -> full refund
  const cancelNaval = cancelQueuedNavalConstructionDomain({
    territoryId: terr.id,
    queueItemId: afterNavalTerr.navalBuildQueue![0].id,
    territories: navalPatch.territories!,
    nations: navalPatch.nations!,
    playerNationId: 'TR',
    gameMode: 'WW2_1939',
  });
  assert.equal(cancelNaval.nations!.TR.treasury, nation.treasury);
  assert.equal(cancelNaval.nations!.TR.navalPartsStockpile, nation.navalPartsStockpile);
  assert.equal(cancelNaval.territories![terr.id].navalBuildQueue!.length, 0);
});

test('sanitizeStoredUnitTemplates and hydrateNationStrategyFields round-trip safely', () => {
  const nation = makeNation({ unlockedTechs: ['mil_1', 'mil_2'] });
  const defaults = ensureNationUnitTemplates(nation, 'WW2_1939');
  const dirty = [
    ...defaults,
    { id: 'bad', category: 'spaceship', name: 'Broken', slots: {} },
    { id: 'dup', category: 'infantry', name: 'X', slots: {} }, // name too short
    { id: defaults[0].id, category: 'infantry', name: 'Duplicate ID', slots: {} },
  ];
  const sanitized = sanitizeStoredUnitTemplates(dirty, 'WW2_1939');
  assert.equal(sanitized.length, defaults.length);
  assert.ok(sanitized.every((t) => t.id !== 'bad' && t.id !== 'dup'));

  const hydrated = hydrateNationStrategyFields(
    { unitTemplates: sanitized, oilStockpile: 321, tankPartsStockpile: 210, navalPartsStockpile: 145 },
    'WW2_1939'
  );
  assert.equal(hydrated.unitTemplates?.length, defaults.length);
  assert.equal(hydrated.oilStockpile, 321);
  assert.equal(hydrated.tankPartsStockpile, 210);
  assert.equal(hydrated.navalPartsStockpile, 145);
});
