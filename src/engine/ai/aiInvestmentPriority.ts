import type { BudgetAllocation, CampaignDifficulty, Nation, Territory } from '../../types/game';
import {
  computeInvestInProvinceEconomyCost,
  computeInvestInProvinceManpowerCost,
  getNationLegacyPoints,
} from '../civilizationLegacyEngine';

/**
 * AI harcama önceliği: ordu mu, kalkınma mı?
 *
 * Sorun: AI, eyalet garnizonu kurarken hazinesini `treasury - 220` seviyesine kadar boşaltıyordu.
 * Sonuç: bina/bilim/insan gücü/nüfus/medeniyet mirası yatırımları için hiç para kalmıyor, ülke
 * yalnızca asker basıyor. Bu modül askerî harcamaya **rezerv** koyar ve barışta bütçe dağılımını
 * kalkınmaya doğru kademeli olarak kaydırır. Ordu ihtiyaçları (savaş) yine önceliklidir.
 */

/** `applyAiNationalInvestments` en az bu hazineyi ister; rezerv bunun altına inmemeli. */
export const AI_INVESTMENT_RESERVE_MIN = 1_500;
export const AI_INVESTMENT_RESERVE_MAX = 4_000;

/** Savaşta bile tamamen sıfırlanmasın: acil bina/araştırma için küçük bir taban. */
export const AI_WARTIME_TREASURY_FLOOR = 400;

/** Barışta bütçe dağılımı her hafta en fazla bu kadar puan kaydırılır (ani ekonomi şoku olmasın). */
export const AI_BUDGET_SHIFT_PER_WEEK = 6;

/** Ülke başına haftada en fazla bu kadar nüfus (insan gücü) yatırımı yapılır. */
export const AI_POPULATION_INVESTMENTS_PER_WEEK = 1;

export interface AiArmySpendReserveInput {
  treasury: number;
  provinceCount: number;
  atWar: boolean;
  aiPersonality?: string;
}

/**
 * Askerî harcamadan korunacak hazine rezervi.
 * - Barışta: 1.500 – 4.000 arası (eyalet sayısıyla artar); yatırım/bina/araştırma için yer kalır.
 * - Savaşta: küçük taban (400) — ordu önceliği korunur ama tamamen iflas edilmez.
 */
export function computeAiArmySpendReserve(input: AiArmySpendReserveInput): number {
  const { treasury, provinceCount, atWar, aiPersonality } = input;
  const safeTreasury = Math.max(0, Number(treasury) || 0);
  if (atWar) {
    return Math.min(safeTreasury, AI_WARTIME_TREASURY_FLOOR);
  }
  const provs = Math.max(1, Number(provinceCount) || 1);
  const base = AI_INVESTMENT_RESERVE_MIN + Math.min(2_500, (provs - 1) * 35);
  // Tüccar devletler kalkınmaya, fatihler orduya biraz daha yakındır.
  const personalityMult = aiPersonality === 'MERCHANT' ? 1.2 : aiPersonality === 'CONQUEROR' ? 0.85 : 1;
  const reserve = Math.min(AI_INVESTMENT_RESERVE_MAX, Math.round(base * personalityMult));
  return Math.min(safeTreasury, reserve);
}

/** Askerî harcamada kullanılabilecek hazine (rezerv düşülmüş, 0'ın altına inmez). */
export function computeAiArmySpendableTreasury(input: AiArmySpendReserveInput): number {
  const safeTreasury = Math.max(0, Number(input.treasury) || 0);
  return Math.max(0, safeTreasury - computeAiArmySpendReserve(input));
}

function normalizeBudget(budget: BudgetAllocation | undefined): BudgetAllocation {
  return {
    military: Math.max(0, Math.min(100, budget?.military ?? 35)),
    economy: Math.max(0, Math.min(100, budget?.economy ?? 25)),
    research: Math.max(0, Math.min(100, budget?.research ?? 25)),
    welfare: Math.max(0, Math.min(100, budget?.welfare ?? 15)),
  };
}

