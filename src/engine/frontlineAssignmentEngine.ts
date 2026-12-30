import type {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  SpeedLevel,
  Territory,
} from '../types/game';
import {
  computeSendableTroops,
  MIN_MARCH_TROOPS,
  type EmpireActionPatch,
} from './actions/empireActionTypes';
import { isAtWar } from './core/diplomacyHelpers';
import { findArmyRouteAStar } from './pathfindingEngine';
import { deductFromProvinceOwnArmy } from './core/separateArmiesHelpers';
import { cleanNationName, cleanProvinceName } from '../utils/formatters';

export interface FrontlineEnemySummary {
  nationId: string;
  nationName: string;
  isAtWar: boolean;
  borderProvinceIds: string[];
  enemyBorderTroops: number;
  ourBorderTroops: number;
}

export interface OneClickFrontlineResult {
  patch: EmpireActionPatch;
  dispatchedMovements: number;
  dispatchedTroops: number;
  borderProvinceCount: number;
  targetLabel: string;
}

/**
 * Finds all nations that share at least one direct land border with the player's
 * un-occupied provinces, sorted with active war enemies first, then strongest neighbors.
 */
export function findFrontlineCandidates(params: {
  playerNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
}): FrontlineEnemySummary[] {
  const { playerNationId, territories, nations, wars } = params;
  const map = new Map<
    string,
    { borderSet: Set<string>; enemyTroops: number; ourTroops: number; atWar: boolean }
  >();

  for (const terr of Object.values(territories)) {
    if (!terr || terr.ownerId !== playerNationId || terr.isOccupied) continue;
    for (const nbId of terr.neighbors || []) {
      const nb = territories[nbId];
      if (!nb || !nb.ownerId || nb.ownerId === playerNationId) continue;
      const otherNation = nations[nb.ownerId];
      if (!otherNation || otherNation.isEliminated) continue;

      let entry = map.get(nb.ownerId);
      if (!entry) {
        entry = {
          borderSet: new Set<string>(),
          enemyTroops: 0,
          ourTroops: 0,
          atWar: Boolean(isAtWar(wars, playerNationId, nb.ownerId)),
        };
        map.set(nb.ownerId, entry);
      }
      if (!entry.borderSet.has(terr.id)) {
        entry.borderSet.add(terr.id);
        entry.ourTroops += Math.max(0, terr.garrison || 0);
      }
      entry.enemyTroops += Math.max(0, nb.garrison || 0);
    }
  }

  const results: FrontlineEnemySummary[] = [];
  for (const [nationId, data] of map.entries()) {
    const nation = nations[nationId];
    if (!nation) continue;
    results.push({
      nationId,
      nationName: cleanNationName(nation.name),
      isAtWar: data.atWar,
      borderProvinceIds: Array.from(data.borderSet),
      enemyBorderTroops: data.enemyTroops,
      ourBorderTroops: data.ourTroops,
    });
  }

  results.sort(
    (a, b) =>
      Number(b.isAtWar) - Number(a.isAtWar) ||
      b.borderProvinceIds.length - a.borderProvinceIds.length ||
      b.enemyBorderTroops - a.enemyBorderTroops
  );
  return results;
}

/**
 * One-Click Frontline Assignment:
 * Automatically gathers available interior/reserve armies (plus heavily over-stacked border reserves)
 * and dispatches balanced march orders across all player border provinces facing active war enemies
 * or a selected rival nation. Never pulls armies out of active battles or sieges.
 */
