import {
  ProvinceArmyStack,
  StationedArmy,
  Territory,
  UnitComposition,
  UnitType,
} from '../../types/game';
import { ALL_LAND_UNIT_TYPES } from '../../data/landUnitCatalog';
import {
  addUnitCompositions,
  getUnitCompositionTotal,
  normalizeUnitComposition,
  scaleUnits,
  subtractUnitCompositions,
} from './unitHelpers';

let stackSeq = 1;
function nextStackId(prefix: string): string {
  stackSeq = (stackSeq + 1) % 1_000_000;
  return `${prefix}_${stackSeq}`;
}

/**
 * Ensures a UnitComposition sums to exact `targetTroops` without losing unit class proportions.
 */
export function fitUnitsToTargetTroops(
  rawUnits: UnitComposition | undefined | null,
  targetTroops: number
): UnitComposition {
  const safeTarget = Math.max(0, Math.round(targetTroops));
  if (safeTarget <= 0) {
    return { infantry: 0, armor: 0, airDrone: 0 };
  }
  const base = normalizeUnitComposition(rawUnits, safeTarget);
  let curTotal = getUnitCompositionTotal(base);
  if (curTotal <= 0) {
    return { infantry: safeTarget, armor: 0, airDrone: 0 };
  }
  if (curTotal === safeTarget) {
    return base;
  }

  const scaled = scaleUnits(base, safeTarget / curTotal);
  curTotal = getUnitCompositionTotal(scaled);
  let diff = safeTarget - curTotal;
  if (diff === 0) return scaled;

  // Apply small rounding remainder to largest unit bucket (or infantry when adding)
  const orderedKeys: UnitType[] = [...ALL_LAND_UNIT_TYPES].sort(
    (a, b) => (scaled[b] || 0) - (scaled[a] || 0)
  );
  if (diff > 0) {
    const pickKey = (scaled[orderedKeys[0]] || 0) > 0 ? orderedKeys[0] : 'infantry';
    scaled[pickKey] = (scaled[pickKey] || 0) + diff;
  } else {
    let toRemove = -diff;
    for (const key of orderedKeys) {
      if (toRemove <= 0) break;
      const cur = scaled[key] || 0;
      if (cur <= 0) continue;
      const take = Math.min(cur, toRemove);
      const nextVal = cur - take;
      if (key === 'infantry' || key === 'armor' || key === 'airDrone') {
        scaled[key] = nextVal;
      } else if (nextVal > 0) {
        scaled[key] = nextVal;
      } else {
        delete scaled[key];
      }
      toRemove -= take;
    }
  }
  return scaled;
}

/**
 * Reconciles `territory.ownArmies` against `territory.garrison` and `territory.units`.
 * Guarantees `sum(stacks.troops) === Math.max(0, Math.round(territory.garrison))`.
 */