/** Barışta hedef bütçe: ordu payı düşer, kalkınma/bilim/nüfus payı yükselir. */
export function computeAiTargetBudget(params: {
  atWar: boolean;
  aiPersonality?: string;
}): BudgetAllocation {
  const { atWar, aiPersonality } = params;
  if (atWar) {
    return { military: 55, economy: 20, research: 15, welfare: 10 };
  }
  if (aiPersonality === 'MERCHANT') {
    return { military: 22, economy: 38, research: 25, welfare: 15 };
  }
  if (aiPersonality === 'CONQUEROR' || aiPersonality === 'REVANCHIST') {
    return { military: 42, economy: 23, research: 23, welfare: 12 };
  }
  if (aiPersonality === 'DEFENDER') {
    return { military: 34, economy: 26, research: 24, welfare: 16 };
  }
  return { military: 30, economy: 28, research: 27, welfare: 15 };
}

/**
 * Bütçe dağılımını hedefe doğru haftada en fazla `AI_BUDGET_SHIFT_PER_WEEK` puan kaydırır.
 * Değişiklik yoksa `null` döner (gereksiz nesne kopyası yok).
 */
export function rebalanceAiPeacetimeBudget(params: {
  nation: Nation;
  atWar: boolean;
  provinceCount: number;
  treasury: number;
}): Nation | null {
  const { nation, atWar, provinceCount, treasury } = params;
  if (nation.isEliminated) return null;
  // Hazine yoksa kalkınmaya ağırlık vermenin anlamı yok; önce ordu.
  if (!atWar && treasury < AI_INVESTMENT_RESERVE_MIN) return null;

  const current = normalizeBudget(nation.budget);
  const target = computeAiTargetBudget({ atWar, aiPersonality: nation.aiPersonality });

  // Küçük ülkelerde bütçe dağılımı büyük oynatılmasın (denge koruması).
  const shiftCap = provinceCount < 4 ? Math.ceil(AI_BUDGET_SHIFT_PER_WEEK / 2) : AI_BUDGET_SHIFT_PER_WEEK;

  const next: BudgetAllocation = { ...current };
  const keys: (keyof BudgetAllocation)[] = ['military', 'economy', 'research', 'welfare'];
  // Tüm kalemler aynı hafta pay almalı: en büyük fark tek başına bütçenin tamamını çeviremez.
  const pending = keys
    .map((key) => ({ key, diff: target[key] - current[key] }))
    .filter((entry) => Math.abs(entry.diff) >= 1)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  let remaining = shiftCap;
  pending.forEach((entry, index) => {
    if (remaining <= 0) return;
    const fairness = Math.max(1, Math.ceil(remaining / (pending.length - index)));
    const step = Math.sign(entry.diff) * Math.min(Math.abs(entry.diff), Math.min(remaining, fairness));
    if (step === 0) return;
    next[entry.key] = Math.max(0, Math.min(100, current[entry.key] + step));
    remaining -= Math.abs(step);
  });
  if (remaining === shiftCap) return null;

  const sum = next.military + next.economy + next.research + next.welfare;
  if (sum === 0) return null;
  const unchanged =
    next.military === current.military &&
    next.economy === current.economy &&
    next.research === current.research &&
    next.welfare === current.welfare;
  if (unchanged) return null;

  return { ...nation, budget: next };
}

export interface AiPopulationInvestmentResult {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  investedCount: number;
  changed: boolean;
}

/**
 * AI'nın hiç yapmadığı yatırım: **nüfus / insan gücü**.
 * Barışta (ve hazine rezervin üstündeyse) en kalabalık eyaletlere kademe yatırımı yapar.
 * Oyuncuya ve insan oyunculara hiç dokunulmaz.
 */
