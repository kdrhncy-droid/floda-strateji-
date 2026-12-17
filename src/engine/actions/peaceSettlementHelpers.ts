import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  Territory,
  UnitComposition,
} from "../../types/game";
import {
  getOrCreateRelation,
  relationKey,
} from "../core/diplomacyHelpers";

export function mergeUnitsSafe(
  a: UnitComposition | undefined,
  aFallbackInf: number,
  b: UnitComposition | undefined,
  bFallbackInf: number
): UnitComposition {
  const ua = a || { infantry: aFallbackInf, armor: 0, airDrone: 0 };
  const ub = b || { infantry: bFallbackInf, armor: 0, airDrone: 0 };
  return {
    infantry: Math.max(0, ua.infantry + ub.infantry),
    armor: Math.max(0, ua.armor + ub.armor),
    airDrone: Math.max(0, ua.airDrone + ub.airDrone),
  };
}

/**
 * Safely returns an occupied province to its rightful pre-occupation owner while
 * evacuating any occupying garrison/units back to a friendly territory (or capital)
 * of the occupier so armies neither vanish nor get gifted to the restored nation.
 */
export function restoreOccupiedTerritoryToOwner(
  nextTerritories: Record<string, Territory>,
  nextNations: Record<string, Nation>,
  terr: Territory,
  rightfulOwnerId: string
): void {
  const occupierId = terr.ownerId;
  if (occupierId && occupierId !== rightfulOwnerId && terr.garrison > 0) {
    const occupierCapId = nextNations[occupierId]?.capitalTerritoryId;
    const adjHome = terr.neighbors
      .map((nId) => nextTerritories[nId])
      .find((nt) => nt && nt.id !== terr.id && nt.ownerId === occupierId);
    const capHome =
      occupierCapId &&
      occupierCapId !== terr.id &&
      nextTerritories[occupierCapId]?.ownerId === occupierId
        ? nextTerritories[occupierCapId]
        : undefined;
    const anyHome =
      adjHome ||
      capHome ||
      Object.values(nextTerritories).find(
        (nt) => nt && nt.id !== terr.id && nt.ownerId === occupierId
      );

    if (anyHome) {
      nextTerritories[anyHome.id] = {
        ...anyHome,
        garrison: anyHome.garrison + terr.garrison,
        units: mergeUnitsSafe(
          anyHome.units,
          anyHome.garrison,
          terr.units,
          terr.garrison
        ),
      };
    }
  }

  const restoredGarrison =
    occupierId === rightfulOwnerId ? terr.garrison : 800;
  const restoredUnits: UnitComposition =
    occupierId === rightfulOwnerId && terr.units
      ? terr.units
      : { infantry: restoredGarrison, armor: 0, airDrone: 0 };

  const rightfulNation = nextNations[rightfulOwnerId];
  const isReturningCapital = Boolean(
    rightfulNation && rightfulNation.capitalTerritoryId === terr.id
  );
  nextTerritories[terr.id] = {
    ...terr,
    ownerId: rightfulOwnerId,
    isCapital: isReturningCapital || terr.isCapital,
    isOccupied: false,
    occupiedById: undefined,
    occupiedFromId: undefined,
    siege: null,
    garrison: restoredGarrison,
    units: restoredUnits,
  };

  if (rightfulNation) {
    const capOwned =
      nextTerritories[rightfulNation.capitalTerritoryId]?.ownerId ===
      rightfulOwnerId;
    if (rightfulNation.isEliminated || !capOwned) {
      const nextCapId = capOwned ? rightfulNation.capitalTerritoryId : terr.id;
      nextNations[rightfulOwnerId] = {
        ...rightfulNation,
        isEliminated: false,
        capitalTerritoryId: nextCapId,
      };
      if (nextTerritories[nextCapId]) {
        nextTerritories[nextCapId] = {
          ...nextTerritories[nextCapId],
          isCapital: true,
        };
      }
    }
  }
}

