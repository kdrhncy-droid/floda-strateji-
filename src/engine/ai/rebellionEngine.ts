import { Nation, Territory } from '../../types/game';
import { adjustOccupiedUnrestDrift } from '../simulationEngine';
import { RebellionCheckResult, scaleUnitComp } from './aiSharedUtils';
import {
  REBEL_SPREAD_UNREST_THRESHOLD,
  REBEL_WEEKLY_GROWTH,
  REBELLION_CRUSH_GARRISON,
  REBELLION_UNREST_THRESHOLD,
  applyRebelTakeover,
  computeRebelMilitiaSize,
  isRebelHeld,
  rebelMilitiaUnits,
} from '../core/rebelHelpers';

/**
 * Evaluates weekly unrest drift and triggers authentic rebellions in
 * unassimilated territories with unrest >= 85%.
 *
 * v1.7.0 Ülkesiz / Barışsız İsyan Sistemi: an uprising does NOT resurrect an old state and does NOT
 * open a war. The province is simply flagged `rebelHeld` (legal owner unchanged) and its garrison turns
 * into the rebel militia. Insurgents grow weekly and may spread to neighbouring high-unrest provinces of
 * the same sovereign until the sovereign marches in and crushes them (suppression siege, no peace talks).
 */
export function evaluateWeeklyUnrestAndRebellions(
  territories: Record<string, Territory>,
  nations: Record<string, Nation>,
  tick = 0,
  rebellionsEnabled = true
): RebellionCheckResult {
  const nextTerrs: Record<string, Territory> = { ...territories };
  const rebellionEvents: RebellionCheckResult['rebellionEvents'] = [];

  const uprisingOwnerIds = new Set<string>();

  Object.values(nextTerrs).forEach((t) => {
    const owner = nations[t.ownerId];
    if (!owner) return;

    // 0. Insurgent-held provinces: militia grows weekly, no domestic unrest drift while they hold it
    if (isRebelHeld(t)) {
      if (!rebellionsEnabled) return;
      const { cap } = computeRebelMilitiaSize(t);
      const grown = Math.min(cap, Math.round(t.garrison * (1 + REBEL_WEEKLY_GROWTH)));
      if (grown !== t.garrison) {
        nextTerrs[t.id] = {
          ...t,
          garrison: grown,
          units: rebelMilitiaUnits(grown),
        };
      }
      return;
    }

    const isCore = t.coreOwnerId === t.ownerId;
    const welfareRelief = Math.max(0, ((owner.budget?.welfare ?? 15) - 20) * 0.08);
    const depotRelief =
      (t.buildings?.supplyDepot ?? 0) * 1.2 +
      (t.buildings?.courthouse ?? 0) * 1.5;
    const taxPressure = Math.max(0, ((owner.taxRate ?? 30) - 30) * 0.15);

    let nextUnrest = t.unrest;
    if (!isCore) {
      const nonCoreDrift = 4.2 + taxPressure - depotRelief - welfareRelief;
      const adjustedDrift = adjustOccupiedUnrestDrift(owner, nonCoreDrift);
      nextUnrest = Math.max(
        5,
        Math.min(100, Math.round(t.unrest + adjustedDrift))
      );
    } else {
      const coreDrift = taxPressure - depotRelief - welfareRelief - 2.0;
      nextUnrest = Math.max(0, Math.min(100, Math.round(t.unrest + coreDrift)));
    }

    // Wartime-occupied provinces (`isOccupied`) accumulate unrest, but NEVER secede into a separate peacetime rebellion before peace!
    if (rebellionsEnabled && !isCore && !t.isOccupied && nextUnrest >= REBELLION_UNREST_THRESHOLD) {
      if (t.garrison >= REBELLION_CRUSH_GARRISON) {
        const loss = 2500;
        const survivingRatio = Math.max(0.5, (t.garrison - loss) / t.garrison);
        nextTerrs[t.id] = {
          ...t,
          garrison: Math.max(2000, t.garrison - loss),
          units: scaleUnitComp(t.units, survivingRatio),
          unrest: 48,
        };
        rebellionEvents.push({
          territoryId: t.id,
          territoryName: t.name,
          ownerId: t.ownerId,
          restoredOwnerId: t.ownerId,
          crushed: true,
        });
      } else {
        // Ülkesiz isyan: the province stays legally the sovereign's; insurgents take physical control.
        nextTerrs[t.id] = applyRebelTakeover(t, tick);
        uprisingOwnerIds.add(t.ownerId);
        rebellionEvents.push({
          territoryId: t.id,
          territoryName: t.name,
          ownerId: t.ownerId,
          restoredOwnerId: t.ownerId,
          crushed: false,
        });
      }
    } else if (nextUnrest !== t.unrest) {
      nextTerrs[t.id] = {
        ...t,
        unrest: nextUnrest,
      };
    }
  });

  // Contagion: an uprising spreads into adjacent non-core provinces of the same sovereign that are
  // already seething (unrest >= REBEL_SPREAD_UNREST_THRESHOLD), unless a strong garrison keeps them down.
  const spreadCandidates = new Set<string>();
  Object.values(nextTerrs).forEach((t) => {
    if (!rebellionsEnabled || !isRebelHeld(t)) return;
    for (const nbId of t.neighbors || []) {
      if (spreadCandidates.has(nbId)) continue;
      const nb = nextTerrs[nbId];
      if (
        !nb ||
        isRebelHeld(nb) ||
        nb.ownerId !== t.ownerId ||
        nb.coreOwnerId === nb.ownerId ||
        nb.isOccupied ||
        nb.siege ||
        nb.unrest < REBEL_SPREAD_UNREST_THRESHOLD ||
        nb.garrison >= REBELLION_CRUSH_GARRISON * 0.6
      ) {
        continue;
      }
      spreadCandidates.add(nbId);
    }
  });
  for (const id of spreadCandidates) {
    const nb = nextTerrs[id];
    if (!nb) continue;
    // The local garrison defects / is driven out; the militia is sized from the province itself.
    nextTerrs[id] = applyRebelTakeover(nb, tick);
    uprisingOwnerIds.add(nb.ownerId);
    rebellionEvents.push({
      territoryId: id,
      territoryName: nb.name,
      ownerId: nb.ownerId,
      restoredOwnerId: nb.ownerId,
      crushed: false,
      spread: true,
    });
  }

  return {
    updatedTerritories: nextTerrs,
    rebellionEvents,
  };
}
