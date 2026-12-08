import type {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory,
} from '../../types/game';
import { isAtWar } from '../core/diplomacyHelpers';
import { redirectMarchingArmy } from '../actions/redirectMarchingArmy';
import { classifyTerritoryTraversal } from '../pathfindingEngine';

/** Soft target, not a hard cap: defending separate provinces remains possible. */
export const AI_ARMY_SOFT_TARGET = 10;

export function countAiLandArmies(ownerId: string, territories: Iterable<Territory>, movements: ArmyMovement[] = []): number {
  let count = movements.filter((m) => m.ownerId === ownerId && !m.isNaval && m.troops > 0).length;
  for (const t of territories) {
    if (t.ownerId === ownerId && !t.rebelHeld && t.garrison > 0) {
      count += t.ownArmies?.length || 1;
    }
    count += (t.stationedArmies || []).filter((s) => s.ownerId === ownerId && s.troops > 0).length;
  }
  return count;
}

export function isSimpleAiStack(stack: NonNullable<Territory['ownArmies']>[number]): boolean {
  return !stack.name && !stack.donorNationId && !stack.techMultiplierOverride &&
    !stack.modernizedTierOverride && !stack.recoverTargetTroops;
}

export function isAiMergeableStack(
  stack: NonNullable<Territory['ownArmies']>[number]
): boolean {
  return (
    stack.troops > 0 &&
    !stack.donorNationId &&
    !stack.techMultiplierOverride &&
    !stack.modernizedTierOverride
  );
}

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
    if (!invalidAccess) return m;
    attempts++;
    const repaired = redirectMarchingArmy({ ...p, movement: m, ownerId: m.ownerId, targetId: destination }).movement;
    if (!repaired) return m;
    changed = true;
    return repaired;
  });
  return changed ? movements : p.movements;
}
