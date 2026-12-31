import type { Territory } from '../../types/game';
import { serviceLoans } from '../loanEngine';
import { advanceNationDailyEquipment } from '../industrialEquipmentEngine';
import { advanceNationDailyStrategicStockpiles } from '../strategicEquipmentEconomy';
import { advanceMonthlyOilTradeDealsDaily, executeOneTimeOilPurchase, pickAiOilTradePurchase } from '../oilEconomyAndTrade';
import { advanceNationDailyNationalFocus } from '../nationalFocusEngine';
import { resolveCompletedFocusGeopolitics } from '../focusGeopoliticsResolver';
import type { TickContext } from './tickContext';
import { runDailyHumanEconomyAndResearchPhase } from './dailyHumanEconomyAndResearchPhase';
import { runDailyProvinceQueuesPhase } from './dailyProvinceQueuesPhase';
import { runWeeklyAiAndAttritionPhase } from './weeklyAiAndAttritionPhase';
import { runDailyDiplomacyAndAiTurnsPhase } from './dailyDiplomacyAndAiTurnsPhase';
import { runDailyWarsSupplyAndEventsPhase } from './dailyWarsSupplyAndEventsPhase';
import { runRegimentRecoveryPhase } from './regimentRecoveryPhase';

/**
 * Günlük Sivil / Askerî Sanayi & Teçhizat döngüsü:
 * Tüm aktif devletlerin (insan + YZ) hafif/ağır teçhizat üretimini ve ordu yıpranmasını işler;
 * YZ devletlerinin sivil/askerî fabrika payını barış/savaş durumuna göre dengeler.
 */
export function runDailyIndustrialEquipmentPhase(ctx: TickContext): void {
  const territoriesByOwner: Record<string, Territory[]> = {};
  for (const tid in ctx.nextTerritories) {
    const t = ctx.nextTerritories[tid];
    if (!t || !t.ownerId || t.ownerId === 'UNCLAIMED' || t.rebelHeld) continue;
    const bucket = territoriesByOwner[t.ownerId];
    if (bucket) {
      bucket.push(t);
    } else {
      territoriesByOwner[t.ownerId] = [t];
    }
  }

  for (const nationId in ctx.nextNations) {
    if (nationId === 'UNCLAIMED') continue;
    const nation = ctx.nextNations[nationId];
    if (!nation || nation.isEliminated) continue;
    const owned = territoriesByOwner[nationId];
    if (!owned || owned.length === 0) continue;

    const result = advanceNationDailyEquipment({
      nation,
      ownedTerritories: owned,
      wars: ctx.nextWars,
      isHuman: ctx.humanNationIdSet.has(nationId),
      gameMode: ctx.gameMode,
    });
    const stratResult = advanceNationDailyStrategicStockpiles({
      nation,
      ownedTerritories: owned,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      gameMode: ctx.gameMode,
    });
    if (!result.changed && !stratResult.changed) continue;
    const nextEquipmentLight = Math.min(
      stratResult.maxWeaponsCap,
      Math.max(0, Number((result.equipmentLight + stratResult.weaponsFactoryDailyBonus).toFixed(2)))
    );

    ctx.writeNation(nationId, {
      ...nation,
      equipmentLight: nextEquipmentLight,
      equipmentHeavy: result.equipmentHeavy,
      militaryFactoryShare: result.militaryFactoryShare,
      oilStockpile: stratResult.oilStockpile,
      tankPartsStockpile: stratResult.tankPartsStockpile,
      navalPartsStockpile: stratResult.navalPartsStockpile,
    });
  }

  // Monthly Oil Trade Deals daily settlement & auto-cancel/cap warnings
  const oilDealsStep = advanceMonthlyOilTradeDealsDaily({
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
    tick: ctx.nextTick,
    playerNationId: ctx.playerNationId,
  });
  if (oilDealsStep.changed) {
    ctx.nextNations = oilDealsStep.nations;
    ctx.nationsCloned = true;
    ctx.nextRelations = oilDealsStep.relations;
    for (const notice of oilDealsStep.cancelledNotices) ctx.toasts.push(notice);
    for (const warning of oilDealsStep.capWarnings) ctx.toasts.push(warning);
  }

  // Throttled weekly AI oil purchase (every 7 game days, max 2 nations per pass for mobile performance)
  if (ctx.nextTick > 0 && ctx.nextTick % 7 === 1) {
    let purchasesDone = 0;
    for (const nationId in ctx.nextNations) {
      if (purchasesDone >= 2) break;
      if (nationId === 'UNCLAIMED' || ctx.humanNationIdSet.has(nationId)) continue;
      const buyer = ctx.nextNations[nationId];
      if (!buyer || buyer.isEliminated) continue;
      const pick = pickAiOilTradePurchase({
        buyer,
        nations: ctx.nextNations,
        territories: ctx.nextTerritories,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
      });
      if (!pick) continue;
      const seller = ctx.nextNations[pick.sellerId];
      if (!seller) continue;
      const tx = executeOneTimeOilPurchase({
        buyer,
        seller,
        requestedAmount: pick.amount,
        territories: ctx.nextTerritories,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
      });
      if (tx.ok) {
        ctx.writeNation(buyer.id, tx.buyerNation);
        ctx.writeNation(seller.id, tx.sellerNation);
        purchasesDone++;
      }
    }
  }
}

