import {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  SeaArmy,
  SpeedLevel,
  Territory,
  WarAnnouncement,
  WorldNewsEvent,
} from '../../types/game';
import { findHostileSeaControlFleet } from '../navalFleetEngine';
import {
  adjustAggressiveExpansionGain,
  formatGameDate,
  resolveSeaRegionName,
  resolveWarParticipants,
} from '../simulationEngine';
import {
  evaluateWorldCoalitionAt100AE,
  getOrCreateRelation,
  isAtWar,
  relationKey,
  WAR_DECLARATION_BASE_AE,
} from '../core/diplomacyHelpers';
import { isTerritoryCoastal } from '../worldBuilder';
import { canCrossBySeaWithoutViolatingNeutralLand } from '../pathfindingEngine';
import { scaleUnits } from '../core/unitHelpers';
import { sound } from '../../utils/soundEngine';
import { EmpireActionPatch } from './empireActionTypes';

/**
 * Embarks an army from a coastal province onto open sea coordinates (or repositions an existing SeaArmy at sea).
 */
export function executeEmbarkToSeaDomain(params: {
  sourceTerritoryId?: string | null;
  sourceSeaArmyId?: string | null;
  targetCoords: [number, number];
  targetSeaArmyId?: string | null;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  movements: ArmyMovement[];
  seaArmies: SeaArmy[];
  navalFleets?: NavalFleet[];
  playerNationId: string;
  moveRatio: number;
  speed: SpeedLevel;
}): EmpireActionPatch {
  const {
    sourceTerritoryId,
    sourceSeaArmyId,
    targetCoords,
    targetSeaArmyId,
    territories,
    nations,
    relations = {},
    wars = [],
    movements,
    seaArmies,
    navalFleets = [],
    playerNationId,
    moveRatio,
    speed,
  } = params;

  const playerNation = nations[playerNationId];
  if (!playerNation) return {};

  const normalizedRatio = Number.isFinite(moveRatio)
    ? Math.max(0.1, Math.min(1, moveRatio))
    : 1;
  const seaName = resolveSeaRegionName(targetCoords);

  // Case 1: Repositioning or splitting an existing SeaArmy across the sea
  if (sourceSeaArmyId) {
    const fleet = seaArmies.find(
      (s) => s.id === sourceSeaArmyId && s.ownerId === playerNationId
    );
    if (!fleet) return {};
    if (targetSeaArmyId && targetSeaArmyId === fleet.id) {
      return { seaArmyOrderSourceId: null };
    }
    const seaBlocker = findHostileSeaControlFleet({
      fromCoords: fleet.coords,
      toCoords: targetCoords,
      moverNationId: playerNationId,
      navalFleets,
      wars,
    });
    if (seaBlocker) {
      return {
        toastMessage: `${seaBlocker.name} deniz hâkimiyetini tutuyor! Önce kendi savaş donanmanızı gönderip düşman gemilerini yok edin.`,
      };
    }
    if (
      !canCrossBySeaWithoutViolatingNeutralLand({
        fromCoords: fleet.coords,
        toCoords: targetCoords,
        moverNationId: playerNationId,
        territories,
        nations,
        relations,
        wars,
        navalFleets,
      })
    ) {
      return {
        toastMessage:
          'Donanma kara parçalarının veya tarafsız ülke topraklarının üstünden geçemez! Deniz yolunu takip edin.',
      };
    }

    const sendTroops =
      normalizedRatio >= 0.99
        ? fleet.troops
        : Math.min(
            fleet.troops,
            Math.max(100, Math.round(fleet.troops * normalizedRatio))
          );
    if (sendTroops < 100 || sendTroops > fleet.troops) {
      return {
        toastMessage: 'Denizde hareket için en az 100 askerlik filo gerekli.',
      };
    }

    const rawRemaining = Math.max(0, fleet.troops - sendTroops);
    const sendWholeFleet = rawRemaining < 100;
    const actualSentTroops = sendWholeFleet ? fleet.troops : sendTroops;
    const sendRatio = actualSentTroops / Math.max(1, fleet.troops);
    const sentUnits = sendWholeFleet
      ? fleet.units
      : scaleUnits(fleet.units, sendRatio);
    const nextSeaArmies = sendWholeFleet
      ? seaArmies.filter((s) => s.id !== fleet.id)
      : seaArmies.map((s) =>
          s.id === fleet.id
            ? {
                ...s,
                troops: rawRemaining,
                units: {
                  infantry: Math.max(0, s.units.infantry - sentUnits.infantry),
                  armor: Math.max(0, s.units.armor - sentUnits.armor),
                  airDrone: Math.max(0, s.units.airDrone - sentUnits.airDrone),
                },
              }
            : s
        );

    const anchorId =
      fleet.anchorCoastId && territories[fleet.anchorCoastId]
        ? fleet.anchorCoastId
        : playerNation.capitalTerritoryId;

    sound.playMarch();
    return {
      seaArmies: nextSeaArmies,
      movements: [
        ...movements,
        {
          id: `mv_sea_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ownerId: playerNationId,
          fromTerritoryId: anchorId,
          toTerritoryId: anchorId,
          fromCoords: fleet.coords,
          toCoords: targetCoords,
          targetSeaName: seaName,
          targetSeaArmyId: targetSeaArmyId || undefined,
          sourceSeaArmyId: fleet.id,
          isNaval: true,
          troops: actualSentTroops,
          units: sentUnits,
          progress: 0,
          isAttack: false,
        },
      ],
      selectedSeaArmyId: sendWholeFleet ? null : fleet.id,
      seaArmyOrderSourceId: null,
      armyOrderSourceId: null,
      ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
      toastMessage: `${fleet.name} yeni deniz mevkiine (${seaName}) yelken açtı.`,
    };
  }

  // Case 2: Embarking from a coastal province onto open water
  if (!sourceTerritoryId) return {};
  const fromT = territories[sourceTerritoryId];
  if (!fromT || fromT.ownerId !== playerNationId) {
    return {
      toastMessage: 'Sadece kendi kontrolünüzdeki kıyı şehirlerinden denize açılabilirsiniz.',
    };
  }
  if (!isTerritoryCoastal(fromT)) {
    return {
      toastMessage: `${fromT.name} kara içi bir şehirdir; denize açılmak için kıyı (sahil) şehri seçin.`,
    };
  }
  const seaEmbarkBlocker = findHostileSeaControlFleet({
    fromCoords: fromT.centroid,
    toCoords: targetCoords,
    fromTerritory: fromT,
    moverNationId: playerNationId,
    navalFleets,
    wars,
  });
  if (seaEmbarkBlocker) {
    return {
      toastMessage: `${seaEmbarkBlocker.name} kıyı sularını ve denizi tutuyor! Önce kendi savaş donanmanızı gönderip düşman gemilerini yok etmeden buradan denize asker çıkaramazsınız.`,
    };
  }
  if (
    !canCrossBySeaWithoutViolatingNeutralLand({
      fromCoords: fromT.centroid,
      toCoords: targetCoords,
      fromId: sourceTerritoryId,
      moverNationId: playerNationId,
      territories,
      nations,
      relations,
      wars,
      navalFleets,
    })
  ) {
    return {
      toastMessage:
        'Donanma kara parçalarının veya tarafsız ülke topraklarının üstünden atlayamaz! Kıyınıza komşu açık denizi seçin.',
    };
  }

  const sendableTroops = Math.max(0, Math.floor(fromT.garrison));
  const sendTroops = Math.min(
    sendableTroops,
    Math.round(sendableTroops * normalizedRatio)
  );
  if (sendTroops < 1000) {
    return {
      toastMessage:
        'Denize açılmak için en az 1.000 asker sevk edilmelidir.',
    };
  }

  const sourceUnits = fromT.units || {
    infantry: fromT.garrison,
    armor: 0,
    airDrone: 0,
  };
  const sentUnits = scaleUnits(
    sourceUnits,
    sendTroops / Math.max(1, fromT.garrison)
  );
  const remainingUnits = {
    infantry: Math.max(0, sourceUnits.infantry - sentUnits.infantry),
    armor: Math.max(0, sourceUnits.armor - sentUnits.armor),
    airDrone: Math.max(0, sourceUnits.airDrone - sentUnits.airDrone),
  };

  sound.playMarch();
  return {
    territories: {
      ...territories,
      [sourceTerritoryId]: {
        ...fromT,
        garrison: Math.max(0, fromT.garrison - sendTroops),
        units: remainingUnits,
      },
    },
    movements: [
      ...movements,
      {
        id: `mv_embark_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: playerNationId,
        fromTerritoryId: sourceTerritoryId,
        toTerritoryId: sourceTerritoryId,
        fromCoords: fromT.centroid,
        toCoords: targetCoords,
        targetSeaName: seaName,
        targetSeaArmyId: targetSeaArmyId || undefined,
        isNaval: true,
        troops: sendTroops,
        units: sentUnits,
        progress: 0,
        isAttack: false,
      },
    ],
    armyOrderSourceId: null,
    seaArmyOrderSourceId: null,
    ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
    toastMessage: `${fromT.name} limanından ${(sendTroops / 1000).toFixed(1)}B asker ${seaName} mevkiine denize açıldı.`,
  };
}

/**
 * Disembarks an army stationed at sea (SeaArmy) onto a coastal land territory (friendly landing or amphibious assault).
 */
export function executeDisembarkFromSeaDomain(params: {
  sourceSeaArmyId: string;
  toTerritoryId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  seaArmies: SeaArmy[];
  playerNationId: string;
  moveRatio: number;
  tick: number;
  gameMode: GameModeId;
  newsEvents: WorldNewsEvent[];
  speed: SpeedLevel;
  forceDeclareWar?: boolean;
}): EmpireActionPatch {
  const {
    sourceSeaArmyId,
    toTerritoryId,
    territories,
    nations,
    relations,
    wars,
    movements,
    seaArmies,
    playerNationId,
    moveRatio,
    tick,
    gameMode,
    newsEvents,
    speed,
    forceDeclareWar = false,
  } = params;

  const fleet = seaArmies.find(
    (s) => s.id === sourceSeaArmyId && s.ownerId === playerNationId
  );
  const toT = territories[toTerritoryId];
  const playerNation = nations[playerNationId];
  if (!fleet || !toT || !playerNation) return {};

  if (!isTerritoryCoastal(toT)) {
    return {
      toastMessage: `${toT.name} kara içi bir şehirdir; deniz filosundan yalnızca kıyı şehirlerine çıkarma yapılabilir.`,
    };
  }
  if (
    !canCrossBySeaWithoutViolatingNeutralLand({
      fromCoords: fleet.coords,
      toCoords: toT.centroid,
      toId: toTerritoryId,
      moverNationId: playerNationId,
      territories,
      nations,
      relations,
      wars,
    })
  ) {
    return {
      toastMessage: `${fleet.name} ile ${toT.name} arasında kara engeli veya tarafsız ülke toprağı var; filo ülkelerin üstünden geçemez!`,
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

  if (
    isForeign &&
    !isAlliedOrVassalDest &&
    !alreadyAtWarWithTarget &&
    relWithTarget &&
    relWithTarget.truceUntilTick > tick
  ) {
    const rem = Math.max(1, relWithTarget.truceUntilTick - tick);
    return {
      seaArmyOrderSourceId: null,
      toastMessage: `${targetRelOwner?.name || 'Bu devlet'} ile ateşkes sürüyor (${rem} gün kaldı); amfibi çıkarma ile savaş açılamaz!`,
    };
  }

  if (
    isForeign &&
    !isAlliedOrVassalDest &&
    !alreadyAtWarWithTarget &&
    !forceDeclareWar
  ) {
    const anchorId =
      fleet.anchorCoastId && territories[fleet.anchorCoastId]
        ? fleet.anchorCoastId
        : playerNation.capitalTerritoryId;
    return {
      pendingWarMove: {
        fromId: anchorId,
        sourceSeaArmyId: fleet.id,
        moveRatio,
        toId: toTerritoryId,
        targetNationId: toT.ownerId,
      },
      seaArmyOrderSourceId: null,
      toastMessage: `${targetRelOwner?.name || 'Yabancı Devlet'} ile savaşta değilsiniz! Amfibi çıkarma için Savaş İlanını onaylayın.`,
    };
  }

  const normalizedRatio = Number.isFinite(moveRatio)
    ? Math.max(0.1, Math.min(1, moveRatio))
    : 1;
  const requestedSend =
    normalizedRatio >= 0.99
      ? fleet.troops
      : Math.min(
          fleet.troops,
          Math.max(100, Math.round(fleet.troops * normalizedRatio))
        );
  const rawRemaining = Math.max(0, fleet.troops - requestedSend);
  const sendWholeFleet = rawRemaining < 100;
  const actualSentTroops = sendWholeFleet ? fleet.troops : requestedSend;
  const sentUnits = sendWholeFleet
    ? fleet.units
    : scaleUnits(fleet.units, actualSentTroops / Math.max(1, fleet.troops));
  const nextSeaArmies = sendWholeFleet
    ? seaArmies.filter((s) => s.id !== fleet.id)
    : seaArmies.map((s) =>
        s.id === fleet.id
          ? {
              ...s,
              troops: rawRemaining,
              units: {
                infantry: Math.max(0, s.units.infantry - sentUnits.infantry),
                armor: Math.max(0, s.units.armor - sentUnits.armor),
                airDrone: Math.max(0, s.units.airDrone - sentUnits.airDrone),
              },
            }
          : s
      );

  let nextWars = wars;
  let nextNations = nations;
  let nextRelations = relations;
  let nextNews = newsEvents;
  let toast = `${fleet.name}, ${toT.name} kıyısına çıkarma harekatı başlattı.`;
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
      nations
    );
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
    const nextAe = Math.min(
      100,
      (playerNation.aggressiveExpansion || 0) +
        adjustAggressiveExpansionGain(playerNation, WAR_DECLARATION_BASE_AE)
    );
    nextNations = {
      ...nations,
      [playerNationId]: {
        ...playerNation,
        aggressiveExpansion: nextAe,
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
    nextNews = [
      {
        id: `news_${Date.now()}_war`,
        tick,
        dateStr: formatGameDate(tick, gameMode),
        title: newWar.name,
        description: `${playerNation.name} donanması ${toT.name} kıyısına amfibi çıkarma başlattı.`,
        type: 'WAR',
      },
      ...newsEvents.slice(0, 39),
    ];

    const coalitionRes = evaluateWorldCoalitionAt100AE({
      targetNationId: playerNationId,
      playerNationId,
      tick,
      gameMode,
      nations: nextNations,
      territories,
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
        toast = coalitionRes.toast;
      }
    } else {
      toast = `${targetNation?.name} devletine savaş ilan edildi ve ${toT.name} kıyısına çıkarma başlatıldı!`;
    }
    sound.playWarHorn();
  } else {
    sound.playMarch();
  }

  const anchorId =
    fleet.anchorCoastId && territories[fleet.anchorCoastId]
      ? fleet.anchorCoastId
      : playerNation.capitalTerritoryId;

  return {
    nations: nextNations,
    relations: nextRelations,
    wars: nextWars,
    newsEvents: nextNews,
    seaArmies: nextSeaArmies,
    movements: [
      ...movements,
      {
        id: `mv_land_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: playerNationId,
        fromTerritoryId: anchorId,
        toTerritoryId,
        fromCoords: fleet.coords,
        sourceSeaArmyId: fleet.id,
        isNaval: true,
        troops: actualSentTroops,
        units: sentUnits,
        progress: 0,
        isAttack: Boolean(
          isForeign && isAtWar(nextWars, playerNationId, toT.ownerId)
        ),
      },
    ],
    selectedSeaArmyId: sendWholeFleet ? null : fleet.id,
    seaArmyOrderSourceId: null,
    armyOrderSourceId: null,
    ...(speed === 0 ? { speed: 1 as SpeedLevel } : {}),
    ...(warAnnouncement ? { warAnnouncement } : {}),
    toastMessage: toast,
  };
}

export function disbandSeaArmyDomain(params: {
  seaArmyId: string;
  ratio: 0.5 | 1;
  seaArmies: SeaArmy[];
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { seaArmyId, ratio, seaArmies, nations, playerNationId } = params;
  const fleet = seaArmies.find(
    (s) => s.id === seaArmyId && s.ownerId === playerNationId
  );
  const p = nations[playerNationId];
  if (!fleet || !p) return {};

  const disbandTroops =
    ratio === 1 ? fleet.troops : Math.round(fleet.troops * 0.5);
  const refundedMp = Math.round(disbandTroops * 0.75);
  const remaining = fleet.troops - disbandTroops;

  const nextSeaArmies =
    remaining < 200
      ? seaArmies.filter((s) => s.id !== fleet.id)
      : seaArmies.map((s) =>
          s.id === fleet.id
            ? {
                ...s,
                troops: remaining,
                units: scaleUnits(s.units, remaining / Math.max(1, s.troops)),
              }
            : s
        );

  sound.playClick();
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        manpower: p.manpower + refundedMp,
      },
    },
    seaArmies: nextSeaArmies,
    selectedSeaArmyId: remaining < 200 ? null : fleet.id,
    seaArmyOrderSourceId: remaining < 200 ? null : undefined,
    toastMessage: `${fleet.name}: ${disbandTroops.toLocaleString('tr-TR')} asker terhis edildi (+${refundedMp.toLocaleString('tr-TR')} İnsan Gücü iade edildi).`,
  };
}

