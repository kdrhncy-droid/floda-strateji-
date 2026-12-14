import { ArmyMovement, Territory } from '../../../types/game';
import { isAtWar } from '../../simulationEngine';
import type { TickContext } from '../tickContext';
import { createOnMapBattle } from './battleFactory';

/**
 * Handles hostile arrival into an enemy territory:
 * reinforces an active battle, reinforces or contests an active siege,
 * initiates an on-map garrison battle (> 350 garrison), or begins a city siege (0/100).
 */
export function handleHostileTerritoryArrival(
  ctx: TickContext,
  mv: ArmyMovement,
  target: Territory,
  existingBattleIdx: number
): void {
  const { nextTick, playerNationId } = ctx;
  const incomingUnits = mv.units || {
    infantry: mv.troops,
    armor: 0,
    airDrone: 0,
  };

  if (existingBattleIdx !== -1) {
    const btl = ctx.nextBattles[existingBattleIdx];
    const sameSideAsAttacker =
      mv.ownerId === btl.attackerId ||
      ctx.nextWars.some(
        (w) =>
          (w.attackers.includes(btl.attackerId) &&
            w.attackers.includes(mv.ownerId) &&
            w.defenders.includes(btl.defenderId)) ||
          (w.defenders.includes(btl.attackerId) &&
            w.defenders.includes(mv.ownerId) &&
            w.attackers.includes(btl.defenderId))
      );
    const sameSideAsDefender =
      !sameSideAsAttacker &&
      (mv.ownerId === btl.defenderId ||
        ctx.nextWars.some(
          (w) =>
            (w.attackers.includes(btl.defenderId) &&
              w.attackers.includes(mv.ownerId) &&
              w.defenders.includes(btl.attackerId)) ||
            (w.defenders.includes(btl.defenderId) &&
              w.defenders.includes(mv.ownerId) &&
              w.attackers.includes(btl.attackerId))
        ));

    if (sameSideAsAttacker) {
      const newAttTroops = btl.attackerTroops + mv.troops;
      const newAttUnits = {
        infantry:
          (btl.attackerUnits?.infantry || 0) + (incomingUnits.infantry || 0),
        armor: (btl.attackerUnits?.armor || 0) + (incomingUnits.armor || 0),
        airDrone:
          (btl.attackerUnits?.airDrone || 0) + (incomingUnits.airDrone || 0),
      };
      ctx.nextBattles[existingBattleIdx] = {
        ...btl,
        attackerTroops: newAttTroops,
        attackerInitialTroops:
          (btl.attackerInitialTroops || btl.attackerTroops) + mv.troops,
        attackerUnits: newAttUnits,
        attackerFrontline: newAttUnits.infantry + newAttUnits.armor,
        attackerBackline: newAttUnits.airDrone,
        ...(!btl.continueRouteQueue?.length && mv.routeQueue?.length
          ? {
              continueRouteQueue: mv.routeQueue,
              continueFinalDestinationId: mv.finalDestinationId,
            }
          : {}),
      };
    } else if (sameSideAsDefender) {
      const newDefTroops = btl.defenderTroops + mv.troops;
      const newDefUnits = {
        infantry:
          (btl.defenderUnits?.infantry || 0) + (incomingUnits.infantry || 0),
        armor: (btl.defenderUnits?.armor || 0) + (incomingUnits.armor || 0),
        airDrone:
          (btl.defenderUnits?.airDrone || 0) + (incomingUnits.airDrone || 0),
      };
      ctx.nextBattles[existingBattleIdx] = {
        ...btl,
        defenderTroops: newDefTroops,
        defenderInitialTroops:
          (btl.defenderInitialTroops || btl.defenderTroops) + mv.troops,
        defenderUnits: newDefUnits,
        defenderFrontline: newDefUnits.infantry + newDefUnits.armor,
        defenderBackline: newDefUnits.airDrone,
      };
    } else {
      // Unrelated 3rd belligerent cannot merge into someone else's battle -> return intact
      const retName = ctx.returnAttackerTroopsHome({
        attackerId: mv.ownerId,
        troops: mv.troops,
        units: incomingUnits,
        fromTerritoryId: mv.fromTerritoryId,
        nearTerritoryId: target.id,
      });
      if (mv.ownerId === playerNationId && retName) {
        ctx.toasts.push(
          `${target.name} bölgesinde başka devletler çarpışıyor; ordunuz ${retName} garnizonuna döndü.`
        );
      }
    }
    return;
  }

  if (target.siege) {
    const existingSiege = target.siege;
    const sameCoalitionAsBesieger =
      existingSiege.attackerId === mv.ownerId ||
      Boolean(
        ctx.nextWars.some(
          (w) =>
            (w.attackers.includes(existingSiege.attackerId) &&
              w.attackers.includes(mv.ownerId) &&
              w.defenders.includes(target.ownerId)) ||
            (w.defenders.includes(existingSiege.attackerId) &&
              w.defenders.includes(mv.ownerId) &&
              w.attackers.includes(target.ownerId))
        )
      );

    if (sameCoalitionAsBesieger) {
      const mergedTroops = existingSiege.attackerTroops + mv.troops;
      const prevUnits = existingSiege.attackerUnits || {
        infantry: existingSiege.attackerTroops,
        armor: 0,
        airDrone: 0,
      };
      const mergedUnits = {
        infantry: (prevUnits.infantry || 0) + (incomingUnits.infantry || 0),
        armor: (prevUnits.armor || 0) + (incomingUnits.armor || 0),
        airDrone: (prevUnits.airDrone || 0) + (incomingUnits.airDrone || 0),
      };
      if (target.garrison > 350) {
        ctx.nextBattles.push(
          createOnMapBattle(ctx, {
            terr: target,
            attackerId: existingSiege.attackerId,
            attackerTroops: mergedTroops,
            attackerUnits: mergedUnits,
            fromTerritoryId:
              existingSiege.fromTerritoryId || mv.fromTerritoryId,
            defenderId: target.ownerId,
            defenderTroops: target.garrison,
            defenderUnits: target.units || {
              infantry: target.garrison,
              armor: 0,
              airDrone: 0,
            },
          })
        );
      } else {
        ctx.writeTerritory(target.id, {
          ...target,
          siege: {
            ...existingSiege,
            attackerTroops: mergedTroops,
            attackerUnits: mergedUnits,
            fromTerritoryId:
              existingSiege.fromTerritoryId || mv.fromTerritoryId,
          },
        });
        if (mv.ownerId === playerNationId) {
          ctx.toasts.push(
            `${target.name} kuşatmasına +${(mv.troops / 1000).toFixed(1)}B takviye katıldı!`
          );
          ctx.sounds.push('MARCH');
        }
      }
    } else if (target.garrison > 350) {
      ctx.nextBattles.push(
        createOnMapBattle(ctx, {
          terr: target,
          attackerId: mv.ownerId,
          attackerTroops: mv.troops,
          attackerUnits: incomingUnits,
          fromTerritoryId: mv.fromTerritoryId,
          defenderId: target.ownerId,
          defenderTroops: target.garrison,
          defenderUnits: target.units || {
            infantry: target.garrison,
            armor: 0,
            airDrone: 0,
          },
        })
      );
    } else {
      // Contested siege by rival belligerent -> replace if stronger or fight besieger
      if (
        isAtWar(ctx.nextWars, mv.ownerId, existingSiege.attackerId) &&
        existingSiege.attackerTroops > 350
      ) {
        ctx.nextBattles.push(
          createOnMapBattle(ctx, {
            terr: target,
            attackerId: mv.ownerId,
            attackerTroops: mv.troops,
            attackerUnits: incomingUnits,
            fromTerritoryId: mv.fromTerritoryId,
            defenderId: existingSiege.attackerId,
            defenderTroops: existingSiege.attackerTroops,
            defenderUnits: existingSiege.attackerUnits || {
              infantry: existingSiege.attackerTroops,
              armor: 0,
              airDrone: 0,
            },
          })
        );
      } else if (mv.troops > existingSiege.attackerTroops) {
        // Stronger non-warring rival takes over siege -> return previous besieger safely home (never delete!)
        ctx.returnAttackerTroopsHome({
          attackerId: existingSiege.attackerId,
          troops: existingSiege.attackerTroops,
          units: existingSiege.attackerUnits,
          fromTerritoryId: existingSiege.fromTerritoryId,
          nearTerritoryId: target.id,
        });
        ctx.writeTerritory(target.id, {
          ...target,
          siege: {
            territoryId: target.id,
            fromTerritoryId: mv.fromTerritoryId,
            attackerId: mv.ownerId,
            defenderId: target.ownerId,
            attackerTroops: mv.troops,
            attackerUnits: incomingUnits,
            progress: 0,
            wallIntegrity: target.castleWallHp ?? 100,
            startedTick: nextTick,
            ...(mv.routeQueue?.length
              ? {
                  continueRouteQueue: mv.routeQueue,
                  continueFinalDestinationId: mv.finalDestinationId,
                }
              : {}),
          },
        });
      } else {
        // Existing rival besieger is larger -> return incoming army safely home (never delete!)
        const retName = ctx.returnAttackerTroopsHome({
          attackerId: mv.ownerId,
          troops: mv.troops,
          units: incomingUnits,
          fromTerritoryId: mv.fromTerritoryId,
          nearTerritoryId: target.id,
        });
        if (mv.ownerId === playerNationId && retName) {
          ctx.toasts.push(
            `${target.name} zaten başka bir devlet tarafından kuşatılıyor; ordunuz ${retName} garnizonuna döndü.`
          );
        }
      }
    }
    return;
  }

  if (target.garrison > 350) {
    // Active defending garrison -> Start AoH3 On-Map Battle (victory transitions into siege)
    ctx.nextBattles.push(
      createOnMapBattle(ctx, {
        terr: target,
        attackerId: mv.ownerId,
        attackerTroops: mv.troops,
        attackerUnits: incomingUnits,
        attackerTechMultiplierOverride: mv.techMultiplierOverride,
        fromTerritoryId: mv.fromTerritoryId,
        defenderId: target.ownerId,
        defenderTroops: target.garrison,
        defenderUnits: target.units || {
          infantry: target.garrison,
          armor: 0,
          airDrone: 0,
        },
        continueRouteQueue: mv.routeQueue,
        continueFinalDestinationId: mv.finalDestinationId,
      })
    );
    return;
  }

  // Ungarrisoned or lightly guarded enemy city (0..350 garrison, fortified or unfortified)
  // ALWAYS starts a real city siege (0/100 -> 100/100) so empty cities can be besieged cleanly!
  ctx.writeTerritory(target.id, {
    ...target,
    garrison: 0,
    ownArmies: undefined,
    units: { infantry: 0, armor: 0, airDrone: 0 },
    siege: {
      territoryId: target.id,
      fromTerritoryId: mv.fromTerritoryId,
      attackerId: mv.ownerId,
      defenderId: target.ownerId,
      attackerTroops: mv.troops,
      attackerUnits: incomingUnits,
      ...(mv.techMultiplierOverride
        ? { attackerTechMultiplierOverride: mv.techMultiplierOverride }
        : {}),
      progress: 0,
      wallIntegrity: target.castleWallHp ?? 100,
      startedTick: nextTick,
      ...(mv.routeQueue?.length
        ? {
            continueRouteQueue: mv.routeQueue,
            continueFinalDestinationId: mv.finalDestinationId,
          }
        : {}),
    },
  });
  if (mv.ownerId === playerNationId) {
    ctx.toasts.push(`${target.name} kuşatması başladı! (0/100)`);
    ctx.sounds.push('MARCH');
  } else if (target.ownerId === playerNationId) {
    ctx.toasts.push(`${target.name} şehri kuşatma altına alındı!`);
  }
}
