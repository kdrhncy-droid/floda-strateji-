import type { Territory } from '../../types/game';
import { serviceLoans } from '../loanEngine';
import { advanceNationDailyEquipment } from '../industrialEquipmentEngine';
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
    });
    if (!result.changed) continue;

    ctx.writeNation(nationId, {
      ...nation,
      equipmentLight: result.equipmentLight,
      equipmentHeavy: result.equipmentHeavy,
      militaryFactoryShare: result.militaryFactoryShare,
    });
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
  runDailyAiLoanServicingPhase(ctx);
  runDailyProvinceQueuesPhase(ctx);
  runWeeklyAiAndAttritionPhase(ctx);
  runDailyDiplomacyAndAiTurnsPhase(ctx);
  runDailyWarsSupplyAndEventsPhase(ctx);
}
