import type { ArmyMovement, ProvinceArmyStack, Territory, UnitComposition } from '../../types/game';

import { applyRegimentRecoveryDay } from '../core/armyRetreatHelpers';
import { fitUnitsToTargetTroops, getProvinceOwnArmies } from '../core/separateArmiesHelpers';
import { addUnitCompositions } from '../core/unitHelpers';
import type { TickContext } from './tickContext';

/**
 * v1.7.0 — AoH3 İnsan Gücüyle Alay Toparlanması (daily pass)
 *
 * Retreating armies (in transit) and regrouping stacks stationed at home (`recoverTargetTroops`)
 * refill from the owner's Manpower pool every day until they reach 55–60% of their pre-battle
 * strength. A stack that marches out again simply keeps its current size (marker is dropped by
 * the movement deduction), so recovery never follows an army back to the front.
 */
export function runRegimentRecoveryPhase(ctx: TickContext): void {
  if (!ctx.dayWrapped) return;

  const manpowerSpentByNation = new Map<string, number>();
  const spendManpower = (nationId: string, amount: number) => {
    if (amount <= 0) return;
    manpowerSpentByNation.set(nationId, (manpowerSpentByNation.get(nationId) ?? 0) + amount);
  };

  // Each recovery sees only manpower not already consumed by earlier stacks.
  const availableNation = (nationId: string) => {
    const nation = ctx.nextNations[nationId];
    if (!nation) return undefined;
    const remaining = Math.max(0, nation.manpower - (manpowerSpentByNation.get(nationId) ?? 0));
    return { ...nation, manpower: remaining };
  };

  // 1. Retreating stacks still on the road
  const nextMovements: ArmyMovement[] = [];
  let movementsChanged = false;
  for (const mv of ctx.nextMovements) {
    if (!mv.isRetreating || !mv.retreatRecoverTarget || mv.retreatRecoverTarget <= mv.troops) {
      nextMovements.push(mv);
      continue;
    }
    const res = applyRegimentRecoveryDay({
      troops: mv.troops,
      units: mv.units,
      recoverTarget: mv.retreatRecoverTarget,
      nation: availableNation(mv.ownerId),
    });
    if (!res.recovered) {
      nextMovements.push(mv);
      continue;
    }
    movementsChanged = true;
    spendManpower(mv.ownerId, res.consumedManpower);
    nextMovements.push({ ...mv, troops: res.troops, units: res.units });
  }
  if (movementsChanged) ctx.nextMovements = nextMovements;

  // Do not refill a stack that is still engaged, besieged, or rebel-held.
  const battleTerritories = new Set(ctx.nextBattles.map((b) => b.territoryId));
  // 2. Regrouping stacks stationed in own provinces
  for (const terr of Object.values(ctx.nextTerritories)) {
    if (!terr || terr.siege || terr.rebelHeld || battleTerritories.has(terr.id) || !Array.isArray(terr.ownArmies) || terr.ownArmies.length === 0) continue;
    if (!terr.ownArmies.some((st) => (st.recoverTargetTroops ?? 0) > st.troops)) continue;

    let changed = false;
    let anyReached = false;
    const nextStacks: ProvinceArmyStack[] = getProvinceOwnArmies(terr).map((st) => {
      const target = st.recoverTargetTroops ?? 0;
      if (target <= st.troops) return st;
      const res = applyRegimentRecoveryDay({
        troops: st.troops,
        units: st.units,
        recoverTarget: target,
        nation: availableNation(terr.ownerId),
      });
      if (!res.recovered) return st;
      changed = true;
      spendManpower(terr.ownerId, res.consumedManpower);
      const reached = res.troops >= target;
      if (reached) anyReached = true;
      const { recoverTargetTroops: _drop, ...rest } = st;
      void _drop;
      return {
        ...rest,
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

  // 3. Deduct the consumed manpower once per nation
  for (const [nationId, spent] of manpowerSpentByNation) {
    const nat = ctx.nextNations[nationId];
    if (!nat) continue;
    ctx.writeNation(nationId, {
      ...nat,
      manpower: Math.max(0, Math.round(nat.manpower - spent)),
    });
  }
}
