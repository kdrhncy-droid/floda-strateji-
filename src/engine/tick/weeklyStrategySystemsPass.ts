import type { TickContext } from './tickContext';
import { ensureNationValidCapital } from '../capitalRelocationEngine';
import { evaluateWeeklyVassalGovernanceAndRebellions } from '../vassalGovernanceEngine';
import { evaluateWeeklyAiStraitPolicies } from '../straitPolicyEngine';
import { evaluateWeeklyGreatCanalEvents } from '../canalEventsEngine';
import { evaluateWeeklyRefugeeFlows } from '../refugeeFlowEngine';

/**
 * Weekly Strategy Systems Pass:
 * 1. Ensures every living nation retains a valid sovereign capital after wars/capitulations.
 * 2. Updates vassal liberty desire, lets AI overlords stabilize restless vassals,
 *    and lets rebellious vassals (>=80% liberty desire) launch Independence Wars.
 * 3. Updates AI strategic strait passage policies (closes straits in wartime, reopens in peace).
 * 4. Evaluates Great Canals (Suez 1869, Kiel 1895, Panama 1914) opening events & transit tolls.
 * 5. Simulates wartime refugee flows from besieged/occupied provinces to peaceful neighbors.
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

  // 4. Great Canals (Suez 1869, Kiel 1895, Panama 1914) opening headlines & weekly transit toll
  const canalRes = evaluateWeeklyGreatCanalEvents({
    territories: ctx.nextTerritories,
    nations: ctx.nextNations,
    tick: nextTick,
    gameMode,
    playerNationId,
  });
  for (const [nid, updated] of Object.entries(canalRes.changedNations)) {
    ctx.writeNation(nid, updated);
  }
  for (const item of canalRes.newsItems) {
    ctx.appendNews(item.title, item.description, item.type);
  }
  for (const msg of canalRes.playerToasts) {
    ctx.toasts.push(msg);
  }

  // 5. Wartime Refugee Flows from besieged/occupied provinces to neighboring peaceful territories
  const refugeeRes = evaluateWeeklyRefugeeFlows({
    territories: ctx.nextTerritories,
    nations: ctx.nextNations,
    wars: ctx.nextWars,
    tick: nextTick,
    playerNationId,
  });
  for (const [tid, updated] of Object.entries(refugeeRes.changedTerritories)) {
    ctx.writeTerritory(tid, updated);
  }
  for (const [nid, updated] of Object.entries(refugeeRes.changedNations)) {
    ctx.writeNation(nid, updated);
  }
  for (const item of refugeeRes.newsItems) {
    ctx.appendNews(item.title, item.description, item.type);
  }
  for (const msg of refugeeRes.playerToasts) {
    ctx.toasts.push(msg);
  }
}
