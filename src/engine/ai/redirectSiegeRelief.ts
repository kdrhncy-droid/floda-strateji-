import type { ActiveWar, ArmyMovement, DiplomaticRelation, Nation, NavalFleet, Territory } from '../../types/game';
import { isAtWar } from '../core/diplomacyHelpers';
import { redirectMarchingArmy } from '../actions/redirectMarchingArmy';

/** Redirect at most one already-marching AI army to each endangered homeland siege. */
export function redirectAiSiegeRelief(p: {
  movements: ArmyMovement[]; territories: Record<string, Territory>; nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>; wars: ActiveWar[]; navalFleets: NavalFleet[]; humanNationIds: string[];
}): ArmyMovement[] {
  let result = p.movements;
  for (const target of Object.values(p.territories)) {
    const siege = target.siege;
    if (!siege || siege.attackerTroops <= 0 || p.humanNationIds.includes(target.ownerId) || !isAtWar(p.wars, target.ownerId, siege.attackerId)) continue;
    if (result.some(m => m.ownerId === target.ownerId && (m.finalDestinationId || m.toTerritoryId) === target.id)) continue;
    const candidates = result.filter(m =>
      m.ownerId === target.ownerId && !m.isNaval && !m.isRetreating && !m.aiMergeIntent &&
      m.troops >= Math.max(351, Math.ceil(siege.attackerTroops * 0.8)) &&
      (p.territories[m.toTerritoryId]?.neighbors.includes(target.id) ||
        p.territories[m.fromTerritoryId]?.neighbors.includes(target.id))
    );
    for (const movement of candidates) {
      const redirected = redirectMarchingArmy({ ...p, movement, ownerId: target.ownerId, targetId: target.id }).movement;
      if (!redirected) continue;
      result = result.map(m => m.id === movement.id ? redirected : m);
      break;
    }
  }
  return result;
}