/**
 * Restores all non-annexed occupied territories (especially secondary war allies' territories,
 * which must NEVER be annexed in peace!) and clears active sieges between the two war sides.
 */
export function settleRemainingWarOccupationsAndSieges(
  nextTerritories: Record<string, Territory>,
  nextNations: Record<string, Nation>,
  sideAIds: string[],
  sideBIds: string[],
  annexedIdsSet: Set<string>,
  remainingWars?: ActiveWar[]
): void {
  const setA = new Set(sideAIds);
  const setB = new Set(sideBIds);
  const allWarIds = new Set([...sideAIds, ...sideBIds]);
  const areStillAtWar = (x: string, y: string) =>
    Boolean(
      remainingWars?.some(
        (w) =>
          (w.attackers.includes(x) && w.defenders.includes(y)) ||
          (w.defenders.includes(x) && w.attackers.includes(y))
      )
    );

  for (const t of Object.values(nextTerritories)) {
    if (!t || annexedIdsSet.has(t.id)) continue;
    const rightfulOwner = t.occupiedFromId ?? t.coreOwnerId;

    if (t.isOccupied && rightfulOwner && t.ownerId !== rightfulOwner) {
      const aOccupiedB = setA.has(t.ownerId) && setB.has(rightfulOwner);
      const bOccupiedA = setB.has(t.ownerId) && setA.has(rightfulOwner);
      const formerBelligerentOccupation =
        (setA.has(rightfulOwner) || setB.has(rightfulOwner)) &&
        !setA.has(t.ownerId) &&
        !setB.has(t.ownerId) &&
        !nextNations[rightfulOwner]?.isEliminated &&
        !areStillAtWar(t.ownerId, rightfulOwner);
      if ((aOccupiedB || bOccupiedA || formerBelligerentOccupation) && !areStillAtWar(t.ownerId, rightfulOwner)) {
        // First evacuate any active siege troops on this tile before restoring
        if (t.siege && t.siege.attackerTroops > 0) {
          const sAttId = t.siege.attackerId;
          const sHome = Object.values(nextTerritories).find(
            (nt) => nt && nt.id !== t.id && nt.ownerId === sAttId
          );
          if (sHome) {
            nextTerritories[sHome.id] = {
              ...sHome,
              garrison: sHome.garrison + t.siege.attackerTroops,
              units: mergeUnitsSafe(
                sHome.units,
                sHome.garrison,
                t.siege.attackerUnits,
                t.siege.attackerTroops
              ),
            };
          }
        }
        restoreOccupiedTerritoryToOwner(
          nextTerritories,
          nextNations,
          nextTerritories[t.id],
          rightfulOwner
        );
        continue;
      }
    }

    if (
      t.siege &&
      allWarIds.has(t.ownerId) &&
      allWarIds.has(t.siege.attackerId) &&
      ((setA.has(t.ownerId) && setB.has(t.siege.attackerId)) ||
        (setB.has(t.ownerId) && setA.has(t.siege.attackerId)))
    ) {
      const sAttId = t.siege.attackerId;
      const sHome = Object.values(nextTerritories).find(
        (nt) => nt && nt.id !== t.id && nt.ownerId === sAttId
      );
      if (sHome && t.siege.attackerTroops > 0) {
        nextTerritories[sHome.id] = {
          ...sHome,
          garrison: sHome.garrison + t.siege.attackerTroops,
          units: mergeUnitsSafe(
            sHome.units,
            sHome.garrison,
            t.siege.attackerUnits,
            t.siege.attackerTroops
          ),
        };
      }
      nextTerritories[t.id] = {
        ...nextTerritories[t.id],
        siege: null,
      };
    }
  }
}