export function getProvinceOwnArmies(
  territory: Territory | null | undefined
): ProvinceArmyStack[] {
  if (!territory) return [];
  const totalGarrison = Math.max(0, Math.round(territory.garrison || 0));
  if (totalGarrison <= 0) return [];

  const rawStacks = Array.isArray(territory.ownArmies)
    ? territory.ownArmies.filter((st) => st && Math.round(st.troops || 0) > 0)
    : [];

  if (rawStacks.length === 0) {
    return [
      {
        id: `arm_${territory.id}_main`,
        troops: totalGarrison,
        units: fitUnitsToTargetTroops(territory.units, totalGarrison),
      },
    ];
  }

  const normalizedStacks: ProvinceArmyStack[] = rawStacks.map((st, idx) => {
    const tr = Math.max(1, Math.round(st.troops));
    return {
      ...st,
      id: st.id || `arm_${territory.id}_${idx + 1}`,
      troops: tr,
      units: fitUnitsToTargetTroops(st.units, tr),
    };
  });

  const sumTroops = normalizedStacks.reduce((s, st) => s + st.troops, 0);
  if (sumTroops === totalGarrison) {
    return normalizedStacks;
  }

  if (sumTroops < totalGarrison) {
    // Local garrison grew (e.g. finished recruitment or event) — add delta to primary non-donated stack
    const delta = totalGarrison - sumTroops;
    const sumStackUnits = normalizedStacks.reduce<UnitComposition>(
      (acc, st) => addUnitCompositions(acc, st.units),
      { infantry: 0, armor: 0, airDrone: 0 }
    );
    const totalProvUnits = fitUnitsToTargetTroops(territory.units, totalGarrison);
    const deltaUnits = fitUnitsToTargetTroops(
      subtractUnitCompositions(totalProvUnits, sumStackUnits),
      delta
    );

    const localIdx = normalizedStacks.findIndex((st) => !st.donorNationId);
    if (localIdx !== -1) {
      const target = normalizedStacks[localIdx];
      normalizedStacks[localIdx] = {
        ...target,
        troops: target.troops + delta,
        units: addUnitCompositions(target.units, deltaUnits),
      };
      return normalizedStacks;
    }

    return [
      {
        id: `arm_${territory.id}_main`,
        troops: delta,
        units: deltaUnits,
      },
      ...normalizedStacks,
    ];
  }

  // sumTroops > totalGarrison (e.g. battle casualties, siege bombardment, attrition) -> scale proportionally
  const ratio = totalGarrison / sumTroops;
  const scaled: ProvinceArmyStack[] = [];
  let assigned = 0;
  for (let i = 0; i < normalizedStacks.length; i++) {
    const st = normalizedStacks[i];
    const nextTr =
      i === normalizedStacks.length - 1
        ? Math.max(0, totalGarrison - assigned)
        : Math.max(0, Math.round(st.troops * ratio));
    assigned += nextTr;
    if (nextTr > 0) {
      scaled.push({
        ...st,
        troops: nextTr,
        units: fitUnitsToTargetTroops(st.units, nextTr),
      });
    }
  }

  if (scaled.length === 0) {
    return [
      {
        ...normalizedStacks[0],
        troops: totalGarrison,
        units: fitUnitsToTargetTroops(territory.units, totalGarrison),
      },
    ];
  }

  const finalSum = scaled.reduce((s, st) => s + st.troops, 0);
  if (finalSum !== totalGarrison) {
    const fix = totalGarrison - finalSum;
    const nextLeadTroops = Math.max(1, scaled[0].troops + fix);
    scaled[0] = {
      ...scaled[0],
      troops: nextLeadTroops,
      units: fitUnitsToTargetTroops(scaled[0].units, nextLeadTroops),
    };
  }

  return scaled;
}

/**
 * Returns how many separate owner army stacks currently stand in `territory`.
 */
export function getProvinceOwnArmyCount(
  territory: Territory | null | undefined
): number {
  return getProvinceOwnArmies(territory).length;
}

/**
 * Returns stationed armies belonging to `ownerId` inside a friendly/allied territory.
 */
export function getOwnerStationedStacks(
  territory: Territory | null | undefined,
  ownerId: string
): StationedArmy[] {
  if (!territory?.stationedArmies || territory.stationedArmies.length === 0) {
    return [];
  }
  return territory.stationedArmies.filter(
    (st) => st && st.ownerId === ownerId && st.troops > 0
  );
}

/**
 * Computes troop-weighted technology multiplier across all owner stacks in `territory`,
 * honoring any higher `techMultiplierOverride` brought by donated Military Aid stacks.
 */
export function computeWeightedProvinceTechMultiplier(
  territory: Territory | null | undefined,
  baseTechMultiplier: number
): number {
  if (!territory || !territory.ownArmies || territory.ownArmies.length === 0) {
    return baseTechMultiplier;
  }
  const stacks = getProvinceOwnArmies(territory);
  if (stacks.length === 0) return baseTechMultiplier;
  let totalTroops = 0;
  let weightedSum = 0;
  for (const st of stacks) {
    const eff = Math.max(
      baseTechMultiplier,
      st.techMultiplierOverride ?? baseTechMultiplier
    );
    weightedSum += st.troops * eff;
    totalTroops += st.troops;
  }
  if (totalTroops <= 0) return baseTechMultiplier;
  return Number((weightedSum / totalTroops).toFixed(3));
}

