import type { ActiveWar, Nation, Territory } from '../../types/game';

/**
 * Repair legacy orphaned occupations only when their explicit pre-occupation
 * owner has been eliminated and both parties are at peace. Never infer
 * sovereignty from coreOwnerId: a core is not necessarily the previous owner.
 */
export function repairOrphanedOccupations(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
}): { territories: Record<string, Territory>; repairedIds: string[] } {
  const { territories, nations, wars } = params;
  const atWar = new Set(wars.flatMap((w) => [w.attackerId, w.defenderId, ...w.attackers, ...w.defenders]));
  let result = territories;
  const repairedIds: string[] = [];
  for (const t of Object.values(territories)) {
    const previousOwner = t.occupiedFromId;
    if (!t.isOccupied || !previousOwner || previousOwner === t.ownerId ||
        !nations[previousOwner]?.isEliminated || !nations[t.ownerId] || nations[t.ownerId].isEliminated ||
        atWar.has(previousOwner) || atWar.has(t.ownerId) || t.siege ||
        (t.occupiedById && t.occupiedById !== t.ownerId)) continue;
    if (result === territories) result = { ...territories };
    result[t.id] = { ...t, isOccupied: false, occupiedFromId: undefined, occupiedById: undefined, isAssimilating: false };
    repairedIds.push(t.id);
  }
  return { territories: result, repairedIds };
}
