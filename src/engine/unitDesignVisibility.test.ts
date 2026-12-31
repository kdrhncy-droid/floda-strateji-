import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameModeId, Nation, UnitTemplate } from '../types/game';
import {
  buildEnemyUnitTemplatesIntel,
  classifyUnitTemplateRole,
  resolveNationBattleUnitShowcase,
} from './unitDesignVisibility';
import { resolveUnitTemplateStats } from './unitTemplates';

const MODE: GameModeId = 'WW2_1939';

function makeNation(id: string, name: string, overrides: Partial<Nation> = {}): Nation {
  return {
    id,
    name,
    color: '#c85a32',
    flag: '🏳️',
    ideology: 'REPUBLIC',
    treasury: 25000,
    taxRate: 25,
    manpower: 80000,
    manpowerMax: 150000,
    researchPoints: 200,
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4'],
    activeResearch: null,
    stability: 80,
    warExhaustion: 0,
    aggressiveExpansion: 0,
    capitalTerritoryId: `${id}_cap`,
    budget: { military: 35, research: 25, administration: 20, investment: 20 },
    ...overrides,
  } as Nation;
}

test('Light vs. Heavy Tank trade-off enforces distinct speed, armor, and oil/parts cost profiles', () => {
  const nation = makeNation('TR', 'Türkiye');
  const lightTank: UnitTemplate = {
    id: 'light_1',
    category: 'tank',
    name: 'Hızlı Akıncı Tankı',
    slots: { chassis: 'tnk_chs_light', mainCannon: 'tnk_gun_37mm', engineOptics: 'tnk_eng_basic' },
    version: 1,
    isDefault: false,
    iconKey: 'tnk_interwar_light',
  };
  const heavyTank: UnitTemplate = {
    id: 'heavy_1',
    category: 'tank',
    name: 'Ağır Yarma Tankı',
    slots: { chassis: 'tnk_chs_heavy', mainCannon: 'tnk_gun_88mm', engineOptics: 'tnk_eng_basic' },
    version: 1,
    isDefault: true,
    iconKey: 'tnk_ww2_heavy',
  };

  const lightStats = resolveUnitTemplateStats(lightTank, nation, MODE);
  const heavyStats = resolveUnitTemplateStats(heavyTank, nation, MODE);

  // Light is strictly faster and significantly cheaper in Oil & Tank Parts
  assert.ok(lightStats.speed > heavyStats.speed + 2.5, 'Hafif Tank belirgin şekilde daha hızlı olmalı');
  assert.ok(lightStats.unitCost.oil < heavyStats.unitCost.oil, 'Hafif Tank daha az petrol tüketmeli');
  assert.ok(lightStats.unitCost.tankParts < heavyStats.unitCost.tankParts, 'Hafif Tank daha az tank parçası tüketmeli');

  // Heavy is strictly stronger in Armor, Attack, Defense, and Siege
  assert.ok(heavyStats.armor > lightStats.armor + 20, 'Ağır Tank belirgin şekilde daha kalın zırhlı olmalı');
  assert.ok(heavyStats.attack > lightStats.attack + 15, 'Ağır Tank belirgin şekilde daha güçlü saldırmalı');
  assert.ok(heavyStats.siegeBonusPct > lightStats.siegeBonusPct, 'Ağır Tank daha yüksek kuşatma bonusu vermeli');

  const lightRole = classifyUnitTemplateRole(lightTank, lightStats);
  const heavyRole = classifyUnitTemplateRole(heavyTank, heavyStats);
  assert.equal(lightRole.id, 'LIGHT_RAID_TANK');
  assert.equal(lightRole.labelTr, 'Hızlı Baskın Tankı');
  assert.equal(heavyRole.id, 'HEAVY_BREAKTHROUGH_TANK');
  assert.equal(heavyRole.labelTr, 'Ağır Yarma Tankı');
});

test('resolveNationBattleUnitShowcase returns custom nicknames, artwork keys, and troop splits', () => {
  const tr = makeNation('TR', 'Türkiye', {
    unitTemplates: [
      {
        id: 'tpl_inf_custom',
        category: 'infantry',
        name: 'Çelik Komando Tümeni',
        slots: { primaryWeapon: 'inf_wpn_sniper', supportGear: 'inf_sup_anti_tank', protection: 'inf_pro_steel_helm' },
        version: 2,
        isDefault: true,
        iconKey: 'inf_ww2_rifle',
      },
      {
        id: 'tpl_tnk_custom',
        category: 'tank',
        name: 'Pro Kaplan Tankı',
        slots: { chassis: 'tnk_chs_heavy', mainCannon: 'tnk_gun_88mm', engineOptics: 'tnk_eng_diesel' },
        version: 3,
        isDefault: true,
        iconKey: 'tnk_ww2_heavy',
      },
    ],
  });

  const showcase = resolveNationBattleUnitShowcase({
    nation: tr,
    units: { infantry: 14000, armor: 3000, airDrone: 0 },
    totalTroops: 17000,
    gameMode: MODE,
  });

  assert.equal(showcase.length, 2);
  assert.equal(showcase[0].name, 'Çelik Komando Tümeni');
  assert.equal(showcase[0].iconKey, 'inf_ww2_rifle');
  assert.equal(showcase[0].troops, 14000);
  assert.equal(showcase[0].role.labelTr, 'Zırhsavar Piyade');

  assert.equal(showcase[1].name, 'Pro Kaplan Tankı');
  assert.equal(showcase[1].iconKey, 'tnk_ww2_heavy');
  assert.equal(showcase[1].troops, 3000);
  assert.equal(showcase[1].role.labelTr, 'Ağır Yarma Tankı');
});

test('buildEnemyUnitTemplatesIntel gates enemy AI blueprints cleanly by spy tier', () => {
  const aiEnemy = makeNation('DE', 'Alman İmparatorluğu', {
    unitTemplates: [
      {
        id: 'ai_tnk_1',
        category: 'tank',
        name: 'Panzer IV Yarma Birliği',
        slots: { chassis: 'tnk_chs_heavy', mainCannon: 'tnk_gun_88mm', engineOptics: 'tnk_eng_diesel' },
        version: 2,
        isDefault: true,
        iconKey: 'tnk_ww2_heavy',
      },
    ],
  });

  const tier0 = buildEnemyUnitTemplatesIntel({ targetNation: aiEnemy, gameMode: MODE, spyTier: 0 });
  assert.equal(tier0.length, 0, 'Seviye 0 istihbaratta düşman tasarımları gizli kalmalı');

  const tier1 = buildEnemyUnitTemplatesIntel({ targetNation: aiEnemy, gameMode: MODE, spyTier: 1 });
  assert.ok(tier1.length >= 3, 'Seviye 1 istihbarat aktif Piyade, Tank ve Deniz tasarımlarını göstermeli');
  const t1Tank = tier1.find((e) => e.category === 'tank')!;
  assert.equal(t1Tank.name, 'Panzer IV Yarma Birliği');
  assert.equal(t1Tank.roleLabelTr, 'Ağır Yarma Tankı');
  assert.equal(t1Tank.details, undefined, 'Seviye 1 teknik statları henüz gizlemeli');

  const tier2 = buildEnemyUnitTemplatesIntel({ targetNation: aiEnemy, gameMode: MODE, spyTier: 2 });
  const t2Tank = tier2.find((e) => e.category === 'tank')!;
  assert.ok(t2Tank.details, 'Seviye 2+ tam teknik savaş değerlerini açmalı');
  assert.ok(t2Tank.details!.armor >= 30);
  assert.ok(t2Tank.details!.oilCost > 0);
});
