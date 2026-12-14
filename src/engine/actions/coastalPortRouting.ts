import {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  SpeedLevel,
  Territory,
} from '../../types/game';
import { isAtWar } from '../core/diplomacyHelpers';
import { isTerritoryCoastal } from '../worldBuilder';
import {
  canCrossBySeaWithoutViolatingNeutralLand,
  findArmyRouteAStar,
  sphericalDegDist,
} from '../pathfindingEngine';
import { deductFromProvinceOwnArmy } from '../core/separateArmiesHelpers';
import { EmpireActionPatch } from './empireActionTypes';

export function buildInlandPortEmbarkPatch(params: {
  sourceTerritoryId: string;
  fromT: Territory;
  targetCoords: [number, number];
  targetSeaArmyId?: string | null;
  seaName: string;
  sendTroops: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  navalFleets: NavalFleet[];
  playerNationId: string;
  speed: SpeedLevel;
}): EmpireActionPatch {
  const {
    sourceTerritoryId,
    fromT,
    targetCoords,
    targetSeaArmyId,
    seaName,
    sendTroops,
    territories,
    nations,
    relations,
    wars,
    movements,
    navalFleets,
    playerNationId,
    speed,
  } = params;

  const coastalCandidates = Object.values(territories)
    .filter(
      (t) =>
        t &&
        t.id !== fromT.id &&
        t.ownerId === playerNationId &&
        !t.isOccupied &&
        !t.rebelHeld &&
        isTerritoryCoastal(t) &&
        canCrossBySeaWithoutViolatingNeutralLand({
          fromCoords: t.centroid,
          toCoords: targetCoords,
          fromId: t.id,
          moverNationId: playerNationId,
          territories,
          nations,
          relations,
          wars,
          navalFleets,
        })
    )
    .sort(
      (a, b) =>
        sphericalDegDist(a.centroid, targetCoords) -
        sphericalDegDist(b.centroid, targetCoords)
    )
    .slice(0, 14);

  let bestPort: Territory | null = null;
  let bestHops: string[] | null = null;
  let bestScore = Infinity;

  for (const port of coastalCandidates) {
    const landRoute = findArmyRouteAStar({
      fromId: fromT.id,
      toId: port.id,
      moverNationId: playerNationId,
      territories,
      nations,
      relations,
      wars,
      navalFleets,
      allowTargetWarDeclaration: false,
    });
    if (!landRoute.reachable || landRoute.hops.length === 0) continue;
    const crossesHostile = landRoute.hops.some((hopId) => {
      const ht = territories[hopId];
      return ht && ht.ownerId !== playerNationId && isAtWar(wars, playerNationId, ht.ownerId);
    });
    if (crossesHostile) continue;
    const score =
      sphericalDegDist(port.centroid, targetCoords) * 1.4 +
      landRoute.hops.length * 0.65;
    if (score < bestScore) {
      bestScore = score;
      bestPort = port;
      bestHops = landRoute.hops;
    }
  }

  if (!bestPort || !bestHops || bestHops.length === 0) {
    return {
      toastMessage: `${fromT.name} şehrinden bu deniz noktasına ulaşılabilir kıyı limanı bulunamadı.`,
    };
  }

  const deducted = deductFromProvinceOwnArmy(fromT, sendTroops);
  const [firstHopId, ...remainingHops] = bestHops;
  return {
    territories: {
      ...territories,
      [sourceTerritoryId]: deducted.updatedTerritory,
    },
    movements: [
      ...movements,
      {
        id: `mv_port_embark_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: playerNationId,
        fromTerritoryId: sourceTerritoryId,
        toTerritoryId: firstHopId,
        routeQueue: remainingHops,
        finalDestinationId: bestPort.id,
        pendingSeaEmbarkCoords: targetCoords,
        ...(targetSeaArmyId ? { pendingTargetSeaArmyId: targetSeaArmyId } : {}),
        targetSeaName: seaName,
        isNaval: !(fromT.neighbors || []).includes(firstHopId),
        troops: sendTroops,
        units: deducted.sentUnits,
        progress: 0,
        ...(deducted.donorNationId ? { donorNationId: deducted.donorNationId } : {}),
        ...(deducted.techMultiplierOverride
          ? { techMultiplierOverride: deducted.techMultiplierOverride }
          : {}),
        ...(deducted.modernizedTierOverride
          ? { modernizedTierOverride: deducted.modernizedTierOverride }
          : {}),
        isAttack: false,
      },
    ],
    armyOrderSourceId: null,
    seaArmyOrderSourceId: null,
    ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
    toastMessage: `${fromT.name} ordusu en yakın liman ${bestPort.name} üzerinden ${seaName} hedefine harekete geçti.`,
    soundCue: 'march',
  };
}
