import type { ProvinceArmyStack, Territory, UnitComposition } from '../../types/game';

import {
  RETREAT_MONTHLY_MANPOWER_PACE_MULT,
  applyRegimentRecoveryDay,
} from '../core/armyRetreatHelpers';
import { fitUnitsToTargetTroops, getProvinceOwnArmies } from '../core/separateArmiesHelpers';
import { addUnitCompositions } from '../core/unitHelpers';
import { calculateNationEconomy } from '../simulationEngine';
import type { TickContext } from './tickContext';

/**
 * v1.7.0 — AoH3 İnsan Gücüyle Alay Toparlanması (daily pass)
 *
 * Retreating stacks finish their march home first; only once stationed safely on
 * friendly homeland provinces (`ownArmies`) do recovering stacks (`recoverTargetTroops`)
 * slowly refill from the nation's monthly manpower rate and manpower pool up to 55–60%
 * of their pre-battle strength.
 */
export function runRegimentRecoveryPhase(ctx: TickContext): void {
  if (!ctx.dayWrapped) return;

  const manpowerSpentByNation = new Map<string, number>();
  const dailyManpowerByNation = new Map<string, number>();
  const dailyBudgetRemainingByNation = new Map<string, number>();

  const ensureNationRates = (nationId: string): { dailyManpower: number; budgetRemaining: number } => {
    let dailyMp = dailyManpowerByNation.get(nationId);
    if (dailyMp === undefined) {
      const nat = ctx.nextNations[nationId];
      if (!nat || nat.isEliminated) {
        dailyMp = 0;
        dailyManpowerByNation.set(nationId, 0);
        dailyBudgetRemainingByNation.set(nationId, 0);
      } else {
        const econ = calculateNationEconomy(
          nat,
          ctx.nextTerritories,
          ctx.nextNations,
          ctx.nextRelations,
          ctx.nextMovements,
          ctx.nextWars,
          ctx.gameMode,
          ctx.nextSeaArmies,
          {
            tick: ctx.nextTick,
            campaignDifficulty: ctx.campaignDifficulty,
            isPlayer: ctx.humanNationIdSet.has(nationId),
            navalFleets: ctx.nextNavalFleets,
          }
        );
        dailyMp = Math.max(0, econ.dailyManpower || 0);
        dailyManpowerByNation.set(nationId, dailyMp);
        const budget =
          dailyMp > 0
            ? Math.max(1, Math.round(dailyMp * RETREAT_MONTHLY_MANPOWER_PACE_MULT))
            : Math.max(0, Math.floor((nat.manpower || 0) * 0.005));
        dailyBudgetRemainingByNation.set(nationId, budget);
      }
    }
    return {
      dailyManpower: dailyMp,
      budgetRemaining: dailyBudgetRemainingByNation.get(nationId) ?? 0,
    };
  };

  const spendManpower = (nationId: string, amount: number) => {
    if (amount <= 0) return;
    manpowerSpentByNation.set(nationId, (manpowerSpentByNation.get(nationId) ?? 0) + amount);
    const curBudget = dailyBudgetRemainingByNation.get(nationId) ?? 0;
    dailyBudgetRemainingByNation.set(nationId, Math.max(0, curBudget - amount));
  };

  // Each recovery sees only manpower not already consumed by earlier stacks.
  const availableNation = (nationId: string) => {
    const nation = ctx.nextNations[nationId];
    if (!nation) return undefined;
    const remaining = Math.max(0, nation.manpower - (manpowerSpentByNation.get(nationId) ?? 0));
    return { ...nation, manpower: remaining };
  };

  // Do not refill a stack while still marching, engaged, besieged, or rebel-held.
  const battleTerritories = new Set(ctx.nextBattles.map((b) => b.territoryId));
  // Regrouping stacks stationed safely on homeland/friendly owned provinces
  for (const terr of Object.values(ctx.nextTerritories)) {
    if (!terr || terr.siege || terr.rebelHeld || battleTerritories.has(terr.id) || !Array.isArray(terr.ownArmies) || terr.ownArmies.length === 0) continue;
    if (!terr.ownArmies.some((st) => (st.recoverTargetTroops ?? 0) > st.troops)) continue;

    let changed = false;
    let anyReached = false;
    const nextStacks: ProvinceArmyStack[] = getProvinceOwnArmies(terr).map((st) => {
      const target = st.recoverTargetTroops ?? 0;
      if (target <= st.troops) return st;
      const { dailyManpower, budgetRemaining } = ensureNationRates(terr.ownerId);
      const res = applyRegimentRecoveryDay({
        troops: st.troops,
        units: st.units,
        recoverTarget: target,
        nation: availableNation(terr.ownerId),
        dailyManpower,
        dailyBudgetRemaining: budgetRemaining,
      });
      if (!res.recovered) return st;
      changed = true;
      spendManpower(terr.ownerId, res.consumedManpower);
      const reached = res.troops >= target;
      if (reached) anyReached = true;
      const { recoverTargetTroops: _drop, name: prevName, ...rest } = st;
      void _drop;
      const keepName =
        prevName && !(reached && prevName === 'Ricat Alayı') ? prevName : undefined;
      return {
        ...rest,
        ...(keepName ? { name: keepName } : {}),
        troops: res.troops,
        units: fitUnitsToTargetTroops(res.units, res.troops),
        ...(reached ? {} : { recoverTargetTroops: target }),
      };
    });
    if (!changed) continue;

    const nextGarrison = nextStacks.reduce((sum, st) => sum + st.troops, 0);
    const nextUnits = nextStacks.reduce<UnitComposition>(
      (acc, st) => addUnitCompositions(acc, st.units),
      { infantry: 0, armor: 0, airDrone: 0 }
    );
    const updated: Territory = {
      ...terr,
      garrison: nextGarrison,
      units: nextUnits,
      ownArmies: nextStacks,
    };
    ctx.writeTerritory(terr.id, updated);
    if (terr.ownerId === ctx.playerNationId && anyReached) {
      ctx.toasts.push(
        `Alay toparlanması tamamlandı: ${terr.name} garnizonu insan gücüyle ${(nextGarrison / 1000).toFixed(1)}B askere ulaştı.`
      );
    }
  }

  // Deduct the consumed manpower once per nation
  for (const [nationId, spent] of manpowerSpentByNation) {
    const nat = ctx.nextNations[nationId];
    if (!nat) continue;
    ctx.writeNation(nationId, {
      ...nat,
      manpower: Math.max(0, Math.round(nat.manpower - spent)),
    });
  }
}
