import type { ActiveWar, ArmyMovement, DiplomaticRelation, Nation, NavalFleet, Territory } from '../../types/game';
import { redirectMarchingArmy } from '../actions/redirectMarchingArmy';
import { classifyTerritoryTraversal } from '../pathfindingEngine';

/** Replan blocked queued routes for AI armies without changing their objective or declaring war. */
export function repairAiMarchRoutes(p: {
  movements: ArmyMovement[]; territories: Record<string, Territory>; nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>; wars: ActiveWar[]; navalFleets: NavalFleet[]; humanNationIds: string[];
}): ArmyMovement[] {
  const humans = new Set(p.humanNationIds);
  let attempts = 0;
  let changed = false;
  const movements = p.movements.map(m => {
    const nextId = m.routeQueue?.[0];
    const destination = m.finalDestinationId;
    if (attempts >= 8 || humans.has(m.ownerId) || m.isRetreating || m.isNaval || m.aiMergeIntent || !nextId || !destination) return m;
    const current = p.territories[m.toTerritoryId];
    const next = p.territories[nextId];
    if (!current) return m;
    const access = next && classifyTerritoryTraversal({ terr: next, toId: destination, moverNationId: m.ownerId, nations: p.nations, relations: p.relations, wars: p.wars, allowTargetWarDeclaration: false });
    const invalidAccess = !next || access === 'BLOCKED' || (nextId !== destination && access !== 'FRIENDLY_PASS');
    // Non-neighbor hops can represent legitimate sea routes; leave those to the movement engine.
    if (!invalidAccess) return m;
    attempts++;
    const repaired = redirectMarchingArmy({ ...p, movement: m, ownerId: m.ownerId, targetId: destination }).movement;
    if (!repaired) return m;
    changed = true;
    return repaired;
  });
  return changed ? movements : p.movements;
}
