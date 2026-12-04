import type { ActiveWar, ArmyMovement, DiplomaticRelation, Nation, NavalFleet, Territory } from '../../types/game';
import { classifyTerritoryTraversal, findArmyRouteAStar } from '../pathfindingEngine';

/** A naval crossing can queue a land route only when its current leg ends in a province. */
export function isNavalLandingMovement(mv: ArmyMovement): boolean {
  return Boolean(mv.isNaval && !mv.targetSeaArmyId && (!mv.toCoords || mv.expeditionWaypoints));
}

/** Keep the current sea leg; a naval order takes effect only after a safe landing. */
export function redirectMarchingArmy(params: {
  movement: ArmyMovement; ownerId: string; targetId: string;
  territories: Record<string, Territory>; nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>; wars: ActiveWar[]; navalFleets?: NavalFleet[];
}): { movement?: ArmyMovement; error?: string } {
  const { movement: mv, ownerId, targetId, territories, nations, relations, wars, navalFleets } = params;
  if (mv.ownerId !== ownerId || mv.troops <= 0 || mv.isRetreating || (mv.isNaval && !isNavalLandingMovement(mv))) return { error: 'Bu orduya yeni rota verilemez.' };
  const current = territories[mv.toTerritoryId];
  if (!current || !territories[targetId]) return { error: 'Eyalet bulunamadı.' };
  if (targetId === mv.toTerritoryId) return { movement: { ...mv, routeQueue: [], finalDestinationId: targetId, mergeOnArrival: false, aiConsolidateSmallOnArrival: false, aiConsolidateOnArrival: undefined } };
  const access = (terr: Territory) => classifyTerritoryTraversal({ terr, toId: terr.id, moverNationId: ownerId, nations, relations, wars, allowTargetWarDeclaration: false });
  const routeFrom = (fromId: string, toId: string) => findArmyRouteAStar({ fromId, toId, moverNationId: ownerId, territories, nations, relations, wars, navalFleets, allowTargetWarDeclaration: false });
  const forward = access(current) === 'FRIENDLY_PASS' ? routeFrom(current.id, targetId) : null;
  if (mv.isNaval) {
    if (!forward?.reachable) return { error: forward?.blockedReason || 'Çıkarmadan sonra bu hedefe güvenli kara rotası yok.' };
    let previous = current;
    for (const hop of forward.hops) {
      if (!previous.neighbors.includes(hop) || !territories[hop]) return { error: 'Çıkarmadan sonra yalnızca kara rotası seçilebilir.' };
      previous = territories[hop];
    }
    return { movement: { ...mv, routeQueue: forward.hops, finalDestinationId: targetId, mergeOnArrival: false, aiConsolidateSmallOnArrival: false, aiConsolidateOnArrival: undefined } };
  }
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
