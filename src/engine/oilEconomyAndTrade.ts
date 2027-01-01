import type { ActiveWar, DiplomaticRelation, GameModeId, Nation, Territory } from '../types/game';
import { isOilProvinceActiveInEra } from './historicalOilEconomy';

export type OilTradeDeal = NonNullable<DiplomaticRelation['oilTradeDeal']>;

export const OIL_BASE_CAPACITY = 180;
export const OIL_HARD_SANITY_CAP = 50_000;
export const OIL_BULK_PRESETS = [50, 100, 250] as const;
export const OIL_MONTHLY_PRESETS = [10, 20, 35] as const;
export const OIL_FULL_ERROR_TR = 'Maksimum petrol kapasitesine ulaşıldı';
export const OIL_FULL_WARNING_TR = 'Depo Dolu — Fazla petrol depolanamıyor';

const OIL_TECH_PCT_BY_TIER = [0, 0.15, 0.3, 0.45, 0.65, 0.85] as const;
const OIL_TECH_FLAT_PER_TIER = 40;
const OIL_LEGACY_PCT_BY_TIER = [0, 0.15, 0.3, 0.5, 0.7, 0.95] as const;
const OIL_LEGACY_FLAT_PER_TIER = 50;

export interface OilCapacityBreakdown {
  baseCapacity: number; oilProvinceCount: number; refineryLevels: number;
  provinceBonus: number; refineryBonus: number;
  techTier: number; techFlatBonus: number; techBonusPct: number;
  legacyTier: number; legacyFlatBonus: number; legacyBonusPct: number;
  maxOilCapacity: number;
}

export interface OilHudBreakdown extends OilCapacityBreakdown {
  currentOil: number; remainingSpace: number; fillRatio: number; isFull: boolean;
  monthlyProduction: number; monthlyTradeImports: number; monthlyTradeExports: number;
  monthlyNet: number; activeDealsCount: number;
}

export interface OilTradeQuote {
  sellerId: string; buyerId: string; goldPerOil: number;
  sellerCurrentOil: number; sellerMaxOil: number; sellerReserveRatio: number; sellerMonthlySurplus: number;
  buyerCurrentOil: number; buyerMaxOil: number; buyerRemainingSpace: number;
  relationScore: number; isAllied: boolean; atWar: boolean; hasEmbargo: boolean;
  canTrade: boolean; acceptsOffer: boolean; reasonTr: string; acceptanceLabelTr: string;
}

export interface OilTradeExecutionResult {
  ok: boolean; reasonTr: string; amountTransferred: number; goldPaid: number;
  buyerNation: Nation; sellerNation: Nation; relation?: DiplomaticRelation;
}

const clampTier = (raw: number | undefined): number =>
  typeof raw !== 'number' || !Number.isFinite(raw) ? 0 : Math.max(0, Math.min(5, Math.floor(raw)));
const safeOil = (raw: number | undefined): number =>
  typeof raw !== 'number' || !Number.isFinite(raw) ? 0 : Math.max(0, raw);

export const getOilRelationKey = (idA: string, idB: string): string =>
  idA < idB ? `${idA}__${idB}` : `${idB}__${idA}`;

export function findPairRelation(
  relations: Record<string, DiplomaticRelation> | undefined,
  idA: string,
  idB: string
): DiplomaticRelation | undefined {
  if (!relations) return undefined;
  return relations[getOilRelationKey(idA, idB)] || relations[`${idA}_${idB}`] || relations[`${idB}_${idA}`];
}

function isPairAtWar(wars: ActiveWar[] | undefined, idA: string, idB: string): boolean {
  if (!wars || wars.length === 0) return false;
  return wars.some((w) => {
    const aAtt = w.attackerId === idA || w.attackers.includes(idA);
    const aDef = w.defenderId === idA || w.defenders.includes(idA);
    const bAtt = w.attackerId === idB || w.attackers.includes(idB);
    const bDef = w.defenderId === idB || w.defenders.includes(idB);
    return (aAtt && bDef) || (aDef && bAtt);
  });
}

