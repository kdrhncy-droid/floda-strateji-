import type { ActiveNavalBattle, Nation, NavalFleet, Territory } from '../types/game';
import { computeOffshorePortAnchor } from './navalFleetEngine';
import { sphericalDegDist } from './pathfindingEngine';
import { isTerritoryCoastal } from './world/coastalGeography';

/** Apply only to a completed peace transition: captured ships must actually be
 * idle at their original port. Fleets sailing or fighting at sea are untouched. */
export function captureAnnexedPortFleets(params: {
  beforeNations: Record<string, Nation>; afterNations: Record<string, Nation>;
  beforeTerritories: Record<string, Territory>; afterTerritories: Record<string, Territory>;
  fleets: NavalFleet[]; battles?: ActiveNavalBattle[];
}): NavalFleet[] {
  const { beforeNations, afterNations, beforeTerritories, afterTerritories, fleets, battles = [] } = params;
  const eliminated = new Set(Object.keys(beforeNations).filter((id) => !beforeNations[id].isEliminated && afterNations[id]?.isEliminated));
  if (!eliminated.size) return fleets;
  const original = new Map<string, Territory[]>();
  for (const t of Object.values(beforeTerritories)) {
    const id = t.isOccupied ? (t.occupiedFromId ?? t.coreOwnerId) : t.ownerId;
    if (!eliminated.has(id)) continue;
    const list = original.get(id) ?? []; list.push(t); original.set(id, list);
  }
  for (const id of [...eliminated]) {
    const lands = original.get(id) ?? [];
    if (!lands.length || lands.some((t) => !afterTerritories[t.id] || afterTerritories[t.id].isOccupied || afterTerritories[t.id].ownerId === id)) eliminated.delete(id);
  }
  const engaged = new Set(battles.flatMap((b) => [b.attackerFleetId, b.defenderFleetId]));
  let changed = false;
  const result: NavalFleet[] = [];
  for (const fleet of fleets) {
    if (!eliminated.has(fleet.ownerId) || fleet.movingToCoords || engaged.has(fleet.id)) {
      result.push(fleet); continue;
    }
    // Fleets can be re-homed when a port is occupied; their actual position,
    // not just the current home-port field, determines whether they are docked.
    const oldPort = (original.get(fleet.ownerId) ?? []).find((port) =>
      isTerritoryCoastal(port) && sphericalDegDist(fleet.coords, computeOffshorePortAnchor(port, beforeTerritories)) <= 0.45
    );
    const newPort = oldPort && afterTerritories[oldPort.id];
    if (!oldPort || !newPort || newPort.isOccupied || newPort.ownerId === fleet.ownerId) {
      result.push(fleet); continue;
    }
    changed = true;
    const classes = ['heavy', 'ranged', 'fast'] as const;
    const total = classes.reduce((sum, key) => sum + Math.max(0, Math.floor(fleet.ships[key])), 0);
    const target = Math.floor(total / 2);
    const ships = { heavy: 0, ranged: 0, fast: 0 };
    for (const key of classes) ships[key] = Math.floor(Math.max(0, fleet.ships[key]) / 2);
    let left = target - classes.reduce((sum, key) => sum + ships[key], 0);
    for (const key of classes) if (left > 0 && fleet.ships[key] % 2 >= 1) { ships[key]++; left--; }
    if (target > 0) result.push({ ...fleet, ownerId: newPort.ownerId, homePortTerritoryId: oldPort.id, ships, name: `${newPort.name} Ganiti` });
  }
  return changed ? result : fleets;
}
