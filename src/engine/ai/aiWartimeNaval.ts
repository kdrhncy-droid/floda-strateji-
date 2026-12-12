import type {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
} from '../../types/game';
import type { canCrossBySeaWithoutViolatingNeutralLand } from '../pathfindingEngine';
import { scaleUnitComp, type WartimeAiBatchResult } from './aiSharedUtils';

export interface AiWartimeNavalInput {
  actorId: string;
  actorNation: Nation;
  nextTick: number;
  playerNationId: string;
  isPlayerWarAlly: boolean;
  navalMoveOwners: Set<string>;
  coastalProvsByOwner: Map<string, Territory[]>;
  frontlineProvs: Territory[];
  primaryEnemyWarProvs: Territory[];
  actorEnemies: Set<string>;
  actorPrimaryEnemies: Set<string>;
  targetedKeys: Set<string>;
  seaArmies: SeaArmy[];
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  newsItems: WartimeAiBatchResult['newsItems'];
  playerAlerts: string[];
  getNations: () => Record<string, Nation>;
  getTerritories: () => Record<string, Territory>;
  getRelations: () => Record<string, DiplomaticRelation>;
  writeTerritory: (id: string, terr: Territory) => void;
  recordNewMovement: (mv: ArmyMovement) => void;
  scoreEnemyTarget: (enemyTerr: Territory, fromCoords?: [number, number]) => number;
  canCachedSeaCross: (
    params: Parameters<typeof canCrossBySeaWithoutViolatingNeutralLand>[0]
  ) => boolean;
}

/**
 * Step 4: Wartime Naval Operations — Counter-Blockade Interception (4A) &
 * Amphibious Coastal Landings onto Primary Enemy Shores (4B).
 */
