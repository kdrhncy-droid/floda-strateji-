import { CoreUnitType, UnitComposition, UnitType } from '../../types/game';
import { ALL_LAND_UNIT_TYPES, LAND_UNIT_BY_ID } from '../../data/landUnitCatalog';

const SPECIALIZED_KEYS: ReadonlyArray<Exclude<UnitType, CoreUnitType>> = [
  'pikeGuard',
  'skirmisher',
  'lightCavalry',
  'heavyCavalry',
  'siegeEngine',
  'fieldMedic',
  'commando',
  'airDefenseUnit',
] as const;

export function getCoreUnitArchetype(unitType: UnitType): CoreUnitType {
  return LAND_UNIT_BY_ID[unitType]?.archetype ?? 'infantry';
}

export function getUnitCompositionTotal(
  units: UnitComposition | undefined | null
): number {
  if (!units) return 0;
  let sum = 0;
  for (const key of ALL_LAND_UNIT_TYPES) {
    const val = units[key];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      sum += val;
    }
  }
  return sum;
}

export function createSingleUnitComposition(
  unitType: UnitType,
  amount: number
): UnitComposition {
  const safeAmt = Math.max(0, Math.round(amount));
  const comp: UnitComposition = {
    infantry: unitType === 'infantry' ? safeAmt : 0,
    armor: unitType === 'armor' ? safeAmt : 0,
    airDrone: unitType === 'airDrone' ? safeAmt : 0,
  };
  if (
    unitType !== 'infantry' &&
    unitType !== 'armor' &&
    unitType !== 'airDrone' &&
    safeAmt > 0
  ) {
    comp[unitType] = safeAmt;
  }
  return comp;
}

export function normalizeUnitComposition(
  raw: Partial<Record<UnitType, unknown>> | UnitComposition | null | undefined,
  fallbackInfantry: number = 0
): UnitComposition {
  if (!raw || typeof raw !== 'object') {
    return {
      infantry: Math.max(0, Math.round(fallbackInfantry)),
      armor: 0,
      airDrone: 0,
    };
  }
  const readNum = (val: unknown, fallback = 0): number => {
    const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
    return Math.max(0, Math.round(n));
  };
  const out: UnitComposition = {
    infantry: readNum(raw.infantry, 0),
    armor: readNum(raw.armor, 0),
    airDrone: readNum(raw.airDrone, 0),
  };
  for (const key of SPECIALIZED_KEYS) {
    const v = readNum(raw[key], 0);
    if (v > 0) {
      out[key] = v;
    }
  }
  return out;
}

export function addUnitCompositions(
  base: UnitComposition | undefined | null,
  delta: UnitComposition | undefined | null
): UnitComposition {
  const out: UnitComposition = {
    infantry: Math.max(0, Math.round((base?.infantry || 0) + (delta?.infantry || 0))),
    armor: Math.max(0, Math.round((base?.armor || 0) + (delta?.armor || 0))),
    airDrone: Math.max(0, Math.round((base?.airDrone || 0) + (delta?.airDrone || 0))),
  };
  for (const key of SPECIALIZED_KEYS) {
    const sum = Math.max(0, Math.round((base?.[key] || 0) + (delta?.[key] || 0)));
    if (sum > 0) {
      out[key] = sum;
    }
  }
  return out;
}

export function subtractUnitCompositions(
  base: UnitComposition | undefined | null,
  delta: UnitComposition | undefined | null
): UnitComposition {
  const out: UnitComposition = {
    infantry: Math.max(0, Math.round((base?.infantry || 0) - (delta?.infantry || 0))),
    armor: Math.max(0, Math.round((base?.armor || 0) - (delta?.armor || 0))),
    airDrone: Math.max(0, Math.round((base?.airDrone || 0) - (delta?.airDrone || 0))),
  };
  for (const key of SPECIALIZED_KEYS) {
    const rem = Math.max(0, Math.round((base?.[key] || 0) - (delta?.[key] || 0)));
    if (rem > 0) {
      out[key] = rem;
    }
  }
  return out;
}

/** Scales a unit composition safely by a 0..1 ratio across all 9 land unit classes. */
export function scaleUnits(
  units: UnitComposition,
  ratio: number
): UnitComposition {
  const safeRatio = Math.max(0, Math.min(1, ratio));
  const out: UnitComposition = {
    infantry: Math.max(0, Math.round((units?.infantry || 0) * safeRatio)),
    armor: Math.max(0, Math.round((units?.armor || 0) * safeRatio)),
    airDrone: Math.max(0, Math.round((units?.airDrone || 0) * safeRatio)),
  };
  for (const key of SPECIALIZED_KEYS) {
    const val = Math.max(0, Math.round((units?.[key] || 0) * safeRatio));
    if (val > 0) {
      out[key] = val;
    }
  }
  return out;
}

/**
 * Collapses a 9-unit composition into the 3 broad tactical bucket totals
 * (Frontline, Flank/Armor, Support/Artillery) for compact HUD & map plate badges.
 */
export function summarizeUnitsByArchetype(
  units: UnitComposition | undefined | null
): { infantry: number; armor: number; airDrone: number } {
  if (!units) return { infantry: 0, armor: 0, airDrone: 0 };
  return {
    infantry:
      (units.infantry || 0) +
      (units.pikeGuard || 0) +
      (units.skirmisher || 0) +
      (units.fieldMedic || 0) +
      (units.commando || 0),
    armor:
      (units.armor || 0) +
      (units.lightCavalry || 0) +
      (units.heavyCavalry || 0),
    airDrone:
      (units.airDrone || 0) +
      (units.siegeEngine || 0) +
      (units.airDefenseUnit || 0),
  };
}
