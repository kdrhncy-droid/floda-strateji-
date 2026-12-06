import type { TickContext } from './tickContext';
import { ensureNationValidCapital } from '../capitalRelocationEngine';
import { evaluateWeeklyVassalGovernanceAndRebellions } from '../vassalGovernanceEngine';
import { evaluateWeeklyAiStraitPolicies } from '../straitPolicyEngine';

/**
 * Weekly Strategy Systems Pass (v1.8.0):
 * 1. Ensures every living nation retains a valid sovereign capital after wars/capitulations.
 * 2. Updates vassal liberty desire, lets AI overlords stabilize restless vassals,
 *    and lets rebellious vassals (>=80% liberty desire) launch Independence Wars.
 * 3. Updates AI strategic strait passage policies (closes straits in wartime, reopens in peace).
 */
export function runWeeklyStrategySystemsPass(ctx: TickContext): void {
  const { nextTick, gameMode, playerNationId } = ctx;

  // 1. Capital validity fallback for living nations
  for (const nation of Object.values(ctx.nextNations)) {
    if (!nation || nation.isEliminated) continue;
    const capCheck = ensureNationValidCapital(nation, ctx.nextTerritories);
    if (capCheck.nation !== nation) {
      ctx.nextNations[nation.id] = capCheck.nation;
    }
    if (capCheck.territoriesChanged) {
      for (const [tid, updated] of Object.entries(capCheck.territoriesChanged)) {
        ctx.writeTerritory(tid, updated);
      }
    }
  }

  // 2. Vassal liberty desire, AI stabilization & Independence Wars
  const vassalRes = evaluateWeeklyVassalGovernanceAndRebellions({
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
    newsEvents: ctx.nextNewsEvents,
    playerNationId,
    currentTick: nextTick,
    gameMode,
  });
  if (vassalRes.changed) {
    ctx.nextNations = vassalRes.nations;
    ctx.nextRelations = vassalRes.relations;
    ctx.nextWars = vassalRes.wars;
    ctx.nextNewsEvents = vassalRes.newsEvents;
  }

  // 3. AI Strait passage policies & per-nation access permissions
  const straitRes = evaluateWeeklyAiStraitPolicies({
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
    playerNationId,
  });
  if (straitRes.changed) {
    ctx.nextNations = straitRes.nations;
  }
}