export function applyCoalitionTruces(
  workingRelations: Record<string, DiplomaticRelation>,
  sideAIds: string[],
  sideBIds: string[],
  truceUntilTick: number
): void {
  for (const aId of sideAIds) {
    for (const bId of sideBIds) {
      if (!aId || !bId || aId === bId) continue;
      const k = relationKey(aId, bId);
      const rel = getOrCreateRelation(workingRelations, aId, bId);
      workingRelations[k] = {
        ...rel,
        truceUntilTick: Math.max(rel.truceUntilTick || 0, truceUntilTick),
      };
    }
  }
}

export function cancelPostPeaceHostileOperations(
  nextTerritories: Record<string, Territory>,
  sideAIds: string[],
  sideBIds: string[],
  remainingWars: ActiveWar[],
  movements?: ArmyMovement[],
  battles?: ActiveBattle[]
): { nextMovements?: ArmyMovement[]; nextBattles?: ActiveBattle[] } {
  const setA = new Set(sideAIds);
  const setB = new Set(sideBIds);
  const areStillAtWar = (x: string, y: string) =>
    remainingWars.some(
      (w) =>
        (w.attackers.includes(x) && w.defenders.includes(y)) ||
        (w.defenders.includes(x) && w.attackers.includes(y))
    );
  const isPeacePair = (x: string, y: string) =>
    ((setA.has(x) && setB.has(y)) || (setB.has(x) && setA.has(y))) &&
    !areStillAtWar(x, y);

  let nextMovements: ArmyMovement[] | undefined;
  if (movements && movements.length > 0) {
    let changed = false;
    const kept: ArmyMovement[] = [];
    for (const mv of movements) {
      const destOwner =
        nextTerritories[mv.finalDestinationId || mv.toTerritoryId]?.ownerId ||
        nextTerritories[mv.toTerritoryId]?.ownerId;
      const hopOwner = nextTerritories[mv.toTerritoryId]?.ownerId;
      if (
        (destOwner && isPeacePair(mv.ownerId, destOwner)) ||
        (hopOwner && isPeacePair(mv.ownerId, hopOwner))
      ) {
        changed = true;
        const origin =
          nextTerritories[mv.fromTerritoryId]?.ownerId === mv.ownerId
            ? nextTerritories[mv.fromTerritoryId]
            : Object.values(nextTerritories).find(
                (nt) => nt && nt.ownerId === mv.ownerId
              );
        if (origin && mv.troops > 0) {
          nextTerritories[origin.id] = {
            ...origin,
            garrison: origin.garrison + mv.troops,
            units: mergeUnitsSafe(
              origin.units,
              origin.garrison,
              mv.units,
              mv.troops
            ),
          };
        }
      } else {
        kept.push(mv);
      }
    }
    if (changed) nextMovements = kept;
  }

  let nextBattles: ActiveBattle[] | undefined;
  if (battles && battles.length > 0) {
    let changed = false;
    const kept: ActiveBattle[] = [];
    for (const btl of battles) {
      if (isPeacePair(btl.attackerId, btl.defenderId)) {
        changed = true;
        const defTerr = nextTerritories[btl.territoryId];
        if (defTerr && defTerr.ownerId === btl.defenderId) {
          nextTerritories[defTerr.id] = {
            ...defTerr,
            garrison: Math.max(defTerr.garrison, btl.defenderTroops),
          };
        }
        const attOrigin =
          (btl.fromTerritoryId &&
          nextTerritories[btl.fromTerritoryId]?.ownerId === btl.attackerId
            ? nextTerritories[btl.fromTerritoryId]
            : undefined) ||
          Object.values(nextTerritories).find(
            (nt) => nt && nt.ownerId === btl.attackerId
          );
        if (attOrigin && btl.attackerTroops > 0) {
          nextTerritories[attOrigin.id] = {
            ...attOrigin,
            garrison: attOrigin.garrison + btl.attackerTroops,
            units: mergeUnitsSafe(
              attOrigin.units,
              attOrigin.garrison,
              btl.attackerUnits,
              btl.attackerTroops
            ),
          };
        }
      } else {
        kept.push(btl);
      }
    }
    if (changed) nextBattles = kept;
  }

  return { nextMovements, nextBattles };
}

