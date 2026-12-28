import { ArmyMovement, Territory, UnitComposition } from '../../types/game';
import {
  appendOwnArmyStackToTerritory,
  fitUnitsToTargetTroops,
} from '../core/separateArmiesHelpers';

function sumUnitCompositions(
  a: UnitComposition,
  b: UnitComposition
): UnitComposition {
  return {
    infantry: (a.infantry || 0) + (b.infantry || 0),
    armor: (a.armor || 0) + (b.armor || 0),
    airDrone: (a.airDrone || 0) + (b.airDrone || 0),
    ...(a.pikeGuard || b.pikeGuard ? { pikeGuard: (a.pikeGuard || 0) + (b.pikeGuard || 0) } : {}),
    ...(a.skirmisher || b.skirmisher ? { skirmisher: (a.skirmisher || 0) + (b.skirmisher || 0) } : {}),
    ...(a.lightCavalry || b.lightCavalry ? { lightCavalry: (a.lightCavalry || 0) + (b.lightCavalry || 0) } : {}),
    ...(a.heavyCavalry || b.heavyCavalry ? { heavyCavalry: (a.heavyCavalry || 0) + (b.heavyCavalry || 0) } : {}),
    ...(a.siegeEngine || b.siegeEngine ? { siegeEngine: (a.siegeEngine || 0) + (b.siegeEngine || 0) } : {}),
    ...(a.fieldMedic || b.fieldMedic ? { fieldMedic: (a.fieldMedic || 0) + (b.fieldMedic || 0) } : {}),
    ...(a.commando || b.commando ? { commando: (a.commando || 0) + (b.commando || 0) } : {}),
    ...(a.airDefenseUnit || b.airDefenseUnit ? { airDefenseUnit: (a.airDefenseUnit || 0) + (b.airDefenseUnit || 0) } : {}),
  };
}

/** Maximum march progress (%) within which a dispatched land order can be cleanly recalled. */
export const UNDO_ARMY_ORDER_MAX_PROGRESS = 38;

export interface UndoableArmyOrderRecord {
  movementIds: string[];
  fromTerritoryIds: string[];
  toTerritoryId: string;
  dispatchedAtTick: number;
  troops: number;
  label: string;
}

export interface UndoArmyOrderResult {
  ok: boolean;
  movements: ArmyMovement[];
  territories: Record<string, Territory>;
  restoredTroops: number;
  restoredCount: number;
  reason?: 'NO_ORDER' | 'EXPIRED_OR_TOO_FAR' | 'INVALID_ORIGIN';
}

/**
 * Inspects newly created movements after an army move dispatch and creates a recall record
 * if at least one recallable player land movement was added.
 */
export function buildUndoableArmyOrderRecord(params: {
  previousMovements: ArmyMovement[];
  nextMovements: ArmyMovement[];
  playerNationId: string;
  toTerritoryId: string;
  tick: number;
  targetName?: string;
}): UndoableArmyOrderRecord | null {
  const {
    previousMovements,
    nextMovements,
    playerNationId,
    toTerritoryId,
    tick,
    targetName,
  } = params;

  const prevIds = new Set(previousMovements.map((m) => m.id));
  const addedLandMovements = nextMovements.filter(
    (m) =>
      !prevIds.has(m.id) &&
      m.ownerId === playerNationId &&
      !m.isNaval &&
      !m.isRetreating &&
      m.troops > 0
  );

  if (addedLandMovements.length === 0) return null;

  const totalTroops = addedLandMovements.reduce(
    (sum, m) => sum + Math.max(0, Math.round(m.troops || 0)),
    0
  );
  const uniqueOrigins = Array.from(
    new Set(addedLandMovements.map((m) => m.fromTerritoryId))
  );

  return {
    movementIds: addedLandMovements.map((m) => m.id),
    fromTerritoryIds: uniqueOrigins,
    toTerritoryId,
    dispatchedAtTick: tick,
    troops: totalTroops,
    label: targetName ? `${targetName} sevki` : 'Son ordu sevki',
  };
}

/**
 * Returns true if the recorded army order is still in transit near its origin and can be
 * recalled back to its starting province(s) with zero troop loss.
 */
