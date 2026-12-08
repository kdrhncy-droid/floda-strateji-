import { ArmyMovement, Territory } from '../../../types/game';
import { resolveSeaRegionName } from '../../simulationEngine';
import { checkNavalStraitPassage } from '../../straitsAndTradeEngine';
import { applyNavalStraitTransitTolls } from '../../straitTransitToll';
import { addUnitCompositions, scaleUnits } from '../../core/unitHelpers';
import {
  appendOwnArmyStackToTerritory,
  fitUnitsToTargetTroops,
  getProvinceOwnArmies,
} from '../../core/separateArmiesHelpers';
import {
  RETREAT_MIN_SURVIVORS,
  findRetreatDestination,
  findRetreatLandRoute,
} from '../../core/armyRetreatHelpers';
import {
  computeBlockadeLandingDevastation,
  findBlockadingEnemyFleetForCoast,
  findHostileSeaControlFleet,
} from '../../navalFleetEngine';
import type { TickContext } from '../tickContext';

/**
 * Handles expedition open-water waypoint hops and open-sea SeaArmy stationing/merging.
 * Returns true if the arrived movement was completely handled.
 */
export function handleNavalWaypointOrOpenSeaArrival(
  ctx: TickContext,
  mv: ArmyMovement
): boolean {
  const { nextTick, playerNationId } = ctx;

  if (mv.expeditionWaypoints && mv.toCoords) {
    const [nextPoint, ...remaining] = mv.expeditionWaypoints;
    if (nextPoint) {
      const blocker = findHostileSeaControlFleet({
        fromCoords: mv.toCoords,
        toCoords: nextPoint,
        moverNationId: mv.ownerId,
        navalFleets: ctx.nextNavalFleets,
        wars: ctx.nextWars,
      });
      const strait = checkNavalStraitPassage({
        fromCoords: mv.toCoords,
        toCoords: nextPoint,
        moverNationId: mv.ownerId,
        territories: ctx.nextTerritories,
        nations: ctx.nextNations,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
      });
      if (blocker || !strait.allowed) {
        ctx.nextSeaArmies.push({
          id: `sea_${mv.id}`,
          ownerId: mv.ownerId,
          name: resolveSeaRegionName(mv.toCoords),
          coords: mv.toCoords,
          troops: mv.troops,
          units: mv.units,
          anchorCoastId: mv.fromTerritoryId,
        });
        if (mv.ownerId === playerNationId) {
          ctx.toasts.push(
            blocker
              ? `${blocker.name} deniz yolunu kapattı; ordu denizde bekliyor.`
              : strait.reason || 'Boğaz kontrolü deniz yolunu kapattı; ordu denizde bekliyor.'
          );
        }
      } else {
        if (strait.crossedGates && strait.crossedGates.length > 0) {
          const tollRes = applyNavalStraitTransitTolls({
            crossedGates: strait.crossedGates,
            moverNationId: mv.ownerId,
            unitLabel: 'Sefer Konvoyu',
            troopCount: mv.troops,
            nations: ctx.nextNations,
            relations: ctx.nextRelations,
            wars: ctx.nextWars,
            playerNationId,
            writeNation: (id, nat) => ctx.writeNation(id, nat),
          });
          if (tollRes.toasts.length > 0) {
            ctx.toasts.push(...tollRes.toasts);
          }
        }
        ctx.nextMovements.push({
          ...mv,
          fromCoords: mv.toCoords,
          toCoords: nextPoint,
          expeditionWaypoints: remaining,
          progress: 0,
        });
      }
      return true;
    }
    // The last open-water point is followed by the actual coastal landing.
    ctx.nextMovements.push({
      ...mv,
      fromCoords: mv.toCoords,
      toCoords: undefined,
      expeditionWaypoints: undefined,
      progress: 0,
    });
    return true;
  }

  // Naval arrival onto open sea coordinates -> Station / merge SeaArmy
  if (!mv.toCoords) return false;

  const destCoords = mv.toCoords;
  const mergeTargetIdx = mv.targetSeaArmyId
    ? ctx.nextSeaArmies.findIndex(
        (s) => s.id === mv.targetSeaArmyId && s.ownerId === mv.ownerId
      )
    : ctx.nextSeaArmies.findIndex(
        (s) =>
          s.ownerId === mv.ownerId &&
          s.id !== mv.sourceSeaArmyId &&
          Math.hypot(
            s.coords[0] - destCoords[0],
            s.coords[1] - destCoords[1]
          ) <= (mv.sourceSeaArmyId ? 1.6 : 3.8)
      );

  if (mergeTargetIdx !== -1) {
    const existing = ctx.nextSeaArmies[mergeTargetIdx];
    ctx.nextSeaArmies[mergeTargetIdx] = {
      ...existing,
      troops: existing.troops + mv.troops,
      units: {
        infantry:
          (existing.units?.infantry ?? existing.troops) +
          (mv.units?.infantry ?? mv.troops),
        armor: (existing.units?.armor || 0) + (mv.units?.armor || 0),
        airDrone: (existing.units?.airDrone || 0) + (mv.units?.airDrone || 0),
      },
    };
    if (mv.ownerId === playerNationId) {
      ctx.toasts.push(
        `${existing.name} takviye edildi (${(ctx.nextSeaArmies[mergeTargetIdx].troops / 1000).toFixed(1)}B asker).`
      );
    }
    return true;
  }

  // Station new embarked land transport (SeaArmy) peacefully on open water — land troops do NOT fight at sea!
  const seaLabel = mv.targetSeaName || resolveSeaRegionName(destCoords);
  ctx.nextSeaArmies.push({
    id: `sea_${nextTick}_${Math.random().toString(36).slice(2, 7)}`,
    ownerId: mv.ownerId,
    name: seaLabel,
    coords: destCoords,
    troops: mv.troops,
    units: mv.units || { infantry: mv.troops, armor: 0, airDrone: 0 },
    anchorCoastId: mv.fromTerritoryId,
  });
  if (mv.ownerId === playerNationId) {
    ctx.sounds.push('SELECT_TERRITORY');
    ctx.toasts.push(
      `${seaLabel} demir attı (${(mv.troops / 1000).toFixed(1)}B asker). Tıklayarak kıyıya çıkarma yapabilirsiniz.`
    );
  }
  return true;
}