function serializeOwnArmiesField(
  stacks: ProvinceArmyStack[]
): ProvinceArmyStack[] | undefined {
  if (stacks.length === 0) return undefined;
  if (stacks.length === 1) {
    const single = stacks[0];
    if (
      !single.donorNationId &&
      !single.techMultiplierOverride &&
      !single.modernizedTierOverride &&
      !single.recoverTargetTroops &&
      !single.name
    ) {
      // Clean single local stack needs no extra array overhead
      return undefined;
    }
  }
  return stacks;
}

/**
 * Appends an arriving or donated army to `territory`.
 * By default (`mergeIntoExisting = false`), keeps existing armies SEPARATE (`×2`, `×3`, ...)!
 * Only merges into 1 stack when `mergeIntoExisting = true` (explicit Birleştir / Topla commands).
 */
export function appendOwnArmyStackToTerritory(
  territory: Territory,
  incoming: {
    id?: string;
    name?: string;
    troops: number;
    units?: UnitComposition;
    donorNationId?: string;
    techMultiplierOverride?: number;
    modernizedTierOverride?: number;
    mergeIntoExisting?: boolean;
    /** v1.7.0 AoH3 alay toparlanması: refill marker for a regrouping (retreated) stack */
    recoverTargetTroops?: number;
  }
): Territory {
  const safeTroops = Math.max(0, Math.round(incoming.troops || 0));
  if (safeTroops <= 0) return territory;

  const incomingUnits = fitUnitsToTargetTroops(incoming.units, safeTroops);
  const existingStacks = getProvinceOwnArmies(territory);
  const prevGarrison = Math.max(0, Math.round(territory.garrison || 0));
  const prevUnits = fitUnitsToTargetTroops(territory.units, prevGarrison);

  const nextGarrison = prevGarrison + safeTroops;
  const nextUnits = addUnitCompositions(prevUnits, incomingUnits);

  const incomingStack: ProvinceArmyStack = {
    id: incoming.id || nextStackId(`arm_${territory.id}`),
    ...(incoming.name ? { name: incoming.name } : {}),
    troops: safeTroops,
    units: incomingUnits,
    ...(incoming.donorNationId ? { donorNationId: incoming.donorNationId } : {}),
    ...(typeof incoming.techMultiplierOverride === 'number' &&
    incoming.techMultiplierOverride > 0
      ? { techMultiplierOverride: Number(incoming.techMultiplierOverride.toFixed(3)) }
      : {}),
    ...(typeof incoming.modernizedTierOverride === 'number' &&
    incoming.modernizedTierOverride > 0
      ? { modernizedTierOverride: incoming.modernizedTierOverride }
      : {}),
    ...(typeof incoming.recoverTargetTroops === 'number' &&
    incoming.recoverTargetTroops > safeTroops
      ? { recoverTargetTroops: Math.round(incoming.recoverTargetTroops) }
      : {}),
  };

  if (existingStacks.length === 0) {
    return {
      ...territory,
      garrison: nextGarrison,
      units: nextUnits,
      ownArmies: serializeOwnArmiesField([incomingStack]),
    };
  }

  if (incoming.mergeIntoExisting) {
    const allStacks = [...existingStacks, incomingStack];
    const hasTechOverride = allStacks.some(
      (s) => typeof s.techMultiplierOverride === 'number' && s.techMultiplierOverride > 0
    );
    let mergedTechOverride: number | undefined;
    if (hasTechOverride) {
      const weighted = allStacks.reduce(
        (sum, s) => sum + s.troops * (s.techMultiplierOverride ?? 1),
        0
      );
      mergedTechOverride = Number((weighted / nextGarrison).toFixed(3));
    }
    const maxModTier = allStacks.reduce(
      (mx, s) => Math.max(mx, s.modernizedTierOverride ?? 0),
      0
    );
    const mergedStack: ProvinceArmyStack = {
      id: existingStacks[0].id,
      troops: nextGarrison,
      units: nextUnits,
      ...(mergedTechOverride ? { techMultiplierOverride: mergedTechOverride } : {}),
      ...(maxModTier > 0 ? { modernizedTierOverride: maxModTier } : {}),
    };
    return {
      ...territory,
      garrison: nextGarrison,
      units: nextUnits,
      ownArmies: serializeOwnArmiesField([mergedStack]),
    };
  }

  // Default: Keep armies SEPARATE inside the province!
  const nextStacks = [...existingStacks, incomingStack];
  return {
    ...territory,
    garrison: nextGarrison,
    units: nextUnits,
    ownArmies: nextStacks,
  };
}

