import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  Territory,
} from '../../types/game';
import { PEACE_TRUCE_TICKS, relationKey } from './diplomacyHelpers';

export interface CoalitionBorderRestorationResult {
  applied: boolean;
  restoredTerritoryIds: string[];
  restoredTerritoryNames: string[];
  liberatedNationIds: string[];
  liberatedNationNames: string[];
  freedVassalIds: string[];
}

/**
 * Checks whether a defeated nation in a war is subject to Coalition Border Restoration
 * ("Koalisyon yiyen ülkeler kaybettiğinde fetih ettiği ülkeleri kaybeder ve eski sınırlarına döndürülür").
 */
export function isCoalitionDefeatTarget(
  war: ActiveWar | undefined | null,
  defeatedNationId: string
): boolean {
  if (!war || !war.isCoalitionWar) return false;
  return (
    war.defenderId === defeatedNationId ||
    Boolean(war.defenders?.includes(defeatedNationId))
  );
}

/**
 * Returns all non-core conquered territory IDs currently held by `defeatedNationId`
 * (either directly owned or temporarily occupied from `defeatedNationId` during the war)
 * whose original core owner (`coreOwnerId`) is another nation.
 */
export function collectConqueredNonCoreTerritoryIds(
  territories: Record<string, Territory>,
  defeatedNationId: string
): string[] {
  const result: string[] = [];
  for (const t of Object.values(territories)) {
    if (!t) continue;
    if (t.isUnclaimed || t.ownerId === 'UNCLAIMED') continue;
    const heldByDefeated =
      (t.ownerId === defeatedNationId && !t.isOccupied) ||
      (t.isOccupied && t.occupiedFromId === defeatedNationId) ||
      t.ownerId === defeatedNationId;
    if (!heldByDefeated) continue;
    if (
      t.coreOwnerId &&
      t.coreOwnerId !== defeatedNationId &&
      t.coreOwnerId !== 'UNCLAIMED'
    ) {
      result.push(t.id);
    }
  }
  return result;
}

/**
 * Restores all conquered non-core territories of a defeated coalition target back to their
 * rightful original owners (`coreOwnerId`), resurrects any eliminated nations whose homelands
 * are liberated, frees any vassals subjugated by the coalition target, returns the defeated
 * coalition target's occupied core homeland provinces so it returns strictly to its old borders,
 * and resets its Aggressive Expansion (`aggressiveExpansion = 0`).
 */