export function runAiWartimeNavalOps(input: AiWartimeNavalInput): boolean {
  const {
    actorId,
    actorNation,
    nextTick,
    playerNationId,
    isPlayerWarAlly,
    navalMoveOwners,
    coastalProvsByOwner,
    frontlineProvs,
    primaryEnemyWarProvs,
    actorEnemies,
    actorPrimaryEnemies,
    targetedKeys,
    seaArmies,
    wars,
    navalFleets,
    newsItems,
    playerAlerts,
    getNations,
    getTerritories,
    getRelations,
    writeTerritory,
    recordNewMovement,
    scoreEnemyTarget,
    canCachedSeaCross,
  } = input;

  if (navalMoveOwners.has(actorId)) return false;

  const actorCoastalList = coastalProvsByOwner.get(actorId);
  if (!actorCoastalList || actorCoastalList.length === 0) return false;

  const liveTerrs = getTerritories();
  const coastalStrongProvs = actorCoastalList
    .map((p) => liveTerrs[p.id])
    .filter(
      (p) =>
        p &&
        p.garrison >= (isPlayerWarAlly ? 2400 : 6500) &&
        !p.siege &&
        Boolean(p.centroid)
    )
    .sort((a, b) => b.garrison - a.garrison);
  if (coastalStrongProvs.length === 0) return false;

  const srcCoast = coastalStrongProvs[0];
  const navalSendRatio = isPlayerWarAlly
    ? 0.78
    : srcCoast.isCapital
    ? 0.45
    : 0.55;
  const navalTroops = Math.round(srcCoast.garrison * navalSendRatio);
  if (navalTroops < (isPlayerWarAlly ? 1600 : 3000)) return false;

  // 4A. Counter-Fleet: intercept a hostile SeaArmy blockading our coastline
  const hostileNearFleet = seaArmies
    .filter(
      (f) =>
        f.ownerId !== actorId &&
        actorEnemies.has(f.ownerId) &&
        navalTroops >= f.troops * 0.85 &&
        coastalStrongProvs.some(
          (cp) =>
            Math.hypot(
              f.coords[0] - cp.centroid[0],
              f.coords[1] - cp.centroid[1]
            ) <= 7.5
        )
    )
    .sort((a, b) => a.troops - b.troops)[0];

  if (hostileNearFleet) {
    const remainingGarrison = Math.max(2500, srcCoast.garrison - navalTroops);
    writeTerritory(srcCoast.id, {
      ...srcCoast,
      garrison: remainingGarrison,
      units: scaleUnitComp(
        srcCoast.units,
        remainingGarrison / Math.max(1, srcCoast.garrison)
      ),
    });
    recordNewMovement({
      id: `ai_naval_int_${nextTick}_${srcCoast.id}`,
      ownerId: actorId,
      fromTerritoryId: srcCoast.id,
      toTerritoryId: srcCoast.id,
      fromCoords: srcCoast.centroid,
      toCoords: hostileNearFleet.coords,
      targetSeaName: hostileNearFleet.name,
      isNaval: true,
      troops: navalTroops,
      units: scaleUnitComp(srcCoast.units, navalSendRatio),
      progress: 0,
      isAttack: true,
    });
    if (hostileNearFleet.ownerId === playerNationId) {
      playerAlerts.push(
        `DÜŞMAN DONANMASI: ${actorNation.name} filosu (${(navalTroops / 1000).toFixed(1)}B asker) ${hostileNearFleet.name} birliğimize saldırmak üzere denize açıldı!`
      );
    }
    return true;
  }

  // 4B. Amphibious Assault: cross open water to invade a vulnerable PRIMARY enemy coastal province
  const hasPrimaryLandFront = frontlineProvs.some((p) =>
    p.neighbors.some((nbId) => {
      const nb = liveTerrs[nbId];
      return Boolean(nb && actorPrimaryEnemies.has(nb.ownerId));
    })
  );
  const maxAmphibRange = hasPrimaryLandFront ? 7.5 : 26;
  const coastalEnemyPool =
    primaryEnemyWarProvs.length > 0 ? actorPrimaryEnemies : actorEnemies;
  const candidateCoastalTargets: Territory[] = [];
  for (const enemyId of coastalEnemyPool) {
    const eCoast = coastalProvsByOwner.get(enemyId);
    if (!eCoast) continue;
    for (const rawT of eCoast) {
      const t = liveTerrs[rawT.id];
      if (!t || t.ownerId !== enemyId || !t.centroid) continue;
      if (targetedKeys.has(`${actorId}|${t.id}`)) continue;
      const dist = Math.hypot(
        srcCoast.centroid[0] - t.centroid[0],
        srcCoast.centroid[1] - t.centroid[1]
      );
      if (
        dist <= maxAmphibRange &&
        navalTroops >= Math.max(3000, t.garrison * 1.05)
      ) {
        candidateCoastalTargets.push(t);
      }
    }
  }
  candidateCoastalTargets.sort(
    (a, b) =>
      scoreEnemyTarget(b, srcCoast.centroid) -
      scoreEnemyTarget(a, srcCoast.centroid)
  );

  let amphibTarget: Territory | undefined;
  for (const t of candidateCoastalTargets) {
    if (
      canCachedSeaCross({
        fromCoords: srcCoast.centroid,
        toCoords: t.centroid,
        fromId: srcCoast.id,
        toId: t.id,
        moverNationId: actorId,
        territories: liveTerrs,
        nations: getNations(),
        relations: getRelations(),
        wars,
        navalFleets,
      })
    ) {
      amphibTarget = t;
      break;
    }
  }

  if (amphibTarget) {
    const remainingGarrison = Math.max(2500, srcCoast.garrison - navalTroops);
    writeTerritory(srcCoast.id, {
      ...srcCoast,
      garrison: remainingGarrison,
      units: scaleUnitComp(
        srcCoast.units,
        remainingGarrison / Math.max(1, srcCoast.garrison)
      ),
    });
    recordNewMovement({
      id: `ai_amphib_${nextTick}_${srcCoast.id}_${amphibTarget.id}`,
      ownerId: actorId,
      fromTerritoryId: srcCoast.id,
      toTerritoryId: amphibTarget.id,
      finalDestinationId: amphibTarget.id,
      fromCoords: srcCoast.centroid,
      isNaval: true,
      troops: navalTroops,
      units: scaleUnitComp(srcCoast.units, navalSendRatio),
      progress: 0,
      isAttack: true,
    });
    if (amphibTarget.ownerId === playerNationId) {
      playerAlerts.push(
        `AMFİBİ ÇIKARMA UYARISI: ${actorNation.name} donanması (${(navalTroops / 1000).toFixed(1)}B asker) ${amphibTarget.name} kıyımıza çıkarma başlattı!`
      );
      newsItems.push({
        title: `Amfibi Çıkarma: ${amphibTarget.name}`,
        description: `${actorNation.name} donanması ${srcCoast.name} limanından açılarak ${amphibTarget.name} kıyısına çıkarma harekatı başlattı.`,
        type: 'WAR',
      });
    }
    return true;
  }

  return false;
}
