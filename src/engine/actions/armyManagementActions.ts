import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  SpeedLevel,
  Territory
} from '../../types/game';
import { cleanProvinceName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import {
  isAtWar
} from '../core/diplomacyHelpers';
import {
  deductFromProvinceOwnArmy,
  mergeProvinceArmiesInPlace,
  splitProvinceArmyInHalf
} from '../core/separateArmiesHelpers';
import {
  canMaintainStationedArmy,
  getStationedArmyForOwner,
} from '../core/stationedArmyHelpers';
import { scaleUnits } from '../core/unitHelpers';
import {
  canCrossBySeaWithoutViolatingNeutralLand,
  findArmyRouteAStar
} from '../pathfindingEngine';
import { isTerritoryCoastal } from '../worldBuilder';
import { EmpireActionPatch } from './empireActionTypes';

import { computeSendableTroops, MIN_MARCH_TROOPS } from './armyMarchLimits';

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
