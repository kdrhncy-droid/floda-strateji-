import {
  ActiveNavalBattle,
  ActiveWar,
  AiCommanderStance,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory
} from '../types/game';
import {
  computeFleetStats,
  computeOffshorePortAnchor,
  getTotalShipCount,
} from './navalFleetEngine';
import {
  findNavalSeaRoute,
  sphericalDegDist
} from './pathfindingEngine';
import { resolveSeaRegionName } from './simulationEngine';
import { isTerritoryCoastal } from './worldBuilder';

export function evaluatePlayerNavalAiCommander(params: {
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  navalBattles: ActiveNavalBattle[];
  enemyIds: Set<string>;
  primaryEnemyIds: Set<string>;
  stance: AiCommanderStance;
}): {
  updatedFleets: NavalFleet[];
  navalActionCount: number;
  navalLabels: string[];
} {
  const {
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    navalFleets,
    navalBattles,
    enemyIds,
    primaryEnemyIds,
    stance,
  } = params;

  const engagedIds = new Set<string>();
  for (const nb of navalBattles) {
    engagedIds.add(nb.attackerFleetId);
    engagedIds.add(nb.defenderFleetId);
  }

  const ownedCoastal = Object.values(territories).filter(
    (t): t is Territory =>
      Boolean(t && t.ownerId === playerNationId && isTerritoryCoastal(t))
  );
  const enemyCoastal = Object.values(territories).filter(
    (t): t is Territory =>
      Boolean(
        t &&
          (primaryEnemyIds.has(t.ownerId) || enemyIds.has(t.ownerId)) &&
          isTerritoryCoastal(t)
      )
  );
  const enemyFleets = navalFleets.filter(
    (f) => enemyIds.has(f.ownerId) && getTotalShipCount(f.ships) > 0
  );

  let navalActionCount = 0;
  const navalLabels: string[] = [];

  const updatedFleets = navalFleets.map((fleet) => {
    if (
      fleet.ownerId !== playerNationId ||
      fleet.movingToCoords ||
      fleet.isRetreating ||
      engagedIds.has(fleet.id) ||
      getTotalShipCount(fleet.ships) <= 0
    ) {
      return fleet;
    }

    const myStats = computeFleetStats(fleet, 1);

    // 1. Damaged fleet (< 42% hull): retreat to nearest reachable owned shipyard/coastal port for repair
    if (fleet.hpPct < 42 && ownedCoastal.length > 0) {
      const sortedPorts = [...ownedCoastal].sort((a, b) => {
        const syA = (a.buildings?.shipyard || 0) >= 1 ? 0 : 1;
        const syB = (b.buildings?.shipyard || 0) >= 1 ? 0 : 1;
        if (syA !== syB) return syA - syB;
        return (
          sphericalDegDist(fleet.coords, a.centroid) -
          sphericalDegDist(fleet.coords, b.centroid)
        );
      });
      for (const port of sortedPorts.slice(0, 5)) {
        const anchor = computeOffshorePortAnchor(port, territories);
        if (sphericalDegDist(fleet.coords, anchor) <= 1.6) return fleet;
        const route = findNavalSeaRoute({
          fromCoords: fleet.coords,
          toCoords: anchor,
          fromId: fleet.homePortTerritoryId,
          toId: port.id,
          moverNationId: playerNationId,
          territories,
          nations,
          relations,
          wars,
        });
        if (route && route.length > 0) {
          navalActionCount++;
          navalLabels.push(`${port.name} tersane onarımı`);
          return {
            ...fleet,
            homePortTerritoryId: port.id,
            moveFromCoords: [...fleet.coords] as [number, number],
            movingToCoords: [...route[0]] as [number, number],
            seaWaypoints: route.length > 1 ? route.slice(1) : undefined,
            moveProgress: 0,
            targetSeaName: `${resolveSeaRegionName(anchor)} (${port.name})`,
          };
        }
      }
      return fleet;
    }

    if (enemyIds.size === 0 || fleet.morale < 45) return fleet;

    // 2. Intercept winnable enemy fleets threatening home waters (or broader theater in BALANCED/AGGRESSIVE)
    const maxInterceptDist = stance === 'DEFENSIVE' ? 10 : 18;
    const strengthRatioReq = stance === 'AGGRESSIVE' ? 0.85 : stance === 'DEFENSIVE' ? 1.15 : 0.95;
    const sortedEnemyFleets = [...enemyFleets].sort(
      (a, b) =>
        sphericalDegDist(fleet.coords, a.coords) -
        sphericalDegDist(fleet.coords, b.coords)
    );
    for (const ef of sortedEnemyFleets) {
      const dist = sphericalDegDist(fleet.coords, ef.coords);
      if (dist <= 1.5 || dist > maxInterceptDist) continue;
      const efStats = computeFleetStats(ef, 1);
      if (myStats.attackPower < efStats.defensePower * strengthRatioReq) continue;
      const route = findNavalSeaRoute({
        fromCoords: fleet.coords,
        toCoords: ef.coords,
        fromId: fleet.homePortTerritoryId,
        moverNationId: playerNationId,
        territories,
        nations,
        relations,
        wars,
      });
      if (route && route.length > 0) {
        navalActionCount++;
        navalLabels.push(`${ef.name} önleme`);
        return {
          ...fleet,
          moveFromCoords: [...fleet.coords] as [number, number],
          movingToCoords: [...route[0]] as [number, number],
          seaWaypoints: route.length > 1 ? route.slice(1) : undefined,
          moveProgress: 0,
          targetSeaName: `${resolveSeaRegionName(ef.coords)} Deniz Önlemesi`,
        };
      }
    }

    // Stay on an established blockade instead of bouncing to the next port every time
    // a route completes. Interception and emergency repairs above remain higher priority.
    if (stance !== 'DEFENSIVE' && enemyCoastal.some((port) =>
      sphericalDegDist(fleet.coords, computeOffshorePortAnchor(port, territories)) <= 1.15
    )) return fleet;

    // 3. Blockade primary enemy coastal ports (skip in pure DEFENSIVE if already guarding home coast)
    if (stance !== 'DEFENSIVE' && enemyCoastal.length > 0) {
      const sortedPorts = [...enemyCoastal].sort((a, b) => {
        const primA = primaryEnemyIds.has(a.ownerId) ? 0 : 1;
        const primB = primaryEnemyIds.has(b.ownerId) ? 0 : 1;
        if (primA !== primB) return primA - primB;
        return (
          sphericalDegDist(fleet.coords, a.centroid) -
          sphericalDegDist(fleet.coords, b.centroid)
        );
      });
      for (const ep of sortedPorts.slice(0, 6)) {
        const dist = sphericalDegDist(fleet.coords, ep.centroid);
        if (dist > 26) continue;
        const anchor = computeOffshorePortAnchor(ep, territories);
        if (sphericalDegDist(fleet.coords, anchor) <= 1.15) continue;
        const route = findNavalSeaRoute({
          fromCoords: fleet.coords,
          toCoords: anchor,
          fromId: fleet.homePortTerritoryId,
          toId: ep.id,
          moverNationId: playerNationId,
          territories,
          nations,
          relations,
          wars,
        });
        if (route && route.length > 0) {
          navalActionCount++;
          navalLabels.push(`${ep.name} ablukası`);
          return {
            ...fleet,
            moveFromCoords: [...fleet.coords] as [number, number],
            movingToCoords: [...route[0]] as [number, number],
            seaWaypoints: route.length > 1 ? route.slice(1) : undefined,
            moveProgress: 0,
            targetSeaName: `${ep.name} Ablukası`,
          };
        }
      }
    }

    return fleet;
  });

  return { updatedFleets, navalActionCount, navalLabels };
}

