import {
  redirectAiSiegeRelief,
  repairAiMarchRoutes,
} from '../../ai/armyConsolidation';
import { evaluateWartimeAiOperations } from '../../aiAndRebellionEngine';
import { evaluatePlayerAiCommander } from '../../playerAiCommander';
import type { TickContext } from '../tickContext';

/**
 * Phase 1C: Mid-day (14:00) and daily wartime tactical AI + Player AI Commander operations.
 */
export function runWartimeTacticalAiPhase(ctx: TickContext): void {
  const {
    input,
    prevHour,
    nextHour,
    dayWrapped,
    nextTick,
    playerNationId,
    settings,
  } = ctx;

  // At 5x speed (+12h/tick), run enemy wartime AI on bounded full-day cadence;
  // Realistic mode scans slightly more frequently and covers more active fronts without harming FPS.
  const crossedMidDay = !dayWrapped && prevHour < 14 && nextHour >= 14;
  const isMaxSpeed = input.speed === 5;
  const isRealisticAi =
    ctx.campaignDifficulty === 'REALISTIC' ||
    settings.aiAggressiveness === 'REALISTIC';
  const maxSpeedMod = isRealisticAi ? 2 : 4;
  const shouldRunWartimeAi =
    ctx.nextWars.length > 0 &&
    ((dayWrapped && (!isMaxSpeed || nextTick % maxSpeedMod === 0)) ||
      (crossedMidDay && !isMaxSpeed));

  if (!(dayWrapped || crossedMidDay)) return;

  if (shouldRunWartimeAi) {
    const humanNationIds = [playerNationId, ...(ctx.humanNationIds || [])];
    ctx.nextMovements = redirectAiSiegeRelief({
      movements: ctx.nextMovements,
      territories: ctx.nextTerritories,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      navalFleets: ctx.nextNavalFleets,
      humanNationIds,
    });
    ctx.nextMovements = repairAiMarchRoutes({
      movements: ctx.nextMovements,
      territories: ctx.nextTerritories,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      navalFleets: ctx.nextNavalFleets,
      humanNationIds,
    });

    const wartimeAi = evaluateWartimeAiOperations({
      nextTick,
      playerNationId,
      humanNationIds: ctx.humanNationIds,
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      battles: ctx.nextBattles,
      movements: ctx.nextMovements,
      seaArmies: ctx.nextSeaArmies,
      navalFleets: ctx.nextNavalFleets,
      aiAggressiveness: settings.aiAggressiveness,
      campaignDifficulty: ctx.campaignDifficulty,
      gameMode: input.gameMode,
      maxActionsPerPass: isMaxSpeed
        ? isRealisticAi
          ? 6
          : 4
        : dayWrapped
        ? isRealisticAi
          ? 7
          : 6
        : 4,
      // At 5x speed the pass already runs on full-day boundaries; keep a bounded scan cap
      // while giving Realistic mode slightly wider theater coverage.
      maxActorsScanned: isMaxSpeed ? (isRealisticAi ? 10 : 6) : undefined,
      hasActiveIncomingOffer: ctx.nextIncomingOffers.length >= 6,
    });

    if (wartimeAi) {
      ctx.nextNations = wartimeAi.updatedNations;
      ctx.nationsCloned = true;
      ctx.nextTerritories = wartimeAi.updatedTerritories;
      ctx.territoriesCloned = true;
      if (wartimeAi.updatedRelations) {
        ctx.nextRelations = wartimeAi.updatedRelations;
      }
      if (wartimeAi.incomingOffer) {
        if (ctx.enqueueIncomingOffer(wartimeAi.incomingOffer)) {
          ctx.sounds.push('TREATY');
        }
      }
      if (wartimeAi.newMovements.length > 0) {
        ctx.nextMovements = [...ctx.nextMovements, ...wartimeAi.newMovements];
      }
      for (const item of wartimeAi.newsItems) {
        ctx.appendNews(item.title, item.description, item.type);
      }
      if (wartimeAi.playerAlerts.length > 0) {
        ctx.sounds.push('MARCH');
        ctx.toasts.push(...wartimeAi.playerAlerts);
      }
    }
  }

  // Run Player AI Commander on both full day transition and mid-day (14:00) during war,
  // and once per full day in peacetime so scattered 0.2K remnants & peacetime rebellions are handled.
  const shouldRunPlayerCommander =
    Boolean(input.aiCommanderEnabled) &&
    (ctx.nextWars.length > 0 ? dayWrapped || crossedMidDay : dayWrapped);

  if (shouldRunPlayerCommander) {
    const playerAiRes = evaluatePlayerAiCommander({
      tick: nextTick,
      playerNationId,
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      battles: ctx.nextBattles,
      navalBattles: ctx.nextNavalBattles,
      movements: ctx.nextMovements,
      seaArmies: ctx.nextSeaArmies,
      navalFleets: ctx.nextNavalFleets,
      stance: input.aiCommanderStance || 'BALANCED',
      scope: input.aiCommanderScope || 'BOTH',
    });
    if (playerAiRes) {
      if (playerAiRes.updatedTerritories !== ctx.nextTerritories) {
        ctx.nextTerritories = playerAiRes.updatedTerritories;
        ctx.territoriesCloned = true;
      }
      if (playerAiRes.updatedSeaArmies) {
        ctx.nextSeaArmies = playerAiRes.updatedSeaArmies;
      }
      if (playerAiRes.newMovements.length > 0) {
        ctx.nextMovements = [...ctx.nextMovements, ...playerAiRes.newMovements];
      }
      if (playerAiRes.updatedNavalFleets) {
        ctx.nextNavalFleets = playerAiRes.updatedNavalFleets;
      }
    }
  }
}
