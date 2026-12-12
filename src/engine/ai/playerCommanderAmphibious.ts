import type {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
} from '../../types/game';
import { canCrossBySeaWithoutViolatingNeutralLand } from '../pathfindingEngine';
import { isTerritoryCoastal } from '../worldBuilder';

export interface PlayerCommanderAmphibiousInput {
  tick: number;
  playerNationId: string;
  playerNation: Nation;
  playerTerrIds: string[];
  workingTerritories: Record<string, Territory>;
  workingSeaArmies: SeaArmy[];
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  primaryEnemyIds: Set<string>;
  primaryEnemyRemainingProvinces: Territory[];
  hasActivePrimaryLandFront: boolean;
  isMopUpPhase: boolean;
  maxTotalMoves: number;
  overkillCap: number;
  busyOriginIds: Set<string>;
  battleMap: Map<string, ActiveBattle>;
  incomingPlayerTroopsByTarget: Record<string, number>;
  newMovements: ArmyMovement[];
  summaryLabels: string[];
  getReserveForProvince: (t: Territory) => number;
  dispatchMovement: (params: {
    fromId: string;
    toId: string;
    troops: number;
    hops: string[];
    isAttack: boolean;
    isNaval?: boolean;
    fromCoords?: [number, number];
  }) => void;
}

/**
 * Priority 5: Amphibious Coastal Landings & Anchored SeaArmy Disembarkation.
 * Strictly targets primary war enemies.
 */
export function runPlayerCommanderAmphibious(
  input: PlayerCommanderAmphibiousInput
): boolean {
  const {
    tick,
    playerNationId,
    playerNation,
    playerTerrIds,
    workingTerritories,
    workingSeaArmies,
    nations,
    relations,
    wars,
    navalFleets,
    primaryEnemyIds,
    primaryEnemyRemainingProvinces,
    hasActivePrimaryLandFront,
    isMopUpPhase,
    maxTotalMoves,
    overkillCap,
    busyOriginIds,
    battleMap,
    incomingPlayerTroopsByTarget,
    newMovements,
    summaryLabels,
    getReserveForProvince,
    dispatchMovement,
  } = input;

  if (
    newMovements.length >= maxTotalMoves ||
    primaryEnemyRemainingProvinces.length === 0
  ) {
    return false;
  }

  const primaryCoastalTargets = primaryEnemyRemainingProvinces.filter(
    (t) => isTerritoryCoastal(t) && Boolean(t.centroid)
  );
  if (primaryCoastalTargets.length === 0) {
    return false;
  }

  let seaArmiesModified = false;

  // 5A. Disembark idle anchored player SeaArmy onto nearest reachable primary enemy coast
  for (let sIdx = workingSeaArmies.length - 1; sIdx >= 0; sIdx--) {
    if (newMovements.length >= maxTotalMoves) break;
    const fleet = workingSeaArmies[sIdx];
    if (!fleet || fleet.ownerId !== playerNationId || fleet.troops < 1000) continue;

    const targetCoast = [...primaryCoastalTargets]
      .map((et) => ({
        et,
        dist: Math.hypot(
          fleet.coords[0] - et.centroid[0],
          fleet.coords[1] - et.centroid[1]
        ),
      }))
      .filter(({ et, dist }) => {
        const alreadyInc = incomingPlayerTroopsByTarget[et.id] || 0;
        return (
          dist <= 28 &&
          fleet.troops + alreadyInc >= Math.max(1000, et.garrison * 0.9) &&
          canCrossBySeaWithoutViolatingNeutralLand({
            fromCoords: fleet.coords,
            toCoords: et.centroid,
            toId: et.id,
            moverNationId: playerNationId,
            territories: workingTerritories,
            nations,
            relations,
            wars,
            navalFleets,
          })
        );
      })
      .sort(
        (a, b) =>
          a.dist - b.dist ||
          Number(b.et.isCapital) - Number(a.et.isCapital)
      )[0]?.et;

    if (targetCoast) {
      workingSeaArmies.splice(sIdx, 1);
      seaArmiesModified = true;
      incomingPlayerTroopsByTarget[targetCoast.id] =
        (incomingPlayerTroopsByTarget[targetCoast.id] || 0) + fleet.troops;
      newMovements.push({
        id: `mv_ai_sea_land_${tick}_${fleet.id}_${targetCoast.id}`,
        ownerId: playerNationId,
        fromTerritoryId:
          fleet.anchorCoastId || playerNation.capitalTerritoryId,
        toTerritoryId: targetCoast.id,
        finalDestinationId: targetCoast.id,
        fromCoords: fleet.coords,
        isNaval: true,
        troops: fleet.troops,
        units: fleet.units,
        progress: 0,
        isAttack: true,
      });
      summaryLabels.push(`${targetCoast.name} donanma çıkarması`);
    }
  }

  // 5B. Launch Amphibious Coastal Invasion from coastal cities when overseas or short tactical hop
  const maxAmphibDist = hasActivePrimaryLandFront ? 6.5 : 26;
  const playerCoastalDonors = playerTerrIds
    .map((id) => workingTerritories[id])
    .filter((t): t is Territory => {
      if (
        !t ||
        t.rebelHeld ||
        busyOriginIds.has(t.id) ||
        t.siege ||
        battleMap.has(t.id) ||
        !isTerritoryCoastal(t)
      ) {
        return false;
      }
      const bordersPrimaryByLand = t.neighbors.some((nId) => {
        const nb = workingTerritories[nId];
        return Boolean(nb && primaryEnemyIds.has(nb.ownerId));
      });
      if (bordersPrimaryByLand) return false;
      return t.garrison >= (isMopUpPhase ? 1200 : 2800);
    })
    .sort((a, b) => b.garrison - a.garrison);

  for (const coastSrc of playerCoastalDonors.slice(0, 2)) {
    if (newMovements.length >= maxTotalMoves) break;
    const reserve = getReserveForProvince(coastSrc);
    const sendable = Math.floor(coastSrc.garrison - reserve);
    if (sendable < 1200) continue;

    const targetCoast = [...primaryCoastalTargets]
      .map((et) => ({
        et,
        dist: Math.hypot(
          coastSrc.centroid[0] - et.centroid[0],
          coastSrc.centroid[1] - et.centroid[1]
        ),
      }))
      .filter(({ et, dist }) => {
        if (dist > maxAmphibDist) return false;
        const alreadyInc = incomingPlayerTroopsByTarget[et.id] || 0;
        if (alreadyInc >= Math.max(2200, et.garrison * overkillCap)) {
          return false;
        }
        return (
          sendable + alreadyInc >= Math.max(1200, et.garrison * 0.9) &&
          canCrossBySeaWithoutViolatingNeutralLand({
            fromCoords: coastSrc.centroid,
            toCoords: et.centroid,
            fromId: coastSrc.id,
            toId: et.id,
            moverNationId: playerNationId,
            territories: workingTerritories,
            nations,
            relations,
            wars,
            navalFleets,
          })
        );
      })
      .sort(
        (a, b) =>
          a.dist - b.dist ||
          Number(b.et.isCapital) - Number(a.et.isCapital)
      )[0]?.et;

    if (targetCoast) {
      dispatchMovement({
        fromId: coastSrc.id,
        toId: targetCoast.id,
        troops: sendable,
        hops: [targetCoast.id],
        isAttack: true,
        isNaval: true,
        fromCoords: coastSrc.centroid,
      });
      summaryLabels.push(`${targetCoast.name} amfibi çıkarma`);
    }
  }

  return seaArmiesModified;
}
