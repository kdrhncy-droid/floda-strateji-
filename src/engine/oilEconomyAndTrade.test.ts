import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveWar, DiplomaticRelation, Nation, Territory, TerritoryBuildings } from '../types/game';
import {
  advanceMonthlyOilTradeDealsDaily,
  buildOilHudBreakdown,
  clampOilToCapacity,
  computeOilCapacityBreakdown,
  computeOilMarketPrice,
  createMonthlyOilTradeDeal,
  evaluateOilTradeQuote,
  executeOneTimeOilPurchase,
  formatCompactOilAmount,
  OIL_BASE_CAPACITY,
  OIL_FULL_ERROR_TR,
  pickAiOilTradePurchase,
  shouldAiPrioritizeOilCapacityUpgrade,
} from './oilEconomyAndTrade';
import { advanceNationDailyStrategicStockpiles } from './strategicEquipmentEconomy';
import { TECH_ADVANTAGES, pickAiTechAdvantageUpgrade } from './researchAndAdvantagesEngine';
import { CIVILIZATION_LEGACIES } from './civilizationLegacyEngine';

function makeBuildings(overrides: Partial<TerritoryBuildings> = {}): TerritoryBuildings {
  return {
    factory: 0,
    barracks: 0,
    fortress: 0,
    university: 0,
    tradeHub: 0,
    supplyDepot: 0,
    ...overrides,
  };
}

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: overrides.id ?? 'TR',
    name: overrides.name ?? 'Türkiye',
    tag: 'TUR',
    color: '#c0392b',
    flagCode: 'TR',
    treasury: 5000,
    manpower: 50000,
    stability: 75,
    inflation: 2,
    researchPoints: 50,
    unlockedTechs: ['eco_1', 'mil_1'],
    enactedReforms: [],
    taxRate: 25,
    aggressiveExpansion: 0,
    warExhaustion: 0,
    oilStockpile: 100,
    ...overrides,
  } as Nation;
}

function makeProvince(overrides: Partial<Territory> = {}): Territory {
  return {
    id: overrides.id ?? 'p1',
    name: overrides.name ?? 'Ankara',
    ownerId: overrides.ownerId ?? 'TR',
    coreOwnerId: overrides.coreOwnerId ?? 'TR',
    population: 100000,
    economy: 50,
    garrison: 5000,
    terrain: 'OVA',
    resource: 'TAHIL',
    buildings: makeBuildings(),
    ...overrides,
  } as Territory;
}

