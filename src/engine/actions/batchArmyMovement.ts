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
import { sound } from '../../utils/soundEngine';
import { evaluateWartimeAiOperations } from '../aiAndRebellionEngine';
import {
  evaluateWorldCoalitionAt100AE,
  getOrCreateRelation,
  isAtWar,
  relationKey,
  WAR_DECLARATION_BASE_AE,
} from '../core/diplomacyHelpers';
import {
  getStationedArmyForOwner
} from '../core/stationedArmyHelpers';
import { scaleUnits } from '../core/unitHelpers';
import { findHostileSeaControlFleet } from '../navalFleetEngine';
import {
  canCrossBySeaWithoutViolatingNeutralLand,
  findArmyRouteAStar,
  findCorridorTransitNationsAStar,
  sphericalDegDist
} from '../pathfindingEngine';
import {
  adjustAggressiveExpansionGain,
  formatGameDate,
  resolveWarParticipants,
} from '../simulationEngine';
import { isTerritoryCoastal } from '../worldBuilder';
import { EmpireActionPatch } from './empireActionTypes';

import { computeSendableTroops, MIN_MARCH_TROOPS } from './armyMarchLimits';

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

