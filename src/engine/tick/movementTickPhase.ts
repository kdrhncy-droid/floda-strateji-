import { ArmyMovement } from '../../types/game';
import { isAtWar } from '../simulationEngine';
import { classifyTerritoryTraversal } from '../pathfindingEngine';
import { evacuateInvalidStationedArmies } from '../core/stationedArmyHelpers';
import { TickContext } from './tickContext';
import {
  advanceMovementsByTick,
  resolveMidMarchInterceptions,
} from './movement/marchStepAndInterception';
import {
  applyCoastalBlockadeLandingDevastation,
  handleNavalWaypointOrOpenSeaArrival,
  handleRetreatingArmyArrival,
  recoverRetreatWithMissingDestination,
} from './movement/navalAndRetreatArrival';
import {
  handleAlliedFriendlyArrival,
  handleMultiHopTransit,
  handleOwnTerritoryArrival,
  handleRebelSuppressionArrival,
} from './movement/friendlyAndTransitArrival';
import { handleHostileTerritoryArrival } from './movement/hostileArrival';

/**
 * Phase 1: Advance army/naval movements (including multi-hop A* routeQueue),
 * resolve mid-march field interceptions (Meydan Muharebesi),
 * station or land naval convoys, handle strait blockades, and initiate or reinforce on-map battles & sieges.
 */
export function runMovementTickPhase(ctx: TickContext): void {
  const { input, playerNationId } = ctx;

  // Withdraw any idle AI ally stationed armies parked in the player's (or another ally's) provinces
  const hasIdleAiStationed = Object.values(ctx.nextTerritories).some((t) =>
    Boolean(
      t?.stationedArmies &&
        t.stationedArmies.some(
          (st) => st && st.ownerId !== playerNationId && st.ownerId !== t.ownerId
        ) &&
        !t.siege
    )
  );
  if (hasIdleAiStationed) {
    if (!ctx.territoriesCloned) {
      ctx.nextTerritories = { ...ctx.nextTerritories };
      ctx.territoriesCloned = true;
    }
    const activeBattleIds = new Set(ctx.nextBattles.map((b) => b.territoryId));
    evacuateInvalidStationedArmies({
      territories: ctx.nextTerritories,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      playerNationId,
      activeBattleTerritoryIds: activeBattleIds,
    });
  }

  if (input.movements.length === 0) return;

  const steppedMovements = advanceMovementsByTick(ctx);
  const prevProgressMap = new Map<string, number>();
  input.movements.forEach((mv) => prevProgressMap.set(mv.id, mv.progress));

  // 1.0 Mid-March Hostile Army Interception (Meydan Muharebesi)
  const retreatMovements = resolveMidMarchInterceptions(
    ctx,
    steppedMovements,
    prevProgressMap
  );

  // 1.0B Partition arrived vs continuing movements and schedule any spawned retreats
  const arrived: ArmyMovement[] = [];
  for (const mv of steppedMovements) {
    if (!mv || mv.troops <= 0) continue;
    if (mv.progress >= 100) {
      arrived.push({ ...mv, progress: 100 });
    } else {
      ctx.nextMovements.push(mv);
    }
  }
  for (const retMv of retreatMovements) {
    if (retMv.fromTerritoryId === retMv.toTerritoryId) {
      arrived.push({ ...retMv, progress: 100 });
    } else {
      ctx.nextMovements.push(retMv);
    }
  }

  // 1.1 Resolve each arrived movement in deterministic order
  for (const mv of arrived) {
    if (handleNavalWaypointOrOpenSeaArrival(ctx, mv)) continue;

    const target = ctx.nextTerritories[mv.toTerritoryId];
    if (!target) {
      // An annexation/scenario map change may remove the destination mid-march.
      // Never silently discard a retreating stack; find fresh friendly ground.
      if (mv.isRetreating) recoverRetreatWithMissingDestination(ctx, mv);
      continue;
    }

    if (mv.isRetreating) {
      handleRetreatingArmyArrival(ctx, mv, target);
      continue;
    }

    if (applyCoastalBlockadeLandingDevastation(ctx, mv, target)) {
      continue;
    }

    const hasMoreHops = Boolean(mv.routeQueue && mv.routeQueue.length > 0);
    const targetAccess = classifyTerritoryTraversal({
      terr: target,
      toId: mv.finalDestinationId || mv.toTerritoryId,
      moverNationId: mv.ownerId,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      allowTargetWarDeclaration: false,
    });

    if (hasMoreHops && targetAccess === 'FRIENDLY_PASS') {
      if (handleMultiHopTransit(ctx, mv, target)) continue;
    }

    const existingBattleIdx = ctx.nextBattles.findIndex(
      (b) => b.territoryId === mv.toTerritoryId
    );

    if (handleRebelSuppressionArrival(ctx, mv, target, existingBattleIdx)) {
      continue;
    }

    if (target.ownerId === mv.ownerId) {
      handleOwnTerritoryArrival(ctx, mv, target, existingBattleIdx);
      continue;
    }

    if (targetAccess === 'FRIENDLY_PASS') {
      handleAlliedFriendlyArrival(ctx, mv, target, existingBattleIdx);
      continue;
    }

    // Arrived in neutral/truce territory (e.g. peace signed or 3rd power captured province mid-march)
    if (
      targetAccess === 'BLOCKED' ||
      !isAtWar(ctx.nextWars, mv.ownerId, target.ownerId)
    ) {
      const retName = ctx.returnAttackerTroopsHome({
        attackerId: mv.ownerId,
        troops: mv.troops,
        units: mv.units,
        fromTerritoryId: mv.fromTerritoryId,
        nearTerritoryId: target.id,
      });
      if (mv.ownerId === playerNationId && retName) {
        ctx.toasts.push(
          `${target.name} ile aktif savaş bulunmadığından ordunuz (${(mv.troops / 1000).toFixed(1)}B) ${retName} garnizonuna döndü.`
        );
      } else if (target.ownerId === playerNationId && retName) {
        const name = ctx.nextNations[mv.ownerId]?.name || 'Yabancı';
        ctx.toasts.push(
          `${name} ordusu (${(mv.troops / 1000).toFixed(1)}B), ${target.name} için geçiş hakkı bulunmadığından ${retName} garnizonuna geri döndü.`
        );
      }
      continue;
    }

    handleHostileTerritoryArrival(ctx, mv, target, existingBattleIdx);
  }
}