export function restoreCoalitionDefeatedBorders(params: {
  defeatedNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  tick: number;
  /** Optional set of territory IDs already explicitly transferred in a player peace conference */
  preserveExplicitlyAnnexedIds?: Set<string>;
}): CoalitionBorderRestorationResult {
  const {
    defeatedNationId,
    nations,
    territories,
    relations,
    tick,
    preserveExplicitlyAnnexedIds,
  } = params;

  const restoredTerritoryIds: string[] = [];
  const restoredTerritoryNames: string[] = [];
  const liberatedNationIdSet = new Set<string>();
  const freedVassalIds: string[] = [];

  // 1. Find defeated nation's own core homeland capital or fallback core province for troop evacuation
  const defeatedNation = nations[defeatedNationId];
  const defeatedCoreProvinces = Object.values(territories).filter(
    (t) => t && t.coreOwnerId === defeatedNationId
  );
  const preferredHomelandCap =
    defeatedCoreProvinces.find(
      (t) => t.id === defeatedNation?.capitalTerritoryId
    ) ||
    defeatedCoreProvinces.find((t) => t.id === defeatedNationId) ||
    defeatedCoreProvinces[0] ||
    null;

  let evacuatedTroopsToHomeland = 0;

  // 2. Strip every non-core conquered territory held by `defeatedNationId` and return to `t.coreOwnerId`
  for (const t of Object.values(territories)) {
    if (!t) continue;
    if (preserveExplicitlyAnnexedIds?.has(t.id)) continue;
    if (t.isUnclaimed || t.ownerId === 'UNCLAIMED') continue;

    const heldByDefeated =
      t.ownerId === defeatedNationId ||
      (t.isOccupied && t.occupiedFromId === defeatedNationId);

    if (
      heldByDefeated &&
      t.coreOwnerId &&
      t.coreOwnerId !== defeatedNationId &&
      t.coreOwnerId !== 'UNCLAIMED' &&
      nations[t.coreOwnerId]
    ) {
      const rightfulId = t.coreOwnerId;
      const wasEliminated = Boolean(nations[rightfulId]?.isEliminated);

      if (t.ownerId === defeatedNationId && !t.isOccupied && t.garrison > 0) {
        evacuatedTroopsToHomeland += t.garrison;
      }

      const restoredGarrison = Math.max(1500, Math.min(2500, t.garrison || 1500));
      territories[t.id] = {
        ...t,
        ownerId: rightfulId,
        isCapital: false,
        isOccupied: false,
        occupiedById: undefined,
        occupiedFromId: undefined,
        rebelledFromOwnerId: undefined,
        rebelHeld: false,
        fiefLordId: null,
        siege: null,
        constructionQueue: [],
        recruitmentQueue: [],
        missionary: null,
        assimilation: 100,
        isAssimilating: false,
        unrest: Math.max(0, (t.unrest || 10) - 12),
        garrison: restoredGarrison,
        units: {
          infantry: restoredGarrison,
          armor: 0,
          airDrone: 0,
        },
        ownArmies: undefined,
      };

      restoredTerritoryIds.push(t.id);
      restoredTerritoryNames.push(t.name);

      if (wasEliminated) {
        liberatedNationIdSet.add(rightfulId);
      }
    } else if (
      t.coreOwnerId === defeatedNationId &&
      (t.ownerId === defeatedNationId ||
        (t.isOccupied &&
          (t.occupiedFromId ?? t.coreOwnerId) === defeatedNationId))
    ) {
      // Ensure the defeated nation's own core homeland provinces are returned to its old borders
      territories[t.id] = {
        ...t,
        ownerId: defeatedNationId,
        isOccupied: false,
        occupiedById: undefined,
        occupiedFromId: undefined,
        siege: null,
      };
    }
  }

  // 3. Resurrect / stabilize nations whose homelands were liberated from the coalition target
  const affectedCoreOwners = new Set<string>(
    restoredTerritoryIds
      .map((id) => territories[id]?.ownerId)
      .filter((id): id is string => Boolean(id))
  );

  for (const ownerId of affectedCoreOwners) {
    const nat = nations[ownerId];
    if (!nat) continue;
    const ownedProvs = Object.values(territories).filter(
      (t) => t && t.ownerId === ownerId && !t.isOccupied
    );
    if (ownedProvs.length === 0) continue;

    // Ensure a valid capital province is marked for the restored nation
    let capProv =
      ownedProvs.find((p) => p.id === nat.capitalTerritoryId) ||
      ownedProvs.find((p) => p.id === ownerId) ||
      ownedProvs[0];

    for (const p of ownedProvs) {
      const shouldBeCap = p.id === capProv.id;
      if (Boolean(p.isCapital) !== shouldBeCap) {
        territories[p.id] = { ...p, isCapital: shouldBeCap };
      }
    }

    const wasEliminated = nat.isEliminated;
    nations[ownerId] = {
      ...nat,
      isEliminated: false,
      capitalTerritoryId: capProv.id,
      vassalOf: nat.vassalOf === defeatedNationId ? null : nat.vassalOf,
      treasury: wasEliminated ? Math.max(450, nat.treasury) : nat.treasury,
      manpower: wasEliminated ? Math.max(18000, nat.manpower) : nat.manpower,
      stability: wasEliminated ? Math.max(72, nat.stability) : nat.stability,
    };

    // Establish post-liberation truce between defeated aggressor and liberated nation
    const rKey = relationKey(defeatedNationId, ownerId);
    const existingRel = relations[rKey];
    const nationA = defeatedNationId < ownerId ? defeatedNationId : ownerId;
    const nationB = defeatedNationId < ownerId ? ownerId : defeatedNationId;
    relations[rKey] = {
      ...(existingRel || {
        nationA,
        nationB,
        score: -25,
        isAllied: false,
        allianceType: null,
        hasNonAggression: true,
        hasTradeAgreement: false,
        hasEmbargo: false,
        hasMilitaryAccess: false,
        truceUntilTick: 0,
      }),
      hasNonAggression: true,
      truceUntilTick: Math.max(
        existingRel?.truceUntilTick || 0,
        tick + PEACE_TRUCE_TICKS
      ),
    };
  }

  // 4. Free any vassals subjugated by the defeated coalition target
  for (const [nId, nat] of Object.entries(nations)) {
    if (!nat || nat.isEliminated) continue;
    if (nat.vassalOf === defeatedNationId) {
      nations[nId] = {
        ...nat,
        vassalOf: null,
      };
      freedVassalIds.push(nId);
    }
  }

  // 5. Ensure defeated nation's old homeland capital and evacuated troops are restored cleanly
  if (defeatedNation) {
    const remainingDefeatedProvs = Object.values(territories).filter(
      (t) => t && t.ownerId === defeatedNationId
    );
    const homeCap =
      (preferredHomelandCap &&
      territories[preferredHomelandCap.id]?.ownerId === defeatedNationId
        ? territories[preferredHomelandCap.id]
        : null) ||
      remainingDefeatedProvs[0] ||
      null;

    if (homeCap) {
      for (const p of remainingDefeatedProvs) {
        const isCap = p.id === homeCap.id;
        if (Boolean(p.isCapital) !== isCap) {
          territories[p.id] = { ...p, isCapital: isCap };
        }
      }
      if (evacuatedTroopsToHomeland > 0) {
        const curCap = territories[homeCap.id];
        const nextGar = curCap.garrison + evacuatedTroopsToHomeland;
        territories[homeCap.id] = {
          ...curCap,
          garrison: nextGar,
          units: {
            infantry:
              (curCap.units?.infantry ?? curCap.garrison) +
              evacuatedTroopsToHomeland,
            armor: curCap.units?.armor ?? 0,
            airDrone: curCap.units?.airDrone ?? 0,
          },
        };
      }
    }

    nations[defeatedNationId] = {
      ...nations[defeatedNationId],
      isEliminated: remainingDefeatedProvs.length === 0,
      capitalTerritoryId: homeCap ? homeCap.id : defeatedNation.capitalTerritoryId,
      aggressiveExpansion: 0,
    };
  }

  const liberatedNationIds = Array.from(liberatedNationIdSet);
  const liberatedNationNames = liberatedNationIds
    .map((id) => nations[id]?.name)
    .filter((name): name is string => Boolean(name));

  return {
    applied:
      restoredTerritoryIds.length > 0 ||
      liberatedNationIds.length > 0 ||
      freedVassalIds.length > 0,
    restoredTerritoryIds,
    restoredTerritoryNames,
    liberatedNationIds,
    liberatedNationNames,
    freedVassalIds,
  };
}