/**
 * Günlük Ulusal Odak Ağacı ilerlemesi (insan + yapay zekâ):
 * Aktif odağı günde 1 ilerletir, tamamlandığında anlık ödül / bina kazandırır
 * ve boşta kalan yapay zekâ ülkelerine otomatik uygun odak seçer.
 */
export function runDailyNationalFocusPhase(ctx: TickContext): void {
  const buildTerritoriesByOwner = (): Record<string, Territory[]> => {
    const map: Record<string, Territory[]> = {};
    for (const tid in ctx.nextTerritories) {
      const t = ctx.nextTerritories[tid];
      if (!t || !t.ownerId || t.ownerId === 'UNCLAIMED' || t.rebelHeld) continue;
      const bucket = map[t.ownerId];
      if (bucket) bucket.push(t);
      else map[t.ownerId] = [t];
    }
    return map;
  };

  let territoriesByOwner = buildTerritoriesByOwner();

  for (const nationId of Object.keys(ctx.nextNations)) {
    if (nationId === 'UNCLAIMED') continue;
    const nation = ctx.nextNations[nationId];
    if (!nation || nation.isEliminated) continue;
    const owned = territoriesByOwner[nationId] ?? [];
    if (owned.length === 0) continue;

    const isHuman = ctx.humanNationIdSet.has(nationId);
    const step = advanceNationDailyNationalFocus({
      nation,
      ownedTerritories: owned,
      wars: ctx.nextWars,
      isHuman,
      gameMode: ctx.gameMode,
      tick: ctx.nextTick,
    });
    if (!step.changed) continue;

    ctx.writeNation(nationId, step.nation);
    if (step.updatedTerritory) {
      ctx.writeTerritory(step.updatedTerritory.id, step.updatedTerritory);
    }

    if (step.completedFocus && nationId === ctx.playerNationId) {
      if (step.triggeredRisk) {
        ctx.sounds.push('DEFEAT');
        ctx.toasts.push(
          `Odak Tamamlandı (${step.completedFocus.title}) · Kriz Riski Tetiklendi: ${step.triggeredRisk.title} (${step.triggeredRisk.summary})`
        );
      } else {
        ctx.sounds.push('TREATY');
        ctx.toasts.push(
          `Ulusal Odak Tamamlandı: ${step.completedFocus.title} (${step.completedFocus.effectSummary})`
        );
      }
    }

    if (step.completedFocus?.geopolitics) {
      const geoRes = resolveCompletedFocusGeopolitics({
        actorNationId: nationId,
        def: step.completedFocus,
        tick: ctx.nextTick,
        gameMode: ctx.gameMode,
        playerNationId: ctx.playerNationId,
        humanNationIds: ctx.humanNationIds,
        nations: ctx.nextNations,
        territories: ctx.nextTerritories,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
        navalFleets: ctx.nextNavalFleets,
      });

      ctx.nextNations = geoRes.nations;
      ctx.nationsCloned = true;
      ctx.nextTerritories = geoRes.territories;
      ctx.territoriesCloned = true;
      ctx.nextRelations = geoRes.relations;
      ctx.nextWars = geoRes.wars;
      ctx.nextNavalFleets = geoRes.navalFleets;
      if (geoRes.shouldPause) ctx.shouldPause = true;

      for (const offer of geoRes.incomingOffers) {
        ctx.enqueueIncomingOffer(offer);
      }
      if (geoRes.warAnnouncements.length > 0) {
        ctx.warAnnouncements.push(...geoRes.warAnnouncements);
      }
      for (const news of geoRes.newsItems) {
        ctx.appendNews(news.title, news.description, news.type);
      }
      for (const msg of geoRes.playerToasts) {
        ctx.toasts.push(msg);
      }
      for (const cue of geoRes.sounds) {
        ctx.sounds.push(cue);
      }

      if (step.completedFocus.geopolitics.territorialDemands?.length) {
        territoriesByOwner = buildTerritoriesByOwner();
      }
    }
  }
}

/**
 * YZ ülkelerinin günlük kredi servisi — yalnızca aktif borcu olan YZ ülkelerini işler.
 */
export function runDailyAiLoanServicingPhase(ctx: TickContext): void {
  const { nextTick } = ctx;
  for (const nationId of Object.keys(ctx.nextNations)) {
    if (ctx.humanNationIdSet.has(nationId)) continue;
    const nation = ctx.nextNations[nationId];
    if (!nation || nation.isEliminated) continue;
    if (!nation.loans || nation.loans.length === 0) continue;

    const result = serviceLoans(nation, nextTick);
    const changed =
      result.paid > 0 ||
      result.closedLoans > 0 ||
      result.defaulted ||
      (result.nation.loans?.length ?? 0) !== nation.loans.length;
    if (!changed && result.shortfall === 0) continue;

    ctx.writeNation(nationId, result.nation);
  }
}

/**
 * Phases 2, 3, and 4 (runs once per completed 24-hour game day).
 */
export function runDailyEconomyAndDiplomacyPhase(ctx: TickContext): void {
  if (!ctx.dayWrapped) return;
  runRegimentRecoveryPhase(ctx);
  runDailyHumanEconomyAndResearchPhase(ctx);
  runDailyIndustrialEquipmentPhase(ctx);
  runDailyNationalFocusPhase(ctx);
  runDailyAiLoanServicingPhase(ctx);
  runDailyProvinceQueuesPhase(ctx);
  runWeeklyAiAndAttritionPhase(ctx);
  runDailyDiplomacyAndAiTurnsPhase(ctx);
  runDailyWarsSupplyAndEventsPhase(ctx);
}