export function applyAiPopulationInvestments(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  humanNationIds: Set<string>;
  atWarByNation: Set<string>;
  ownedByOwner?: Record<string, Territory[]>;
  campaignDifficulty?: CampaignDifficulty;
}): AiPopulationInvestmentResult {
  const { nations, territories, humanNationIds, atWarByNation, campaignDifficulty } = params;
  let nextNations = nations;
  let nextTerritories = territories;
  let changed = false;
  let investedCount = 0;

  const ownedByOwner: Record<string, Territory[]> =
    params.ownedByOwner ??
    Object.values(territories).reduce<Record<string, Territory[]>>((acc, territory) => {
      if (!territory || !territory.ownerId || territory.isOccupied) return acc;
      (acc[territory.ownerId] ||= []).push(territory);
      return acc;
    }, {});

  const nationIds = Object.keys(nations).sort();

  for (const nationId of nationIds) {
    const nation = nations[nationId];
    if (!nation || nation.isEliminated || humanNationIds.has(nationId)) continue;

    const owned = (ownedByOwner[nationId] || []).filter(
      (territory) => !territory.isOccupied && !territory.rebelHeld && !territory.siege
    );
    if (owned.length === 0) continue;

    const reserve = computeAiArmySpendReserve({
      treasury: nation.treasury,
      provinceCount: owned.length,
      atWar: atWarByNation.has(nationId),
      aiPersonality: nation.aiPersonality,
    });
    let treasury = nation.treasury;

    const sizeBonus =
      owned.length >= 200 ? 3 : owned.length >= 80 ? 2 : owned.length >= 25 ? 1 : 0;
    const diffBonus =
      campaignDifficulty === 'LEGENDARY'
        ? 2
        : campaignDifficulty === 'HARD' || campaignDifficulty === 'REALISTIC'
        ? 1
        : 0;
    const weeklyPopLimit = Math.min(
      6,
      AI_POPULATION_INVESTMENTS_PER_WEEK + sizeBonus + diffBonus
    );

    // En kalabalık, yatırım kademesi en düşük eyaletlere öncelik ver.
    const candidates = [...owned]
      .map((territory) => ({
        territory,
        info: computeInvestInProvinceManpowerCost(territory, nation),
      }))
      .filter((candidate) => candidate.info.currentLevel < candidate.info.maxLevel)
      .sort(
        (a, b) =>
          b.territory.population - a.territory.population ||
          a.info.goldCost - b.info.goldCost ||
          a.territory.id.localeCompare(b.territory.id)
      )
      .slice(0, weeklyPopLimit);

    let spent = 0;
    for (const candidate of candidates) {
      const stillNeeded = candidate.info.goldCost;
      if (treasury - reserve < stillNeeded) continue;
      treasury -= stillNeeded;
      changed = true;
      investedCount += 1;
      const target = nextTerritories[candidate.territory.id] ?? candidate.territory;
      nextTerritories = {
        ...nextTerritories,
        [target.id]: { ...target, manpowerInvested: candidate.info.currentLevel + 1 },
      };
      spent += stillNeeded;
      if (spent > 0 && treasury - reserve < AI_INVESTMENT_RESERVE_MIN) break;
    }

    if (spent > 0) {
      nextNations = {
        ...nextNations,
        [nationId]: { ...nation, treasury: Math.max(0, treasury) },
      };
    }
  }

  return { nations: nextNations, territories: nextTerritories, investedCount, changed };
}

/** Ülke başına haftada en fazla bu kadar eyalet ekonomisi yatırımı yapılır. */
export const AI_PROVINCE_ECONOMY_INVESTMENTS_PER_WEEK = 2;

/**
 * Haftalık AI eyalet ekonomisi (`economyInvested`) yatırımı.
 * Barışta hazinesi rezervin üstünde ve medeniyet mirası yeterli olan devletler,
 * oyuncunun toplu ekonomi yatırımıyla rekabet edebilmek için en yüksek verimli eyaletlerini kademeli olarak geliştirir.
 */
