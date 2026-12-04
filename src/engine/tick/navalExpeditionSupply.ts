import type { ActiveWar, DiplomaticRelation, Nation, NavalFleet, SeaArmy, Territory } from '../../types/game';
import { canMaintainStationedArmy } from '../core/stationedArmyHelpers';
import { computeCapitalSupplyConnectivity } from '../nationalSupplyEngine';
import { isTerritoryCoastal } from '../world/coastalGeography';
import { computeOffshorePortAnchor, findBlockadingEnemyFleetForCoast, findHostileSeaControlFleet, getTotalShipCount } from '../navalFleetEngine';
import { findNavalSeaRoute } from '../pathfindingEngine';

/** Cached once per daily tick and army owner. Only stationary friendly warships near
 * a friendly landing port provide expedition supply; sea lanes and both ports must be safe. */
export function createNavalExpeditionSupplyChecker(params: {
  territories: Record<string, Territory>; nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>; wars: ActiveWar[];
  navalFleets: NavalFleet[]; seaArmies?: SeaArmy[];
}): (nationId: string, territoryId: string) => boolean {
  const { territories, nations, relations, wars, navalFleets, seaArmies = [] } = params;
  const cache = new Map<string, Set<string>>();
  const list = Object.values(territories);
  const friendlyController = (nationId: string, t: Territory) => {
    const controllerId = t.isOccupied && t.occupiedById ? t.occupiedById : t.ownerId;
    return canMaintainStationedArmy({ armyOwnerId: nationId, hostOwnerId: controllerId, nations, relations, wars });
  };
  return (nationId, territoryId) => {
    let supplied = cache.get(nationId);
    if (!supplied) {
      supplied = new Set<string>();
      cache.set(nationId, supplied);
      const ships = navalFleets.filter((f) => f.ownerId === nationId && !f.movingToCoords && getTotalShipCount(f.ships) > 0);
      if (ships.length === 0 || !nations[nationId]) return false;
      const capitalNet = computeCapitalSupplyConnectivity({ nationId, territories, nations, relations, wars, seaArmies });
      const origins = list.filter((t) => t.ownerId === nationId && !t.rebelHeld && isTerritoryCoastal(t) && capitalNet.connectedProvinceIds.has(t.id) && !capitalNet.blockadedPortIds.has(t.id) && !findBlockadingEnemyFleetForCoast({ territory: t, landerNationId: nationId, navalFleets, wars }));
      if (origins.length === 0) return false;
      const destinations = list.filter((t) => t.ownerId !== nationId && !t.rebelHeld && isTerritoryCoastal(t) && friendlyController(nationId, t) && !findBlockadingEnemyFleetForCoast({ territory: t, landerNationId: nationId, navalFleets, wars }) && ships.some((f) => Math.hypot(f.coords[0] - t.centroid[0], f.coords[1] - t.centroid[1]) <= 3.5));
      for (const port of destinations) {
        const end = computeOffshorePortAnchor(port, territories);
        const candidates = [...origins].sort((a, b) => Math.hypot(a.centroid[0] - port.centroid[0], a.centroid[1] - port.centroid[1]) - Math.hypot(b.centroid[0] - port.centroid[0], b.centroid[1] - port.centroid[1]));
        for (const origin of candidates) {
          const start = computeOffshorePortAnchor(origin, territories);
          const route = findNavalSeaRoute({ fromCoords: start, toCoords: end, fromId: origin.id, toId: port.id, moverNationId: nationId, territories, nations, relations, wars });
          if (!route?.length) continue;
          let previous = start;
          let blocked = false;
          for (const waypoint of route) {
            if (findHostileSeaControlFleet({ fromCoords: previous, toCoords: waypoint, moverNationId: nationId, navalFleets, wars })) { blocked = true; break; }
            previous = waypoint;
          }
          if (blocked) continue;
          const queue = [port.id];
          supplied.add(port.id);
          for (let i = 0; i < queue.length; i++) {
            const current = territories[queue[i]];
            for (const id of current.neighbors) {
              const t = territories[id];
              if (!t || t.rebelHeld || supplied.has(id) || !friendlyController(nationId, t)) continue;
              supplied.add(id); queue.push(id);
            }
          }
          break;
        }
      }
    }
    return supplied.has(territoryId);
  };
}
