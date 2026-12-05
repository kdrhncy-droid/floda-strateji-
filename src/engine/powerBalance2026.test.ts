import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POWER_GDP_ANCHOR_GAME,
  POWER_GDP_ANCHOR_REAL,
  REAL_GDP_2026,
  gameGdpForRealGdp,
  powerTierForGameGdp,
  preview2026PowerTable,
} from '../data/powerProfiles2026';
import { PRESET_COUNTRIES_2026 } from '../data/countries2026';
import { initializeWorld2026 } from './worldBuilder';
import { computeWorldPowerRankings } from './worldRankings';

/**
 * v1.7.8 — 2026 güç dengesi.
 *
 * Bu testler "2026 senaryosunda güçler dengeli değil, Türkiye 11. olmalı"
 * geri bildiriminin kalıcı bekçisidir. Sıralama ağırlıkları veya GSYH profili
 * değişirse burada kırılır.
 */

test('2026 güç profili: oyun içi GSYH gerçek GSYH sırasını korur', () => {
  const table = preview2026PowerTable();
  for (let i = 1; i < table.length; i++) {
    assert.ok(
      table[i - 1].gameGdp >= table[i].gameGdp,
      `${table[i - 1].tag} (${table[i - 1].gameGdp}) < ${table[i].tag} (${table[i].gameGdp}) — ` +
        'gerçek GSYH sırası ile oyun içi sıra çelişiyor'
    );
    assert.ok(
      table[i - 1].realGdpBn >= table[i].realGdpBn,
      'profil tablosu gerçek GSYH sırasına göre sıralı olmalı'
    );
  }
});

test('2026 güç profili: Türkiye ekonomisi referans olarak sabit kalır', () => {
  assert.equal(POWER_GDP_ANCHOR_REAL, 1400);
  assert.equal(POWER_GDP_ANCHOR_GAME, 185);
  assert.equal(gameGdpForRealGdp(1400), 185);
  assert.equal(gameGdpForRealGdp(REAL_GDP_2026.TUR), 185);

  // ABD ile Türkiye arasındaki oyun içi mesafe gerçek 22 katı yansıtmaz ama
  // eski 2,5 katından belirgin şekilde büyük olmalı (sıkıştırılmış ölçek).
  const usa = gameGdpForRealGdp(REAL_GDP_2026.USA) ?? 0;
  const ratio = usa / 185;
  assert.ok(ratio > 3 && ratio < 6, `ABD/Türkiye oyun içi oranı ${ratio} beklenen 3–6 aralığı dışında`);
});

test('2026 güç profili: kademe eşikleri tek kaynaktan gelir', () => {
  assert.equal(powerTierForGameGdp(740), 'SUPER');
  assert.equal(powerTierForGameGdp(500), 'SUPER');
  assert.equal(powerTierForGameGdp(499), 'MAJOR');
  assert.equal(powerTierForGameGdp(185), 'MAJOR');
  assert.equal(powerTierForGameGdp(170), 'MAJOR');
  assert.equal(powerTierForGameGdp(169), 'REGIONAL');
  assert.equal(powerTierForGameGdp(70), 'REGIONAL');
  assert.equal(powerTierForGameGdp(69), 'MINOR');
});

test('2026 güç profili: countries2026.json profil tablosuyla senkron', () => {
  for (const preset of Object.values(PRESET_COUNTRIES_2026)) {
    const real = REAL_GDP_2026[preset.tag || ''];
    if (!real) continue;
    const expected = gameGdpForRealGdp(real);
    assert.equal(
      preset.baseGdp,
      expected,
      `${preset.tag} baseGdp=${preset.baseGdp}, profilden beklenen ${expected}. ` +
        'Düzeltmek için: npx tsx scripts/apply-2026-power-profiles.ts'
    );
  }
});

test('2026 dünya kurulumu: Dünya Güç Sıralaması gerçek güç dengesini yansıtır', () => {
  const bundle = initializeWorld2026('STANDARD_2026');
  const ranked = computeWorldPowerRankings(
    bundle.nations,
    bundle.territories,
    [],
    'STANDARD_2026'
  );

  const top = ranked.slice(0, 11).map((entry) => entry.nation.tag);
  assert.deepEqual(
    top,
    ['USA', 'CHN', 'IND', 'JPN', 'DEU', 'RUS', 'GBR', 'FRA', 'ESP', 'ITA', 'TUR'],
    '2026 ilk 11 sırası beklenenden farklı: ' + top.join(', ')
  );

  const turkiye = ranked.find((entry) => entry.nation.tag === 'TUR');
  assert.ok(turkiye, 'Türkiye sıralamada bulunmalı');
  assert.equal(ranked.indexOf(turkiye!), 10, 'Türkiye 11. sırada olmalı');
});

test('2026 dünya kurulumu: puanlar sonlu, her ülkenin binası var', () => {
  const bundle = initializeWorld2026('STANDARD_2026');
  const ranked = computeWorldPowerRankings(
    bundle.nations,
    bundle.territories,
    [],
    'STANDARD_2026'
  );

  for (const entry of ranked) {
    assert.ok(
      Number.isFinite(entry.score) && entry.score > 0,
      `${entry.nation.name} için geçersiz güç puanı: ${entry.score}`
    );
    assert.ok(
      entry.totalBuildings >= 1,
      `${entry.nation.name} hiç başlangıç binasına sahip değil`
    );
  }

  // Eyalam sayısı ile puan arasındaki bağ zayıflamış olmalı: en çok eyalete
  // sahip ülke artık otomatik olarak ilk sırada olmamalı.
  const mostProvinces = [...ranked].sort((a, b) => b.ownedCount - a.ownedCount)[0];
  assert.notEqual(
    mostProvinces.nation.id,
    ranked[0].nation.id,
    'En kalabalık eyalet sayısına sahip ülke hâlâ 1. sırada — sıralama eyalet sayısına bağlı kalmış'
  );
});

test('2026 dünya kurulumu: yatırım kademesi artışı güç puanını artırır', () => {
  const bundle = initializeWorld2026('STANDARD_2026');
  const baseNations = { ...bundle.nations };
  const baseRanked = computeWorldPowerRankings(
    baseNations,
    bundle.territories,
    [],
    'STANDARD_2026'
  );
  const target = baseRanked.find((entry) => entry.nation.tag === 'TUR')!;

  const upgradedNations = {
    ...baseNations,
    [target.nation.id]: {
      ...target.nation,
      capitalInvestmentTier: (target.nation.capitalInvestmentTier ?? 0) + 2,
    },
  };
  const upgraded = computeWorldPowerRankings(
    upgradedNations,
    bundle.territories,
    [],
    'STANDARD_2026'
  );
  const upgradedTarget = upgraded.find((entry) => entry.nation.tag === 'TUR')!;
  assert.ok(
    upgradedTarget.score > target.score,
    'Başkent yatırımı güç puanını artırmalı'
  );
});