function getEffectiveOwnedProvinces(
  territories: Record<string, Territory> | Territory[],
  nationId: string
): Territory[] {
  const list = Array.isArray(territories) ? territories : Object.values(territories);
  const owned: Territory[] = [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t && t.ownerId === nationId && !t.rebelHeld && !t.isOccupied) owned.push(t);
  }
  return owned;
}

/** Smooth diminishing returns so oil-rich majors scale meaningfully without absurd caps. */
export function computeOilProvinceBonus(oilProvinceCount: number): number {
  const c = Math.max(0, Math.floor(Number.isFinite(oilProvinceCount) ? oilProvinceCount : 0));
  return Math.min(1800, Math.min(3, c) * 80 + Math.min(5, Math.max(0, c - 3)) * 55 + Math.max(0, c - 8) * 35);
}

/** Refinery bonus with smooth diminishing returns across total oilRefinery levels. */
export function computeOilRefineryBonus(refineryLevels: number): number {
  const l = Math.max(0, Math.floor(Number.isFinite(refineryLevels) ? refineryLevels : 0));
  return Math.min(2200, Math.min(6, l) * 70 + Math.min(8, Math.max(0, l - 6)) * 50 + Math.max(0, l - 14) * 35);
}

export function computeOilCapacityBreakdown(params: {
  nation: Pick<Nation, 'id' | 'techAdvantages' | 'civilizationLegacies'>;
  territories: Record<string, Territory> | Territory[];
  gameMode?: GameModeId | string;
}): OilCapacityBreakdown {
  const owned = getEffectiveOwnedProvinces(params.territories, params.nation.id);
  let oilProvinceCount = 0;
  let refineryLevels = 0;
  for (let i = 0; i < owned.length; i++) {
    const t = owned[i];
    if (isOilProvinceActiveInEra(t, params.gameMode)) oilProvinceCount++;
    const rLvl = t.buildings?.oilRefinery ?? 0;
    if (Number.isFinite(rLvl) && rLvl > 0) refineryLevels += Math.floor(rLvl);
  }
  const provinceBonus = computeOilProvinceBonus(oilProvinceCount);
  const refineryBonus = computeOilRefineryBonus(refineryLevels);
  const techTier = clampTier(params.nation.techAdvantages?.OIL_STORAGE_LOGISTICS);
  const techFlatBonus = techTier * OIL_TECH_FLAT_PER_TIER;
  const techBonusPct = OIL_TECH_PCT_BY_TIER[techTier] ?? 0;
  const legacyTier = clampTier(params.nation.civilizationLegacies?.STRATEGIC_OIL_RESERVES);
  const legacyFlatBonus = legacyTier * OIL_LEGACY_FLAT_PER_TIER;
  const legacyBonusPct = OIL_LEGACY_PCT_BY_TIER[legacyTier] ?? 0;
  const rawMax = (OIL_BASE_CAPACITY + provinceBonus + refineryBonus + techFlatBonus + legacyFlatBonus) * (1 + techBonusPct + legacyBonusPct);
  const maxOilCapacity = Math.min(OIL_HARD_SANITY_CAP, Math.max(OIL_BASE_CAPACITY, Math.round(rawMax)));
  return {
    baseCapacity: OIL_BASE_CAPACITY, oilProvinceCount, refineryLevels, provinceBonus, refineryBonus,
    techTier, techFlatBonus, techBonusPct, legacyTier, legacyFlatBonus, legacyBonusPct, maxOilCapacity,
  };
}

export function clampOilToCapacity(oilValue: number, maxOilCapacity: number): number {
  const safeMax = Math.max(OIL_BASE_CAPACITY, Number.isFinite(maxOilCapacity) ? maxOilCapacity : OIL_BASE_CAPACITY);
  return !Number.isFinite(oilValue) ? 0 : Math.min(safeMax, Math.max(0, oilValue));
}

/**
 * Resolves a nation's effective oil stockpile consistently on Day 1 (when oilStockpile is
 * still undefined before the first tick) and on subsequent ticks. Explicit numbers/NaN
 * remain strictly clamped without inflating zeroed stockpiles.
 */