/**
 * v1.7.0 alay toparlanması: when part of a regrouping stack marches out, the part that stays keeps a
 * proportionally smaller recovery ceiling so splitting a stack can never multiply its reinforcements.
 */
function scaleStackRecoverTarget(stack: ProvinceArmyStack, previousTroops: number): ProvinceArmyStack {
  const prevTarget = stack.recoverTargetTroops;
  if (typeof prevTarget !== 'number' || prevTarget <= 0) return stack;
  const { recoverTargetTroops: _drop, ...rest } = stack;
  void _drop;
  if (previousTroops <= 0) return rest;
  const scaled = Math.round(prevTarget * (stack.troops / previousTroops));
  return scaled > stack.troops ? { ...rest, recoverTargetTroops: scaled } : rest;
}

/**
 * Deducts `requestedTroops` from either a specific `armyStackId` or proportionally across `ownArmies`.
 */
export function deductFromProvinceOwnArmy(
  territory: Territory,
  requestedTroops: number,
  armyStackId?: string | null
): {
  updatedTerritory: Territory;
  movedTroops: number;
  sentUnits: UnitComposition;
  donorNationId?: string;
  techMultiplierOverride?: number;
  modernizedTierOverride?: number;
} {
  const stacks = getProvinceOwnArmies(territory);
  if (stacks.length === 0 || requestedTroops <= 0) {
    return {
      updatedTerritory: territory,
      movedTroops: 0,
      sentUnits: { infantry: 0, armor: 0, airDrone: 0 },
    };
  }

  if (armyStackId) {
    const idx = stacks.findIndex((s) => s.id === armyStackId);
    if (idx !== -1) {
      const target = stacks[idx];
      const movedTroops = Math.max(
        1,
        Math.min(target.troops, Math.round(requestedTroops))
      );
      const sentUnits = fitUnitsToTargetTroops(target.units, movedTroops);
      const remTroops = target.troops - movedTroops;
      const nextStacks = [...stacks];
      if (remTroops <= 0) {
        nextStacks.splice(idx, 1);
      } else {
        const remUnits = fitUnitsToTargetTroops(
          subtractUnitCompositions(target.units, sentUnits),
          remTroops
        );
        nextStacks[idx] = scaleStackRecoverTarget(
          {
            ...target,
            troops: remTroops,
            units: remUnits,
          },
          target.troops
        );
      }
      const nextGarrison = nextStacks.reduce((s, st) => s + st.troops, 0);
      const nextUnits = nextStacks.reduce<UnitComposition>(
        (acc, st) => addUnitCompositions(acc, st.units),
        { infantry: 0, armor: 0, airDrone: 0 }
      );
      return {
        updatedTerritory: {
          ...territory,
          garrison: nextGarrison,
          units: nextUnits,
          ownArmies: serializeOwnArmiesField(nextStacks),
        },
        movedTroops,
        sentUnits,
        donorNationId: target.donorNationId,
        techMultiplierOverride: target.techMultiplierOverride,
        modernizedTierOverride: target.modernizedTierOverride,
      };
    }
  }

  // Proportional deduction across all stacks in the province
  const totalAvailable = stacks.reduce((s, st) => s + st.troops, 0);
  const movedTroops = Math.max(
    1,
    Math.min(totalAvailable, Math.round(requestedTroops))
  );
  const moveRatio = movedTroops / totalAvailable;

  let remainingToTake = movedTroops;
  let sentUnits: UnitComposition = { infantry: 0, armor: 0, airDrone: 0 };
  let weightedTechSum = 0;
  let hasAnyTechOverride = false;
  let maxModTier = 0;
  let singleDonorId: string | undefined =
    stacks.length === 1 ? stacks[0].donorNationId : undefined;

  const remainingStacks: ProvinceArmyStack[] = [];
  for (let i = 0; i < stacks.length; i++) {
    const st = stacks[i];
    const take =
      i === stacks.length - 1
        ? Math.min(st.troops, Math.max(0, remainingToTake))
        : Math.min(st.troops, Math.round(st.troops * moveRatio));
    remainingToTake -= take;

    if (take > 0) {
      const partUnits = fitUnitsToTargetTroops(st.units, take);
      sentUnits = addUnitCompositions(sentUnits, partUnits);
      if (typeof st.techMultiplierOverride === 'number' && st.techMultiplierOverride > 0) {
        hasAnyTechOverride = true;
      }
      weightedTechSum += take * (st.techMultiplierOverride ?? 1);
      maxModTier = Math.max(maxModTier, st.modernizedTierOverride ?? 0);
      if (singleDonorId && st.donorNationId !== singleDonorId) {
        singleDonorId = undefined;
      }
    }

    const rem = st.troops - take;
    if (rem > 0) {
      remainingStacks.push(
        scaleStackRecoverTarget(
          {
            ...st,
            troops: rem,
            units: fitUnitsToTargetTroops(
              subtractUnitCompositions(st.units, fitUnitsToTargetTroops(st.units, take)),
              rem
            ),
          },
          st.troops
        )
      );
    }
  }

  sentUnits = fitUnitsToTargetTroops(sentUnits, movedTroops);
  const nextGarrison = remainingStacks.reduce((s, st) => s + st.troops, 0);
  const nextUnits = remainingStacks.reduce<UnitComposition>(
    (acc, st) => addUnitCompositions(acc, st.units),
    { infantry: 0, armor: 0, airDrone: 0 }
  );

  return {
    updatedTerritory: {
      ...territory,
      garrison: nextGarrison,
      units: nextUnits,
      ownArmies: serializeOwnArmiesField(remainingStacks),
    },
    movedTroops,
    sentUnits,
    donorNationId: singleDonorId,
    techMultiplierOverride: hasAnyTechOverride
      ? Number((weightedTechSum / movedTroops).toFixed(3))
      : undefined,
    modernizedTierOverride: maxModTier > 0 ? maxModTier : undefined,
  };
}

