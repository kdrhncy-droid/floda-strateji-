import { ArmyMovement, Territory } from '../../../types/game';
import { isAtWar } from '../../simulationEngine';
import { canCrossBySeaWithoutViolatingNeutralLand, classifyTerritoryTraversal } from '../../pathfindingEngine';
import { checkStraitMilitaryBlockade } from '../../straitsAndTradeEngine';
import { isTerritoryCoastal } from '../../worldBuilder';
import { resolveSeaConvoyRegionName } from '../../navalFleetEngine';
import { addUnitCompositions } from '../../core/unitHelpers';
import { stationArmyInTerritory } from '../../core/stationedArmyHelpers';
import { appendOwnArmyStackToTerritory } from '../../core/separateArmiesHelpers';
import { REBEL_DEFENDER_ID, REBEL_RECAPTURE_UNREST } from '../../core/rebelHelpers';
import type { TickContext } from '../tickContext';
import { createOnMapBattle } from './battleFactory';

/**
 * Advances a multi-hop movement passing through a friendly/allied corridor to its next hop.
 * Returns true if the movement was handled (advanced, halted at closed border/strait, or returned home).
 */
export function handleMultiHopTransit(
  ctx: TickContext,
  mv: ArmyMovement,
  target: Territory
): boolean {
  const { playerNationId } = ctx;
  const [nextHopId, ...restQueue] = mv.routeQueue!;
  const nextHopTerr = ctx.nextTerritories[nextHopId];
  const straitCheck = checkStraitMilitaryBlockade({
    fromId: mv.toTerritoryId,
    toId: nextHopId,
    moverNationId: mv.ownerId,
    territories: ctx.nextTerritories,
    wars: ctx.nextWars,
  });

  if (straitCheck.blocked) {
    if (target.ownerId === mv.ownerId) {
      ctx.writeTerritory(
        target.id,
        appendOwnArmyStackToTerritory(target, {
          troops: mv.troops,
          units: mv.units,
          donorNationId: mv.donorNationId,
          techMultiplierOverride: mv.techMultiplierOverride,
          modernizedTierOverride: mv.modernizedTierOverride,
          mergeIntoExisting: false,
        })
      );
      if (mv.ownerId === playerNationId && straitCheck.reason) {
        ctx.toasts.push(straitCheck.reason);
      }
    } else {
      const retName = ctx.returnAttackerTroopsHome({
        attackerId: mv.ownerId,
        troops: mv.troops,
        units: mv.units,
        fromTerritoryId: mv.fromTerritoryId,
        nearTerritoryId: target.id,
      });
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(
          straitCheck.reason ||
            `Boğaz geçişi kapandı; ordunuz ${retName || 'merkez'} garnizonuna döndü.`
        );
      }
    }
    return true;
  }

  if (!nextHopTerr) return false;

  const nextHopAccess = classifyTerritoryTraversal({
    terr: nextHopTerr,
    toId: mv.finalDestinationId || nextHopId,
    moverNationId: mv.ownerId,
    nations: ctx.nextNations,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
    allowTargetWarDeclaration: false,
  });
  if (nextHopAccess === 'BLOCKED') {
    if (target.ownerId === mv.ownerId) {
      ctx.writeTerritory(target.id, {
        ...target,
        garrison: target.garrison + mv.troops,
        units: {
          infantry:
            (target.units?.infantry ?? target.garrison) +
            (mv.units?.infantry ?? mv.troops),
          armor: (target.units?.armor || 0) + (mv.units?.armor || 0),
          airDrone: (target.units?.airDrone || 0) + (mv.units?.airDrone || 0),
        },
      });
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(
          `${nextHopTerr.name} sınırı kapandı; ordunuz ${target.name} garnizonunda durdu.`
        );
      }
    } else {
      const retName = ctx.returnAttackerTroopsHome({
        attackerId: mv.ownerId,
        troops: mv.troops,
        units: mv.units,
        fromTerritoryId: mv.fromTerritoryId,
        nearTerritoryId: target.id,
      });
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(
          `${nextHopTerr.name} geçişi kapandı; ordunuz ${retName || 'merkez'} garnizonuna döndü.`
        );
      }
    }
    return true;
  }

  const nextHopIsLandNeighbor = Boolean(
    (target.neighbors || []).includes(nextHopId)
  );
  ctx.nextMovements.push({
    ...mv,
    fromTerritoryId: mv.toTerritoryId,
    toTerritoryId: nextHopId,
    routeQueue: restQueue,
    progress: 0,
    isNaval: !nextHopIsLandNeighbor,
    fromCoords: undefined,
    toCoords: undefined,
    isAttack:
      nextHopTerr.ownerId !== mv.ownerId &&
      Boolean(isAtWar(ctx.nextWars, mv.ownerId, nextHopTerr.ownerId)),
  });
  return true;
}