export function canUndoArmyOrder(
  record: UndoableArmyOrderRecord | null | undefined,
  movements: ArmyMovement[],
  playerNationId: string
): boolean {
  if (!record || record.movementIds.length === 0) return false;
  const byId = new Map(movements.map((m) => [m.id, m]));
  for (const id of record.movementIds) {
    const mv = byId.get(id);
    if (!mv) return false;
    if (mv.ownerId !== playerNationId) return false;
    if (mv.isNaval || mv.isRetreating) return false;
    if ((mv.progress || 0) >= UNDO_ARMY_ORDER_MAX_PROGRESS) return false;
  }
  return true;
}

/**
 * Pure domain reducer that recalls a recent player land march back into its exact origin
 * province(s), preserving full troop counts, unit compositions, tech multipliers, and
 * modernization tiers without any soldier loss.
 */
export function undoArmyOrderDomain(params: {
  record: UndoableArmyOrderRecord | null | undefined;
  movements: ArmyMovement[];
  territories: Record<string, Territory>;
  playerNationId: string;
}): UndoArmyOrderResult {
  const { record, movements, territories, playerNationId } = params;
  if (!record || record.movementIds.length === 0) {
    return {
      ok: false,
      movements,
      territories,
      restoredTroops: 0,
      restoredCount: 0,
      reason: 'NO_ORDER',
    };
  }

  if (!canUndoArmyOrder(record, movements, playerNationId)) {
    return {
      ok: false,
      movements,
      territories,
      restoredTroops: 0,
      restoredCount: 0,
      reason: 'EXPIRED_OR_TOO_FAR',
    };
  }

  const recallSet = new Set(record.movementIds);
  const recalledMovements = movements.filter((m) => recallSet.has(m.id));
  const nextTerritories: Record<string, Territory> = { ...territories };
  let restoredTroops = 0;

  for (const mv of recalledMovements) {
    const origin = nextTerritories[mv.fromTerritoryId];
    if (!origin) {
      return {
        ok: false,
        movements,
        territories,
        restoredTroops: 0,
        restoredCount: 0,
        reason: 'INVALID_ORIGIN',
      };
    }

    const mvTroops = Math.max(0, Math.round(mv.troops || 0));
    if (mvTroops <= 0) continue;
    restoredTroops += mvTroops;

    if (origin.ownerId === playerNationId && !origin.isOccupied) {
      nextTerritories[origin.id] = appendOwnArmyStackToTerritory(origin, {
        troops: mvTroops,
        units: mv.units,
        donorNationId: mv.donorNationId,
        techMultiplierOverride: mv.techMultiplierOverride,
        modernizedTierOverride: mv.modernizedTierOverride,
        mergeIntoExisting: true,
      });
    } else {
      // Allied/foreign province origin: restore into stationedArmies bucket cleanly.
      const existingStationed = origin.stationedArmies ?? [];
      const incomingUnits = fitUnitsToTargetTroops(mv.units, mvTroops);
      const matchIdx = existingStationed.findIndex(
        (sa) => sa.ownerId === playerNationId
      );
      if (matchIdx >= 0) {
        const cur = existingStationed[matchIdx];
        const mergedTroops = Math.max(0, Math.round(cur.troops || 0)) + mvTroops;
        const mergedUnits = sumUnitCompositions(
          fitUnitsToTargetTroops(cur.units, cur.troops),
          incomingUnits
        );
        const nextStationed = existingStationed.map((sa, idx) =>
          idx === matchIdx
            ? { ...sa, troops: mergedTroops, units: mergedUnits }
            : sa
        );
        nextTerritories[origin.id] = {
          ...origin,
          stationedArmies: nextStationed,
        };
      } else {
        nextTerritories[origin.id] = {
          ...origin,
          stationedArmies: [
            ...existingStationed,
            {
              id: `stn_${origin.id}_${mv.id}`,
              ownerId: playerNationId,
              troops: mvTroops,
              units: incomingUnits,
              ...(mv.donorNationId ? { donorNationId: mv.donorNationId } : {}),
              ...(mv.techMultiplierOverride
                ? { techMultiplierOverride: mv.techMultiplierOverride }
                : {}),
              ...(mv.modernizedTierOverride
                ? { modernizedTierOverride: mv.modernizedTierOverride }
                : {}),
            },
          ],
        };
      }
    }
  }

  const remainingMovements = movements.filter((m) => !recallSet.has(m.id));
  return {
    ok: true,
    movements: remainingMovements,
    territories: nextTerritories,
    restoredTroops,
    restoredCount: recalledMovements.length,
  };
}
