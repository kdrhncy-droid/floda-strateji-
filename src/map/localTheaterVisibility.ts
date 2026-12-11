import type {
  ActiveBattle,
  ActiveNavalBattle,
  ArmyMovement,
  NavalFleet,
  SeaArmy,
  Territory,
} from '../types/game';

export const LOCAL_THEATER_SEA_RADIUS_DEG = 8.5;

export interface PlayerTheaterContext {
  playerNationId: string;
  localTerritoryIds: Set<string>;
  anchorCoords: Array<[number, number]>;
}

function isValidCoordPair(coords: [number, number] | undefined): coords is [number, number] {
  return Boolean(
    coords &&
      coords.length >= 2 &&
      Number.isFinite(coords[0]) &&
      Number.isFinite(coords[1])
  );
}

/**
 * Computes wrapped planar degree distance squared between two [lon, lat] points,
 * avoiding false far-distance checks across the antimeridian (±180°).
 */
function coordDistSq(a: [number, number], b: [number, number]): number {
  let dLon = Math.abs(a[0] - b[0]);
  if (dLon > 180) {
    dLon = 360 - dLon;
  }
  const dLat = a[1] - b[1];
  return dLon * dLon + dLat * dLat;
}

/**
 * Builds the player's active local military theater:
 * - Owned territories + territories hosting player stationed units or sieges
 * - 1-hop and 2-hop land border neighbors around those territories
 * - Spatial coordinate anchors (player provinces, active fleets, sea armies, movements, battles)
 */
export function buildPlayerTheaterContext(params: {
  territories: Record<string, Territory>;
  playerNationId: string;
  movements?: ArmyMovement[];
  battles?: ActiveBattle[];
  navalFleets?: NavalFleet[];
  seaArmies?: SeaArmy[];
  navalBattles?: ActiveNavalBattle[];
  outBesieged?: Territory[];
}): PlayerTheaterContext {
  const {
    territories,
    playerNationId,
    movements,
    battles,
    navalFleets,
    seaArmies,
    navalBattles,
    outBesieged,
  } = params;

  const localTerritoryIds = new Set<string>();
  const seedIds: string[] = [];
  const anchorCoords: Array<[number, number]> = [];

  if (!playerNationId) {
    if (outBesieged) {
      for (const id in territories) {
        const t = territories[id];
        if (t?.siege) outBesieged.push(t);
      }
    }
    return { playerNationId, localTerritoryIds, anchorCoords };
  }

  for (const id in territories) {
    const t = territories[id];
    if (!t) continue;
    if (outBesieged && t.siege) {
      outBesieged.push(t);
    }
    let isPlayerRelated = t.ownerId === playerNationId;
    if (!isPlayerRelated && t.siege) {
      isPlayerRelated =
        t.siege.attackerId === playerNationId ||
        t.siege.defenderId === playerNationId;
    }
    if (!isPlayerRelated && t.stationedArmies && t.stationedArmies.length > 0) {
      const sa = t.stationedArmies;
      for (let i = 0; i < sa.length; i++) {
        const st = sa[i];
        if (st && st.ownerId === playerNationId && st.troops > 0) {
          isPlayerRelated = true;
          break;
        }
      }
    }
    if (isPlayerRelated) {
      localTerritoryIds.add(t.id);
      seedIds.push(t.id);
      if (isValidCoordPair(t.centroid)) {
        anchorCoords.push(t.centroid);
      }
    }
  }

  // 1-hop and 2-hop frontier expansion around player-held territories
  const hop1Ids: string[] = [];
  for (const seedId of seedIds) {
    const t = territories[seedId];
    if (!t?.neighbors) continue;
    for (const nbId of t.neighbors) {
      if (!territories[nbId] || localTerritoryIds.has(nbId)) continue;
      localTerritoryIds.add(nbId);
      hop1Ids.push(nbId);
    }
  }

  for (const h1Id of hop1Ids) {
    const t = territories[h1Id];
    if (!t?.neighbors) continue;
    for (const nbId of t.neighbors) {
      if (!territories[nbId]) continue;
      localTerritoryIds.add(nbId);
    }
  }

  if (movements) {
    for (const mv of movements) {
      if (mv.ownerId !== playerNationId) continue;
      if (mv.fromTerritoryId && territories[mv.fromTerritoryId]) {
        localTerritoryIds.add(mv.fromTerritoryId);
      }
      if (mv.toTerritoryId && territories[mv.toTerritoryId]) {
        localTerritoryIds.add(mv.toTerritoryId);
      }
      if (isValidCoordPair(mv.fromCoords)) anchorCoords.push(mv.fromCoords);
      else if (isValidCoordPair(territories[mv.fromTerritoryId]?.centroid)) {
        anchorCoords.push(territories[mv.fromTerritoryId].centroid);
      }
      if (isValidCoordPair(mv.toCoords)) anchorCoords.push(mv.toCoords);
      else if (isValidCoordPair(territories[mv.toTerritoryId]?.centroid)) {
        anchorCoords.push(territories[mv.toTerritoryId].centroid);
      }
    }
  }

  if (battles) {
    for (const b of battles) {
      if (b.attackerId !== playerNationId && b.defenderId !== playerNationId) continue;
      if (b.territoryId && territories[b.territoryId]) {
        localTerritoryIds.add(b.territoryId);
        const c = territories[b.territoryId].centroid;
        if (isValidCoordPair(c)) anchorCoords.push(c);
      }
    }
  }

  if (navalFleets) {
    for (const f of navalFleets) {
      if (f.ownerId === playerNationId && isValidCoordPair(f.coords)) {
        anchorCoords.push(f.coords);
      }
    }
  }

  if (seaArmies) {
    for (const s of seaArmies) {
      if (s.ownerId === playerNationId && isValidCoordPair(s.coords)) {
        anchorCoords.push(s.coords);
      }
    }
  }

  if (navalBattles) {
    for (const nb of navalBattles) {
      if (
        (nb.attackerId === playerNationId || nb.defenderId === playerNationId) &&
        isValidCoordPair(nb.coords)
      ) {
        anchorCoords.push(nb.coords);
      }
    }
  }

  return {
    playerNationId,
    localTerritoryIds,
    anchorCoords,
  };
}

