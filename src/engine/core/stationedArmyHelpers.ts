import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  StationedArmy,
  Territory,
  UnitComposition,
} from '../../types/game';
import { getOrCreateRelation, isAtWar } from './diplomacyHelpers';
import {
  addUnitCompositions,
  normalizeUnitComposition,
} from './unitHelpers';
import { appendOwnArmyStackToTerritory } from './separateArmiesHelpers';

let stationedSeq = 1;

/**
 * Stations an army inside a friendly/allied territory.
 * Pass `options.mergeIntoExisting = false` so arriving armies remain separate stacks until manually merged.
 */
export function stationArmyInTerritory(
  territory: Territory,
  ownerId: string,
  troops: number,
  units?: UnitComposition,
  options?: {
    mergeIntoExisting?: boolean;
    donorNationId?: string;
    techMultiplierOverride?: number;
    modernizedTierOverride?: number;
  }
): Territory {
  const safeTroops = Math.max(0, Math.round(troops));
  if (safeTroops <= 0) return territory;
  const addUnits: UnitComposition = units
    ? normalizeUnitComposition(units, 0)
    : { infantry: safeTroops, armor: 0, airDrone: 0 };
  const mergeIntoExisting = options?.mergeIntoExisting ?? true;

  if (territory.ownerId === ownerId) {
    return appendOwnArmyStackToTerritory(territory, {
      troops: safeTroops,
      units: addUnits,
      donorNationId: options?.donorNationId,
      techMultiplierOverride: options?.techMultiplierOverride,
      modernizedTierOverride: options?.modernizedTierOverride,
      mergeIntoExisting,
    });
  }

  const existingList = territory.stationedArmies ? [...territory.stationedArmies] : [];
  const idx = mergeIntoExisting
    ? existingList.findIndex((a) => a.ownerId === ownerId)
    : -1;
  if (idx !== -1) {
    const prev = existingList[idx];
    existingList[idx] = {
      ...prev,
      troops: prev.troops + safeTroops,
      units: addUnitCompositions(prev.units, addUnits),
    };
  } else {
    stationedSeq = (stationedSeq + 1) % 1_000_000;
    existingList.push({
      id: mergeIntoExisting
        ? `stn_${territory.id}_${ownerId}`
        : `stn_${territory.id}_${ownerId}_${stationedSeq}`,
      ownerId,
      troops: safeTroops,
      units: addUnits,
      ...(options?.donorNationId ? { donorNationId: options.donorNationId } : {}),
      ...(options?.techMultiplierOverride
        ? { techMultiplierOverride: options.techMultiplierOverride }
        : {}),
      ...(options?.modernizedTierOverride
        ? { modernizedTierOverride: options.modernizedTierOverride }
        : {}),
    });
  }

  return {
    ...territory,
    stationedArmies: existingList,
  };
}

/**
 * Returns the combined stationed army view for `ownerId` inside a territory, if any.
 */
export function getStationedArmyForOwner(
  territory: Territory | null | undefined,
  ownerId: string
): StationedArmy | null {
  if (!territory?.stationedArmies || territory.stationedArmies.length === 0) {
    return null;
  }
  const matches = territory.stationedArmies.filter(
    (a) => a.ownerId === ownerId && a.troops > 0
  );
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];
  const totalTroops = matches.reduce((s, a) => s + a.troops, 0);
  const totalUnits = matches.reduce<UnitComposition>(
    (acc, a) => addUnitCompositions(acc, a.units),
    { infantry: 0, armor: 0, airDrone: 0 }
  );
  return {
    ...matches[0],
    troops: totalTroops,
    units: totalUnits,
  };
}

/**
 * Checks whether `armyOwnerId` is still legally allowed to station troops in `hostOwnerId`'s province
 * (same owner, allied, military access, vassal/overlord, or co-belligerent on the same side of an active war).
 */
