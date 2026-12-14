import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, Nation, Territory } from '../types/game';
import {
  calculateProvincePeaceScoreCost,
  calculateWarPeaceBudget,
} from './actions/peaceBudgetCalculator';
import { resolvePeaceConferenceDomain } from './actions/peaceConferenceAction';
import { resolvePeaceDealDomain } from './actions/peaceQuickDealAction';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

/**
 * Koalisyon barışı regresyon testleri.
 *
 * Senaryo: Oyuncu (P), asıl hedef E'ye savaş ilan eder; E'nin müttefiki A savaşa katılır.
 * P, E'nin TÜM topraklarını işgal eder. A'nın topraklarının bir kısmı da P tarafından
 * işgal edilir. Beklenen:
 *  - E'nin tamamı işgal edildiğinde barış imzalanabilmeli ve E'nin tam ilhakı engellenmemeli,
 *  - A'nın işgal edilmemiş toprağı ne savaş skorunu ne de tam ilhakı etkilememeli,
 *  - A'dan işgal edilen topraklar ekstra "müttefik ganimeti" olarak bütçe dahilinde talep edilebilmeli.
 */

function buildFixture() {
  const nations: Record<string, Nation> = {
    P: mkFaz3Nation('P', { name: 'Osmanlı', capitalTerritoryId: 'P1' }),
    E: mkFaz3Nation('E', { name: 'Sırbistan', capitalTerritoryId: 'E1' }),
    A: mkFaz3Nation('A', { name: 'Bosna', capitalTerritoryId: 'A1' }),
  };
  // E'nin 3 ili (E1 başkent), A'nın 2 ili (A1 başkent).
  const territories: Record<string, Territory> = {
    P1: mkFaz3Territory('P1', { ownerId: 'P', coreOwnerId: 'P', isCapital: true, neighbors: ['E1', 'A1'] }),
    E1: mkFaz3Territory('E1', { ownerId: 'E', coreOwnerId: 'E', isCapital: true, baseGdp: 40, neighbors: ['P1', 'E2'] }),
    E2: mkFaz3Territory('E2', { ownerId: 'E', coreOwnerId: 'E', baseGdp: 25, neighbors: ['E1', 'E3'] }),
    E3: mkFaz3Territory('E3', { ownerId: 'E', coreOwnerId: 'E', baseGdp: 25, neighbors: ['E2'] }),
    A1: mkFaz3Territory('A1', { ownerId: 'A', coreOwnerId: 'A', isCapital: true, baseGdp: 30, neighbors: ['P1', 'A2'] }),
    A2: mkFaz3Territory('A2', { ownerId: 'A', coreOwnerId: 'A', baseGdp: 20, neighbors: ['A1'] }),
  };
  const war: ActiveWar = {
    id: 'W',
    name: 'Osmanlı - Sırbistan Savaşı',
    attackerId: 'P',
    defenderId: 'E',
    attackers: ['P'],
    defenders: ['E', 'A'],
    startedTick: 0,
    attackerWarScore: 60,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  return { nations, territories, war };
}

/** E'nin 3 ilini de P'ye işgal ettirir; A topraklarına dokunmaz. */
function occupyAllPrimary(territories: Record<string, Territory>): Record<string, Territory> {
  const next = { ...territories };
  for (const id of ['E1', 'E2', 'E3']) {
    next[id] = {
      ...next[id],
      ownerId: 'P',
      occupiedFromId: 'E',
      occupiedById: 'P',
      isOccupied: true,
    };
  }
  return next;
}

test('coalition war: capturing ALL primary enemy land ignores the untouched enemy ally and unlocks full annexation', () => {
  const { nations, territories, war } = buildFixture();
  const occupied = occupyAllPrimary(territories);

  // Eski hata: claimable listesi E + A'nın tamamını içerdiği için warBalanceScore düşük
  // kalıyor ve canDemandTerritory / canFullAnnexUnconditionally hiç açılmıyordu.
  const budget = calculateWarPeaceBudget(war, 'P', occupied, undefined, {
    nations,
    gameMode: 'EMPIRES_1440',
    allowEnemyAllianceLand: true,
  });

  assert.equal(budget.warBalanceScore, 100, 'Asıl düşmanın tüm toprakları işgal edilince skor %100 olmalı');
  assert.equal(budget.canDemandTerritory, true);
  assert.equal(budget.allEnemyOccupied, true);
  assert.equal(budget.canFullAnnexUnconditionally, true);
  assert.equal(budget.sovereignEnemyProvinceCount, 3);
  assert.equal(budget.enemyTotalProvinceCount, 3, 'Toplam il sayısı yalnızca asıl düşmanı saymalı');

  // A'nın işgal edilmemiş toprakları talep edilebilir listede OLMAMALI.
  assert.deepEqual(
    budget.primaryClaimableProvinces.map((t) => t.id).sort(),
    ['E1', 'E2', 'E3']
  );
  assert.deepEqual(budget.allyClaimableProvinces, [], 'İşgal edilmemiş müttefik toprağı talep edilemez');

  // Tek tık "Komple İlhak Et" asıl düşmanı tamamen ilhak etmeli; A hayatta kalmalı.
  const conference = resolvePeaceConferenceDomain({
    request: { warId: war.id, mode: 'PEACE_DEMANDS', fullAnnexation: true },
    playerNationId: 'P',
    tick: 30,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: occupied,
    relations: {},
    wars: [war],
    newsEvents: [],
    allowEnemyAllianceLand: true,
  });

  assert.ok(conference.nations, `Tam ilhak kabul edilmeliydi (toast: ${conference.toast})`);
  assert.equal(conference.nations!.E.isEliminated, true, 'Sırbistan ortadan kalkmalı');
  assert.equal(conference.territories!.E1.ownerId, 'P');
  assert.equal(conference.territories!.E2.ownerId, 'P');
  assert.equal(conference.territories!.E3.ownerId, 'P');
  assert.equal(conference.territories!.A1.ownerId, 'A', 'Müttefik Bosna toprakları korunmalı');
  assert.equal(conference.territories!.A2.ownerId, 'A');
  assert.equal(conference.nations!.A.isEliminated, false);
});

test('coalition war: occupied ally spoils are claimable as extra, budget-paid loot alongside full primary annexation', () => {
  const { nations, territories, war } = buildFixture();
  const occupied = occupyAllPrimary(territories);
  // P ayrıca A'nın A2 ilini işgal eder (A1 başkenti işgal dışı kalır).
  occupied.A2 = {
    ...occupied.A2,
    ownerId: 'P',
    occupiedFromId: 'A',
    occupiedById: 'P',
    isOccupied: true,
  };

  const budget = calculateWarPeaceBudget(war, 'P', occupied, undefined, {
    nations,
    gameMode: 'EMPIRES_1440',
    allowEnemyAllianceLand: true,
  });
  assert.equal(budget.warBalanceScore, 100, 'Müttefik işgali asıl düşman skorunu etkilememeli');
  assert.deepEqual(budget.primaryClaimableProvinces.map((t) => t.id).sort(), ['E1', 'E2', 'E3']);
  assert.deepEqual(
    budget.allyClaimableProvinces.map((t) => t.id),
    ['A2'],
    'Yalnızca işgal edilen müttefik ili ganimet listesine girmeli'
  );
  assert.deepEqual(
    budget.claimableEnemyProvinces.map((t) => t.id).sort(),
    ['A2', 'E1', 'E2', 'E3']
  );

  // Müttefik ganimeti maliyeti kendi sahibi bağlamında hesaplanır.
  const a2Cost = calculateProvincePeaceScoreCost(
    { ...occupied.A2 },
    nations.A,
    true,
    { victorNation: nations.P, victorProvinceCount: 1, defeatedProvinceCount: 1 }
  );
  assert.ok(a2Cost > 0 && a2Cost <= budget.maxBudgetCapacity);

  // Tam ilhak (E1-E3) + müttefik ganimeti (A2) birlikte talep edilir.
  const conference = resolvePeaceConferenceDomain({
    request: {
      warId: war.id,
      mode: 'PEACE_DEMANDS',
      fullAnnexation: true,
      demandedTerritoryIds: ['A2'],
    },
    playerNationId: 'P',
    tick: 30,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: occupied,
    relations: {},
    wars: [war],
    newsEvents: [],
    allowEnemyAllianceLand: true,
  });

  assert.ok(conference.nations, `Tam ilhak + ganimet kabul edilmeliydi (toast: ${conference.toast})`);
  assert.equal(conference.nations!.E.isEliminated, true);
  assert.equal(conference.territories!.E1.ownerId, 'P');
  assert.equal(conference.territories!.E2.ownerId, 'P');
  assert.equal(conference.territories!.E3.ownerId, 'P');
  assert.equal(conference.territories!.A2.ownerId, 'P', 'İşgal edilen müttefik ili ganimet olarak alınmalı');
  assert.equal(conference.territories!.A1.ownerId, 'A', 'İşgal edilmeyen müttefik başkenti verilmemeli');
  assert.equal(conference.nations!.A.isEliminated, false, 'Müttefik tamamen yok edilmemeli');
});

test('coalition war: fullAnnexation alone never sweeps in untouched or occupied ally land', () => {
  const { nations, territories, war } = buildFixture();
  const occupied = occupyAllPrimary(territories);
  occupied.A2 = {
    ...occupied.A2,
    ownerId: 'P',
    occupiedFromId: 'A',
    occupiedById: 'P',
    isOccupied: true,
  };

  const conference = resolvePeaceConferenceDomain({
    request: { warId: war.id, mode: 'PEACE_DEMANDS', fullAnnexation: true },
    playerNationId: 'P',
    tick: 30,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: occupied,
    relations: {},
    wars: [war],
    newsEvents: [],
    allowEnemyAllianceLand: true,
  });

  assert.ok(conference.nations, `Tam ilhak kabul edilmeliydi (toast: ${conference.toast})`);
  assert.equal(conference.territories!.A2.ownerId, 'A', 'Açıkça talep edilmeyen müttefik ili otomatik ilhak edilmemeli');
  assert.equal(conference.territories!.A1.ownerId, 'A');
});

test('coalition war: untouched enemy ally no longer blocks a white peace / partial primary demands', () => {
  const { nations, territories, war } = buildFixture();
  const occupied = occupyAllPrimary(territories);

  // Asıl düşmanın 2/3'ünü işgal et: skor %67 olmalı (A'nın 2 ili yüzünden %40'a düşmemeli).
  const partial = { ...occupied };
  partial.E3 = { ...territories.E3 };
  const budget = calculateWarPeaceBudget(war, 'P', partial, undefined, {
    nations,
    gameMode: 'EMPIRES_1440',
    allowEnemyAllianceLand: true,
  });
  assert.equal(budget.warBalanceScore, 67, 'Skor 2/3 = %67 olmalı');
  assert.equal(budget.canDemandTerritory, false, '%67 < %90 olduğu için toprak talebi kilitli');

  // White peace için +25 savaş skoru yeterli (signedWarScore 60 / territory 67).
  const whitePeace = resolvePeaceConferenceDomain({
    request: { warId: war.id, mode: 'WHITE_PEACE' },
    playerNationId: 'P',
    tick: 30,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: partial,
    relations: {},
    wars: [war],
    newsEvents: [],
    allowEnemyAllianceLand: true,
  });
  assert.ok(whitePeace.wars?.length === 0, `Galipsiz barış imzalanabilmeliydi (toast: ${whitePeace.toast})`);
});

test('coalition war: quick deal ANNEX_OCCUPIED annexes the whole primary enemy without touching ally land', () => {
  const { nations, territories, war } = buildFixture();
  const occupied = occupyAllPrimary(territories);
  occupied.A2 = {
    ...occupied.A2,
    ownerId: 'P',
    occupiedFromId: 'A',
    occupiedById: 'P',
    isOccupied: true,
  };

  const quick = resolvePeaceDealDomain({
    warId: war.id,
    dealType: 'ANNEX_OCCUPIED',
    playerNationId: 'P',
    tick: 30,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: occupied,
    relations: {},
    wars: [war],
    newsEvents: [],
    allowEnemyAllianceLand: true,
  });

  assert.ok(quick.nations, `Hızlı barış kabul edilmeliydi (toast: ${quick.toast})`);
  assert.equal(quick.nations!.E.isEliminated, true);
  assert.equal(quick.territories!.E1.ownerId, 'P');
  assert.equal(quick.territories!.E2.ownerId, 'P');
  assert.equal(quick.territories!.E3.ownerId, 'P');
  assert.equal(quick.territories!.A2.ownerId, 'A', 'Hızlı barış müttefik ganimeti almamalı');
  assert.equal(quick.territories!.A1.ownerId, 'A');
  assert.equal(quick.nations!.A.isEliminated, false);
});

test('coalition war: ally land can be disabled via allowEnemyAllianceLand', () => {
  const { nations, territories, war } = buildFixture();
  const occupied = occupyAllPrimary(territories);
  occupied.A2 = {
    ...occupied.A2,
    ownerId: 'P',
    occupiedFromId: 'A',
    occupiedById: 'P',
    isOccupied: true,
  };

  const budget = calculateWarPeaceBudget(war, 'P', occupied, undefined, {
    nations,
    gameMode: 'EMPIRES_1440',
    allowEnemyAllianceLand: false,
  });
  assert.deepEqual(budget.allyClaimableProvinces, []);
  assert.deepEqual(
    budget.claimableEnemyProvinces.map((t) => t.id).sort(),
    ['E1', 'E2', 'E3']
  );
  assert.equal(budget.warBalanceScore, 100);
});