/**
 * v1.7.0 Ülkesiz / Barışsız İsyan: handles sovereign armies arriving in their own
 * rebel-held province to reinforce or initiate suppression without war/truce.
 * Returns true if handled.
 */
export function handleRebelSuppressionArrival(
  ctx: TickContext,
  mv: ArmyMovement,
  target: Territory,
  existingBattleIdx: number
): boolean {
  const { nextTick, playerNationId } = ctx;
  const rebelBattleForUs =
    existingBattleIdx !== -1 &&
    ctx.nextBattles[existingBattleIdx].attackerId === mv.ownerId;

  if (
    !target.rebelHeld ||
    target.ownerId !== mv.ownerId ||
    (existingBattleIdx !== -1 && !rebelBattleForUs)
  ) {
    return false;
  }

  const arrivalUnits = mv.units || { infantry: mv.troops, armor: 0, airDrone: 0 };
  if (existingBattleIdx !== -1 && rebelBattleForUs) {
    const btl = ctx.nextBattles[existingBattleIdx];
    const mergedAttUnits = addUnitCompositions(btl.attackerUnits, arrivalUnits);
    ctx.nextBattles[existingBattleIdx] = {
      ...btl,
      attackerTroops: btl.attackerTroops + mv.troops,
      attackerInitialTroops: (btl.attackerInitialTroops || btl.attackerTroops) + mv.troops,
      attackerUnits: mergedAttUnits,
      attackerFrontline: mergedAttUnits.infantry + mergedAttUnits.armor,
      attackerBackline: mergedAttUnits.airDrone,
    };
    if (mv.ownerId === playerNationId) {
      ctx.toasts.push(
        `Takviye kuvvetler (${(mv.troops / 1000).toFixed(1)}B) ${target.name} isyan bastırma muharebesine katıldı.`
      );
    }
    return true;
  }

  if (target.siege) {
    if (target.siege.attackerId === mv.ownerId) {
      const siege = target.siege;
      const mergedTroops = siege.attackerTroops + mv.troops;
      const prevUnits = siege.attackerUnits || {
        infantry: siege.attackerTroops,
        armor: 0,
        airDrone: 0,
      };
      ctx.writeTerritory(target.id, {
        ...target,
        siege: {
          ...siege,
          attackerTroops: mergedTroops,
          attackerUnits: addUnitCompositions(prevUnits, arrivalUnits),
        },
      });
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(
          `Takviye kuvvetler (${(mv.troops / 1000).toFixed(1)}B) ${target.name} bastırma kuşatmasına katıldı.`
        );
      }
      return true;
    }
    // Someone else is besieging the insurgent province — stay out of it.
    ctx.returnAttackerTroopsHome({
      attackerId: mv.ownerId,
      troops: mv.troops,
      units: arrivalUnits,
      fromTerritoryId: mv.fromTerritoryId,
      nearTerritoryId: target.id,
    });
    return true;
  }

  if (target.garrison <= 350) {
    // The militia has dissolved: the province returns to normal control at once.
    const cleared: Territory = {
      ...target,
      rebelHeld: undefined,
      rebelHeldSinceTick: undefined,
      unrest: REBEL_RECAPTURE_UNREST,
      garrison: 0,
      units: { infantry: 0, armor: 0, airDrone: 0 },
      siege: null,
    };
    ctx.writeTerritory(
      target.id,
      appendOwnArmyStackToTerritory(cleared, {
        troops: mv.troops,
        units: arrivalUnits,
        donorNationId: mv.donorNationId,
        techMultiplierOverride: mv.techMultiplierOverride,
        modernizedTierOverride: mv.modernizedTierOverride,
        mergeIntoExisting: Boolean(mv.mergeOnArrival),
      })
    );
    if (mv.ownerId === playerNationId) {
      ctx.sounds.push('SIEGE_FALL');
      ctx.toasts.push(
        `İsyan Bastırıldı: ${target.name}'ndeki isyancılar dağıtıldı, eyalet yeniden kontrolümüz altında.`
      );
      ctx.appendNews(
        `İsyan Bastırıldı: ${target.name}`,
        `Ordumuz ${target.name}'ne girerek dağılmakta olan isyancıları silahsızlandırdı.`,
        'WAR'
      );
    }
    return true;
  }

  // Start the suppression siege (0/100) against the insurgent militia
  ctx.writeTerritory(target.id, {
    ...target,
    siege: {
      territoryId: target.id,
      fromTerritoryId: mv.fromTerritoryId,
      attackerId: mv.ownerId,
      defenderId: REBEL_DEFENDER_ID,
      attackerTroops: mv.troops,
      attackerUnits: arrivalUnits,
      ...(typeof mv.techMultiplierOverride === 'number' && mv.techMultiplierOverride > 0
        ? { attackerTechMultiplierOverride: mv.techMultiplierOverride }
        : {}),
      progress: 0,
      wallIntegrity: target.castleWallHp ?? 100,
      startedTick: nextTick,
    },
  });
  if (mv.ownerId === playerNationId) {
    ctx.sounds.push('MARCH');
    ctx.toasts.push(
      `${target.name}'ndeki isyancılara (${(target.garrison / 1000).toFixed(1)}B) karşı bastırma kuşatması başladı — savaş ilanı veya barış gerekmez.`
    );
  }
  return true;
}

