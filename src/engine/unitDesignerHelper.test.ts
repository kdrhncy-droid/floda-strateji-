import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEquipmentSlotOptions,
  buildUnitCostBreakdownRows,
  canDeleteUnitTemplate,
  computeTemplateStatDiff,
  formatEraLabelTr,
} from './unitDesignerHelper';
import {
  createCustomUnitTemplate,
  deleteUnitTemplateSafe,
  ensureNationUnitTemplates,
  resolveUnitTemplateStats,
  upgradeUnitTemplateInPlace,
  validateUnitTemplateName,
} from './unitTemplates';
import type { Nation } from '../types/game';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'TR',
    name: 'Türkiye',
    color: '#c8102e',
    flagCode: 'TR',
    capitalTerritoryId: 'ankara',
    treasury: 1500,
    manpower: 25000,
    equipmentLight: 250,
    oilStockpile: 140,
    tankPartsStockpile: 80,
    navalPartsStockpile: 60,
    unlockedTechs: ['mil_1', 'mil_2'],
    enactedReforms: [],
    ...overrides,
  } as Nation;
}

test('buildEquipmentSlotOptions exposes unlocked vs locked future-era modules with required tech names', () => {
  const nation = makeNation({ unlockedTechs: ['mil_1'] });
  const options = buildEquipmentSlotOptions({
    category: 'infantry',
    slot: 'primaryWeapon',
    nation,
    gameMode: 'WW2_1939',
  });

  assert.ok(options.length >= 4, 'Infantry primary weapon should have era-spanning tiers');
  const bolt = options.find((o) => o.module.id === 'inf_wpn_bolt_action');
  const modern = options.find((o) => o.module.id === 'inf_wpn_modern_rifle');

  assert.ok(bolt?.unlocked, 'Tier 1 bolt-action should be unlocked with mil_1');
  assert.equal(modern?.unlocked, false, 'Modern rifle (mil_7) must stay locked when tech is missing');
  assert.equal(modern?.requiredTechId, 'mil_7');
  assert.ok(
    typeof modern?.requiredTechName === 'string' && modern.requiredTechName.length > 0,
    'Locked module should expose human-readable Turkish required tech name'
  );
});

test('buildUnitCostBreakdownRows enforces strict category resource purity and affordability flags', () => {
  const nation = makeNation({ unlockedTechs: ['mil_1', 'mil_2'] });
  const templates = ensureNationUnitTemplates(nation, 'WW2_1939');

  const tankTpl = templates.find((t) => t.category === 'tank')!;
  const tankStats = resolveUnitTemplateStats(tankTpl, nation, 'WW2_1939');
  const tankRows = buildUnitCostBreakdownRows('tank', tankStats.unitCost, {
    gold: 500,
    manpower: 10000,
    oil: 2, // intentionally insufficient
    tankParts: 100,
    weapons: 999,
    navalParts: 999,
  });

  assert.deepEqual(
    tankRows.map((r) => r.key),
    ['manpower', 'oil', 'tankParts', 'gold']
  );
  const oilRow = tankRows.find((r) => r.key === 'oil')!;
  assert.equal(oilRow.sufficient, false, 'Insufficient oil must be flagged clearly');

  const infTpl = templates.find((t) => t.category === 'infantry')!;
  const infStats = resolveUnitTemplateStats(infTpl, nation, 'WW2_1939');
  const infRows = buildUnitCostBreakdownRows('infantry', infStats.unitCost, {
    gold: 500,
    manpower: 10000,
    weapons: 200,
  });
  assert.deepEqual(
    infRows.map((r) => r.key),
    ['gold', 'manpower', 'weapons']
  );
  assert.ok(infRows.every((r) => r.sufficient));
});

test('Turkish custom names, in-place upgrade stat diff, and last-template deletion guard work cleanly', () => {
  const nation = makeNation({ unlockedTechs: ['mil_1', 'mil_2', 'mil_3'] });

  // Empty name fails cleanly
  assert.equal(validateUnitTemplateName('   ').ok, false);
  // Turkish characters preserved cleanly
  const trCheck = validateUnitTemplateName('  Şahin Güçlü Ağır Çelik İstihkâm  ');
  assert.equal(trCheck.ok, true);
  assert.equal(trCheck.name, 'Şahin Güçlü Ağır Çelik İstihkâm');

  const initial = ensureNationUnitTemplates(nation, 'WW2_1939');
  const baseInf = initial.find((t) => t.category === 'infantry')!;
  assert.equal(canDeleteUnitTemplate(initial, baseInf.id).allowed, false);

  const created = createCustomUnitTemplate({
    nation: { ...nation, unitTemplates: initial },
    category: 'infantry',
    name: 'Keskin Nişancı Bölüğü',
    slots: {
      primaryWeapon: 'inf_wpn_sniper',
      supportGear: 'inf_sup_mortar',
      protection: 'inf_pro_steel_helm',
    },
    iconKey: 'inf_int_sniper',
    gameMode: 'WW2_1939',
  });
  assert.equal(created.ok, true);
  assert.equal(canDeleteUnitTemplate(created.templates, created.template!.id).allowed, true);

  const beforeStats = resolveUnitTemplateStats(created.template!, nation, 'WW2_1939');
  const upgraded = upgradeUnitTemplateInPlace({
    nation: { ...nation, unitTemplates: created.templates },
    templateId: created.template!.id,
    slots: {
      primaryWeapon: 'inf_wpn_sniper',
      supportGear: 'inf_sup_anti_tank',
      protection: 'inf_pro_steel_helm',
    },
    gameMode: 'WW2_1939',
  });
  assert.equal(upgraded.ok, true);
  assert.equal(upgraded.template!.version, 2);
  assert.equal(
    upgraded.templates.filter((t) => t.category === 'infantry').length,
    2,
    'In-place upgrade must NOT duplicate template rows'
  );

  const afterStats = resolveUnitTemplateStats(upgraded.template!, nation, 'WW2_1939');
  const diff = computeTemplateStatDiff(afterStats, beforeStats);
  assert.ok(diff.piercing > 0 && diff.defense > 0, 'Upgrading to anti-tank support increases piercing and defense');

  const deleted = deleteUnitTemplateSafe({
    nation: { ...nation, unitTemplates: upgraded.templates },
    templateId: created.template!.id,
    gameMode: 'WW2_1939',
  });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.templates.filter((t) => t.category === 'infantry').length, 1);
  assert.equal(formatEraLabelTr('INTERWAR'), 'Dünya Savaşı');
});