export function isTerritoryInLocalTheater(
  territoryId: string,
  theater: PlayerTheaterContext
): boolean {
  return theater.localTerritoryIds.has(territoryId);
}

export function isCoordsNearPlayerTheater(
  coords: [number, number] | undefined,
  theater: PlayerTheaterContext,
  radiusDeg: number = LOCAL_THEATER_SEA_RADIUS_DEG
): boolean {
  if (!isValidCoordPair(coords) || theater.anchorCoords.length === 0) {
    return false;
  }
  const radiusSq = radiusDeg * radiusDeg;
  for (let i = 0; i < theater.anchorCoords.length; i++) {
    if (coordDistSq(coords, theater.anchorCoords[i]) <= radiusSq) {
      return true;
    }
  }
  return false;
}

export function isLandBattleVisibleToPlayer(
  battle: ActiveBattle,
  territories: Record<string, Territory>,
  theater: PlayerTheaterContext
): boolean {
  const terr = territories[battle.territoryId];
  if (
    battle.attackerId === theater.playerNationId ||
    battle.defenderId === theater.playerNationId ||
    terr?.ownerId === theater.playerNationId
  ) {
    return true;
  }
  if (theater.localTerritoryIds.has(battle.territoryId)) {
    return true;
  }
  return isCoordsNearPlayerTheater(terr?.centroid, theater);
}

export function isNavalBattleVisibleToPlayer(
  battle: ActiveNavalBattle,
  theater: PlayerTheaterContext
): boolean {
  if (
    battle.attackerId === theater.playerNationId ||
    battle.defenderId === theater.playerNationId
  ) {
    return true;
  }
  return isCoordsNearPlayerTheater(battle.coords, theater);
}

export function isMovementVisibleToPlayer(
  movement: ArmyMovement,
  territories: Record<string, Territory>,
  theater: PlayerTheaterContext
): boolean {
  const fromT = territories[movement.fromTerritoryId];
  const toT = territories[movement.toTerritoryId];
  if (
    movement.ownerId === theater.playerNationId ||
    fromT?.ownerId === theater.playerNationId ||
    toT?.ownerId === theater.playerNationId
  ) {
    return true;
  }
  if (
    theater.localTerritoryIds.has(movement.fromTerritoryId) ||
    theater.localTerritoryIds.has(movement.toTerritoryId)
  ) {
    return true;
  }
  return (
    isCoordsNearPlayerTheater(movement.fromCoords ?? fromT?.centroid, theater) ||
    isCoordsNearPlayerTheater(movement.toCoords ?? toT?.centroid, theater)
  );
}