/**
 * Handles a retreating stack arriving at its destination:
 * regroups on friendly soil, redirects to a safe neighbor if the destination fell,
 * or reports annihilation if trapped.
 */
export function handleRetreatingArmyArrival(
  ctx: TickContext,
  mv: ArmyMovement,
  target: Territory
): void {
  const { playerNationId } = ctx;
  const isSafeRetreatProvince = (t: Territory | undefined): boolean =>
    Boolean(
      t &&
        t.ownerId === mv.ownerId &&
        !t.isOccupied &&
        !(t.siege && t.siege.attackerId !== mv.ownerId) &&
        !t.rebelHeld
    );
  const destLost = !isSafeRetreatProvince(target);

  if (destLost) {
    // The destination may have fallen while the army was marching. Prefer a
    // neighbouring safe homeland (or safe controlled) province instead of deleting survivors.
    const safeNeighbors = target.neighbors
      .map((id) => ctx.nextTerritories[id])
      .filter((t): t is Territory => Boolean(t && isSafeRetreatProvince(t)));
    const alternative =
      safeNeighbors.find((t) => !t.isOccupied) ??
      findRetreatDestination({
        ownerId: mv.ownerId,
        territories: ctx.nextTerritories,
        nation: ctx.nextNations[mv.ownerId],
        fromTerritoryId: target.id,
      });
    if (alternative) {
      ctx.nextMovements.push({
        ...mv,
        fromTerritoryId: target.id,
        toTerritoryId: alternative.id,
        routeQueue: undefined,
        finalDestinationId: undefined,
        progress: 0,
      });
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(
          `Ricat hedefi ${target.name} düştü; birlik ${alternative.name} yönüne çekiliyor.`
        );
      }
      return;
    }
    if (mv.ownerId === playerNationId) {
      ctx.sounds.push('DEFEAT');
      ctx.toasts.push(
        `Ricat eden ordumuz (${(mv.troops / 1000).toFixed(1)}B) ${target.name} önünde düşman hattına takıldı ve tamamen imha edildi!`
      );
      ctx.appendNews(
        `Ricat Birliği İmha Edildi: ${target.name}`,
        `Geri çekilen kuvvetlerimiz ${target.name} bölgesinde düşman kuvvetleri tarafından yakalanarak imha edildi.`,
        'WAR'
      );
    } else if (target.ownerId === playerNationId) {
      ctx.toasts.push(
        `${ctx.nextNations[mv.ownerId]?.name || 'Düşman'} ricat birliği (${(mv.troops / 1000).toFixed(1)}B) ${target.name} önünde yakalanıp imha edildi.`
      );
    }
    return;
  }

  // Continue along multi-hop physical land retreat route if next hop is still safe
  if (mv.routeQueue && mv.routeQueue.length > 0) {
    const [nextHopId, ...restQueue] = mv.routeQueue;
    const nextHop = ctx.nextTerritories[nextHopId];
    if (isSafeRetreatProvince(nextHop)) {
      ctx.nextMovements.push({
        ...mv,
        fromTerritoryId: target.id,
        toTerritoryId: nextHopId,
        routeQueue: restQueue.length > 0 ? restQueue : undefined,
        progress: 0,
      });
      return;
    }
    // Next hop fell mid-retreat — regroup safely right here instead of marching into a trap.
  }

  if (mv.troops < RETREAT_MIN_SURVIVORS) {
    return;
  }

  const recoverTarget = mv.retreatRecoverTarget ?? mv.troops;
  const existingStacks = getProvinceOwnArmies(target);
  const existingRetreatIdx = existingStacks.findIndex(
    (st) =>
      st.name === 'Ricat Alayı' &&
      !st.donorNationId &&
      !st.techMultiplierOverride &&
      !st.modernizedTierOverride
  );
  let regrouped: Territory;
  if (
    existingRetreatIdx !== -1 &&
    !mv.donorNationId &&
    !mv.techMultiplierOverride &&
    !mv.modernizedTierOverride
  ) {
    const existingRetreat = existingStacks[existingRetreatIdx];
    const combinedTroops = existingRetreat.troops + mv.troops;
    const combinedUnits = fitUnitsToTargetTroops(
      addUnitCompositions(existingRetreat.units, mv.units),
      combinedTroops
    );
    const combinedRecoverTarget =
      (existingRetreat.recoverTargetTroops ?? existingRetreat.troops) + recoverTarget;
    const nextStacks = existingStacks.map((st, idx) =>
      idx === existingRetreatIdx
        ? {
            ...st,
            troops: combinedTroops,
            units: combinedUnits,
            ...(combinedRecoverTarget > combinedTroops
              ? { recoverTargetTroops: Math.round(combinedRecoverTarget) }
              : {}),
          }
        : st
    );
    const nextGarrison = nextStacks.reduce((s, st) => s + st.troops, 0);
    const nextUnits = nextStacks.reduce(
      (acc, st) => addUnitCompositions(acc, st.units),
      { infantry: 0, armor: 0, airDrone: 0 }
    );
    regrouped = {
      ...target,
      garrison: nextGarrison,
      units: nextUnits,
      ownArmies: nextStacks,
    };
  } else {
    regrouped = appendOwnArmyStackToTerritory(target, {
      id: `arm_retreat_${target.id}_${mv.id.slice(-6)}`,
      name: 'Ricat Alayı',
      troops: mv.troops,
      units: mv.units,
      recoverTargetTroops: recoverTarget,
    });
  }
  ctx.writeTerritory(target.id, regrouped);
  if (mv.ownerId === playerNationId) {
    ctx.toasts.push(
      `Ricat tamamlandı: ${(mv.troops / 1000).toFixed(1)}B asker ${target.name}'nde dinlenip toparlanacak (hedef ${(recoverTarget / 1000).toFixed(1)}B).`
    );
  }
}