/**
 * Explicitly merges all separate armies belonging to `actingNationId` (or province owner)
 * inside `territory` into ONE unified army.
 */
export function mergeProvinceArmiesInPlace(
  territory: Territory,
  actingNationId?: string
): { updatedTerritory: Territory; mergedCount: number; totalTroops: number } {
  const targetOwner = actingNationId || territory.ownerId;

  if (targetOwner !== territory.ownerId) {
    const allStationed = territory.stationedArmies || [];
    const mine = allStationed.filter(
      (st) => st.ownerId === targetOwner && st.troops > 0
    );
    if (mine.length < 2) {
      return {
        updatedTerritory: territory,
        mergedCount: mine.length,
        totalTroops: mine.reduce((s, a) => s + a.troops, 0),
      };
    }
    const others = allStationed.filter((st) => st.ownerId !== targetOwner);
    const totalTroops = mine.reduce((s, a) => s + a.troops, 0);
    const totalUnits = mine.reduce<UnitComposition>(
      (acc, a) => addUnitCompositions(acc, a.units),
      { infantry: 0, armor: 0, airDrone: 0 }
    );
    const hasTech = mine.some((a) => (a.techMultiplierOverride ?? 0) > 0);
    const mergedStationed: StationedArmy = {
      id: mine[0].id || `stn_${territory.id}_${targetOwner}`,
      ownerId: targetOwner,
      troops: totalTroops,
      units: fitUnitsToTargetTroops(totalUnits, totalTroops),
      ...(hasTech
        ? {
            techMultiplierOverride: Number(
              (
                mine.reduce(
                  (sum, a) => sum + a.troops * (a.techMultiplierOverride ?? 1),
                  0
                ) / totalTroops
              ).toFixed(3)
            ),
          }
        : {}),
    };
    return {
      updatedTerritory: {
        ...territory,
        stationedArmies: [...others, mergedStationed],
      },
      mergedCount: mine.length,
      totalTroops,
    };
  }

  const stacks = getProvinceOwnArmies(territory);
  if (stacks.length < 2) {
    return {
      updatedTerritory: territory,
      mergedCount: stacks.length,
      totalTroops: territory.garrison,
    };
  }

  const totalTroops = stacks.reduce((s, st) => s + st.troops, 0);
  const totalUnits = fitUnitsToTargetTroops(
    stacks.reduce<UnitComposition>(
      (acc, st) => addUnitCompositions(acc, st.units),
      { infantry: 0, armor: 0, airDrone: 0 }
    ),
    totalTroops
  );
  const hasTechOverride = stacks.some(
    (s) => typeof s.techMultiplierOverride === 'number' && s.techMultiplierOverride > 0
  );
  const mergedTechOverride = hasTechOverride
    ? Number(
        (
          stacks.reduce(
            (sum, s) => sum + s.troops * (s.techMultiplierOverride ?? 1),
            0
          ) / totalTroops
        ).toFixed(3)
      )
    : undefined;
  const maxModTier = stacks.reduce(
    (mx, s) => Math.max(mx, s.modernizedTierOverride ?? 0),
    0
  );

  // v1.7.9: birleşen yığınlardan biri yaralı alay toparlanmasındaysa (Ricat Alayı),
  // dolum hedefini kaybetmeyelim: birleşik yığın hâlâ hedefin altındaysa işareti taşı.
  const mergedRecoveryTarget = stacks.reduce(
    (sum, s) => sum + Math.max(0, s.recoverTargetTroops ?? 0),
    0
  );
  const mergedStack: ProvinceArmyStack = {
    id: `arm_${territory.id}_main`,
    troops: totalTroops,
    units: totalUnits,
    ...(mergedTechOverride ? { techMultiplierOverride: mergedTechOverride } : {}),
    ...(maxModTier > 0 ? { modernizedTierOverride: maxModTier } : {}),
    ...(mergedRecoveryTarget > totalTroops
      ? { recoverTargetTroops: Math.round(mergedRecoveryTarget) }
      : {}),
  };

  return {
    updatedTerritory: {
      ...territory,
      garrison: totalTroops,
      units: totalUnits,
      ownArmies: serializeOwnArmiesField([mergedStack]),
    },
    mergedCount: stacks.length,
    totalTroops,
  };
}

