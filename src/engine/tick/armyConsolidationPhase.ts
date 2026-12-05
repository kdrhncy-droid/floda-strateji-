import { runArmyConsolidationAI } from '../ai/armyConsolidationAI';
import type { TickContext } from './tickContext';

/**
 * AoH3 tarzı "Ana Ordu + Otomatik Birleşme" fazı.
 *
 * AI karar döngüsünün (günlük AI turu) en başında çalışır: önce aynı eyaletteki sade ordular
 * birleştirilir, sonra dağınık küçük ordular en yakın Ana Ordu'ya `MERGING` niyetiyle yürütülür.
 * Böylece savaş AI'ı eyaletleri 0.1 / 0.2 / 0.5'lik artıklarla doldurmaz; kararlarını
 * bütünleşmiş ordular üzerinden verir.
 *
 * Maliyet: günde bir tarama; ağır yol bulma yalnızca gerçekten dağınık ordusu olan ülkeler için
 * ve ülke başına en fazla `AI_MAX_MERGE_ORDERS_PER_NATION` emirle sınırlıdır.
 */
export function runArmyConsolidationPhase(ctx: TickContext): void {
  const { nextTick } = ctx;

  const battleTerritoryIds = new Set(
    ctx.nextBattles.filter((battle) => battle?.territoryId).map((battle) => battle.territoryId)
  );

  const result = runArmyConsolidationAI({
    tick: nextTick,
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    movements: ctx.nextMovements,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
    navalFleets: ctx.nextNavalFleets,
    humanNationIds: ctx.humanNationIdSet,
    battleTerritoryIds,
  });

  if (!result.changed) return;

  if (result.updatedTerritories !== ctx.nextTerritories) {
    ctx.nextTerritories = result.updatedTerritories;
    ctx.territoriesCloned = true;
  }
  if (result.newMovements.length > 0) {
    ctx.nextMovements = [...ctx.nextMovements, ...result.newMovements];
  }
}