export function applyAiProvinceEconomyInvestments(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  humanNationIds: Set<string>;
  atWarByNation: Set<string>;
  ownedByOwner?: Record<string, Territory[]>;
  campaignDifficulty?: CampaignDifficulty;
}): AiPopulationInvestmentResult {
  const { nations, territories, humanNationIds, atWarByNation, campaignDifficulty } = params;
  let nextNations = nations;
  let nextTerritories = territories;
  let changed = false;
  let investedCount = 0;

  const ownedByOwner: Record<string, Territory[]> =
    params.ownedByOwner ??
    Object.values(territories).reduce<Record<string, Territory[]>>((acc, territory) => {
      if (!territory || !territory.ownerId || territory.isOccupied) return acc;
      (acc[territory.ownerId] ||= []).push(territory);
      return acc;
    }, {});

  const nationIds = Object.keys(nations).sort();

  for (const nationId of nationIds) {
    const nation = nextNations[nationId] ?? nations[nationId];
    if (!nation || nation.isEliminated || humanNationIds.has(nationId)) continue;

    let legacy = getNationLegacyPoints(nation);
    if (legacy < 16) continue;

    const owned = (ownedByOwner[nationId] || []).filter(
      (territory) => !territory.isOccupied && !territory.rebelHeld && !territory.siege
    );
    if (owned.length === 0) continue;

    const inWar = atWarByNation.has(nationId);
    const reserve = computeAiArmySpendReserve({
      treasury: nation.treasury,
      provinceCount: owned.length,
      atWar: inWar,
      aiPersonality: nation.aiPersonality,
    });
    if (
      inWar &&
      !(
        owned.length >= 15 &&
        nation.treasury >= reserve + 3500 &&
        (nation.warExhaustion || 0) < 35
      )
    ) {
      continue;
    }

    let treasury = nation.treasury;
    const baseSteps =
      nation.aiPersonality === 'MERCHANT' ? AI_PROVINCE_ECONOMY_INVESTMENTS_PER_WEEK : 1;
    const sizeBonus =
      owned.length >= 200 ? 3 : owned.length >= 80 ? 2 : owned.length >= 25 ? 1 : 0;
    const diffBonus =
      campaignDifficulty === 'LEGENDARY'
        ? 2
        : campaignDifficulty === 'HARD' || campaignDifficulty === 'REALISTIC'
        ? 1
        : 0;
    const maxSteps = inWar
      ? 1
      : Math.min(6, baseSteps + sizeBonus + diffBonus);

    const candidates = [...owned]
      .map((territory) => {
        const liveT = nextTerritories[territory.id] ?? territory;
        return {
          territory: liveT,
          info: computeInvestInProvinceEconomyCost(liveT, nation),
        };
      })
      .filter((c) => c.info.currentInvested < c.info.maxCap)
      .sort(
        (a, b) =>
          (b.territory.isCapital ? 1 : 0) - (a.territory.isCapital ? 1 : 0) ||
          a.info.currentInvested - b.info.currentInvested ||
          (b.territory.baseGdp || 0) - (a.territory.baseGdp || 0) ||
          a.territory.id.localeCompare(b.territory.id)
      )
      .slice(0, maxSteps);

    let spentGold = 0;
    let spentLegacy = 0;
    for (const candidate of candidates) {
      if (treasury - reserve < candidate.info.goldCost) continue;
      if (legacy < candidate.info.legacyCost) continue;
      treasury -= candidate.info.goldCost;
      legacy = Number((legacy - candidate.info.legacyCost).toFixed(2));
      spentGold += candidate.info.goldCost;
      spentLegacy += candidate.info.legacyCost;
      changed = true;
      investedCount += 1;
      const target = nextTerritories[candidate.territory.id] ?? candidate.territory;
      nextTerritories = {
        ...nextTerritories,
        [target.id]: { ...target, economyInvested: candidate.info.currentInvested + 1 },
      };
    }

    if (spentGold > 0 || spentLegacy > 0) {
      nextNations = {
        ...nextNations,
        [nationId]: {
          ...nation,
          treasury: Math.max(0, Math.round(treasury)),
          legacyPoints: Math.max(0, legacy),
        },
      };
    }
  }

  return { nations: nextNations, territories: nextTerritories, investedCount, changed };
}

/**
 * Yatırım yapamayacak kadar fakir mi? (teşhis/telemetri ve testler için)
 */
export function isAiInvestmentStarved(params: {
  nation: Nation;
  prospectCount: number;
  atWar: boolean;
}): boolean {
  const { nation, prospectCount, atWar } = params;
  const reserve = computeAiArmySpendReserve({
    treasury: nation.treasury,
    provinceCount: prospectCount,
    atWar,
    aiPersonality: nation.aiPersonality,
  });
  return Math.max(0, nation.treasury - reserve) < 200 && getNationLegacyPoints(nation) < 20;
}
