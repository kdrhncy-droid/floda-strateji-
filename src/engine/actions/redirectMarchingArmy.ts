import type { ActiveWar, ArmyMovement, DiplomaticRelation, Nation, NavalFleet, Territory } from '../../types/game';
import { classifyTerritoryTraversal, findArmyRouteAStar } from '../pathfindingEngine';

/** Redirect a land march without changing its physical position or interrupting a retreat. */
export function redirectMarchingArmy(params: {
  movement: ArmyMovement; ownerId: string; targetId: string;
  territories: Record<string, Territory>; nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>; wars: ActiveWar[]; navalFleets?: NavalFleet[];
}): { movement?: ArmyMovement; error?: string } {
  const { movement: mv, ownerId, targetId, territories, nations, relations, wars, navalFleets } = params;
  if (mv.ownerId !== ownerId || mv.troops <= 0 || mv.isNaval || mv.isRetreating) return { error: 'Bu orduya yeni rota verilemez.' };
  const current = territories[mv.toTerritoryId];
  if (!current || !territories[targetId]) return { error: 'Eyalet bulunamadı.' };
  if (targetId === mv.toTerritoryId) return { movement: { ...mv, routeQueue: [], finalDestinationId: targetId, mergeOnArrival: false, aiConsolidateSmallOnArrival: false, aiConsolidateOnArrival: undefined } };
  const access = (terr: Territory) => classifyTerritoryTraversal({ terr, toId: terr.id, moverNationId: ownerId, nations, relations, wars, allowTargetWarDeclaration: false });
  const routeFrom = (fromId: string, toId: string) => findArmyRouteAStar({ fromId, toId, moverNationId: ownerId, territories, nations, relations, wars, navalFleets, allowTargetWarDeclaration: false });
  const forward = access(current) === 'FRIENDLY_PASS' ? routeFrom(current.id, targetId) : null;
  const origin = territories[mv.fromTerritoryId];
  const reverseEdge = origin && current.neighbors.includes(origin.id)
    ? routeFrom(current.id, origin.id) : null;
  const canReverse = origin && origin.id !== current.id && !mv.fromCoords && !mv.toCoords &&
    access(origin) === 'FRIENDLY_PASS' && reverseEdge?.reachable &&
    reverseEdge.hops.length === 1 && reverseEdge.hops[0] === origin.id;
  const backwards = canReverse && targetId !== origin.id ? routeFrom(origin.id, targetId) : null;
  const shouldReverse = Boolean(canReverse &&
    (targetId === origin!.id || (!forward?.reachable && backwards?.reachable) ||
      (forward?.reachable && forward.hops[0] === origin!.id && backwards?.reachable)));
  if (shouldReverse) {
    return { movement: {
      ...mv, fromTerritoryId: current.id, toTerritoryId: origin!.id,
      progress: 100 - Math.max(0, Math.min(100, mv.progress)), isAttack: false,
      routeQueue: backwards?.hops ?? [], finalDestinationId: targetId,
      mergeOnArrival: false, aiConsolidateSmallOnArrival: false, aiConsolidateOnArrival: undefined,
    } };
  }
  if (!forward?.reachable) return { error: forward?.blockedReason || 'Bu hedefe izin verilen kara rotası yok.' };
  return { movement: { ...mv, routeQueue: forward.hops, finalDestinationId: targetId, mergeOnArrival: false, aiConsolidateSmallOnArrival: false, aiConsolidateOnArrival: undefined } };
}
