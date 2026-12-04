import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  SpeedLevel,
  Territory,
  WarAnnouncement,
  WorldNewsEvent,
} from '../../types/game';
import { computeOffshorePortAnchor, findHostileSeaControlFleet } from '../navalFleetEngine';
import {
  adjustAggressiveExpansionGain,
  formatGameDate,
  resolveWarParticipants,
} from '../simulationEngine';
import {
  evaluateWorldCoalitionAt100AE,
  getOrCreateRelation,
  isAtWar,
  relationKey,
  WAR_DECLARATION_BASE_AE,
} from '../core/diplomacyHelpers';
import {
  canCrossBySeaWithoutViolatingNeutralLand,
  findArmyRouteAStar,
  findNavalSeaRoute,
  findCorridorTransitNationsAStar,
  sphericalDegDist,
} from '../pathfindingEngine';
import { isTerritoryCoastal } from '../worldBuilder';
import { evaluateWartimeAiOperations } from '../aiAndRebellionEngine';
import { scaleUnits } from '../core/unitHelpers';
import {
  canMaintainStationedArmy,
  getStationedArmyForOwner,
} from '../core/stationedArmyHelpers';
import {
  deductFromProvinceOwnArmy,
  fitUnitsToTargetTroops,
  getOwnerStationedStacks,
  getProvinceOwnArmies,
  mergeProvinceArmiesInPlace,
  splitProvinceArmyInHalf,
} from '../core/separateArmiesHelpers';
import { subtractUnitCompositions } from '../core/unitHelpers';
import { cleanProvinceName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { EmpireActionPatch } from './empireActionTypes';

export const MIN_MARCH_TROOPS = 1;

export function computeSendableTroops(garrison: number): number {
  const g = Math.max(0, Math.floor(garrison || 0));
  if (g < MIN_MARCH_TROOPS) return 0;
  return g;
}

export function executeArmyMoveDomain(params: {
  fromId: string;
  toId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  navalFleets?: NavalFleet[];
  playerNationId: string;
  moveRatio: number;
  tick: number;
  gameMode: GameModeId;
  newsEvents: WorldNewsEvent[];
  speed: SpeedLevel;
  forceDeclareWar?: boolean;
  armyStackId?: string | null;
}): EmpireActionPatch {
  const {
    fromId,
    toId,
    territories,
    nations,
    relations,
    wars,
    movements,
    navalFleets = [],
    playerNationId,
    moveRatio,
    tick,
    gameMode,
    newsEvents,
    speed,
    forceDeclareWar = false,
    armyStackId = null,
  } = params;

  const fromT = territories[fromId];
  const toT = territories[toId];
  const playerNation = nations[playerNationId];
  if (!fromT || !toT || !playerNation) return {};

  const playerStationed =
    fromT.ownerId !== playerNationId
      ? getStationedArmyForOwner(fromT, playerNationId)
      : null;
  const usingStationedArmy = Boolean(playerStationed);

  if (fromT.ownerId !== playerNationId && !playerStationed) {
    return {
      toastMessage:
        'Sadece kendi kontrolünüzdeki veya ordunuzun konuşlu olduğu bölgelerden ordu yürütebilirsiniz.',
    };
  }

  const isForeign = toT.ownerId !== playerNationId;
  const targetRelOwner = nations[toT.ownerId];
  const relWithTarget = isForeign
    ? getOrCreateRelation(relations, playerNationId, toT.ownerId)
    : null;
  const isAlliedOrVassalDest =
    Boolean(relWithTarget?.isAllied) ||
    Boolean(relWithTarget?.hasMilitaryAccess) ||
    targetRelOwner?.vassalOf === playerNationId ||
    playerNation.vassalOf === toT.ownerId;
  const alreadyAtWarWithTarget = Boolean(
    isForeign && isAtWar(wars, playerNationId, toT.ownerId)
  );
  if (forceDeclareWar && isForeign && !alreadyAtWarWithTarget && (relWithTarget?.truceUntilTick ?? 0) > tick) {
    return { toastMessage: `Ateşkes devam ediyor (${relWithTarget!.truceUntilTick - tick} gün kaldı); savaş açılamaz.` };
  }

  // AoH3 Rule: Cannot march into a neutral foreign nation's territory without declaring war first!
  if (
    isForeign &&
    !isAlliedOrVassalDest &&
    !alreadyAtWarWithTarget &&
    !forceDeclareWar
  ) {
    return {
      pendingWarMove: {
        fromId,
        toId,
        targetNationId: toT.ownerId,
        ...(armyStackId ? { armyStackId } : {}),
      },
      armyOrderSourceId: null,
      toastMessage: `${targetRelOwner?.name || 'Yabancı Devlet'} ile savaşta değilsiniz! Sınır ötesi harekat için Savaş İlanını onaylayın.`,
    };
  }

  let route = findArmyRouteAStar({
    fromId,
    toId,
    moverNationId: playerNationId,
    territories,
    nations,
    relations,
    wars,
    navalFleets,
    allowTargetWarDeclaration: alreadyAtWarWithTarget || forceDeclareWar,
  });

  let expeditionWaypoints: [number, number][] | undefined;
  if ((!route.reachable || route.hops.length === 0) && isTerritoryCoastal(fromT)) {
    const start = computeOffshorePortAnchor(fromT, territories);
    const departureBlocked = Boolean(findHostileSeaControlFleet({ fromCoords: fromT.centroid, toCoords: start, fromTerritory: fromT, moverNationId: playerNationId, navalFleets, wars }));
    const ports = isTerritoryCoastal(toT) ? [toT] : Object.values(territories)
      .filter((t) => t.id !== fromId && !t.rebelHeld && isTerritoryCoastal(t) && canMaintainStationedArmy({ armyOwnerId: playerNationId, hostOwnerId: t.ownerId, nations, relations, wars }))
      .sort((a, b) => sphericalDegDist(a.centroid, toT.centroid) - sphericalDegDist(b.centroid, toT.centroid))
      .slice(0, 16);
    if (!departureBlocked) for (const port of ports) {
      const onward = port.id === toId ? [] : findArmyRouteAStar({ fromId: port.id, toId, moverNationId: playerNationId, territories, nations, relations, wars, navalFleets, allowTargetWarDeclaration: alreadyAtWarWithTarget || forceDeclareWar }).hops;
      if (port.id !== toId && (!onward.length || onward[onward.length - 1] !== toId)) continue;
      const end = computeOffshorePortAnchor(port, territories);
      const seaRoute = findNavalSeaRoute({ fromCoords: start, toCoords: end, fromId, toId: port.id, moverNationId: playerNationId, territories, nations, relations, wars });
      if (!seaRoute?.length) continue;
      let previous = start;
      const blocked = seaRoute.some((point) => {
        const enemy = findHostileSeaControlFleet({ fromCoords: previous, toCoords: point, moverNationId: playerNationId, navalFleets, wars });
        previous = point;
        return Boolean(enemy);
      });
      if (!blocked) {
        expeditionWaypoints = [start, ...seaRoute];
        route = { reachable: true, hops: [port.id, ...onward] };
        break;
      }
    }
  }

  if (!route.reachable || route.hops.length === 0) {
    if (isForeign) {
      const corridor = findCorridorTransitNationsAStar({
        fromId,
        toId,
        moverNationId: playerNationId,
        territories,
        nations,
        relations,
        wars,
      });
      if (corridor.reachableWithAccess && corridor.firstBlockingNationId) {
        const blockingNat = nations[corridor.firstBlockingNationId];
        return {
          pendingWarMove: {
            fromId,
            moveRatio,
            toId,
            targetNationId: toT.ownerId,
            corridorBlockingNationId: corridor.firstBlockingNationId,
          },
          armyOrderSourceId: null,
          toastMessage: `${blockingNat?.name || 'Tarafsız Devlet'} topraklarından geçiş izni olmadan ${toT.name} hedefine karadan ulaşılamıyor!`,
        };
      }
    }
    return {
      toastMessage:
        route.blockedReason || 'Hedef bölgeye ulaşılabilir bir rota bulunamadı.',
    };
  }

  const [firstHopId, ...remainingHops] = route.hops;
  const firstHopTerr = territories[firstHopId];

  const ownStacks = !usingStationedArmy ? getProvinceOwnArmies(fromT) : [];
  const matchedOwnStack =
    !usingStationedArmy && armyStackId
      ? ownStacks.find((s) => s.id === armyStackId) || null
      : null;
  const playerStationedStacks = usingStationedArmy
    ? getOwnerStationedStacks(fromT, playerNationId)
    : [];
  const matchedStationedStack =
    usingStationedArmy && armyStackId
      ? playerStationedStacks.find((s) => s.id === armyStackId) || null
      : null;

  const availableSourceTroops = usingStationedArmy
    ? matchedStationedStack
      ? matchedStationedStack.troops
      : playerStationed!.troops
    : matchedOwnStack
    ? matchedOwnStack.troops
    : fromT.garrison;

  if (availableSourceTroops < MIN_MARCH_TROOPS) {
    return {
      toastMessage: `Hareket için şehirde en az ${MIN_MARCH_TROOPS} asker bulunmalıdır.`,
    };
  }

  const sendableTroops = computeSendableTroops(availableSourceTroops);
  const normalizedMoveRatio = Number.isFinite(moveRatio)
    ? Math.max(0, Math.min(1, moveRatio))
    : 0;
  const sendTroops = Math.min(
    sendableTroops,
    Math.round(sendableTroops * normalizedMoveRatio)
  );
  if (sendTroops < MIN_MARCH_TROOPS) {
    return {
      toastMessage: `Hareket için en az ${MIN_MARCH_TROOPS} asker sevk edilmelidir.`,
    };
  }

  let nextWars = wars;
  let nextNews = newsEvents;
  let toast: string | undefined;
  let warAnnouncement: WarAnnouncement | undefined;

  if (
    isForeign &&
    !isAlliedOrVassalDest &&
    !alreadyAtWarWithTarget &&
    forceDeclareWar
  ) {
    const targetNation = nations[toT.ownerId];
    const resolution = resolveWarParticipants(
      playerNationId,
      toT.ownerId,
      relations,
      nations,
      undefined,
      tick
    );

    const defAllyNames = resolution.defensiveAlliesCalled
      .map((id) => nations[id]?.name)
      .filter(Boolean);
    const attAllyNames = resolution.offensiveAlliesCalled
      .map((id) => nations[id]?.name)
      .filter(Boolean);

    const newWar: ActiveWar = {
      id: `war_${Date.now()}`,
      name: `${playerNation.name} - ${targetNation?.name} Savaşı`,
      attackerId: playerNationId,
      defenderId: toT.ownerId,
      attackers: resolution.attackers,
      defenders: resolution.defenders,
      startedTick: tick,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    };
    nextWars = [...wars, newWar];
    if (targetNation) {
      warAnnouncement = {
        id: newWar.id,
        warName: newWar.name,
        attackerId: playerNationId,
        attackerName: playerNation.name,
        attackerFlagCode: playerNation.flagCode,
        attackerColor: playerNation.color,
        defenderId: targetNation.id,
        defenderName: targetNation.name,
        defenderFlagCode: targetNation.flagCode,
        defenderColor: targetNation.color,
        isPlayerDefender: false,
        createdAtMs: Date.now(),
      };
    }

    let warDesc = `${playerNation.name} orduları ${toT.name} hedefine askeri harekat başlattı.`;
    if (attAllyNames.length > 0) {
      warDesc += ` Saldırı paktı ortağınız (${attAllyNames.join(', ')}) sizinle birlikte taarruza katıldı.`;
    }
    if (defAllyNames.length > 0) {
      warDesc += ` Hedefin savunma paktı müttefikleri (${defAllyNames.join(', ')}) savunmaya katıldı!`;
    }

    nextNews = [
      {
        id: `news_${Date.now()}_war`,
        tick,
        dateStr: formatGameDate(tick, gameMode),
        title: newWar.name,
        description: warDesc,
        type: 'WAR',
      },
      ...newsEvents.slice(0, 39),
    ];
    sound.playWarDrum();
    toast =
      defAllyNames.length > 0
        ? `${targetNation?.name} hedefine hareket başladı! Savunma Paktı (${defAllyNames.join(', ')}) savaşa dahil oldu!`
        : `${targetNation?.name} hedefine hareket başlatıldı ve savaş ilan edildi!`;
  } else {
    sound.playMarch();
    if (route.hops.length > 1) {
      toast = `Ordu ${route.hops.length} eyaletlik güzergâh üzerinden ${toT.name} hedefine harekete geçti!`;
    }
  }

  let workingNations: Record<string, Nation> = { ...nations };

  let sentUnits = scaleUnits(
    fromT.units || { infantry: fromT.garrison, armor: 0, airDrone: 0 },
    sendTroops / Math.max(1, availableSourceTroops)
  );
  let movedDonorNationId: string | undefined;
  let movedTechMultOverride: number | undefined;
  let movedModTierOverride: number | undefined;

  const updatedFromTerritory: Territory = usingStationedArmy
    ? (() => {
        if (matchedStationedStack) {
          sentUnits = fitUnitsToTargetTroops(matchedStationedStack.units, sendTroops);
          movedDonorNationId = matchedStationedStack.donorNationId;
          movedTechMultOverride = matchedStationedStack.techMultiplierOverride;
          movedModTierOverride = matchedStationedStack.modernizedTierOverride;
          const remTroops = Math.max(0, matchedStationedStack.troops - sendTroops);
          const remUnits = fitUnitsToTargetTroops(
            subtractUnitCompositions(matchedStationedStack.units, sentUnits),
            remTroops
          );
          const nextList = (fromT.stationedArmies || [])
            .map((st) =>
              st.id === matchedStationedStack.id
                ? { ...st, troops: remTroops, units: remUnits }
                : st
            )
            .filter((st) => st.troops > 0);
          return {
            ...fromT,
            stationedArmies: nextList.length > 0 ? nextList : undefined,
          };
        }

        const sourceUnits = playerStationed!.units || {
          infantry: playerStationed!.troops,
          armor: 0,
          airDrone: 0,
        };
        sentUnits = fitUnitsToTargetTroops(sourceUnits, sendTroops);
        movedDonorNationId = playerStationed!.donorNationId;
        movedTechMultOverride = playerStationed!.techMultiplierOverride;
        movedModTierOverride = playerStationed!.modernizedTierOverride;
        let toDeduct = sendTroops;
        const nextList = (fromT.stationedArmies || [])
          .map((st) => {
            if (st.ownerId !== playerNationId || toDeduct <= 0) return st;
            const take = Math.min(st.troops, toDeduct);
            toDeduct -= take;
            const rem = st.troops - take;
            return {
              ...st,
              troops: rem,
              units: fitUnitsToTargetTroops(
                subtractUnitCompositions(st.units, fitUnitsToTargetTroops(st.units, take)),
                rem
              ),
            };
          })
          .filter((st) => st.troops > 0);
        return {
          ...fromT,
          stationedArmies: nextList.length > 0 ? nextList : undefined,
        };
      })()
    : (() => {
        const deducted = deductFromProvinceOwnArmy(
          fromT,
          sendTroops,
          matchedOwnStack?.id
        );
        sentUnits = deducted.sentUnits;
        movedDonorNationId = deducted.donorNationId;
        movedTechMultOverride = deducted.techMultiplierOverride;
        movedModTierOverride = deducted.modernizedTierOverride;
        return deducted.updatedTerritory;
      })();

  let workingTerritories: Record<string, Territory> = {
    ...territories,
    [fromId]: updatedFromTerritory,
  };

  const firstHopIsNaval = Boolean(expeditionWaypoints) || !(fromT.neighbors || []).includes(firstHopId);

  let workingMovements: ArmyMovement[] = [
    ...movements,
    {
      id: `mv_${Date.now()}_${Math.random()}`,
      ownerId: playerNationId,
      fromTerritoryId: fromId,
      toTerritoryId: firstHopId,
      routeQueue: remainingHops,
      finalDestinationId: toId,
      isNaval: firstHopIsNaval,
      ...(expeditionWaypoints ? { fromCoords: fromT.centroid, toCoords: expeditionWaypoints[0], expeditionWaypoints: expeditionWaypoints.slice(1) } : {}),
      troops: sendTroops,
      units: sentUnits,
      progress: 0,
      ...(movedDonorNationId ? { donorNationId: movedDonorNationId } : {}),
      ...(movedTechMultOverride ? { techMultiplierOverride: movedTechMultOverride } : {}),
      ...(movedModTierOverride ? { modernizedTierOverride: movedModTierOverride } : {}),
      isAttack: Boolean(
        firstHopTerr &&
          firstHopTerr.ownerId !== playerNationId &&
          isAtWar(nextWars, playerNationId, firstHopTerr.ownerId)
      ),
    },
  ];

  let workingRelations = relations;

  // If this move declared a new war, add War Declaration AE, evaluate World Coalition, and trigger enemy counter-mobilization
  if (
    isForeign &&
    !isAlliedOrVassalDest &&
    !alreadyAtWarWithTarget &&
    forceDeclareWar
  ) {
    const pCur = workingNations[playerNationId] || playerNation;
    const warAeGain = adjustAggressiveExpansionGain(
      pCur,
      WAR_DECLARATION_BASE_AE
    );
    workingNations = {
      ...workingNations,
      [playerNationId]: {
        ...pCur,
        aggressiveExpansion: Math.min(
          100,
          Number(((pCur.aggressiveExpansion || 0) + warAeGain).toFixed(1))
        ),
      },
    };

    const coalitionRes = evaluateWorldCoalitionAt100AE({
      targetNationId: playerNationId,
      nations: workingNations,
      territories: workingTerritories,
      relations: workingRelations,
      wars: nextWars,
      tick,
      gameMode,
      newsEvents: nextNews,
      playerNationId,
    });
    if (coalitionRes.triggered) {
      nextWars = coalitionRes.wars;
      workingRelations = coalitionRes.relations;
      nextNews = coalitionRes.newsEvents;
      if (coalitionRes.warAnnouncement) {
        warAnnouncement = coalitionRes.warAnnouncement;
      }
      if (coalitionRes.toast) {
        toast = coalitionRes.toast;
      }
    }

    const aiCounter = evaluateWartimeAiOperations({
      nextTick: tick,
      playerNationId,
      nations: workingNations,
      territories: workingTerritories,
      relations: workingRelations,
      wars: nextWars,
      movements: workingMovements,
      navalFleets,
      aiAggressiveness: 'AGGRESSIVE',
      maxActionsPerPass: 2,
    });
    if (aiCounter) {
      workingNations = aiCounter.updatedNations;
      workingTerritories = aiCounter.updatedTerritories;
      if (aiCounter.updatedRelations) {
        workingRelations = aiCounter.updatedRelations;
      }
      if (aiCounter.newMovements.length > 0) {
        workingMovements = [...workingMovements, ...aiCounter.newMovements];
      }
      if (aiCounter.playerAlerts.length > 0 && !coalitionRes.triggered) {
        toast = `${toast || ''} ${aiCounter.playerAlerts[0]}`.trim();
      }
    }
  }

  return {
    nations: workingNations,
    relations: workingRelations,
    wars: nextWars,
    newsEvents: nextNews,
    territories: workingTerritories,
    movements: workingMovements,
    armyOrderSourceId: null,
    ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
    ...(warAnnouncement ? { warAnnouncement } : {}),
    ...(toast ? { toastMessage: toast } : {}),
  };
}

export function executeBatchArmyMoveDomain(params: {
  sourceIds: string[];
  toId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  navalFleets?: NavalFleet[];
  playerNationId: string;
  moveRatio: number;
  tick: number;
  gameMode: GameModeId;
  newsEvents: WorldNewsEvent[];
  speed: SpeedLevel;
  forceDeclareWar?: boolean;
}): EmpireActionPatch {
  const {
    sourceIds,
    toId,
    territories,
    nations,
    relations,
    wars,
    movements,
    navalFleets = [],
    playerNationId,
    moveRatio,
    tick,
    gameMode,
    newsEvents,
    speed,
    forceDeclareWar = false,
  } = params;

  const toT = territories[toId];
  const playerNation = nations[playerNationId];
  if (!toT || !playerNation) return {};

  const normalizedMoveRatio = Number.isFinite(moveRatio)
    ? Math.max(0, Math.min(1, moveRatio))
    : 1;

  const uniqueSourceIds = Array.from(new Set(sourceIds)).filter(
    (id) => id && id !== toId
  );
  if (uniqueSourceIds.length === 0) {
    return {
      toastMessage: 'Toplu sevk için önce en az 1 kaynak şehir seçin.',
    };
  }

  const eligibleSources: {
    terr: Territory;
    sendTroops: number;
    usingStationed: boolean;
  }[] = [];
  for (const sId of uniqueSourceIds) {
    const t = territories[sId];
    if (!t) continue;
    if (t.ownerId === playerNationId) {
      const sendable = computeSendableTroops(t.garrison);
      const sendTroops = Math.min(
        sendable,
        Math.round(sendable * normalizedMoveRatio)
      );
      if (sendTroops >= MIN_MARCH_TROOPS) {
        eligibleSources.push({ terr: t, sendTroops, usingStationed: false });
      }
    } else {
      const stArmy = getStationedArmyForOwner(t, playerNationId);
      if (!stArmy) continue;
      const sendable = computeSendableTroops(stArmy.troops);
      const sendTroops = Math.min(
        sendable,
        Math.round(sendable * normalizedMoveRatio)
      );
      if (sendTroops >= MIN_MARCH_TROOPS) {
        eligibleSources.push({ terr: t, sendTroops, usingStationed: true });
      }
    }
  }

  if (eligibleSources.length === 0) {
    return {
      toastMessage: `Seçili şehirlerde sevk edilebilir yeterli asker yok (en az ${MIN_MARCH_TROOPS} asker gereklidir).`,
    };
  }

  const isForeign = toT.ownerId !== playerNationId;
  const targetRelOwner = nations[toT.ownerId];
  const relWithTarget = isForeign
    ? getOrCreateRelation(relations, playerNationId, toT.ownerId)
    : null;
  const isAlliedOrVassalDest =
    Boolean(relWithTarget?.isAllied) ||
    Boolean(relWithTarget?.hasMilitaryAccess) ||
    targetRelOwner?.vassalOf === playerNationId ||
    playerNation.vassalOf === toT.ownerId;
  const alreadyAtWarWithTarget = Boolean(
    isForeign && isAtWar(wars, playerNationId, toT.ownerId)
  );
  if (forceDeclareWar && isForeign && !alreadyAtWarWithTarget && (relWithTarget?.truceUntilTick ?? 0) > tick) {
    return { toastMessage: `Ateşkes devam ediyor (${relWithTarget!.truceUntilTick - tick} gün kaldı); savaş açılamaz.` };
  }

  const allowRouteWar = alreadyAtWarWithTarget || forceDeclareWar;
  const destIsCoastal = Boolean(toT.isCoastal || isTerritoryCoastal(toT));
  const ownedCoastalPorts = !destIsCoastal
    ? Object.values(territories).filter(
        (t) =>
          t &&
          t.id !== toId &&
          t.ownerId === playerNationId &&
          !t.isOccupied &&
          Boolean(t.isCoastal || isTerritoryCoastal(t))
      )
    : [];

  // Check routes for each eligible city before triggering war declaration (with coastal naval transport + port-to-inland fallback for islands/overseas)
  const routedSources = eligibleSources
    .map((item) => {
      const route = findArmyRouteAStar({
        fromId: item.terr.id,
        toId,
        moverNationId: playerNationId,
        territories,
        nations,
        relations,
        wars,
        navalFleets,
        allowTargetWarDeclaration:
          allowRouteWar ||
          (isForeign && !isAlliedOrVassalDest && !alreadyAtWarWithTarget),
      });
      if (route.reachable && route.hops.length > 0) {
        return { ...item, hops: route.hops, isNavalFallback: false };
      }
      const srcIsCoastal = Boolean(
        item.terr.isCoastal || isTerritoryCoastal(item.terr)
      );
      if (
        srcIsCoastal &&
        destIsCoastal &&
        canCrossBySeaWithoutViolatingNeutralLand({
          fromCoords: item.terr.centroid,
          toCoords: toT.centroid,
          fromId: item.terr.id,
          toId,
          moverNationId: playerNationId,
          territories,
          nations,
          relations,
          wars,
          navalFleets,
        })
      ) {
        return { ...item, hops: [toId], isNavalFallback: true };
      }
      if (srcIsCoastal && ownedCoastalPorts.length > 0) {
        // Island/overseas army rallying to an inland province: sail to nearest friendly mainland port with an open sea lane + land route
        const sortedPorts = [...ownedCoastalPorts]
          .filter((p) => p.id !== item.terr.id)
          .sort(
            (a, b) =>
              sphericalDegDist(item.terr.centroid, a.centroid) -
              sphericalDegDist(item.terr.centroid, b.centroid)
          );
        for (const port of sortedPorts) {
          if (
            !canCrossBySeaWithoutViolatingNeutralLand({
              fromCoords: item.terr.centroid,
              toCoords: port.centroid,
              fromId: item.terr.id,
              toId: port.id,
              moverNationId: playerNationId,
              territories,
              nations,
              relations,
              wars,
              navalFleets,
            })
          ) {
            continue;
          }
          const portRoute = findArmyRouteAStar({
            fromId: port.id,
            toId,
            moverNationId: playerNationId,
            territories,
            nations,
            relations,
            wars,
            navalFleets,
            allowTargetWarDeclaration:
              allowRouteWar ||
              (isForeign && !isAlliedOrVassalDest && !alreadyAtWarWithTarget),
          });
          if (portRoute.reachable && portRoute.hops.length > 0) {
            return {
              ...item,
              hops: [port.id, ...portRoute.hops],
              isNavalFallback: true,
            };
          }
        }
      }
      return { ...item, hops: [] as string[], isNavalFallback: false };
    })
    .filter((item) => item.hops.length > 0);

  if (routedSources.length === 0) {
    if (isForeign && eligibleSources.length > 0) {
      const corridor = findCorridorTransitNationsAStar({
        fromId: eligibleSources[0].terr.id,
        toId,
        moverNationId: playerNationId,
        territories,
        nations,
        relations,
        wars,
      });
      if (corridor.reachableWithAccess && corridor.firstBlockingNationId) {
        const blockingNat = nations[corridor.firstBlockingNationId];
        const allEligibleIds = eligibleSources.map((e) => e.terr.id);
        return {
          pendingWarMove: {
            fromId: allEligibleIds[0],
            sourceTerritoryIds: allEligibleIds,
            moveRatio: normalizedMoveRatio,
            toId,
            targetNationId: toT.ownerId,
            corridorBlockingNationId: corridor.firstBlockingNationId,
          },
          armyOrderSourceId: null,
          toastMessage: `${blockingNat?.name || 'Tarafsız Devlet'} topraklarından geçiş izni olmadan ${toT.name} hedefine karadan ulaşılamıyor!`,
        };
      }
    }
    const seaBlocker =
      eligibleSources.length > 0
        ? findHostileSeaControlFleet({
            fromCoords: eligibleSources[0].terr.centroid,
            toCoords: toT.centroid,
            fromTerritory: eligibleSources[0].terr,
            moverNationId: playerNationId,
            navalFleets,
            wars,
          })
        : null;
    return {
      toastMessage: seaBlocker
        ? `${seaBlocker.name} deniz hâkimiyetini tutuyor! Önce kendi donanmanızı gönderip düşman gemilerini yok etmeden bu denizden asker geçiremezsiniz.`
        : 'Seçili şehirlerden hedef eyalete ulaşılabilir kara/deniz rotası bulunamadı.',
    };
  }

  // AoH3 Rule: Confirm war declaration before crossing into neutral foreign territory
  if (
    isForeign &&
    !isAlliedOrVassalDest &&
    !alreadyAtWarWithTarget &&
    !forceDeclareWar
  ) {
    const validIds = routedSources.map((r) => r.terr.id);
    return {
      pendingWarMove: {
        fromId: validIds[0],
        sourceTerritoryIds: validIds,
        moveRatio: normalizedMoveRatio,
        toId,
        targetNationId: toT.ownerId,
      },
      armyOrderSourceId: null,
      toastMessage: `${targetRelOwner?.name || 'Yabancı Devlet'} ile savaşta değilsiniz! ${validIds.length} orduluk toplu harekat için Savaş İlanını onaylayın.`,
    };
  }

  let nextWars = wars;
  let nextRelations = relations;
  let nextNews = newsEvents;
  let warNotice = '';
  let warAnnouncement: WarAnnouncement | undefined;
  let declaredNewWar = false;

  if (
    isForeign &&
    !isAlliedOrVassalDest &&
    !alreadyAtWarWithTarget &&
    forceDeclareWar
  ) {
    const targetNation = nations[toT.ownerId];
    const resolution = resolveWarParticipants(
      playerNationId,
      toT.ownerId,
      relations,
      nations,
      undefined,
      tick
    );
    const defAllyNames = resolution.defensiveAlliesCalled
      .map((id) => nations[id]?.name)
      .filter(Boolean);
    const attAllyNames = resolution.offensiveAlliesCalled
      .map((id) => nations[id]?.name)
      .filter(Boolean);

    const newWar: ActiveWar = {
      id: `war_${Date.now()}`,
      name: `${playerNation.name} - ${targetNation?.name} Savaşı`,
      attackerId: playerNationId,
      defenderId: toT.ownerId,
      attackers: resolution.attackers,
      defenders: resolution.defenders,
      startedTick: tick,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    };
    nextWars = [...wars, newWar];
    declaredNewWar = true;
    const relKey = relationKey(playerNationId, toT.ownerId);
    const prevRel = getOrCreateRelation(relations, playerNationId, toT.ownerId);
    nextRelations = {
      ...relations,
      [relKey]: {
        ...prevRel,
        score: Math.min(prevRel.score, -85),
        isAllied: false,
        allianceType: null,
        hasTradeAgreement: false,
        hasNonAggression: false,
        hasMilitaryAccess: false,
      },
    };
    if (targetNation) {
      warAnnouncement = {
        id: newWar.id,
        warName: newWar.name,
        attackerId: playerNationId,
        attackerName: playerNation.name,
        attackerFlagCode: playerNation.flagCode,
        attackerColor: playerNation.color,
        defenderId: targetNation.id,
        defenderName: targetNation.name,
        defenderFlagCode: targetNation.flagCode,
        defenderColor: targetNation.color,
        isPlayerDefender: false,
        createdAtMs: Date.now(),
      };
    }

    let warDesc = `${playerNation.name}, ${routedSources.length} eyaletlik toplu orduyu ${toT.name} hedefine sevk etti.`;
    if (attAllyNames.length > 0) {
      warDesc += ` Saldırı paktı ortağınız (${attAllyNames.join(', ')}) taarruza katıldı.`;
    }
    if (defAllyNames.length > 0) {
      warDesc += ` Savunma paktı müttefikleri (${defAllyNames.join(', ')}) savaşa dahil oldu!`;
    }

    nextNews = [
      {
        id: `news_${Date.now()}_war`,
        tick,
        dateStr: formatGameDate(tick, gameMode),
        title: newWar.name,
        description: warDesc,
        type: 'WAR',
      },
      ...newsEvents.slice(0, 39),
    ];
    sound.playWarHorn();
    warNotice =
      defAllyNames.length > 0
        ? ` Savaş ilan edildi (Savunma Paktı: ${defAllyNames.join(', ')})!`
        : ' Savaş ilan edildi!';
  } else {
    sound.playMarch();
  }

  let workingNations: Record<string, Nation> = {
    ...nations,
    [playerNationId]: {
      ...playerNation,
      ...(declaredNewWar
        ? {
            aggressiveExpansion: Math.min(
              100,
              (playerNation.aggressiveExpansion || 0) +
                adjustAggressiveExpansionGain(playerNation, WAR_DECLARATION_BASE_AE)
            ),
          }
        : {}),
    },
  };

  let workingTerritories: Record<string, Territory> = { ...territories };
  const addedMovements: ArmyMovement[] = [];
  let totalTroopsSent = 0;

  routedSources.forEach((item, idx) => {
    const src = workingTerritories[item.terr.id];
    if (!src) return;
    const [firstHopId, ...remainingHops] = item.hops;
    const firstHopTerr = workingTerritories[firstHopId];

    const stArmy = item.usingStationed
      ? getStationedArmyForOwner(src, playerNationId)
      : null;
    const availTroops = item.usingStationed
      ? stArmy?.troops || 0
      : src.garrison;
    if (availTroops < MIN_MARCH_TROOPS) return;
    const actualSend = Math.min(availTroops, item.sendTroops);

    const sourceUnits = item.usingStationed
      ? stArmy?.units || { infantry: availTroops, armor: 0, airDrone: 0 }
      : src.units || { infantry: src.garrison, armor: 0, airDrone: 0 };
    const sentUnits = scaleUnits(
      sourceUnits,
      actualSend / Math.max(1, availTroops)
    );
    const remainingUnits = {
      infantry: Math.max(0, sourceUnits.infantry - sentUnits.infantry),
      armor: Math.max(0, sourceUnits.armor - sentUnits.armor),
      airDrone: Math.max(0, sourceUnits.airDrone - sentUnits.airDrone),
    };

    if (item.usingStationed) {
      const remSt = Math.max(0, availTroops - actualSend);
      const nextStList = (src.stationedArmies || [])
        .map((s) =>
          s.ownerId === playerNationId
            ? { ...s, troops: remSt, units: remainingUnits }
            : s
        )
        .filter((s) => s.troops > 0);
      workingTerritories[src.id] = {
        ...src,
        stationedArmies: nextStList.length > 0 ? nextStList : undefined,
      };
    } else {
      workingTerritories[src.id] = {
        ...src,
        garrison: Math.max(0, src.garrison - actualSend),
        units: remainingUnits,
      };
    }

    totalTroopsSent += actualSend;

    addedMovements.push({
      id: `mv_batch_${Date.now()}_${idx}_${src.id}`,
      ownerId: playerNationId,
      fromTerritoryId: src.id,
      toTerritoryId: firstHopId,
      routeQueue: remainingHops,
      finalDestinationId: toId,
      troops: actualSend,
      units: sentUnits,
      progress: 0,
      isNaval: item.isNavalFallback || undefined,
      isAttack: Boolean(
        firstHopTerr &&
          firstHopTerr.ownerId !== playerNationId &&
          isAtWar(nextWars, playerNationId, firstHopTerr.ownerId)
      ),
    });
  });

  let workingMovements = [...movements, ...addedMovements];

  const skippedCount = uniqueSourceIds.length - routedSources.length;
  let toast = `${routedSources.length} şehirden ${(totalTroopsSent / 1000).toFixed(1)}B asker ${toT.name} hedefine sevk edildi!${warNotice}`;
  if (skippedCount > 0) {
    toast += ` (${skippedCount} şehirde yetersiz garnizon/rota atlandı)`;
  }

  if (declaredNewWar) {
    const coalitionRes = evaluateWorldCoalitionAt100AE({
      targetNationId: playerNationId,
      playerNationId,
      tick,
      gameMode,
      nations: workingNations,
      territories: workingTerritories,
      relations: nextRelations,
      wars: nextWars,
      newsEvents: nextNews,
    });
    if (coalitionRes.triggered) {
      nextWars = coalitionRes.wars;
      nextRelations = coalitionRes.relations;
      nextNews = coalitionRes.newsEvents;
      if (coalitionRes.warAnnouncement) {
        warAnnouncement = coalitionRes.warAnnouncement;
      }
      if (coalitionRes.toast) {
        toast = `${toast} ${coalitionRes.toast}`.trim();
      }
    }

    const aiCounter = evaluateWartimeAiOperations({
      nextTick: tick,
      playerNationId,
      nations: workingNations,
      territories: workingTerritories,
      relations: nextRelations,
      wars: nextWars,
      movements: workingMovements,
      navalFleets,
      aiAggressiveness: 'AGGRESSIVE',
      maxActionsPerPass: 2,
    });
    if (aiCounter) {
      workingNations = aiCounter.updatedNations;
      workingTerritories = aiCounter.updatedTerritories;
      if (aiCounter.updatedRelations) {
        nextRelations = aiCounter.updatedRelations;
      }
      if (aiCounter.newMovements.length > 0) {
        workingMovements = [...workingMovements, ...aiCounter.newMovements];
      }
      if (aiCounter.playerAlerts.length > 0) {
        toast = `${toast} ${aiCounter.playerAlerts[0]}`.trim();
      }
    }
  }

  return {
    nations: workingNations,
    relations: nextRelations,
    wars: nextWars,
    newsEvents: nextNews,
    territories: workingTerritories,
    movements: workingMovements,
    armyOrderSourceId: null,
    ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
    ...(warAnnouncement ? { warAnnouncement } : {}),
    toastMessage: toast,
  };
}

export function siegeBombardmentDomain(params: {
  territoryId: string;
  method: 'ARTILLERY' | 'DRONE_RAID';
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars?: ActiveWar[];
  playerNationId: string;
  gameMode: GameModeId;
}): EmpireActionPatch {
  const {
    territoryId,
    method,
    territories,
    nations,
    wars,
    playerNationId,
    gameMode,
  } = params;
  const t = territories[territoryId];
  const p = nations[playerNationId];
  if (!t || !p || t.ownerId === playerNationId) return {};

  if (wars && !isAtWar(wars, playerNationId, t.ownerId)) {
    return {
      toastMessage: `${t.name} sahibine karşı aktif savaşınız bulunmuyor; barış halinde bombardıman yapılamaz!`,
    };
  }

  const hasAdjacentFrontline = t.neighbors.some(
    (nbId) => territories[nbId]?.ownerId === playerNationId
  );
  if (!hasAdjacentFrontline) {
    return {
      toastMessage: `Kuşatma bombardımanı için ${t.name} eyaletine komşu bir sınır sancağımız olmalıdır!`,
    };
  }

  if ((t.castleWallHp ?? 100) <= 0) {
    return {
      toastMessage: `${t.name} Kalesinin surları zaten tamamen yıkıldı (%0)! Ordunuzu şehre yürüterek muharebeyi başlatın.`,
    };
  }

  if (method === 'ARTILLERY') {
    if (p.treasury < 180) {
      return {
        toastMessage: 'Kuşatma topçu bombardımanı için 180 Altın gerekli.',
      };
    }
    sound.playWarHorn();
    const wallBefore = Math.max(0, Math.min(100, t.castleWallHp ?? 100));
    const wallAfter = Math.max(0, wallBefore - 35);
    const newGarrison = Math.max(0, Math.round(t.garrison * 0.9));
    const garrisonLoss = Math.max(0, t.garrison - newGarrison);
    return {
      nations: {
        ...nations,
        [playerNationId]: { ...p, treasury: p.treasury - 180 },
      },
      territories: {
        ...territories,
        [territoryId]: {
          ...t,
          castleWallHp: wallAfter,
          garrison: newGarrison,
          units: scaleUnits(t.units, newGarrison / Math.max(1, t.garrison)),
          ...(t.siege ? { siege: { ...t.siege, wallIntegrity: wallAfter } } : {}),
        },
      },
      toastMessage: `${t.name} Kalesi topçu ateşine tutuldu: surlar %${wallBefore} → %${wallAfter}; garnizon ${t.garrison.toLocaleString('tr-TR')} → ${newGarrison.toLocaleString('tr-TR')} asker (${garrisonLoss.toLocaleString('tr-TR')} kayıp).`,
    };
  }

  if ((p.clanInfluence ?? 0) < 20 || p.treasury < 220) {
    return {
      toastMessage:
        gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512'
          ? 'Şahi Topu & Lağımcı Hücumu için 220 Altın ve 20 Klan Nüfuzu gerekli.'
          : gameMode === 'SICK_MAN_1876'
          ? 'Krupp Topçu & Tabya Hücumu için 220 Altın ve 20 Klan Nüfuzu gerekli.'
          : 'Nokta Kuşatma Baskını için 220 Altın ve 20 Klan Nüfuzu gerekli.',
    };
  }

  sound.playWarHorn();
  const wallBefore = Math.max(0, Math.min(100, t.castleWallHp ?? 100));
  const wallAfter = Math.max(0, wallBefore - 45);
  const newGarrison = Math.max(0, Math.round(t.garrison * 0.82));
  const garrisonLoss = Math.max(0, t.garrison - newGarrison);
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - 220,
        clanInfluence: Math.max(0, (p.clanInfluence || 0) - 20),
      },
    },
    territories: {
      ...territories,
        [territoryId]: {
          ...t,
          castleWallHp: wallAfter,
          garrison: newGarrison,
          units: scaleUnits(t.units, newGarrison / Math.max(1, t.garrison)),
          ...(t.siege ? { siege: { ...t.siege, wallIntegrity: wallAfter } } : {}),
      },
    },
    toastMessage:
      gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512'
        ? `${t.name} Kalesine Şahi & Lağımcı hücumu yapıldı: surlar %${wallBefore} → %${wallAfter}; garnizon ${t.garrison.toLocaleString('tr-TR')} → ${newGarrison.toLocaleString('tr-TR')} asker (${garrisonLoss.toLocaleString('tr-TR')} kayıp).`
        : gameMode === 'SICK_MAN_1876'
        ? `${t.name} Tabyasına Krupp kuşatma hücumu yapıldı: surlar %${wallBefore} → %${wallAfter}; garnizon ${t.garrison.toLocaleString('tr-TR')} → ${newGarrison.toLocaleString('tr-TR')} asker (${garrisonLoss.toLocaleString('tr-TR')} kayıp).`
        : `${t.name} Kalesine kuşatma baskını düzenlendi: surlar %${wallBefore} → %${wallAfter}; garnizon ${t.garrison.toLocaleString('tr-TR')} → ${newGarrison.toLocaleString('tr-TR')} asker (${garrisonLoss.toLocaleString('tr-TR')} kayıp).`,
  };
}