export function canMaintainStationedArmy(params: {
  armyOwnerId: string;
  hostOwnerId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): boolean {
  const { armyOwnerId, hostOwnerId, nations, relations, wars } = params;
  if (armyOwnerId === hostOwnerId) return true;
  if (hostOwnerId === 'UNCLAIMED') return Boolean(nations[armyOwnerId] && !nations[armyOwnerId].isEliminated);
  if (isAtWar(wars, armyOwnerId, hostOwnerId)) return false;

  const armyNation = nations[armyOwnerId];
  const hostNation = nations[hostOwnerId];
  if (!armyNation || !hostNation) return false;
  if (armyNation.vassalOf === hostOwnerId || hostNation.vassalOf === armyOwnerId) {
    return true;
  }

  const rel = getOrCreateRelation(relations, armyOwnerId, hostOwnerId);
  if (rel.isAllied || rel.hasMilitaryAccess || rel.hasMilitaryBase) return true;

  // Co-belligerents on the same side of any active war may also keep stationed armies
  const coBelligerent = wars.some(
    (w) =>
      (w.attackers.includes(armyOwnerId) && w.attackers.includes(hostOwnerId)) ||
      (w.defenders.includes(armyOwnerId) && w.defenders.includes(hostOwnerId))
  );
  return coBelligerent;
}

/**
 * Safely evacuates any stationed armies whose host province no longer permits access
 * (e.g., peace ended co-belligerent access, alliance broke, military access revoked, or province changed hands).
 * Also merges any stationed army back into the local garrison if the army owner now owns the province.
 * Troops are NEVER deleted if the nation still owns at least one province.
 */
export function evacuateInvalidStationedArmies(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  playerNationId?: string;
  activeBattleTerritoryIds?: Set<string>;
}): { evacuatedCount: number } {
  const {
    territories,
    nations,
    relations,
    wars,
    playerNationId,
    activeBattleTerritoryIds,
  } = params;
  let evacuatedCount = 0;

  const findNearestHomeTerritory = (
    ownerId: string,
    nearCentroid: [number, number]
  ): Territory | null => {
    const nation = nations[ownerId];
    let best: Territory | null = null;
    let bestDistSq = Infinity;
    for (const t of Object.values(territories)) {
      if (!t || t.ownerId !== ownerId) continue;
      const dx = (t.centroid?.[0] || 0) - nearCentroid[0];
      const dy = (t.centroid?.[1] || 0) - nearCentroid[1];
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = t;
      }
    }
    if (best) return best;
    const cap = nation?.capitalTerritoryId
      ? territories[nation.capitalTerritoryId]
      : null;
    return cap && cap.ownerId === ownerId ? cap : null;
  };

  for (const terr of Object.values(territories)) {
    if (!terr?.stationedArmies || terr.stationedArmies.length === 0) continue;

    const kept: StationedArmy[] = [];
    let changed = false;
    let updatedTerr = terr;

    for (const st of terr.stationedArmies) {
      if (!st || st.troops <= 0) {
        changed = true;
        continue;
      }

      // If the province now belongs to the stationed army's owner, merge cleanly into local garrison
      if (updatedTerr.ownerId === st.ownerId) {
        changed = true;
        updatedTerr = {
          ...updatedTerr,
          garrison: updatedTerr.garrison + st.troops,
          units: {
            infantry: (updatedTerr.units?.infantry ?? updatedTerr.garrison) + (st.units?.infantry ?? st.troops),
            armor: (updatedTerr.units?.armor || 0) + (st.units?.armor || 0),
            airDrone: (updatedTerr.units?.airDrone || 0) + (st.units?.airDrone || 0),
          },
        };
        continue;
      }

      const permitted = canMaintainStationedArmy({
        armyOwnerId: st.ownerId,
        hostOwnerId: updatedTerr.ownerId,
        nations,
        relations,
        wars,
      });

      // AI allies must withdraw their armies from the player's (or any foreign ally's) territory
      // once any active siege or battle on that province is over, so allied AI armies never stay parked in the player's country.
      // İstisna (2026-12-17): aynı savaşın aynı cephesindeki müttefikler savaş boyunca üslenmeye
      // devam edebilir — barıştan sonra ortak cepheğiği kalkınca zaten tahliye edilirler.
      // (Eski davranış müttefik ordularını her an ülkeye geri fırlatıyordu: "müttefik ordu yollamıyor".)
      const sameWarSide = wars.some(
        (w) =>
          (w.attackers.includes(st.ownerId) && w.attackers.includes(updatedTerr.ownerId)) ||
          (w.defenders.includes(st.ownerId) && w.defenders.includes(updatedTerr.ownerId))
      );
      const isAiArmyIdleInForeignTerritory =
        Boolean(playerNationId) &&
        !sameWarSide &&
        st.ownerId !== playerNationId &&
        updatedTerr.ownerId !== 'UNCLAIMED' &&
        !updatedTerr.isUnclaimed &&
        !updatedTerr.siege &&
        !(activeBattleTerritoryIds && activeBattleTerritoryIds.has(updatedTerr.id));

      if (permitted && !isAiArmyIdleInForeignTerritory) {
        kept.push(st);
      } else {
        changed = true;
        const home = findNearestHomeTerritory(
          st.ownerId,
          updatedTerr.centroid || [0, 0]
        );
        if (home) {
          evacuatedCount++;
          const latestHome = territories[home.id] || home;
          territories[home.id] = {
            ...latestHome,
            garrison: latestHome.garrison + st.troops,
            units: {
              infantry:
                (latestHome.units?.infantry ?? latestHome.garrison) + (st.units?.infantry ?? st.troops),
              armor: (latestHome.units?.armor || 0) + (st.units?.armor || 0),
              airDrone:
                (latestHome.units?.airDrone || 0) + (st.units?.airDrone || 0),
            },
          };
        }
      }
    }

    if (changed) {
      territories[terr.id] = {
        ...updatedTerr,
        stationedArmies: kept.length > 0 ? kept : undefined,
      };
    }
  }

  return { evacuatedCount };
}
