import {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  SpeedLevel,
  Territory,
  WarAnnouncement,
  WorldNewsEvent
} from '../../types/game';
import { evaluateWartimeAiOperations } from '../aiAndRebellionEngine';
import {
  evaluateWorldCoalitionAt100AE,
  getOrCreateRelation,
  isAtWar,
  WAR_DECLARATION_BASE_AE
} from '../core/diplomacyHelpers';
import {
  deductFromProvinceOwnArmy,
  fitUnitsToTargetTroops,
  getOwnerStationedStacks,
  getProvinceOwnArmies
} from '../core/separateArmiesHelpers';
import {
  canMaintainStationedArmy,
  getStationedArmyForOwner,
} from '../core/stationedArmyHelpers';
import { scaleUnits, subtractUnitCompositions } from '../core/unitHelpers';
import { computeOffshorePortAnchor, findHostileSeaControlFleet } from '../navalFleetEngine';
import {
  findArmyRouteAStar,
  findCorridorTransitNationsAStar,
  findNavalSeaRoute,
  sphericalDegDist
} from '../pathfindingEngine';
import {
  adjustAggressiveExpansionGain,
  formatGameDate,
  resolveWarParticipants,
} from '../simulationEngine';
import { isTerritoryCoastal } from '../worldBuilder';
import { checkStraitCrossingBlock } from '../straitPolicyEngine';
import { EmpireActionPatch } from './empireActionTypes';

import { computeSendableTroops, MIN_MARCH_TROOPS } from './empireActionTypes';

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
      const blocked = seaRoute.some((point, idx) => {
        const enemy = findHostileSeaControlFleet({ fromCoords: previous, toCoords: point, toTerritory: idx === seaRoute.length - 1 ? port : null, moverNationId: playerNationId, navalFleets, wars });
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

  const routeNodes = [fromId, ...route.hops];
  for (let i = 0; i < routeNodes.length - 1; i++) {
    const block = checkStraitCrossingBlock({
      fromId: routeNodes[i],
      toId: routeNodes[i + 1],
      movingNationId: playerNationId,
      territories,
      nations,
      relations,
      wars,
    });
    if (block.blocked) {
      return {
        toastMessage: `${block.straitName}, ${block.controllerName} tarafından kapatıldığı için bu boğazdan geçiş yapılamıyor!`,
      };
    }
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
  let soundCue: EmpireActionPatch['soundCue'] = 'march';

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
    soundCue = 'warDrum';
    toast =
      defAllyNames.length > 0
        ? `${targetNation?.name} hedefine hareket başladı! Savunma Paktı (${defAllyNames.join(', ')}) savaşa dahil oldu!`
        : `${targetNation?.name} hedefine hareket başlatıldı ve savaş ilan edildi!`;
  } else {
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
    soundCue,
  };
}