export function deployOneClickFrontlineDomain(params: {
  playerNationId: string;
  targetEnemyNationId?: string | null;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  navalFleets?: NavalFleet[];
  speed?: SpeedLevel;
  moveRatio?: number;
}): OneClickFrontlineResult {
  const {
    playerNationId,
    targetEnemyNationId = null,
    territories,
    nations,
    relations,
    wars,
    battles,
    movements,
    navalFleets = [],
    moveRatio = 0.85,
  } = params;

  const candidates = findFrontlineCandidates({
    playerNationId,
    territories,
    nations,
    wars,
  });

  if (candidates.length === 0) {
    return {
      patch: {
        toastMessage:
          'Cephe hattı kurulacak kara sınırı bulunamadı (ada devleti veya komşu sınır yok).',
      },
      dispatchedMovements: 0,
      dispatchedTroops: 0,
      borderProvinceCount: 0,
      targetLabel: '',
    };
  }

  // Pick target enemy set: explicit target -> all active war enemies -> strongest border neighbor
  let selectedTargets: FrontlineEnemySummary[];
  let targetLabel: string;

  if (targetEnemyNationId) {
    const match = candidates.find((c) => c.nationId === targetEnemyNationId);
    if (!match) {
      return {
        patch: {
          toastMessage: 'Seçili ülkeyle doğrudan kara sınırınız bulunmuyor.',
        },
        dispatchedMovements: 0,
        dispatchedTroops: 0,
        borderProvinceCount: 0,
        targetLabel: '',
      };
    }
    selectedTargets = [match];
    targetLabel = match.nationName;
  } else {
    const warEnemies = candidates.filter((c) => c.isAtWar);
    if (warEnemies.length > 0) {
      selectedTargets = warEnemies;
      targetLabel =
        warEnemies.length === 1
          ? warEnemies[0].nationName
          : `${warEnemies.length} Savaş Cephesi`;
    } else {
      selectedTargets = [candidates[0]];
      targetLabel = candidates[0].nationName;
    }
  }

  const targetEnemyIds = new Set(selectedTargets.map((c) => c.nationId));
  const borderProvinceSet = new Set<string>();
  for (const cand of selectedTargets) {
    for (const pid of cand.borderProvinceIds) {
      borderProvinceSet.add(pid);
    }
  }

  // Score each border province by threat (adjacent enemy troops + low own garrison)
  interface BorderSlot {
    territoryId: string;
    threatWeight: number;
    currentTroops: number;
    assignedIncoming: number;
  }

  const borderSlots: BorderSlot[] = [];
  for (const pid of borderProvinceSet) {
    const terr = territories[pid];
    if (!terr || terr.ownerId !== playerNationId || terr.isOccupied) continue;
    let enemyPressure = 300;
    for (const nbId of terr.neighbors || []) {
      const nb = territories[nbId];
      if (nb && targetEnemyIds.has(nb.ownerId)) {
        enemyPressure += Math.max(250, nb.garrison || 0);
      }
    }
    borderSlots.push({
      territoryId: pid,
      threatWeight: enemyPressure,
      currentTroops: Math.max(0, terr.garrison || 0),
      assignedIncoming: 0,
    });
  }

  if (borderSlots.length === 0) {
    return {
      patch: { toastMessage: 'Aktif cephe hattı eyaleti bulunamadı.' },
      dispatchedMovements: 0,
      dispatchedTroops: 0,
      borderProvinceCount: 0,
      targetLabel,
    };
  }

  const battleTerrIds = new Set(battles.map((b) => b.territoryId));
  const clampedRatio = Math.max(0.25, Math.min(0.95, moveRatio));

  // Gather eligible reserve sources (interior provinces not in combat/siege)
  const reserveSources: Array<{ territory: Territory; availableTroops: number }> = [];
  for (const terr of Object.values(territories)) {
    if (!terr || terr.ownerId !== playerNationId || terr.isOccupied) continue;
    if (borderProvinceSet.has(terr.id)) continue;
    if (terr.siege || battleTerrIds.has(terr.id)) continue;
    const sendable = computeSendableTroops(terr.garrison || 0);
    const toSend = Math.min(sendable, Math.round(sendable * clampedRatio));
    if (toSend >= MIN_MARCH_TROOPS) {
      reserveSources.push({ territory: terr, availableTroops: toSend });
    }
  }

  // If no interior reserves exist, rebalance surplus from heavily over-stacked border provinces (>1.65x avg)
  if (reserveSources.length === 0 && borderSlots.length >= 2) {
    const avgBorderGarrison =
      borderSlots.reduce((sum, s) => sum + s.currentTroops, 0) / borderSlots.length;
    for (const slot of borderSlots) {
      const terr = territories[slot.territoryId];
      if (!terr || terr.siege || battleTerrIds.has(terr.id)) continue;
      if (slot.currentTroops > avgBorderGarrison * 1.65) {
        const excess = Math.round((slot.currentTroops - avgBorderGarrison) * 0.7);
        const sendable = Math.min(computeSendableTroops(terr.garrison), excess);
        if (sendable >= MIN_MARCH_TROOPS) {
          reserveSources.push({ territory: terr, availableTroops: sendable });
        }
      }
    }
  }

  if (reserveSources.length === 0) {
    return {
      patch: {
        toastMessage: `${targetLabel} cephesine kaydırılacak iç bölge yedek ordusu yok (ordularınız zaten sınırda).`,
      },
      dispatchedMovements: 0,
      dispatchedTroops: 0,
      borderProvinceCount: borderSlots.length,
      targetLabel,
    };
  }

  // Sort biggest reserve armies first
  reserveSources.sort((a, b) => b.availableTroops - a.availableTroops);

  const nextTerritories: Record<string, Territory> = { ...territories };
  const addedMovements: ArmyMovement[] = [];
  let totalDispatchedTroops = 0;
  let seq = 0;

  for (const src of reserveSources) {
    // Pick the border slot with highest deficit (threatWeight relative to current + assigned troops),
    // breaking ties by shortest geographic distance so armies march smartly!
    let bestSlot: BorderSlot | null = null;
    let bestScore = -Infinity;
    let bestHops: string[] | null = null;

    const rankedSlots = [...borderSlots]
      .filter((slot) => slot.territoryId !== src.territory.id)
      .sort((a, b) => {
        const needA = a.threatWeight / Math.max(200, a.currentTroops + a.assignedIncoming);
        const needB = b.threatWeight / Math.max(200, b.currentTroops + b.assignedIncoming);
        return needB - needA;
      });

    // Check top 5 neediest border provinces to keep A* pathfinding fast
    for (const slot of rankedSlots.slice(0, 5)) {
      const targetTerr = nextTerritories[slot.territoryId];
      if (!targetTerr) continue;
      const route = findArmyRouteAStar({
        fromId: src.territory.id,
        toId: slot.territoryId,
        moverNationId: playerNationId,
        territories: nextTerritories,
        nations,
        relations,
        wars,
        navalFleets,
        allowTargetWarDeclaration: false,
      });
      if (!route.reachable || route.hops.length === 0) continue;

      const needRatio =
        slot.threatWeight / Math.max(200, slot.currentTroops + slot.assignedIncoming);
      const distPenalty = 1 + route.hops.length * 0.16;
      const score = needRatio / distPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestSlot = slot;
        bestHops = route.hops;
      }
    }

    if (!bestSlot || !bestHops || bestHops.length === 0) continue;

    const latestSrc = nextTerritories[src.territory.id];
    const safeSend = Math.min(
      computeSendableTroops(latestSrc.garrison || 0),
      src.availableTroops
    );
    if (safeSend < MIN_MARCH_TROOPS) continue;

    const deducted = deductFromProvinceOwnArmy(latestSrc, safeSend);
    nextTerritories[src.territory.id] = deducted.updatedTerritory;

    const [firstHopId, ...remainingHops] = bestHops;
    seq += 1;
    addedMovements.push({
      id: `mv_frontline_${Date.now()}_${seq}_${src.territory.id}`,
      ownerId: playerNationId,
      fromTerritoryId: src.territory.id,
      toTerritoryId: firstHopId,
      routeQueue: remainingHops,
      finalDestinationId: bestSlot.territoryId,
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

    bestSlot.assignedIncoming += deducted.movedTroops;
    totalDispatchedTroops += deducted.movedTroops;
  }

  if (addedMovements.length === 0) {
    return {
      patch: {
        toastMessage: `${targetLabel} cephesine kara bağlantısı olan uygun yedek birlik bulunamadı.`,
      },
      dispatchedMovements: 0,
      dispatchedTroops: 0,
      borderProvinceCount: borderSlots.length,
      targetLabel,
    };
  }

  const coveredNames = borderSlots
    .filter((s) => s.assignedIncoming > 0)
    .slice(0, 3)
    .map((s) => cleanProvinceName(territories[s.territoryId]?.name || s.territoryId))
    .join(', ');

  return {
    patch: {
      territories: nextTerritories,
      movements: [...movements, ...addedMovements],
      toastMessage: `Cephe Hattı Kuruldu (${targetLabel}): ${addedMovements.length} kolordu (${totalDispatchedTroops.toLocaleString('tr-TR')} asker) ${borderSlots.length} sınır vilayetine (${coveredNames}) sevk edildi.`,
      soundCue: 'march',
    },
    dispatchedMovements: addedMovements.length,
    dispatchedTroops: totalDispatchedTroops,
    borderProvinceCount: borderSlots.length,
    targetLabel,
  };
}