/** If a province disappeared from the active map while a retreat was in flight, rebuild its route instead of dropping the army. */
export function recoverRetreatWithMissingDestination(ctx: TickContext, mv: ArmyMovement): boolean {
  if (!mv.isRetreating) return false;
  const originId = ctx.nextTerritories[mv.fromTerritoryId] ? mv.fromTerritoryId : undefined;
  const destination = findRetreatDestination({
    ownerId: mv.ownerId,
    territories: ctx.nextTerritories,
    nation: ctx.nextNations[mv.ownerId],
    fromTerritoryId: originId,
  });
  if (!destination) return false;
  const route = originId
    ? findRetreatLandRoute({ fromTerritoryId: originId, destinationId: destination.id, ownerId: mv.ownerId, territories: ctx.nextTerritories })
    : null;
  const firstHop = route?.[0] ?? destination.id;
  ctx.nextMovements.push({
    ...mv,
    fromTerritoryId: originId ?? destination.id,
    toTerritoryId: firstHop,
    routeQueue: route && route.length > 1 ? route.slice(1) : undefined,
    finalDestinationId: destination.id,
    progress: 0,
  });
  if (mv.ownerId === ctx.playerNationId) {
    ctx.toasts.push(`Ricat rotası güncellendi; birlik ${destination.name} güvenli şehrine yönlendiriliyor.`);
  }
  return true;
}

