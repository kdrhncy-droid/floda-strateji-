import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_INVESTMENT_RESERVE_MIN,
  AI_WARTIME_TREASURY_FLOOR,
  applyAiPopulationInvestments,
  computeAiArmySpendReserve,
  computeAiArmySpendableTreasury,
  computeAiTargetBudget,
  isAiInvestmentStarved,
  rebalanceAiPeacetimeBudget,
} from './aiInvestmentPriority';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import type { Territory } from '../../types/game';

test('askerî harcama rezervi: barışta yatırım payı kalır, savaşta küçük taban', () => {
  const peace = computeAiArmySpendReserve({ treasury: 8_000, provinceCount: 10, atWar: false });
  assert.ok(peace >= AI_INVESTMENT_RESERVE_MIN, `barış rezervi en az ${AI_INVESTMENT_RESERVE_MIN} olmalı`);
  assert.ok(peace <= 8_000);

  const war = computeAiArmySpendReserve({ treasury: 8_000, provinceCount: 10, atWar: true });
  assert.equal(war, AI_WARTIME_TREASURY_FLOOR);

  // Hazine rezervden küçükse rezerv hazineyi aşamaz.
  const broke = computeAiArmySpendReserve({ treasury: 300, provinceCount: 30, atWar: false });
  assert.equal(broke, 300);
  assert.equal(computeAiArmySpendableTreasury({ treasury: 300, provinceCount: 30, atWar: false }), 0);
});

test('eskiden hazine 220ye kadar boşalıyordu; rezerv sonrası yatırım parası kalıyor', () => {
  const treasury = 4_000;
  const spendable = computeAiArmySpendableTreasury({
    treasury,
    provinceCount: 12,
    atWar: false,
  });
  assert.ok(spendable < treasury - 1_000, 'ordu harcaması hazinenin tamamını yememeli');
  const leftover = treasury - spendable;
  assert.ok(
    leftover >= AI_INVESTMENT_RESERVE_MIN,
    `yatırım için en az ${AI_INVESTMENT_RESERVE_MIN} altın kalmalı, kalan: ${leftover}`
  );
});

test('barışta bütçe kalkınmaya kayar, savaşta ordu payı yüksek kalır', () => {
  const nation = mkFaz3Nation('AAA', { budget: { military: 70, economy: 10, research: 10, welfare: 10 } });
  const peace = rebalanceAiPeacetimeBudget({
    nation,
    atWar: false,
    provinceCount: 12,
    treasury: 5_000,
  });
  assert.ok(peace, 'barışta bütçe değişmeli');
  assert.ok((peace!.budget?.military ?? 0) < 70, 'ordu payı azalmalı');
  assert.ok((peace!.budget?.economy ?? 0) > 10, 'ekonomi payı artmalı');
  assert.ok((peace!.budget?.research ?? 0) > 10, 'bilim payı artmalı');

  const warNation = mkFaz3Nation('BBB', { budget: { military: 20, economy: 40, research: 30, welfare: 10 } });
  const war = rebalanceAiPeacetimeBudget({
    nation: warNation,
    atWar: true,
    provinceCount: 12,
    treasury: 9_000,
  });
  assert.ok(war, 'savaşta bütçe yön değiştirmeli');
  assert.ok((war!.budget?.military ?? 0) > 20, 'savaşta ordu payı artmalı');
});

test('bütçe haftada en fazla 6 puan kaydırılır (ani şok yok)', () => {
  const nation = mkFaz3Nation('CCC', { budget: { military: 100, economy: 0, research: 0, welfare: 0 } });
  const next = rebalanceAiPeacetimeBudget({ nation, atWar: false, provinceCount: 20, treasury: 10_000 });
  assert.ok(next);
  const totalShift =
    Math.abs((next!.budget?.military ?? 0) - 100) +
    Math.abs(next!.budget?.economy ?? 0) +
    Math.abs(next!.budget?.research ?? 0) +
    Math.abs(next!.budget?.welfare ?? 0);
  assert.ok(totalShift <= 6, `kaydırma 6 puanı geçmemeli, gelen ${totalShift}`);
});

test('hedef bütçe kişiliğe göre değişir (tüccar devlet kalkınmaya yatkın)', () => {
  const merchant = computeAiTargetBudget({ atWar: false, aiPersonality: 'MERCHANT' });
  const conqueror = computeAiTargetBudget({ atWar: false, aiPersonality: 'CONQUEROR' });
  assert.ok(merchant.economy > conqueror.economy);
  assert.ok(conqueror.military > merchant.military);
});

test('AI nüfus yatırımı: en kalabalık eyalete kademe basar, insan oyuncuya dokunmaz', () => {
  const capital = mkFaz3Territory('AAA_1', { ownerId: 'AAA', population: 400 });
  const village = mkFaz3Territory('AAA_2', { ownerId: 'AAA', population: 40 });
  const humanProv = mkFaz3Territory('HUM_1', { ownerId: 'HUM', population: 900 });

  const territories: Record<string, Territory> = {
    AAA_1: capital,
    AAA_2: village,
    HUM_1: humanProv,
  };
  const nations = {
    AAA: mkFaz3Nation('AAA', { treasury: 20_000 }),
    HUM: mkFaz3Nation('HUM', { treasury: 20_000 }),
  };

  const result = applyAiPopulationInvestments({
    nations,
    territories,
    humanNationIds: new Set(['HUM']),
    atWarByNation: new Set(),
  });

  assert.equal(result.investedCount, 1);
  assert.equal(result.territories.AAA_1.manpowerInvested, 1);
  assert.equal(result.territories.AAA_2.manpowerInvested, undefined);
  assert.equal(result.territories.HUM_1.manpowerInvested, undefined);
  assert.ok(result.nations.AAA.treasury < 20_000, 'yatırım hazineden düşmeli');
  assert.equal(result.nations.HUM.treasury, 20_000);
});

test('hazinesi rezervin altındaki AI nüfus yatırımı yapmaz', () => {
  const provinces = [
    mkFaz3Territory('AAA_1', { ownerId: 'AAA', population: 500 }),
    mkFaz3Territory('AAA_2', { ownerId: 'AAA', population: 500 }),
  ];
  const result = applyAiPopulationInvestments({
    nations: { AAA: mkFaz3Nation('AAA', { treasury: 900 }) },
    territories: Object.fromEntries(provinces.map((t) => [t.id, t])) as Record<string, Territory>,
    humanNationIds: new Set(),
    atWarByNation: new Set(),
  });
  assert.equal(result.investedCount, 0);
  assert.equal(result.changed, false);
});

test('yatırım açlığı teşhisi', () => {
  const poor = mkFaz3Nation('AAA', { treasury: 400, legacyPoints: 5 });
  assert.equal(isAiInvestmentStarved({ nation: poor, prospectCount: 12, atWar: false }), true);
  const rich = mkFaz3Nation('BBB', { treasury: 9_000, legacyPoints: 40 });
  assert.equal(isAiInvestmentStarved({ nation: rich, prospectCount: 12, atWar: false }), false);
});