export function resolveEffectiveOilStockpile(
  oilStockpile: number | undefined,
  maxOilCapacity: number
): number {
  if (oilStockpile === undefined) {
    return clampOilToCapacity(Math.round(maxOilCapacity * 0.6), maxOilCapacity);
  }
  return clampOilToCapacity(oilStockpile, maxOilCapacity);
}

export function formatCompactOilAmount(value: number): string {
  const safe = safeOil(value);
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (safe >= 10_000) return `${Math.round(safe / 1000)}B`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}B`;
  return String(Math.round(safe));
}

export function getNationOilTradeFlows(
  nationId: string,
  relations: Record<string, DiplomaticRelation> | undefined
): { monthlyImports: number; monthlyExports: number; activeDealsCount: number; deals: OilTradeDeal[] } {
  if (!relations) return { monthlyImports: 0, monthlyExports: 0, activeDealsCount: 0, deals: [] };
  let monthlyImports = 0;
  let monthlyExports = 0;
  const deals: OilTradeDeal[] = [];
  for (const rel of Object.values(relations)) {
    const deal = rel?.oilTradeDeal;
    if (!deal || !Number.isFinite(deal.monthlyAmount) || deal.monthlyAmount <= 0) continue;
    if (deal.buyerId === nationId) { monthlyImports += deal.monthlyAmount; deals.push(deal); }
    else if (deal.sellerId === nationId) { monthlyExports += deal.monthlyAmount; deals.push(deal); }
  }
  return { monthlyImports: Math.round(monthlyImports), monthlyExports: Math.round(monthlyExports), activeDealsCount: deals.length, deals };
}

export function buildOilHudBreakdown(params: {
  nation: Nation; territories: Record<string, Territory> | Territory[];
  relations?: Record<string, DiplomaticRelation>; monthlyProduction: number;
  gameMode?: GameModeId | string;
}): OilHudBreakdown {
  const cap = computeOilCapacityBreakdown({
    nation: params.nation,
    territories: params.territories,
    gameMode: params.gameMode,
  });
  const currentOil = Math.round(resolveEffectiveOilStockpile(params.nation.oilStockpile, cap.maxOilCapacity));
  const remainingSpace = Math.max(0, cap.maxOilCapacity - currentOil);
  const fillRatio = cap.maxOilCapacity > 0 ? Math.min(1, currentOil / cap.maxOilCapacity) : 0;
  const flows = getNationOilTradeFlows(params.nation.id, params.relations);
  const safeProd = Number.isFinite(params.monthlyProduction) ? Math.round(params.monthlyProduction) : 0;
  return {
    ...cap, currentOil, remainingSpace, fillRatio, isFull: remainingSpace <= 0 || currentOil >= cap.maxOilCapacity,
    monthlyProduction: safeProd, monthlyTradeImports: flows.monthlyImports, monthlyTradeExports: flows.monthlyExports,
    monthlyNet: safeProd + flows.monthlyImports - flows.monthlyExports, activeDealsCount: flows.activeDealsCount,
  };
}

export function computeOilMarketPrice(params: {
  sellerCurrentOil: number; sellerMaxOil: number; relationScore: number; isAllied: boolean; isAtWar: boolean;
}): number {
  const ratio = params.sellerMaxOil > 0 ? clampOilToCapacity(params.sellerCurrentOil, params.sellerMaxOil) / params.sellerMaxOil : 0;
  let price = 2.4;
  if (ratio >= 0.75) price -= 0.45; else if (ratio >= 0.5) price -= 0.2;
  else if (ratio < 0.3) price += 0.85; else if (ratio < 0.4) price += 0.4;
  if (params.isAllied) price *= 0.82; else if (params.relationScore >= 40) price *= 0.9;
  else if (params.relationScore <= -40) price *= 1.4; else if (params.relationScore < -10) price *= 1.18;
  if (params.isAtWar) price *= 2;
  return Number(Math.max(1.4, Math.min(5.5, price)).toFixed(2));
}

export function evaluateOilTradeQuote(params: {
  buyer: Nation; seller: Nation; territories: Record<string, Territory> | Territory[];
  relations?: Record<string, DiplomaticRelation>; wars?: ActiveWar[]; sellerMonthlyProduction?: number;
}): OilTradeQuote {
  const sellerCap = computeOilCapacityBreakdown({ nation: params.seller, territories: params.territories });
  const buyerCap = computeOilCapacityBreakdown({ nation: params.buyer, territories: params.territories });
  const sellerCurrentOil = Math.round(resolveEffectiveOilStockpile(params.seller.oilStockpile, sellerCap.maxOilCapacity));
  const buyerCurrentOil = Math.round(resolveEffectiveOilStockpile(params.buyer.oilStockpile, buyerCap.maxOilCapacity));
  const buyerRemainingSpace = Math.max(0, buyerCap.maxOilCapacity - buyerCurrentOil);
  const sellerReserveRatio = sellerCap.maxOilCapacity > 0 ? sellerCurrentOil / sellerCap.maxOilCapacity : 0;
  const rel = findPairRelation(params.relations, params.buyer.id, params.seller.id);
  const relationScore = rel?.score ?? 0;
  const isAllied = Boolean(rel?.isAllied || rel?.allianceType);
  const hasEmbargo = Boolean(rel?.hasEmbargo);
  const atWar = isPairAtWar(params.wars, params.buyer.id, params.seller.id);
  const sellerFlows = getNationOilTradeFlows(params.seller.id, params.relations);
  const sellerMonthlySurplus = Math.round((params.sellerMonthlyProduction ?? 0) + sellerFlows.monthlyImports - sellerFlows.monthlyExports);
  const goldPerOil = computeOilMarketPrice({ sellerCurrentOil, sellerMaxOil: sellerCap.maxOilCapacity, relationScore, isAllied, isAtWar: atWar });

  const base: OilTradeQuote = {
    sellerId: params.seller.id, buyerId: params.buyer.id, goldPerOil,
    sellerCurrentOil, sellerMaxOil: sellerCap.maxOilCapacity, sellerReserveRatio, sellerMonthlySurplus,
    buyerCurrentOil, buyerMaxOil: buyerCap.maxOilCapacity, buyerRemainingSpace,
    relationScore, isAllied, atWar, hasEmbargo,
    canTrade: false, acceptsOffer: false, reasonTr: '', acceptanceLabelTr: '',
  };

  if (params.buyer.id === params.seller.id) return { ...base, reasonTr: 'Kendi ülkenizle ticaret yapılamaz.', acceptanceLabelTr: 'Geçersiz' };
  if (atWar) return { ...base, reasonTr: 'Savaş hâlindeki devletlerle petrol ticareti yapılamaz.', acceptanceLabelTr: 'Yasak (Savaş)' };
  if (hasEmbargo) return { ...base, reasonTr: 'Ticaret ambargosu nedeniyle petrol satışı kapalı.', acceptanceLabelTr: 'Reddedildi (Ambargo)' };
  if (buyerRemainingSpace <= 0) return { ...base, acceptsOffer: true, buyerRemainingSpace: 0, reasonTr: OIL_FULL_ERROR_TR, acceptanceLabelTr: 'Depo Dolu' };
  if (relationScore < -25 && !isAllied) return { ...base, reasonTr: 'Düşük diplomatik ilişki nedeniyle satıcı petrol teklifini reddetti.', acceptanceLabelTr: 'Reddeder (Düşman)' };
  if (sellerCurrentOil < 40 || sellerReserveRatio < 0.25) return { ...base, reasonTr: 'Satıcı ülkenin petrol rezervi ihracat için yetersiz.', acceptanceLabelTr: 'Reddeder (Düşük Stok)' };

  const acceptanceLabelTr = isAllied ? 'Kabul (Müttefik İndirimi)' : relationScore >= 25 ? 'Kabul (Dostane)' : 'Kabul (Piyasa Fiyatı)';
  return { ...base, canTrade: true, acceptsOffer: true, reasonTr: 'Petrol alımına ve anlaşmaya uygun.', acceptanceLabelTr };
}

export function executeOneTimeOilPurchase(params: {
  buyer: Nation; seller: Nation; requestedAmount: number;
  territories: Record<string, Territory> | Territory[];
  relations?: Record<string, DiplomaticRelation>; wars?: ActiveWar[]; sellerMonthlyProduction?: number;
}): OilTradeExecutionResult {
  const quote = evaluateOilTradeQuote(params);
  const fail = (reasonTr: string): OilTradeExecutionResult => ({ ok: false, reasonTr, amountTransferred: 0, goldPaid: 0, buyerNation: params.buyer, sellerNation: params.seller });
  if (!quote.canTrade) return fail(quote.reasonTr);
  const reqClean = Math.max(0, Math.floor(Number.isFinite(params.requestedAmount) ? params.requestedAmount : 0));
  if (reqClean <= 0) return fail('Geçerli bir petrol miktarı seçin.');
  const sellerSellable = Math.max(0, quote.sellerCurrentOil - Math.max(25, Math.round(quote.sellerMaxOil * 0.15)));
  const transferable = Math.min(reqClean, quote.buyerRemainingSpace, sellerSellable);
  if (transferable <= 0) return fail(quote.buyerRemainingSpace <= 0 ? OIL_FULL_ERROR_TR : 'Satıcının satılabilir petrol fazlası kalmadı.');
  const goldCost = Math.max(1, Math.round(transferable * quote.goldPerOil));
  const buyerGold = Number.isFinite(params.buyer.treasury) ? params.buyer.treasury : 0;
  if (buyerGold < goldCost) return fail(`Yetersiz hazine! ${goldCost.toLocaleString('tr-TR')} Altın gerekiyor.`);
  return {
    ok: true,
    reasonTr: `${transferable} Petrol alındı (-${goldCost.toLocaleString('tr-TR')} Altın).`,
    amountTransferred: transferable,
    goldPaid: goldCost,
    buyerNation: { ...params.buyer, treasury: Math.max(0, Math.round(buyerGold - goldCost)), oilStockpile: Math.round(clampOilToCapacity(quote.buyerCurrentOil + transferable, quote.buyerMaxOil)) },
    sellerNation: { ...params.seller, treasury: Math.max(0, Math.round((Number.isFinite(params.seller.treasury) ? params.seller.treasury : 0) + goldCost)), oilStockpile: Math.round(clampOilToCapacity(quote.sellerCurrentOil - transferable, quote.sellerMaxOil)) },
  };
}

export function createMonthlyOilTradeDeal(params: {
  buyer: Nation; seller: Nation; monthlyAmount: number;
  territories: Record<string, Territory> | Territory[];
  relations: Record<string, DiplomaticRelation>; wars: ActiveWar[]; tick: number; sellerMonthlyProduction?: number;
}): { ok: boolean; reasonTr: string; relationKey?: string; relation?: DiplomaticRelation } {
  const quote = evaluateOilTradeQuote(params);
  if (!quote.canTrade) return { ok: false, reasonTr: quote.reasonTr };
  const cleanMonthly = Math.max(5, Math.min(100, Math.round(params.monthlyAmount)));
  if (params.sellerMonthlyProduction !== undefined && params.sellerMonthlyProduction < cleanMonthly * 0.6 && quote.sellerReserveRatio < 0.55) {
    return { ok: false, reasonTr: 'Satıcı ülkenin aylık petrol fazlası bu anlaşma için yetersiz.' };
  }
  const monthlyGoldCost = Math.max(10, Math.round(cleanMonthly * quote.goldPerOil));
  const relKey = getOilRelationKey(params.buyer.id, params.seller.id);
  const existing = params.relations[relKey] || {
    nationA: params.buyer.id < params.seller.id ? params.buyer.id : params.seller.id,
    nationB: params.buyer.id < params.seller.id ? params.seller.id : params.buyer.id,
    score: 0, isAllied: false, hasNonAggression: false, hasTradeAgreement: false,
    hasEmbargo: false, hasMilitaryAccess: false, truceUntilTick: 0,
  };
  const deal: OilTradeDeal = { buyerId: params.buyer.id, sellerId: params.seller.id, monthlyAmount: cleanMonthly, monthlyGoldCost, startedTick: Math.max(0, Math.floor(params.tick)) };
  return { ok: true, reasonTr: `Aylık +${cleanMonthly} Petrol anlaşması imzalandı (-${monthlyGoldCost.toLocaleString('tr-TR')} Altın/ay).`, relationKey: relKey, relation: { ...existing, oilTradeDeal: deal } };
}

export function cancelMonthlyOilTradeDeal(
  relations: Record<string, DiplomaticRelation>, idA: string, idB: string
): Record<string, DiplomaticRelation> {
  const relKey = getOilRelationKey(idA, idB);
  const rel = relations[relKey];
  if (!rel?.oilTradeDeal) return relations;
  const nextRel: DiplomaticRelation = { ...rel };
  delete nextRel.oilTradeDeal;
  return { ...relations, [relKey]: nextRel };
}

export function advanceMonthlyOilTradeDealsDaily(params: {
  nations: Record<string, Nation>; territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>; wars: ActiveWar[]; tick: number; playerNationId?: string;
}): { nations: Record<string, Nation>; relations: Record<string, DiplomaticRelation>; changed: boolean; cancelledNotices: string[]; capWarnings: string[] } {
  let nextNations = params.nations;
  let nextRelations = params.relations;
  let nationsCloned = false;
  let relsCloned = false;
  const cancelledNotices: string[] = [];
  const capWarnings: string[] = [];
  const dropDeal = (relKey: string, rel: DiplomaticRelation, msg?: string) => {
    if (!relsCloned) { nextRelations = { ...params.relations }; relsCloned = true; }
    const cleaned: DiplomaticRelation = { ...rel };
    delete cleaned.oilTradeDeal;
    nextRelations[relKey] = cleaned;
    if (msg) cancelledNotices.push(msg);
  };

  for (const [relKey, rel] of Object.entries(params.relations)) {
    const deal = rel?.oilTradeDeal;
    if (!deal || deal.monthlyAmount <= 0) continue;
    const buyer = (nationsCloned ? nextNations : params.nations)[deal.buyerId];
    const seller = (nationsCloned ? nextNations : params.nations)[deal.sellerId];
    const warActive = isPairAtWar(params.wars, deal.buyerId, deal.sellerId);
    const involvesPlayer = Boolean(params.playerNationId && (deal.buyerId === params.playerNationId || deal.sellerId === params.playerNationId));
    if (!buyer || !seller || buyer.isEliminated || seller.isEliminated || warActive || rel.hasEmbargo) {
      dropDeal(relKey, rel, involvesPlayer ? (warActive ? 'Savaş nedeniyle aylık petrol ticareti anlaşması iptal edildi.' : 'Petrol ticareti anlaşması sona erdi.') : undefined);
      continue;
    }
    const buyerCap = computeOilCapacityBreakdown({ nation: buyer, territories: params.territories });
    const sellerCap = computeOilCapacityBreakdown({ nation: seller, territories: params.territories });
    const buyerOil = clampOilToCapacity(safeOil(buyer.oilStockpile), buyerCap.maxOilCapacity);
    const sellerOil = clampOilToCapacity(safeOil(seller.oilStockpile), sellerCap.maxOilCapacity);
    if (sellerOil <= 15) {
      dropDeal(relKey, rel, involvesPlayer ? 'Satıcı ülkenin petrol stoku tükendiği için petrol anlaşması iptal edildi.' : undefined);
      continue;
    }
    const freeSpace = Math.max(0, buyerCap.maxOilCapacity - buyerOil);
    if (freeSpace <= 0.0001) {
      if (params.playerNationId === deal.buyerId && (!deal.lastClampedWarningTick || params.tick - deal.lastClampedWarningTick >= 30)) {
        if (!relsCloned) { nextRelations = { ...params.relations }; relsCloned = true; }
        nextRelations[relKey] = { ...rel, oilTradeDeal: { ...deal, lastClampedWarningTick: params.tick } };
        capWarnings.push('Petrol deponuz dolu olduğu için ithal petrol fazlası depolanamadı.');
      }
      continue;
    }
    const dailyTarget = Number((deal.monthlyAmount / 30).toFixed(4));
    const dailyGoldTarget = Number((deal.monthlyGoldCost / 30).toFixed(4));
    const buyerGold = Number.isFinite(buyer.treasury) ? buyer.treasury : 0;
    if (buyerGold < dailyGoldTarget) continue;
    const transferred = Math.min(dailyTarget, freeSpace, Math.max(0, sellerOil - 5));
    if (transferred <= 0) continue;
    const paidGold = Number((dailyGoldTarget * (transferred / dailyTarget)).toFixed(4));
    if (!nationsCloned) { nextNations = { ...params.nations }; nationsCloned = true; }
    nextNations[deal.buyerId] = { ...buyer, treasury: Math.max(0, Number((buyerGold - paidGold).toFixed(2))), oilStockpile: Number(clampOilToCapacity(buyerOil + transferred, buyerCap.maxOilCapacity).toFixed(4)) };
    nextNations[deal.sellerId] = { ...seller, treasury: Math.max(0, Number(((Number.isFinite(seller.treasury) ? seller.treasury : 0) + paidGold).toFixed(2))), oilStockpile: Number(clampOilToCapacity(sellerOil - transferred, sellerCap.maxOilCapacity).toFixed(4)) };
  }
  return { nations: nextNations, relations: nextRelations, changed: nationsCloned || relsCloned, cancelledNotices, capWarnings };
}

export function shouldAiPrioritizeOilCapacityUpgrade(params: { nation: Nation; territories: Record<string, Territory> | Territory[] }): boolean {
  const cap = computeOilCapacityBreakdown({ nation: params.nation, territories: params.territories });
  const ratio = cap.maxOilCapacity > 0 ? clampOilToCapacity(safeOil(params.nation.oilStockpile), cap.maxOilCapacity) / cap.maxOilCapacity : 0;
  if (ratio >= 0.85) return true;
  const hasHeavy = (params.nation.unitTemplates || []).some((t) => t.category === 'tank' || t.category === 'naval');
  return hasHeavy && ratio >= 0.72 && (cap.techTier < 2 || cap.legacyTier < 2);
}

export function canAiAffordOilUnitOrFallback(params: { nation: Nation; oilCost: number }): boolean {
  const cost = Math.max(0, Number.isFinite(params.oilCost) ? params.oilCost : 0);
  return cost <= 0 || safeOil(params.nation.oilStockpile) >= cost;
}

export function pickAiOilTradePurchase(params: {
  buyer: Nation; nations: Record<string, Nation>; territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>; wars: ActiveWar[];
}): { sellerId: string; amount: number } | null {
  const buyerCap = computeOilCapacityBreakdown({ nation: params.buyer, territories: params.territories });
  const buyerOil = clampOilToCapacity(safeOil(params.buyer.oilStockpile), buyerCap.maxOilCapacity);
  const freeSpace = buyerCap.maxOilCapacity - buyerOil;
  if (buyerOil / buyerCap.maxOilCapacity > 0.35 || freeSpace < 50 || (params.buyer.treasury ?? 0) < 600) return null;
  let bestSellerId: string | null = null;
  let bestPrice = Infinity;
  for (const [id, candidate] of Object.entries(params.nations)) {
    if (!candidate || candidate.isEliminated || id === params.buyer.id || id === 'UNCLAIMED') continue;
    const quote = evaluateOilTradeQuote({ buyer: params.buyer, seller: candidate, territories: params.territories, relations: params.relations, wars: params.wars });
    if (quote.canTrade && quote.sellerReserveRatio >= 0.55 && quote.goldPerOil < bestPrice) {
      bestPrice = quote.goldPerOil;
      bestSellerId = id;
    }
  }
  if (!bestSellerId) return null;
  const amount = Math.min(100, Math.floor(freeSpace), Math.floor(((params.buyer.treasury ?? 0) * 0.22) / bestPrice));
  return amount < 25 ? null : { sellerId: bestSellerId, amount };
}