/**
 * Applies coastal blockade warship bombardment to an amphibious landing army.
 * Mutates mv.troops / mv.units with surviving strength.
 * Returns true if the landing force was annihilated (< 50 survivors) and should abort arrival.
 */
export function applyCoastalBlockadeLandingDevastation(
  ctx: TickContext,
  mv: ArmyMovement,
  target: Territory
): boolean {
  if (!mv.isNaval || mv.troops <= 0) return false;

  const blockadingFleet = findBlockadingEnemyFleetForCoast({
    territory: target,
    landerNationId: mv.ownerId,
    navalFleets: ctx.nextNavalFleets,
    wars: ctx.nextWars,
  });
  if (!blockadingFleet) return false;

  const { nextTick, playerNationId } = ctx;
  const initialLandingTroops = mv.troops;
  const dev = computeBlockadeLandingDevastation(
    initialLandingTroops,
    blockadingFleet
  );
  const enemyNation = ctx.nextNations[blockadingFleet.ownerId];
  const enemyName = enemyNation?.name || blockadingFleet.ownerId;
  const landerName = ctx.nextNations[mv.ownerId]?.name || mv.ownerId;

  mv.troops = dev.survivingTroops;
  mv.units = scaleUnits(
    mv.units || { infantry: initialLandingTroops, armor: 0, airDrone: 0 },
    dev.survivingTroops / Math.max(1, initialLandingTroops)
  );

  // Record landing massacre casualties on the active war
  ctx.nextWars = ctx.nextWars.map((w) => {
    const landerIsAtt =
      w.attackers.includes(mv.ownerId) &&
      w.defenders.includes(blockadingFleet.ownerId);
    const landerIsDef =
      w.defenders.includes(mv.ownerId) &&
      w.attackers.includes(blockadingFleet.ownerId);
    if (!landerIsAtt && !landerIsDef) return w;
    return {
      ...w,
      casualtiesAttacker:
        w.casualtiesAttacker + (landerIsAtt ? dev.troopsLost : 0),
      casualtiesDefender:
        w.casualtiesDefender + (landerIsDef ? dev.troopsLost : 0),
    };
  });

  if (mv.ownerId === playerNationId) {
    ctx.sounds.push('WAR_HORN');
    ctx.navalBlockadeDisasterAlert = {
      id: `blk_${nextTick}_${Math.random().toString(36).slice(2, 6)}`,
      territoryId: target.id,
      territoryName: target.name,
      enemyNationId: blockadingFleet.ownerId,
      enemyNationName: enemyName,
      enemyFlagCode: enemyNation?.flagCode || blockadingFleet.ownerId,
      enemyFleetName: blockadingFleet.name,
      troopsLost: dev.troopsLost,
      initialTroops: initialLandingTroops,
      survivingTroops: dev.survivingTroops,
      lossPct: dev.lossPct,
      createdAtMs: Date.now(),
    };
    ctx.toasts.push(
      `ABLUKA FELAKETİ (${target.name}): ${enemyName} savaş gemileri çıkarma yapan ordumuzun %${dev.lossPct}'ini (${dev.troopsLost.toLocaleString('tr-TR')} asker) saniyeler içinde yok etti!`
    );
    ctx.appendNews(
      `Abluka Kıyımı: ${target.name}`,
      `${enemyName} donanması (${blockadingFleet.name}), ${target.name} kıyısına çıkarma yapmaya çalışan ${landerName} ordusunun %${dev.lossPct}'ini (${dev.troopsLost.toLocaleString('tr-TR')} asker) batırdı!`,
      'WAR'
    );
  } else if (blockadingFleet.ownerId === playerNationId) {
    ctx.sounds.push('COMBAT_CLASH');
    ctx.toasts.push(
      `Abluka İmhası (${target.name}): Donanmamız (${blockadingFleet.name}) kıyıya çıkmaya çalışan ${landerName} ordusunun %${dev.lossPct}'ini (${dev.troopsLost.toLocaleString('tr-TR')} asker) yok etti!`
    );
    ctx.appendNews(
      `Kıyı Ablukası Zaferi: ${target.name}`,
      `Donanmamız ${target.name} kıyısına çıkarma yapan ${landerName} birliklerinin %${dev.lossPct}'ini (${dev.troopsLost.toLocaleString('tr-TR')} asker) saniyeler içinde imha etti.`,
      'WAR'
    );
  }

  return mv.troops < 50;
}