/**
 * Handles final arrival inside the mover's own province: appends/consolidates army stack,
 * reinforces any ongoing battle defense, or initiates a relief battle against a besieger.
 */
export function handleOwnTerritoryArrival(
  ctx: TickContext,
  mv: ArmyMovement,
  target: Territory,
  existingBattleIdx: number
): void {
  if (
    mv.pendingSeaEmbarkCoords &&
    (!mv.routeQueue || mv.routeQueue.length === 0) &&
    existingBattleIdx === -1 &&
    !target.siege &&
    !target.rebelHeld &&
    isTerritoryCoastal(target) &&
    canCrossBySeaWithoutViolatingNeutralLand({
      fromCoords: target.centroid,
      toCoords: mv.pendingSeaEmbarkCoords,
      fromId: target.id,
      moverNationId: mv.ownerId,
      territories: ctx.nextTerritories,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      navalFleets: ctx.nextNavalFleets,
    })
  ) {
    const seaLabel = mv.targetSeaName || resolveSeaConvoyRegionName(mv.pendingSeaEmbarkCoords);
    ctx.nextMovements.push({
      id: `mv_embark_${ctx.nextTick}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: mv.ownerId,
      fromTerritoryId: target.id,
      toTerritoryId: target.id,
      fromCoords: target.centroid,
      toCoords: mv.pendingSeaEmbarkCoords,
      targetSeaName: seaLabel,
      ...(mv.pendingTargetSeaArmyId ? { targetSeaArmyId: mv.pendingTargetSeaArmyId } : {}),
      isNaval: true,
      troops: mv.troops,
      units: mv.units,
      progress: 0,
      ...(mv.donorNationId ? { donorNationId: mv.donorNationId } : {}),
      ...(mv.techMultiplierOverride ? { techMultiplierOverride: mv.techMultiplierOverride } : {}),
      ...(mv.modernizedTierOverride ? { modernizedTierOverride: mv.modernizedTierOverride } : {}),
      isAttack: false,
    });
    if (mv.ownerId === ctx.playerNationId) {
      ctx.toasts.push(`${target.name} limanına varıldı; ${(mv.troops / 1000).toFixed(1)}B asker ${seaLabel} mevkiine açılıyor.`);
    }
    return;
  }

  const updatedTarget = appendOwnArmyStackToTerritory(target, {
    troops: mv.troops,
    units: mv.units,
    donorNationId: mv.donorNationId,
    techMultiplierOverride: mv.techMultiplierOverride,
    modernizedTierOverride: mv.modernizedTierOverride,
    recoverTargetTroops: mv.recoverTargetTroops,
    // Never collapse named, donated, specialised or recovering player stacks.
    mergeIntoExisting:
      (!mv.recoverTargetTroops && Boolean(mv.mergeOnArrival)) ||
      Boolean(
        (mv.aiConsolidateOnArrival ||
          (mv.aiConsolidateSmallOnArrival && mv.troops < 1000)) &&
          !mv.recoverTargetTroops &&
          target.garrison > 0 &&
          !mv.donorNationId &&
          !mv.techMultiplierOverride &&
          !mv.modernizedTierOverride &&
          (!target.ownArmies ||
            ((mv.aiConsolidateOnArrival === 'all' || target.ownArmies.length === 1) &&
              target.ownArmies.every(
                (stack) =>
                  !stack.name &&
                  !stack.donorNationId &&
                  !stack.techMultiplierOverride &&
                  !stack.modernizedTierOverride &&
                  !stack.recoverTargetTroops
              )))
      ),
  });
  const nextGarrison = updatedTarget.garrison;
  const nextDefUnits = updatedTarget.units;
  ctx.writeTerritory(mv.toTerritoryId, updatedTarget);

  if (existingBattleIdx !== -1) {
    const btl = ctx.nextBattles[existingBattleIdx];
    ctx.nextBattles[existingBattleIdx] = {
      ...btl,
      defenderTroops: btl.defenderTroops + mv.troops,
      defenderInitialTroops:
        (btl.defenderInitialTroops || btl.defenderTroops) + mv.troops,
      defenderUnits: addUnitCompositions(btl.defenderUnits, mv.units),
    };
  } else if (target.siege && nextGarrison > 350) {
    // Friendly relief force breaks/engages the besieger in an immediate battle!
    const siege = target.siege;
    ctx.nextBattles.push(
      createOnMapBattle(ctx, {
        terr: updatedTarget,
        attackerId: siege.attackerId,
        attackerTroops: siege.attackerTroops,
        attackerUnits: siege.attackerUnits || {
          infantry: siege.attackerTroops,
          armor: 0,
          airDrone: 0,
        },
        attackerTechMultiplierOverride: siege.attackerTechMultiplierOverride,
        fromTerritoryId: siege.fromTerritoryId,
        defenderId: updatedTarget.ownerId,
        defenderTroops: nextGarrison,
        defenderUnits: nextDefUnits,
      })
    );
  }
}

/**
 * Handles final arrival inside an allied / military-access province:
 * joins defense against a shared enemy, breaks a siege, returns idle AI allies home,
 * or stations player armies visibly inside `target.stationedArmies`.
 */
export function handleAlliedFriendlyArrival(
  ctx: TickContext,
  mv: ArmyMovement,
  target: Territory,
  existingBattleIdx: number
): void {
  const { playerNationId } = ctx;
  const arrivalUnits = mv.units || {
    infantry: mv.troops,
    armor: 0,
    airDrone: 0,
  };

  if (
    existingBattleIdx !== -1 &&
    isAtWar(ctx.nextWars, mv.ownerId, ctx.nextBattles[existingBattleIdx].attackerId)
  ) {
    const btl = ctx.nextBattles[existingBattleIdx];
    const nextReliefOwnerId =
      btl.defenderReliefOwnerId ?? (mv.ownerId !== target.ownerId ? mv.ownerId : undefined);
    const nextReliefInitialTroops =
      nextReliefOwnerId === mv.ownerId
        ? (btl.defenderReliefInitialTroops || 0) + mv.troops
        : btl.defenderReliefInitialTroops;
    ctx.nextBattles[existingBattleIdx] = {
      ...btl,
      defenderTroops: btl.defenderTroops + mv.troops,
      defenderInitialTroops:
        (btl.defenderInitialTroops || btl.defenderTroops) + mv.troops,
      defenderReliefOwnerId: nextReliefOwnerId,
      defenderReliefInitialTroops: nextReliefInitialTroops,
      defenderUnits: {
        infantry:
          (btl.defenderUnits?.infantry ?? btl.defenderTroops) + arrivalUnits.infantry,
        armor: (btl.defenderUnits?.armor || 0) + arrivalUnits.armor,
        airDrone: (btl.defenderUnits?.airDrone || 0) + arrivalUnits.airDrone,
      },
    };
    if (mv.ownerId === playerNationId || btl.defenderId === playerNationId) {
      const moverName = ctx.nextNations[mv.ownerId]?.name || 'Müttefik';
      ctx.toasts.push(
        `${moverName} destek kuvveti (${(mv.troops / 1000).toFixed(1)}B) ${target.name} savunmasına katıldı!`
      );
    }
    return;
  }

  if (target.siege && isAtWar(ctx.nextWars, mv.ownerId, target.siege.attackerId)) {
    const siege = target.siege;
    ctx.nextBattles.push({
      ...createOnMapBattle(ctx, {
        terr: target,
        attackerId: siege.attackerId,
        attackerTroops: siege.attackerTroops,
        attackerUnits: siege.attackerUnits || {
          infantry: siege.attackerTroops,
          armor: 0,
          airDrone: 0,
        },
        fromTerritoryId: siege.fromTerritoryId,
        defenderId: mv.ownerId,
        defenderTroops: mv.troops + target.garrison,
        defenderUnits: {
          infantry: arrivalUnits.infantry + (target.units?.infantry ?? target.garrison),
          armor: arrivalUnits.armor + (target.units?.armor || 0),
          airDrone: arrivalUnits.airDrone + (target.units?.airDrone || 0),
        },
      }),
      defenderReliefOwnerId: mv.ownerId,
      defenderReliefInitialTroops: mv.troops,
    });
    if (mv.ownerId === playerNationId || target.ownerId === playerNationId) {
      const moverName = ctx.nextNations[mv.ownerId]?.name || 'Müttefik';
      ctx.toasts.push(
        `${moverName} ordusu ${target.name} kuşatmasını kırmak için düşmanla çarpışmaya girdi!`
      );
    }
    return;
  }

  if (target.isUnclaimed || target.ownerId === 'UNCLAIMED') {
    let stationedTerr = stationArmyInTerritory(
      target,
      mv.ownerId,
      mv.troops,
      arrivalUnits,
      {
        mergeIntoExisting: true,
        donorNationId: mv.donorNationId,
        techMultiplierOverride: mv.techMultiplierOverride,
        modernizedTierOverride: mv.modernizedTierOverride,
      }
    );
    if (stationedTerr.isUnexplored && !stationedTerr.explorationProgress) {
      stationedTerr = {
        ...stationedTerr,
        explorationProgress: {
          nationId: mv.ownerId,
          progressDays: 0,
          totalDays: 14,
          expeditionTroops: mv.troops,
        },
      };
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(
          `Ordunuz (${(mv.troops / 1000).toFixed(1)}B) ${target.name} bölgesine ulaştı ve Keşif Seferine başladı (14 gün)!`
        );
      }
    } else if (!stationedTerr.isUnexplored && !stationedTerr.colonizationProgress) {
      stationedTerr = {
        ...stationedTerr,
        colonizationProgress: {
          nationId: mv.ownerId,
          progressDays: 0,
          totalDays: 20,
          expeditionTroops: mv.troops,
        },
      };
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(
          `Ordunuz (${(mv.troops / 1000).toFixed(1)}B) sahipsiz ${target.name} bölgesinde Koloni İskânına başladı (20 gün)!`
        );
      }
    } else if (mv.ownerId === playerNationId) {
      ctx.toasts.push(
        `Ordunuz (${(mv.troops / 1000).toFixed(1)}B) ${target.name} sınır bölgesinde konuşlandı.`
      );
    }
    ctx.writeTerritory(target.id, stationedTerr);
    return;
  }

  if (mv.ownerId !== playerNationId) {
    // AI allies never stay parked in the player's (or another ally's) territory when no battle or siege is active there
    const returnedTo = ctx.returnAttackerTroopsHome({
      attackerId: mv.ownerId,
      troops: mv.troops,
      units: arrivalUnits,
      fromTerritoryId: mv.fromTerritoryId,
      nearTerritoryId: target.id,
    });
    if (target.ownerId === playerNationId && returnedTo) {
      const name = ctx.nextNations[mv.ownerId]?.name || 'Yabancı';
      ctx.toasts.push(
        `${name} ordusu (${(mv.troops / 1000).toFixed(1)}B), ${target.name} şehrindeki muharebe sona erdiğinden ${returnedTo} garnizonuna geri döndü.`
      );
    }
    return;
  }

  const stationedTerr = stationArmyInTerritory(
    target,
    mv.ownerId,
    mv.troops,
    arrivalUnits,
    {
      mergeIntoExisting: Boolean(mv.mergeOnArrival),
      donorNationId: mv.donorNationId,
      techMultiplierOverride: mv.techMultiplierOverride,
      modernizedTierOverride: mv.modernizedTierOverride,
    }
  );
  ctx.writeTerritory(target.id, stationedTerr);
  if (mv.ownerId === playerNationId) {
    ctx.toasts.push(
      `Ordunuz (${(mv.troops / 1000).toFixed(1)}B) ${target.name} müttefik şehrinde konuşlandı.`
    );
  }
}