function makeWar(attackerId: string, defenderId: string): ActiveWar {
  return {
    id: 'w1',
    name: 'Test Savaşı',
    attackerId,
    defenderId,
    attackers: [attackerId],
    defenders: [defenderId],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
}

test('computeOilCapacityBreakdown scales smoothly with base, provinces, refineries, tech and legacy', () => {
  const zeroOilNation = makeNation({ id: 'N0' });
  const baseCap = computeOilCapacityBreakdown({
    nation: zeroOilNation,
    territories: [makeProvince({ ownerId: 'N0', resource: 'TAHIL' })],
  });
  assert.equal(baseCap.baseCapacity, OIL_BASE_CAPACITY);
  assert.equal(baseCap.maxOilCapacity, 180);

  const oilRichTerrs: Territory[] = [
    makeProvince({ id: 'o1', ownerId: 'TR', resource: 'PETROL', buildings: makeBuildings({ oilRefinery: 2 }) }),
    makeProvince({ id: 'o2', ownerId: 'TR', resource: 'DOGALGAZ', buildings: makeBuildings({ oilRefinery: 1 }) }),
    makeProvince({ id: 'o3', ownerId: 'TR', resource: 'PETROL' }),
    makeProvince({ id: 'o4', ownerId: 'TR', resource: 'PETROL' }),
  ];
  const richCap = computeOilCapacityBreakdown({ nation: zeroOilNation, territories: oilRichTerrs });
  const trCap = computeOilCapacityBreakdown({ nation: makeNation({ id: 'TR' }), territories: oilRichTerrs });
  assert.equal(richCap.maxOilCapacity, 180);
  // 4 oil provinces: 3*80 + 1*55 = 295; 3 refinery levels: 3*70 = 210
  assert.equal(trCap.provinceBonus, 295);
  assert.equal(trCap.refineryBonus, 210);
  assert.equal(trCap.maxOilCapacity, 180 + 295 + 210);

  // Tech + Legacy upgrades immediately raise capacity
  const upgraded = makeNation({
    id: 'TR',
    techAdvantages: { OIL_STORAGE_LOGISTICS: 2 },
    civilizationLegacies: { STRATEGIC_OIL_RESERVES: 2 },
  });
  const upgradedCap = computeOilCapacityBreakdown({ nation: upgraded, territories: oilRichTerrs });
  assert.ok(upgradedCap.maxOilCapacity > trCap.maxOilCapacity);
  assert.equal(upgradedCap.techFlatBonus, 80);
  assert.equal(upgradedCap.legacyFlatBonus, 100);
  assert.equal(upgradedCap.maxOilCapacity, Math.round((180 + 295 + 210 + 80 + 100) * (1 + 0.3 + 0.3)));

  // Province capture immediately syncs capacity
  const lostOne = oilRichTerrs.map((t) => (t.id === 'o1' ? { ...t, ownerId: 'ENEMY' } : t));
  const afterLoss = computeOilCapacityBreakdown({ nation: makeNation({ id: 'TR' }), territories: lostOne });
  assert.ok(afterLoss.maxOilCapacity < trCap.maxOilCapacity);
});

test('Tech and Legacy catalogs include new oil capacity upgrades', () => {
  assert.ok(TECH_ADVANTAGES.some((a) => a.id === 'OIL_STORAGE_LOGISTICS'));
  assert.ok(CIVILIZATION_LEGACIES.some((l) => l.id === 'STRATEGIC_OIL_RESERVES'));
});

test('strict hard cap clamping prevents overflow, negatives and NaN on ticks', () => {
  assert.equal(clampOilToCapacity(Number.NaN, 300), 0);
  assert.equal(clampOilToCapacity(-50, 300), 0);
  assert.equal(clampOilToCapacity(999, 300), 300);

  const nation = makeNation({ id: 'TR', oilStockpile: 249.99 });
  const terrs = [makeProvince({ id: 'p1', ownerId: 'TR', buildings: makeBuildings({ oilRefinery: 1 }) })];
  const step = advanceNationDailyStrategicStockpiles({
    nation,
    ownedTerritories: terrs,
    wars: [],
  });
  assert.equal(step.oilStockpile, 250);

  const hud = buildOilHudBreakdown({
    nation: { ...nation, oilStockpile: 180 },
    territories: [makeProvince({ id: 'p0', ownerId: 'TR', buildings: makeBuildings({ oilRefinery: 0 }) })],
    monthlyProduction: 0,
  });
  assert.equal(hud.isFull, true);
  assert.equal(hud.remainingSpace, 0);
  assert.equal(formatCompactOilAmount(1250), '1.3B');
});

test('dynamic oil trade pricing, war/cap blocking and bulk purchase atomicity', () => {
  const buyer = makeNation({ id: 'TR', treasury: 2000, oilStockpile: 120 });
  const seller = makeNation({ id: 'AZ', treasury: 500, oilStockpile: 400 });
  const terrs: Record<string, Territory> = {
    b1: makeProvince({ id: 'b1', ownerId: 'TR' }),
    s1: makeProvince({ id: 's1', ownerId: 'AZ', resource: 'PETROL', buildings: makeBuildings({ oilRefinery: 3 }) }),
    s2: makeProvince({ id: 's2', ownerId: 'AZ', resource: 'PETROL' }),
  };

  const allyPrice = computeOilMarketPrice({ sellerCurrentOil: 400, sellerMaxOil: 500, relationScore: 70, isAllied: true, isAtWar: false });
  const enemyPrice = computeOilMarketPrice({ sellerCurrentOil: 400, sellerMaxOil: 500, relationScore: -60, isAllied: false, isAtWar: false });
  assert.ok(allyPrice < enemyPrice);

  // War strictly blocks trade
  const warQuote = evaluateOilTradeQuote({ buyer, seller, territories: terrs, wars: [makeWar('TR', 'AZ')] });
  assert.equal(warQuote.canTrade, false);

  // Requested 100 but buyer only has 60 space (180 - 120) -> auto-capped to 60!
  const tx = executeOneTimeOilPurchase({ buyer, seller, requestedAmount: 100, territories: terrs });
  assert.equal(tx.ok, true);
  assert.equal(tx.amountTransferred, 60);
  assert.equal(tx.buyerNation.oilStockpile, 180);
  assert.equal(tx.sellerNation.oilStockpile, 340);

  // Buying when full strictly fails with Turkish message
  const fullTx = executeOneTimeOilPurchase({ buyer: tx.buyerNation, seller: tx.sellerNation, requestedAmount: 50, territories: terrs });
  assert.equal(fullTx.ok, false);
  assert.equal(fullTx.reasonTr, OIL_FULL_ERROR_TR);
});

test('monthly oil trade deals advance daily, clamp safely, and auto-cancel on war', () => {
  const buyer = makeNation({ id: 'TR', treasury: 2000, oilStockpile: 100 });
  const seller = makeNation({ id: 'AZ', treasury: 500, oilStockpile: 400 });
  const terrs: Record<string, Territory> = {
    b1: makeProvince({ id: 'b1', ownerId: 'TR' }),
    s1: makeProvince({ id: 's1', ownerId: 'AZ', resource: 'PETROL', buildings: makeBuildings({ oilRefinery: 3 }) }),
  };

  const dealRes = createMonthlyOilTradeDeal({
    buyer,
    seller,
    monthlyAmount: 30,
    territories: terrs,
    relations: {},
    wars: [],
    tick: 10,
    sellerMonthlyProduction: 30,
  });
  assert.equal(dealRes.ok, true);
  const relations: Record<string, DiplomaticRelation> = {
    [dealRes.relationKey!]: dealRes.relation!,
  };

  const tickOut = advanceMonthlyOilTradeDealsDaily({
    nations: { TR: buyer, AZ: seller },
    territories: terrs,
    relations,
    wars: [],
    tick: 11,
    playerNationId: 'TR',
  });
  assert.equal(tickOut.changed, true);
  assert.ok((tickOut.nations.TR.oilStockpile ?? 0) > 100);
  assert.ok((tickOut.nations.AZ.oilStockpile ?? 0) < 400);

  // Auto-cancels on war
  const warTick = advanceMonthlyOilTradeDealsDaily({
    nations: tickOut.nations,
    territories: terrs,
    relations: tickOut.relations,
    wars: [makeWar('TR', 'AZ')],
    tick: 12,
    playerNationId: 'TR',
  });
  assert.equal(warTick.relations[dealRes.relationKey!].oilTradeDeal, undefined);
  assert.ok(warTick.cancelledNotices.length > 0);
});

test('AI obeys cap, prioritizes oil capacity upgrades at >=85%, and buys surplus oil safely', () => {
  const terrs: Record<string, Territory> = {
    b1: makeProvince({ id: 'b1', ownerId: 'AI_B' }),
    s1: makeProvince({ id: 's1', ownerId: 'AI_S', resource: 'PETROL', buildings: makeBuildings({ oilRefinery: 4 }) }),
    s2: makeProvince({ id: 's2', ownerId: 'AI_S', resource: 'PETROL' }),
  };

  const nearFullAi = makeNation({ id: 'AI_B', oilStockpile: 160, techAdvantagePoints: 2 });
  assert.equal(shouldAiPrioritizeOilCapacityUpgrade({ nation: nearFullAi, territories: terrs }), true);
  assert.equal(pickAiTechAdvantageUpgrade(nearFullAi, { prioritizeOilCap: true }), 'OIL_STORAGE_LOGISTICS');

  const lowOilAi = makeNation({ id: 'AI_B', oilStockpile: 20, treasury: 2500 });
  const richSeller = makeNation({ id: 'AI_S', oilStockpile: 500, treasury: 500 });
  const purchase = pickAiOilTradePurchase({
    buyer: lowOilAi,
    nations: { AI_B: lowOilAi, AI_S: richSeller },
    territories: terrs,
    relations: {},
    wars: [],
  });
  assert.ok(purchase !== null);
  assert.equal(purchase!.sellerId, 'AI_S');
  assert.ok(purchase!.amount >= 25 && purchase!.amount <= 100);
});
