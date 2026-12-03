import type {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  Territory,
} from '../../types/game';
import { findArmyRouteAStar } from '../pathfindingEngine';
import { isRebelHeld } from '../core/rebelHelpers';
import { scaleUnitComp } from './aiSharedUtils';

/**
 * v1.7.0 Ülkesiz / Barışsız İsyan — AI suppression dispatch.
 *
 * Every AI sovereign that has lost a province to insurgents sends its nearest strong garrison to
 * retake it. No war declaration is needed: the arrival starts a suppression siege (see
 * `movementTickPhase`), exactly like a human player marching into the rebel-held province.
 */
export function evaluateRebelSuppressionAi(params: {
  nextTick: number;
  humanNationIds: string[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  battles: ActiveBattle[];
  maxActionsPerPass?: number;
}): {
  updatedTerritories: Record<string, Territory>;
  newMovements: ArmyMovement[];
} | null {
  const {
    nextTick,
    humanNationIds,
    nations,
    territories,
    relations,
    wars,
    movements,
    battles,
    maxActionsPerPass = 6,
  } = params;

  const humanSet = new Set(humanNationIds.filter(Boolean));
  const nextTerrs: Record<string, Territory> = { ...territories };
  const newMovements: ArmyMovement[] = [];
  if (!Object.values(nextTerrs).some(isRebelHeld)) return null;

  const ownedByNation = new Map<string, Territory[]>();
  const rebelByNation = new Map<string, Territory[]>();
  for (const t of Object.values(nextTerrs)) {
    if (!t) continue;
    if (isRebelHeld(t)) {
      const list = rebelByNation.get(t.ownerId) ?? [];
      list.push(t);
      rebelByNation.set(t.ownerId, list);
    } else {
      const list = ownedByNation.get(t.ownerId) ?? [];
      list.push(t);
      ownedByNation.set(t.ownerId, list);
    }
  }

  const dist = (a: Territory, b: Territory) =>
    Math.hypot((a.centroid?.[0] ?? 0) - (b.centroid?.[0] ?? 0), (a.centroid?.[1] ?? 0) - (b.centroid?.[1] ?? 0));
  const marchingFrom = new Set<string>();

  for (const [ownerId, rebelProvs] of rebelByNation) {
    if (newMovements.length >= maxActionsPerPass) break;
    if (humanSet.has(ownerId)) continue;
    const nation = nations[ownerId];
    if (!nation || nation.isEliminated) continue;
    const owned = ownedByNation.get(ownerId) ?? [];

    for (const rebelProv of rebelProvs) {
      if (newMovements.length >= maxActionsPerPass) break;
      // Already being dealt with?
      if (rebelProv.siege?.attackerId === ownerId) continue;
      if (battles.some((b) => b.territoryId === rebelProv.id && b.attackerId === ownerId)) continue;
      if (
        movements.some(
          (m) =>
            m.ownerId === ownerId &&
            (m.toTerritoryId === rebelProv.id || m.finalDestinationId === rebelProv.id)
        )
      ) {
        continue;
      }
      const requiredTroops = Math.max(6000, Math.round(rebelProv.garrison * 1.45) + 1500);
      const donor = owned
        .filter(
          (p) =>
            p.id !== rebelProv.id &&
            !p.siege &&
            !p.isOccupied &&
            p.garrison >= requiredTroops &&
            !marchingFrom.has(`${ownerId}|${p.id}`)
        )
        .sort((a, b) => {
          const da = dist(a, rebelProv);
          const db = dist(b, rebelProv);
          return da - db || b.garrison - a.garrison;
        })[0];
      if (!donor) continue;

      const route = findArmyRouteAStar({
        fromId: donor.id,
        toId: rebelProv.id,
        moverNationId: ownerId,
        territories: nextTerrs,
        nations,
        relations,
        wars,
      });
      if (!route.reachable || route.hops.length === 0) continue;

      const liveDonor = nextTerrs[donor.id] ?? donor;
      const sendTroops = Math.min(
        liveDonor.garrison - 1500,
        Math.max(requiredTroops, Math.round(liveDonor.garrison * 0.65))
      );
      if (sendTroops < 2500) continue;
      const sendRatio = sendTroops / Math.max(1, liveDonor.garrison);
      nextTerrs[donor.id] = {
        ...liveDonor,
        garrison: liveDonor.garrison - sendTroops,
        units: scaleUnitComp(liveDonor.units, 1 - sendRatio),
      };
      marchingFrom.add(`${ownerId}|${donor.id}`);
      newMovements.push({
        id: `ai_rebel_suppress_${nextTick}_${rebelProv.id}`,
        ownerId,
        fromTerritoryId: donor.id,
        toTerritoryId: route.hops[0],
        finalDestinationId: rebelProv.id,
        routeQueue: route.hops.slice(1),
        troops: sendTroops,
        units: scaleUnitComp(liveDonor.units, sendRatio),
        progress: 0,
        isAttack: true,
      });
    }
  }

  if (newMovements.length === 0) return null;
  return { updatedTerritories: nextTerrs, newMovements };
}