/**
 * Splits a selected (or largest) army stack inside `territory` into TWO equal independent armies (`50% / 50%`)
 * right in the same province without marching anywhere.
 */
export function splitProvinceArmyInHalf(
  territory: Territory,
  armyStackId?: string | null,
  actingNationId?: string
): {
  updatedTerritory: Territory;
  firstStackId: string;
  secondStackId: string;
  firstTroops: number;
  secondTroops: number;
  totalStacksAfter: number;
} | null {
  const targetOwner = actingNationId || territory.ownerId;

  if (targetOwner !== territory.ownerId) {
    const allStationed = territory.stationedArmies
      ? [...territory.stationedArmies]
      : [];
    const candidateIndexes = allStationed
      .map((st, idx) => ({ st, idx }))
      .filter(({ st }) => st.ownerId === targetOwner && st.troops >= 2);
    if (candidateIndexes.length === 0) return null;

    const picked =
      (armyStackId &&
        candidateIndexes.find(({ st }) => st.id === armyStackId)) ||
      candidateIndexes.sort((a, b) => b.st.troops - a.st.troops)[0];

    const target = picked.st;
    const firstTroops = Math.ceil(target.troops / 2);
    const secondTroops = target.troops - firstTroops;
    if (firstTroops <= 0 || secondTroops <= 0) return null;

    const firstUnits = fitUnitsToTargetTroops(target.units, firstTroops);
    const secondUnits = fitUnitsToTargetTroops(
      subtractUnitCompositions(target.units, firstUnits),
      secondTroops
    );
    const firstId = nextStackId(`stn_${territory.id}_${targetOwner}`);
    const secondId = nextStackId(`stn_${territory.id}_${targetOwner}`);

    allStationed.splice(
      picked.idx,
      1,
      {
        ...target,
        id: firstId,
        troops: firstTroops,
        units: firstUnits,
      },
      {
        ...target,
        id: secondId,
        troops: secondTroops,
        units: secondUnits,
      }
    );

    const totalAfter = allStationed.filter(
      (st) => st.ownerId === targetOwner && st.troops > 0
    ).length;

    return {
      updatedTerritory: {
        ...territory,
        stationedArmies: allStationed,
      },
      firstStackId: firstId,
      secondStackId: secondId,
      firstTroops,
      secondTroops,
      totalStacksAfter: totalAfter,
    };
  }

  const stacks = getProvinceOwnArmies(territory);
  if (stacks.length === 0) return null;

  let targetIdx = armyStackId
    ? stacks.findIndex((s) => s.id === armyStackId)
    : -1;
  if (targetIdx === -1) {
    // Pick largest splittable stack
    let bestTroops = -1;
    for (let i = 0; i < stacks.length; i++) {
      if (stacks[i].troops >= 2 && stacks[i].troops > bestTroops) {
        bestTroops = stacks[i].troops;
        targetIdx = i;
      }
    }
  }
  if (targetIdx === -1 || stacks[targetIdx].troops < 2) {
    return null;
  }

  const target = stacks[targetIdx];
  const firstTroops = Math.ceil(target.troops / 2);
  const secondTroops = target.troops - firstTroops;
  if (firstTroops <= 0 || secondTroops <= 0) return null;

  const firstUnits = fitUnitsToTargetTroops(target.units, firstTroops);
  const secondUnits = fitUnitsToTargetTroops(
    subtractUnitCompositions(target.units, firstUnits),
    secondTroops
  );

  const firstId = nextStackId(`arm_${territory.id}`);
  const secondId = nextStackId(`arm_${territory.id}`);

  const stackA: ProvinceArmyStack = {
    ...target,
    id: firstId,
    troops: firstTroops,
    units: firstUnits,
  };
  const stackB: ProvinceArmyStack = {
    ...target,
    id: secondId,
    troops: secondTroops,
    units: secondUnits,
  };

  const nextStacks = [...stacks];
  nextStacks.splice(targetIdx, 1, stackA, stackB);

  return {
    updatedTerritory: {
      ...territory,
      ownArmies: nextStacks,
    },
    firstStackId: firstId,
    secondStackId: secondId,
    firstTroops,
    secondTroops,
    totalStacksAfter: nextStacks.length,
  };
}

/** Mark actual post-combat local survivors for a limited, manpower-funded refill.
 * Pre-battle stack sizes cap each target, so an intentional small split cannot
 * turn into a fresh 1,000-man regiment. Never marks an annihilated stack.
 */
export function markBattleSurvivorsForRecovery(
  territory: Territory,
  preBattleTroops: number
): Territory {
  if (territory.garrison <= 0) return { ...territory, ownArmies: undefined };
  const prior = territory.ownArmies;
  const stacks = getProvinceOwnArmies(territory);
  const updated = stacks.map((stack, index) => {
    const previousSize = prior && prior.length > 1
      ? Math.max(stack.troops, prior[index]?.troops ?? stack.troops)
      : Math.max(stack.troops, preBattleTroops);
    const target = Math.max(stack.recoverTargetTroops ?? 0, Math.min(1000, previousSize));
    return target > stack.troops ? { ...stack, recoverTargetTroops: target } : stack;
  });
  return { ...territory, ownArmies: serializeOwnArmiesField(updated) };
}
