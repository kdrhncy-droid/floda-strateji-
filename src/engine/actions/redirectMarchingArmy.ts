import type { ActiveWar, ArmyMovement, DiplomaticRelation, Nation, NavalFleet, Territory } from '../../types/game';
import { classifyTerritoryTraversal, findArmyRouteAStar } from '../pathfindingEngine';

/** Change only the route after the current leg. Never teleport or interrupt a retreat. */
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
  if (classifyTerritoryTraversal({ terr: current, toId: current.id, moverNationId: ownerId, nations, relations, wars, allowTargetWarDeclaration: false }) !== 'FRIENDLY_PASS') return { error: 'Ordu mevcut düşman hedefe ulaşmadan rota değiştirilemez.' };
  const route = findArmyRouteAStar({ fromId: current.id, toId: targetId, moverNationId: ownerId, territories, nations, relations, wars, navalFleets, allowTargetWarDeclaration: false });
  if (!route.reachable) return { error: route.blockedReason || 'Bu hedefe izin verilen kara rotası yok.' };
  return { movement: { ...mv, routeQueue: route.hops, finalDestinationId: targetId, mergeOnArrival: false, aiConsolidateSmallOnArrival: false, aiConsolidateOnArrival: undefined } };
}