/**
 * Gathers excess safe reserve troops from adjacent friendly provinces straight into `targetTerritoryId`.
 * Respects active battles and sieges so frontline defenders are never stripped mid-combat.
 */
export function mergeNeighborArmiesDomain(params: {
  targetTerritoryId: string;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  playerNationId: string;
  speed: SpeedLevel;
}): EmpireActionPatch {
  const {
    targetTerritoryId,
    territories,
    wars,
    battles,
    movements,
    playerNationId,
    speed,
  } = params;

  const target = territories[targetTerritoryId];
  if (!target || target.ownerId !== playerNationId) {
    return {
      toastMessage: 'Orduları yalnızca kendi kontrolünüzdeki bir şehirde birleştirebilirsiniz.',
    };
  }

  const battleTerrIds = new Set(battles.map((b) => b.territoryId));
  const nextTerritories = { ...territories };
  const addedMovements: ArmyMovement[] = [];
  let totalMergedTroops = 0;
  let mergedSourceCount = 0;

  for (const nbId of target.neighbors) {
    const nb = nextTerritories[nbId];
    if (!nb || nb.ownerId !== playerNationId) continue;
    if (nb.siege || battleTerrIds.has(nbId)) continue;

    const bordersActiveEnemy = nb.neighbors.some((n2Id) => {
      const n2 = nextTerritories[n2Id];
      return Boolean(
        n2 &&
          n2.ownerId !== playerNationId &&
          isAtWar(wars, playerNationId, n2.ownerId)
      );
    });
    const reserve = bordersActiveEnemy ? 1000 : 0;
    const sendable = Math.floor(nb.garrison - reserve);
    if (sendable < MIN_MARCH_TROOPS) continue;

    const deducted = deductFromProvinceOwnArmy(nb, sendable);
    nextTerritories[nbId] = deducted.updatedTerritory;

    addedMovements.push({
      id: `mv_merge_${Date.now()}_${nbId}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: playerNationId,
      fromTerritoryId: nbId,
      toTerritoryId: targetTerritoryId,
      finalDestinationId: targetTerritoryId,
      troops: deducted.movedTroops,
      units: deducted.sentUnits,
      progress: 0,
      isAttack: false,
      mergeOnArrival: true,
      ...(deducted.donorNationId ? { donorNationId: deducted.donorNationId } : {}),
      ...(deducted.techMultiplierOverride
        ? { techMultiplierOverride: deducted.techMultiplierOverride }
        : {}),
      ...(deducted.modernizedTierOverride
        ? { modernizedTierOverride: deducted.modernizedTierOverride }
        : {}),
    });

    totalMergedTroops += deducted.movedTroops;
    mergedSourceCount++;
  }

  // Also merge any separate local stacks already standing inside target province!
  const localMerge = mergeProvinceArmiesInPlace(
    nextTerritories[targetTerritoryId] || target,
    playerNationId
  );
  if (localMerge.mergedCount >= 2) {
    nextTerritories[targetTerritoryId] = localMerge.updatedTerritory;
  }

  if (addedMovements.length === 0) {
    if (localMerge.mergedCount >= 2) {
      sound.playClick();
      return {
        territories: nextTerritories,
        toastMessage: `${target.name} şehrindeki ${localMerge.mergedCount} ayrı ordu tek komuta altında birleştirildi (${localMerge.totalTroops.toLocaleString('tr-TR')} asker).`,
      };
    }
    return {
      toastMessage:
        'Komşu eyaletlerde birleştirilebilecek güvenli yedek birlik yok (Savaş/kuşatma altındaki veya yalnız sınır nöbetçileri yerinde kalır).',
    };
  }

  sound.playMarch();
  return {
    territories: nextTerritories,
    movements: [...movements, ...addedMovements],
    ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
    toastMessage: `${mergedSourceCount} komşu şehirden ${totalMergedTroops.toLocaleString('tr-TR')} asker ${target.name} merkezinde birleşmek üzere harekete geçti!`,
  };
}

/**
 * Rallies and merges ALL reachable player armies across the entire empire (including stationed detachments
 * in allied/vassal territories and coastal island/overseas garrisons) into a single chosen province (`targetTerritoryId`).
 * Skips provinces currently locked in active battle or under enemy siege so frontline fights are never abandoned mid-combat.
 */
export function gatherAllArmiesToTerritoryDomain(params: {
  targetTerritoryId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  navalFleets?: NavalFleet[];
  playerNationId: string;
  speed: SpeedLevel;
  moveRatio?: number;
}): EmpireActionPatch {
  const {
    targetTerritoryId,
    territories,
    nations,
    relations,
    wars,
    battles,
    movements,
    navalFleets = [],
    playerNationId,
    speed,
    moveRatio = 1,
  } = params;

  const target = territories[targetTerritoryId];
  if (!target) return {};

  const canRallyHere =
    target.ownerId === playerNationId ||
    canMaintainStationedArmy({
      armyOwnerId: playerNationId,
      hostOwnerId: target.ownerId,
      nations,
      relations,
      wars,
    });

  if (!canRallyHere) {
    return {
      toastMessage:
        'Tüm orduları yalnızca kendi kontrolünüzdeki veya askeri geçiş izniniz olan dost bir bölgede toplayabilirsiniz.',
    };
  }

  const normalizedRatio = Number.isFinite(moveRatio)
    ? Math.max(0.1, Math.min(1, moveRatio))
    : 1;
  const battleTerrIds = new Set(battles.map((b) => b.territoryId));
  const targetIsCoastal = Boolean(
    target.isCoastal || isTerritoryCoastal(target)
  );

  const nextTerritories: Record<string, Territory> = { ...territories };
  const addedMovements: ArmyMovement[] = [];
  let totalGatheredTroops = 0;
  let gatheredSourceCount = 0;

  for (const srcTerr of Object.values(territories)) {
    if (!srcTerr || srcTerr.id === targetTerritoryId) continue;
    if (srcTerr.siege || battleTerrIds.has(srcTerr.id)) continue;

    const isOwnProvince = srcTerr.ownerId === playerNationId;
    const stArmy = !isOwnProvince
      ? getStationedArmyForOwner(srcTerr, playerNationId)
      : null;
    if (!isOwnProvince && !stArmy) continue;

    const availTroops = isOwnProvince ? srcTerr.garrison : stArmy!.troops;
    const sendable = computeSendableTroops(availTroops);
    const sendTroops = Math.min(
      sendable,
      Math.round(sendable * normalizedRatio)
    );
    if (sendTroops < MIN_MARCH_TROOPS) continue;

    const route = findArmyRouteAStar({
      fromId: srcTerr.id,
      toId: targetTerritoryId,
      moverNationId: playerNationId,
      territories,
      nations,
      relations,
      wars,
      navalFleets,
      allowTargetWarDeclaration: false,
    });

    let hops: string[] = [];
    let isNavalLeg = false;
    if (route.reachable && route.hops.length > 0) {
      hops = route.hops;
    } else {
      const srcIsCoastal = Boolean(
        srcTerr.isCoastal || isTerritoryCoastal(srcTerr)
      );
      if (
        srcIsCoastal &&
        targetIsCoastal &&
        canCrossBySeaWithoutViolatingNeutralLand({
          fromCoords: srcTerr.centroid,
          toCoords: target.centroid,
          fromId: srcTerr.id,
          toId: targetTerritoryId,
          moverNationId: playerNationId,
          territories,
          nations,
          relations,
          wars,
          navalFleets,
        })
      ) {
        hops = [targetTerritoryId];
        isNavalLeg = true;
      }
    }

    if (hops.length === 0) continue;

    const [firstHopId, ...remainingHops] = hops;
    const srcUnits = isOwnProvince
      ? srcTerr.units || { infantry: srcTerr.garrison, armor: 0, airDrone: 0 }
      : stArmy!.units || { infantry: stArmy!.troops, armor: 0, airDrone: 0 };
    const sentUnits = scaleUnits(
      srcUnits,
      sendTroops / Math.max(1, availTroops)
    );
    const remainingUnits = {
      infantry: Math.max(0, srcUnits.infantry - sentUnits.infantry),
      armor: Math.max(0, srcUnits.armor - sentUnits.armor),
      airDrone: Math.max(0, srcUnits.airDrone - sentUnits.airDrone),
    };

    if (isOwnProvince) {
      const deducted = deductFromProvinceOwnArmy(srcTerr, sendTroops);
      nextTerritories[srcTerr.id] = deducted.updatedTerritory;
      addedMovements.push({
        id: `mv_gather_${Date.now()}_${gatheredSourceCount}_${srcTerr.id}`,
        ownerId: playerNationId,
        fromTerritoryId: srcTerr.id,
        toTerritoryId: firstHopId,
        routeQueue: remainingHops,
        finalDestinationId: targetTerritoryId,
        troops: deducted.movedTroops,
        units: deducted.sentUnits,
        progress: 0,
        isNaval: isNavalLeg || undefined,
        isAttack: false,
        mergeOnArrival: true,
        ...(deducted.donorNationId ? { donorNationId: deducted.donorNationId } : {}),
        ...(deducted.techMultiplierOverride
          ? { techMultiplierOverride: deducted.techMultiplierOverride }
          : {}),
        ...(deducted.modernizedTierOverride
          ? { modernizedTierOverride: deducted.modernizedTierOverride }
          : {}),
      });
      totalGatheredTroops += deducted.movedTroops;
      gatheredSourceCount += 1;
      continue;
    } else {
      const remSt = Math.max(0, availTroops - sendTroops);
      const nextStList = (srcTerr.stationedArmies || [])
        .map((s) =>
          s.ownerId === playerNationId
            ? { ...s, troops: remSt, units: remainingUnits }
            : s
        )
        .filter((s) => s.troops > 0);
      nextTerritories[srcTerr.id] = {
        ...srcTerr,
        stationedArmies: nextStList.length > 0 ? nextStList : undefined,
      };
    }

    addedMovements.push({
      id: `mv_gather_${Date.now()}_${gatheredSourceCount}_${srcTerr.id}`,
      ownerId: playerNationId,
      fromTerritoryId: srcTerr.id,
      toTerritoryId: firstHopId,
      routeQueue: remainingHops,
      finalDestinationId: targetTerritoryId,
      troops: sendTroops,
      units: sentUnits,
      progress: 0,
      isNaval: isNavalLeg || undefined,
      isAttack: false,
      mergeOnArrival: true,
    });

    totalGatheredTroops += sendTroops;
    gatheredSourceCount += 1;
  }

  if (addedMovements.length === 0) {
    return {
      toastMessage: `${cleanProvinceName(target.name)} dışında toplanabilecek uygun birlik bulunamadı (diğer ordular zaten burada, yürüyüşte veya muharebede).`,
    };
  }

  sound.playMarch();
  return {
    territories: nextTerritories,
    movements: [...movements, ...addedMovements],
    armyOrderSourceId: null,
    ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
    toastMessage: `${gatheredSourceCount} bölgedeki toplam ${totalGatheredTroops.toLocaleString('tr-TR')} asker ${cleanProvinceName(target.name)} merkezinde tek orduda birleşmek üzere harekete geçti!`,
  };
}

/**
 * Disbands 50% or 100% of stationed garrison on peaceful owned territory and refunds 75% to manpower pool.
 * Strictly blocked during active combat or siege to prevent war-score denial exploits.
 */
export function disbandArmyDomain(params: {
  territoryId: string;
  ratio: 0.5 | 1;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  battles: ActiveBattle[];
  playerNationId: string;
}): EmpireActionPatch {
  const { territoryId, ratio, territories, nations, battles, playerNationId } = params;
  const terr = territories[territoryId];
  const playerNation = nations[playerNationId];
  if (!terr || !playerNation || terr.ownerId !== playerNationId) return {};

  if (terr.siege || battles.some((b) => b.territoryId === territoryId)) {
    return {
      toastMessage:
        'Aktif muharebe veya kuşatma altındaki bir şehirde asker silinemez (terhis engellendi)!',
    };
  }

  if (terr.garrison <= 0) {
    return { toastMessage: 'Bu şehirde silinecek / terhis edilecek asker yok.' };
  }

  const disbandedTroops =
    ratio >= 1
      ? Math.max(0, Math.floor(terr.garrison))
      : Math.max(0, Math.floor(terr.garrison * ratio));
  if (disbandedTroops <= 0) return {};

  const deducted = deductFromProvinceOwnArmy(terr, disbandedTroops);
  const refundedManpower = Math.round(deducted.movedTroops * 0.75);
  sound.playClick();

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...playerNation,
        manpower: playerNation.manpower + refundedManpower,
      },
    },
    territories: {
      ...territories,
      [territoryId]: deducted.updatedTerritory,
    },
    toastMessage: `${terr.name}: ${deducted.movedTroops.toLocaleString('tr-TR')} asker silindi/terhis edildi (+${refundedManpower.toLocaleString('tr-TR')} İnsan Gücü rezerve iade edildi).`,
  };
}

/**
 * Merges all separate armies standing in the SAME province (`territoryId`) into ONE unified army.
 */
export function mergeProvinceArmiesDomain(params: {
  territoryId: string;
  territories: Record<string, Territory>;
  battles: ActiveBattle[];
  playerNationId: string;
}): EmpireActionPatch {
  const { territoryId, territories, battles, playerNationId } = params;
  const terr = territories[territoryId];
  if (!terr) return {};

  if (terr.siege || battles.some((b) => b.territoryId === territoryId)) {
    return {
      toastMessage: 'Aktif muharebe veya kuşatma sırasında ordular birleştirilemez!',
    };
  }

  const res = mergeProvinceArmiesInPlace(terr, playerNationId);
  if (res.mergedCount < 2) {
    return {
      toastMessage: 'Bu şehirde birleştirilecek birden fazla ayrı ordu bulunmuyor.',
    };
  }

  sound.playClick();
  return {
    territories: {
      ...territories,
      [territoryId]: res.updatedTerritory,
    },
    toastMessage: `${cleanProvinceName(terr.name)}: ${res.mergedCount} ayrı ordu tek komuta altında birleştirildi (${res.totalTroops.toLocaleString('tr-TR')} asker).`,
  };
}

/**
 * Splits the selected (or largest) army standing in `territoryId` into TWO equal independent armies (`50% / 50%`)
 * right in the same province without marching anywhere.
 */
export function splitProvinceArmyDomain(params: {
  territoryId: string;
  armyStackId?: string | null;
  territories: Record<string, Territory>;
  battles: ActiveBattle[];
  playerNationId: string;
}): EmpireActionPatch {
  const {
    territoryId,
    armyStackId = null,
    territories,
    battles,
    playerNationId,
  } = params;
  const terr = territories[territoryId];
  if (!terr) return {};

  if (terr.siege || battles.some((b) => b.territoryId === territoryId)) {
    return {
      toastMessage: 'Aktif muharebe veya kuşatma sırasında ordu ikiye bölünemez!',
    };
  }

  const isOwn = terr.ownerId === playerNationId;
  const playerStationed = !isOwn
    ? getStationedArmyForOwner(terr, playerNationId)
    : null;
  if (!isOwn && !playerStationed) {
    return {
      toastMessage: 'Yalnızca kendi ordularınızı ikiye bölebilirsiniz.',
    };
  }

  const splitRes = splitProvinceArmyInHalf(terr, armyStackId, playerNationId);
  if (!splitRes) {
    return {
      toastMessage: 'İkiye bölünecek yeterli büyüklükte bir ordu bulunamadı.',
    };
  }

  sound.playClick();
  return {
    territories: {
      ...territories,
      [territoryId]: splitRes.updatedTerritory,
    },
    toastMessage: `${cleanProvinceName(terr.name)}: Ordu ikiye bölündü (${splitRes.firstTroops.toLocaleString('tr-TR')} + ${splitRes.secondTroops.toLocaleString('tr-TR')} asker · ×${splitRes.totalStacksAfter} Ordu).`,
  };
}
