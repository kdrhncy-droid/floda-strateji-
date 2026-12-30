import { ActiveNavalBattle, NavalFleet } from '../../types/game';
import {
  calculateNavyModernizationCost,
  computeFleetStats,
  computeNationNavalUpkeep,
  computeOffshorePortAnchor,
  getNationModernizedNavalTier,
  getNavalShipDefinition,
  getTotalShipCount,
  resolveNavalBattleDay,
} from '../navalFleetEngine';
import { computeAdmiralFleetBonuses, findFleetAdmiral } from '../admiralEngine';
import {
  computeNationNavalBonus,
  isAtWar,
  resolveSeaRegionName,
} from '../simulationEngine';
import { isTerritoryCoastal } from '../worldBuilder';
import {
  doesSeaLegIntersectLandMassBarrier,
  findNavalSeaRoute,
  sphericalDegDist,
} from '../pathfindingEngine';
import { checkNavalStraitPassage } from '../straitsAndTradeEngine';
import { applyNavalStraitTransitTolls } from '../straitTransitToll';
import { TickContext } from './tickContext';
import {
  NAVAL_ENGAGEMENT_RANGE_DEG,
  NAVAL_POST_ARRIVAL_GRACE_DAYS,
  isFleetProtectedFromNavalEngagement,
  planDefeatedFleetRetreat,
} from './navalRetreatHelper';

/**
 * Dedicated Naval Phase (strictly separated from land armies & embarked SeaArmy transport convoys!):
 * 1. Advances moving NavalFleets across open water at speed determined by their ship classes (Fast > Ranged > Heavy).
 * 2. Merges arriving friendly NavalFleets anchored nearby; NEVER lets fleets enter land or fight embarked land armies.
 * 3. Initiates & advances prolonged multi-day ActiveNavalBattles strictly between warring NavalFleets.
 * 4. Re-homes fleets if their home port fell, heals morale/hull when anchored near home port.
 * 5. Weekly AI naval economy management (strict budget cap so AI never goes bankrupt, modernizes navy, and blockades enemy ports in wartime).
 */
export function runNavalTickPhase(ctx: TickContext): void {
  const { isSubDayMode, hoursStep, dayWrapped, nextTick, playerNationId, gameMode } = ctx;

  const baseStep = isSubDayMode
    ? Math.max(4, Math.round((44 * hoursStep) / 24))
    : 22;

  const engagedFleetIds = new Set<string>();
  for (const nb of ctx.nextNavalBattles) {
    engagedFleetIds.add(nb.attackerFleetId);
    engagedFleetIds.add(nb.defenderFleetId);
  }

  // 1. Advance moving NavalFleets (paused while locked in an active naval battle)
  const updatedFleets: NavalFleet[] = [];
  for (const fleet of ctx.nextNavalFleets) {
    if (!fleet || getTotalShipCount(fleet.ships) <= 0) continue;
    if (!fleet.movingToCoords || engagedFleetIds.has(fleet.id)) {
      updatedFleets.push(fleet);
      continue;
    }

    const admBonuses = computeAdmiralFleetBonuses(findFleetAdmiral(fleet, ctx.nextNations));
    const stats = computeFleetStats(fleet, 1, admBonuses);
    const start = fleet.moveFromCoords || fleet.coords;
    const end = fleet.movingToCoords;

    // Guard every active leg against mid-voyage strait capture, per-nation denial, or legacy overland coordinates
    const straitCheck = checkNavalStraitPassage({
      fromCoords: start, toCoords: end, moverNationId: fleet.ownerId,
      territories: ctx.nextTerritories, nations: ctx.nextNations, relations: ctx.nextRelations, wars: ctx.nextWars,
    });
    if (doesSeaLegIntersectLandMassBarrier(start, end) || !straitCheck.allowed) {
      const finalGoal = fleet.seaWaypoints?.length ? fleet.seaWaypoints[fleet.seaWaypoints.length - 1] : end;
      const reroute = findNavalSeaRoute({
        fromCoords: fleet.coords, toCoords: finalGoal, moverNationId: fleet.ownerId,
        territories: ctx.nextTerritories, nations: ctx.nextNations, relations: ctx.nextRelations, wars: ctx.nextWars,
      });
      if (reroute && reroute.length > 0) {
        updatedFleets.push({
          ...fleet,
          moveFromCoords: [...fleet.coords] as [number, number],
          movingToCoords: [...reroute[0]] as [number, number],
          seaWaypoints: reroute.length > 1 ? reroute.slice(1) : undefined,
          moveProgress: 0,
        });
      } else {
        if (fleet.ownerId === playerNationId) {
          ctx.toasts.push(straitCheck.reason || `${fleet.name} düşman boğaz kontrolü / kapalı su yolu nedeniyle açık denizde durdu!`);
        }
        updatedFleets.push({
          ...fleet,
          movingToCoords: undefined, moveFromCoords: undefined, moveProgress: undefined,
          targetSeaName: undefined, seaWaypoints: undefined, isRetreating: undefined,
        });
      }
      continue;
    }

    const distDeg = Math.max(1.0, sphericalDegDist(start, end));
    const distScale = Math.max(0.25, Math.min(2.1, 5.2 / distDeg));
    const retreatBoost = fleet.isRetreating ? 1.4 : 1;
    const progressStep = Math.max(2, Math.min(54, Math.round(baseStep * stats.speedMult * retreatBoost * distScale)));
    const nextProgress = Math.min(100, (fleet.moveProgress || 0) + progressStep);
    const frac = nextProgress / 100;
    const nextCoords: [number, number] = [
      Number((start[0] + (end[0] - start[0]) * frac).toFixed(3)),
      Number((start[1] + (end[1] - start[1]) * frac).toFixed(3)),
    ];

    if (nextProgress >= 100) {
      if (straitCheck.crossedGates?.length) {
        const tollRes = applyNavalStraitTransitTolls({
          crossedGates: straitCheck.crossedGates, moverNationId: fleet.ownerId, unitLabel: fleet.name,
          shipCount: getTotalShipCount(fleet.ships), nations: ctx.nextNations, relations: ctx.nextRelations,
          wars: ctx.nextWars, playerNationId, writeNation: (id, nat) => ctx.writeNation(id, nat),
        });
        if (tollRes.toasts.length > 0) ctx.toasts.push(...tollRes.toasts);
      }
      if (fleet.seaWaypoints && fleet.seaWaypoints.length > 0) {
        const [nextWaypoint, ...restWaypoints] = fleet.seaWaypoints;
        updatedFleets.push({
          ...fleet,
          coords: [...end] as [number, number],
          moveFromCoords: [...end] as [number, number],
          movingToCoords: [...nextWaypoint] as [number, number],
          seaWaypoints: restWaypoints.length > 0 ? restWaypoints : undefined,
          moveProgress: 0,
        });
      } else {
        const seaLabel = fleet.targetSeaName || resolveSeaRegionName(end);
        updatedFleets.push({
          ...fleet,
          coords: [...end] as [number, number],
          name: seaLabel,
          movingToCoords: undefined, moveFromCoords: undefined, moveProgress: undefined,
          targetSeaName: undefined, seaWaypoints: undefined, isRetreating: undefined,
          retreatImmunityUntilTick: fleet.isRetreating
            ? Math.max(fleet.retreatImmunityUntilTick ?? 0, nextTick + NAVAL_POST_ARRIVAL_GRACE_DAYS)
            : fleet.retreatImmunityUntilTick,
        });
      }
    } else {
      updatedFleets.push({
        ...fleet,
        coords: nextCoords,
        moveProgress: nextProgress,
      });
    }
  }

  // 2. Merge arriving/stationary friendly fleets that sit within 1.8° of each other (when not locked in battle)
  const mergedFleets: NavalFleet[] = [];
  for (const fleet of updatedFleets) {
    if (fleet.movingToCoords || engagedFleetIds.has(fleet.id)) {
      mergedFleets.push(fleet);
      continue;
    }
    const existingIdx = mergedFleets.findIndex(
      (f) =>
        f.ownerId === fleet.ownerId &&
        !f.movingToCoords &&
        !engagedFleetIds.has(f.id) &&
        Math.hypot(f.coords[0] - fleet.coords[0], f.coords[1] - fleet.coords[1]) <= 1.8
    );
    if (existingIdx !== -1) {
      const target = mergedFleets[existingIdx];
      mergedFleets[existingIdx] = {
        ...target,
        eraTier: Math.max(target.eraTier, fleet.eraTier) as NavalFleet['eraTier'],
        ships: {
          heavy: (target.ships.heavy || 0) + (fleet.ships.heavy || 0),
          ranged: (target.ships.ranged || 0) + (fleet.ships.ranged || 0),
          fast: (target.ships.fast || 0) + (fleet.ships.fast || 0),
        },
        morale: Math.round((target.morale + fleet.morale) / 2),
        hpPct: Math.round((target.hpPct + fleet.hpPct) / 2),
        admiralId: target.admiralId || fleet.admiralId,
        seaWaypoints: undefined,
      };
    } else {
      mergedFleets.push(fleet);
    }
  }
  ctx.nextNavalFleets = mergedFleets;

  // 3. Detect new NavalFleet vs NavalFleet engagements (strictly warship vs warship — NEVER vs SeaArmy or retreating fleets!)
  for (let i = 0; i < ctx.nextNavalFleets.length; i++) {
    const fA = ctx.nextNavalFleets[i];
    if (!fA || engagedFleetIds.has(fA.id) || getTotalShipCount(fA.ships) <= 0) continue;
    if (isFleetProtectedFromNavalEngagement(fA, nextTick)) continue;

    for (let j = i + 1; j < ctx.nextNavalFleets.length; j++) {
      const fB = ctx.nextNavalFleets[j];
      if (!fB || engagedFleetIds.has(fB.id) || getTotalShipCount(fB.ships) <= 0) continue;
      if (isFleetProtectedFromNavalEngagement(fB, nextTick)) continue;
      if (fA.ownerId === fB.ownerId) continue;
      if (!isAtWar(ctx.nextWars, fA.ownerId, fB.ownerId)) continue;

      const dist = Math.hypot(
        fA.coords[0] - fB.coords[0],
        fA.coords[1] - fB.coords[1]
      );
      if (dist > NAVAL_ENGAGEMENT_RANGE_DEG) continue;

      const midCoords: [number, number] = [
        Number(((fA.coords[0] + fB.coords[0]) / 2).toFixed(3)),
        Number(((fA.coords[1] + fB.coords[1]) / 2).toFixed(3)),
      ];
      const seaZoneName = resolveSeaRegionName(midCoords);
      const newBattle: ActiveNavalBattle = {
        id: `nb_${nextTick}_${Math.random().toString(36).slice(2, 6)}`,
        seaZoneName,
        coords: midCoords,
        attackerId: fA.ownerId,
        defenderId: fB.ownerId,
        attackerFleetId: fA.id,
        defenderFleetId: fB.id,
        attackerShips: { ...fA.ships },
        defenderShips: { ...fB.ships },
        attackerInitialShips: getTotalShipCount(fA.ships),
        defenderInitialShips: getTotalShipCount(fB.ships),
        attackerEraTier: fA.eraTier,
        defenderEraTier: fB.eraTier,
        attackerMorale: fA.morale,
        defenderMorale: fB.morale,
        round: 1,
        startedTick: nextTick,
      };
      ctx.nextNavalBattles = [...ctx.nextNavalBattles, newBattle];
      engagedFleetIds.add(fA.id);
      engagedFleetIds.add(fB.id);

      if (fA.ownerId === playerNationId || fB.ownerId === playerNationId) {
        const enemyId = fA.ownerId === playerNationId ? fB.ownerId : fA.ownerId;
        const enemyName = ctx.nextNations[enemyId]?.name || enemyId;
        ctx.toasts.push(
          `Deniz Muharebesi Başladı (${seaZoneName}): Donanmamız ${enemyName} savaş filosuyla çatışmaya girdi!`
        );
      }
      break;
    }
  }

  // 4. On full day wraps: advance prolonged ActiveNavalBattles, heal anchored fleets, and run weekly AI naval actions
  if (!dayWrapped) return;

  const survivingBattles: ActiveNavalBattle[] = [];
  const fleetMap = new Map<string, NavalFleet>();
  for (const f of ctx.nextNavalFleets) {
    fleetMap.set(f.id, f);
  }

  for (const battle of ctx.nextNavalBattles) {
    // End battle cleanly if war ended
    if (!isAtWar(ctx.nextWars, battle.attackerId, battle.defenderId)) {
      continue;
    }
    const attFleet = fleetMap.get(battle.attackerFleetId);
    const defFleet = fleetMap.get(battle.defenderFleetId);
    if (!attFleet || !defFleet) continue;

    const attAdm = computeAdmiralFleetBonuses(findFleetAdmiral(attFleet, ctx.nextNations));
    const defAdm = computeAdmiralFleetBonuses(findFleetAdmiral(defFleet, ctx.nextNations));
    const attBonus = computeNationNavalBonus(battle.attackerId, ctx.nextTerritories, ctx.nextNations[battle.attackerId]) * ((attAdm.attackMult + attAdm.defenseMult) * 0.5);
    const defBonus = computeNationNavalBonus(battle.defenderId, ctx.nextTerritories, ctx.nextNations[battle.defenderId]) * ((defAdm.attackMult + defAdm.defenseMult) * 0.5);
    const stepRes = resolveNavalBattleDay({ battle, attNavalBonus: attBonus, defNavalBonus: defBonus });
    const nextB = stepRes.updatedBattle;

    // Sync live ship counts & morale back onto map fleets
    const attRem = getTotalShipCount(nextB.attackerShips);
    const defRem = getTotalShipCount(nextB.defenderShips);

    if (attRem > 0) {
      fleetMap.set(attFleet.id, {
        ...attFleet,
        ships: nextB.attackerShips,
        morale: nextB.attackerMorale,
        hpPct: Math.max(
          25,
          Math.round((attRem / Math.max(1, nextB.attackerInitialShips)) * 100)
        ),
      });
    } else {
      fleetMap.delete(attFleet.id);
    }

    if (defRem > 0) {
      fleetMap.set(defFleet.id, {
        ...defFleet,
        ships: nextB.defenderShips,
        morale: nextB.defenderMorale,
        hpPct: Math.max(
          25,
          Math.round((defRem / Math.max(1, nextB.defenderInitialShips)) * 100)
        ),
      });
    } else {
      fleetMap.delete(defFleet.id);
    }

    if (!stepRes.finished) {
      survivingBattles.push(nextB);
      continue;
    }

    // Battle finished! Loser retreats home if any ships survived; update war score & notify player
    const winnerId =
      stepRes.winnerSide === 'ATTACKER' ? nextB.attackerId : nextB.defenderId;
    const loserId =
      stepRes.winnerSide === 'ATTACKER' ? nextB.defenderId : nextB.attackerId;
    const loserFleetId =
      stepRes.winnerSide === 'ATTACKER'
        ? nextB.defenderFleetId
        : nextB.attackerFleetId;
    const winnerFleetId =
      stepRes.winnerSide === 'ATTACKER' ? nextB.attackerFleetId : nextB.defenderFleetId;
    const loserSurvivingFleet = fleetMap.get(loserFleetId);
    if (loserSurvivingFleet) {
      const winnerCoords = fleetMap.get(winnerFleetId)?.coords ?? nextB.coords;
      fleetMap.set(
        loserFleetId,
        planDefeatedFleetRetreat({
          loserFleet: loserSurvivingFleet,
          winnerCoords,
          nextTick,
          territories: ctx.nextTerritories,
          nations: ctx.nextNations,
          relations: ctx.nextRelations,
          wars: ctx.nextWars,
        })
      );
    }

    const attLostShips = Math.max(0, nextB.attackerInitialShips - attRem);
    const defLostShips = Math.max(0, nextB.defenderInitialShips - defRem);
    const winnerName = ctx.nextNations[winnerId]?.name || winnerId;
    const loserName = ctx.nextNations[loserId]?.name || loserId;

    ctx.nextWars = ctx.nextWars.map((w) => {
      const winnerIsAtt =
        w.attackers.includes(winnerId) && w.defenders.includes(loserId);
      const winnerIsDef =
        w.defenders.includes(winnerId) && w.attackers.includes(loserId);
      if (!winnerIsAtt && !winnerIsDef) return w;
      return {
        ...w,
        attackerWarScore: Math.max(
          -99,
          Math.min(99, w.attackerWarScore + (winnerIsAtt ? 8 : -8))
        ),
        casualtiesAttacker:
          w.casualtiesAttacker +
          (w.attackers.includes(nextB.attackerId) ? attLostShips * 400 : defLostShips * 400),
        casualtiesDefender:
          w.casualtiesDefender +
          (w.defenders.includes(nextB.defenderId) ? defLostShips * 400 : attLostShips * 400),
      };
    });

    if (winnerId === playerNationId) {
      ctx.sounds.push('VICTORY');
      ctx.toasts.push(
        `Deniz Muharebesi Zaferi (${nextB.seaZoneName} · ${nextB.round} gün): ${loserName} donanması mağlup edildi!`
      );
      ctx.appendNews(
        `Deniz Zaferi: ${nextB.seaZoneName}`,
        `${winnerName} donanması ${nextB.round} gün süren muharebede ${loserName} filosunu bozguna uğrattı.`,
        'WAR'
      );
    } else if (loserId === playerNationId) {
      ctx.sounds.push('DEFEAT');
      ctx.toasts.push(
        `Deniz Yenilgisi (${nextB.seaZoneName} · ${nextB.round} gün): ${winnerName} donanması filomuzu mağlup etti!`
      );
      ctx.appendNews(
        `Donanma Yenilgisi: ${nextB.seaZoneName}`,
        `${winnerName} filosu ${nextB.round} günlük muharebenin ardından ${loserName} donanmasını geri püskürttü.`,
        'WAR'
      );
    }
  }

  ctx.nextNavalBattles = survivingBattles;

  // 5. Re-home fleets whose home port was lost & slowly restore morale/hp when anchored near friendly port
  const activeBattleFleetIds = new Set<string>();
  for (const b of survivingBattles) {
    activeBattleFleetIds.add(b.attackerFleetId);
    activeBattleFleetIds.add(b.defenderFleetId);
  }

  const finalFleets: NavalFleet[] = [];
  for (const fleet of fleetMap.values()) {
    if (getTotalShipCount(fleet.ships) <= 0) continue;
    const owner = ctx.nextNations[fleet.ownerId];
    if (!owner || owner.isEliminated) continue;

    let homePortId = fleet.homePortTerritoryId;
    const homePort = ctx.nextTerritories[homePortId];
    if (!homePort || homePort.ownerId !== fleet.ownerId || !isTerritoryCoastal(homePort)) {
      const fallbackPort = Object.values(ctx.nextTerritories).find(
        (t) => t && t.ownerId === fleet.ownerId && isTerritoryCoastal(t)
      );
      if (fallbackPort) {
        homePortId = fallbackPort.id;
      } else {
        // Nation has zero coastal ports left -> fleet scuttles after morale collapse
        const nextMorale = Math.max(0, fleet.morale - 15);
        if (nextMorale <= 0) continue;
        finalFleets.push({ ...fleet, morale: nextMorale });
        continue;
      }
    }

    const inBattle = activeBattleFleetIds.has(fleet.id);
    const admRecov = computeAdmiralFleetBonuses(findFleetAdmiral(fleet, ctx.nextNations)).moraleRecoveryBonus;
    const nextMorale = inBattle ? fleet.morale : Math.min(100, fleet.morale + (fleet.isRetreating ? 6 : 4) + admRecov);
    const nextHp = inBattle ? fleet.hpPct : Math.min(100, fleet.hpPct + 3);
    const activeImmunity =
      (fleet.retreatImmunityUntilTick ?? 0) > nextTick ? fleet.retreatImmunityUntilTick : undefined;
    finalFleets.push({
      ...fleet,
      homePortTerritoryId: homePortId,
      morale: nextMorale,
      hpPct: nextHp,
      retreatImmunityUntilTick: activeImmunity,
    });
  }
  ctx.nextNavalFleets = finalFleets;

  // 6. Weekly AI Naval Management (strict budget cap so AI never bankrupts itself!)
  if (nextTick % 14 === 0) {
    runAiNavalManagement(ctx, activeBattleFleetIds, gameMode);
  }
}

function runAiNavalManagement(
  ctx: TickContext,
  activeBattleFleetIds: Set<string>,
  gameMode: TickContext['gameMode']
): void {
  const { humanNationIdSet } = ctx;
  const territoriesList = Object.values(ctx.nextTerritories);

  for (const nation of Object.values(ctx.nextNations)) {
    if (!nation || nation.isEliminated || humanNationIdSet.has(nation.id)) continue;

    const ownedCoastal = territoriesList.filter(
      (t) => t && t.ownerId === nation.id && !t.isOccupied && isTerritoryCoastal(t)
    );
    if (ownedCoastal.length === 0) continue;

    // 6a. Modernize AI navy when new naval tech unlocked & treasury comfortably covers it
    const modInfo = calculateNavyModernizationCost(
      nation,
      ctx.nextNavalFleets,
      gameMode
    );
    if (modInfo.canUpgrade && nation.treasury >= modInfo.goldCost * 1.45) {
      ctx.writeNation(nation.id, {
        ...nation,
        treasury: Math.max(0, nation.treasury - modInfo.goldCost),
        modernizedNavalTier: modInfo.targetTier,
      });
      ctx.nextNavalFleets = ctx.nextNavalFleets.map((f) =>
        f.ownerId === nation.id ? { ...f, eraTier: modInfo.targetTier } : f
      );
    }

    // 6b. Build at most 1 warship if upkeep stays strictly under 18% of estimated daily GDP & treasury is healthy
    const curNation = ctx.nextNations[nation.id] || nation;
    const { dailyUpkeepGold, totalWarships } = computeNationNavalUpkeep(
      nation.id,
      ctx.nextNavalFleets
    );
    const maxAiShips = Math.min(10, Math.max(2, Math.floor(ownedCoastal.length * 0.65)));
    let estDailyIncome = 0;
    for (const t of territoriesList) {
      if (t && t.ownerId === nation.id && !t.isOccupied) {
        estDailyIncome += t.baseGdp || 0;
      }
    }
    const maxSafeNavalUpkeep = Math.max(45, estDailyIncome * 0.18);

    const shipyardPorts = ownedCoastal.filter((t) => (t.buildings?.shipyard || 0) >= 1);
    if (totalWarships < maxAiShips && dailyUpkeepGold < maxSafeNavalUpkeep && shipyardPorts.length > 0) {
      const eraTier = getNationModernizedNavalTier(curNation, gameMode);
      const classCycle = (['fast', 'ranged', 'heavy'] as const)[totalWarships % 3];
      const shipDef = getNavalShipDefinition(eraTier, classCycle);
      if (
        curNation.treasury >= shipDef.goldCost * 1.75 &&
        dailyUpkeepGold + shipDef.dailyUpkeepGold <= maxSafeNavalUpkeep
      ) {
        shipyardPorts.sort(
          (a, b) =>
            (b.buildings?.shipyard || 0) - (a.buildings?.shipyard || 0) ||
            (b.population || 0) - (a.population || 0)
        );
        const homePort = shipyardPorts[0];
        const anchorCoords = computeOffshorePortAnchor(homePort, ctx.nextTerritories);

        ctx.writeNation(nation.id, {
          ...curNation,
          treasury: Math.max(0, curNation.treasury - shipDef.goldCost),
        });

        const existingIdx = ctx.nextNavalFleets.findIndex(
          (f) =>
            f.ownerId === nation.id &&
            !f.movingToCoords &&
            !activeBattleFleetIds.has(f.id)
        );
        if (existingIdx !== -1) {
          ctx.nextNavalFleets = ctx.nextNavalFleets.map((f, idx) =>
            idx === existingIdx
              ? {
                  ...f,
                  eraTier: Math.max(f.eraTier, eraTier) as NavalFleet['eraTier'],
                  ships: {
                    heavy: (f.ships.heavy || 0) + (classCycle === 'heavy' ? 1 : 0),
                    ranged: (f.ships.ranged || 0) + (classCycle === 'ranged' ? 1 : 0),
                    fast: (f.ships.fast || 0) + (classCycle === 'fast' ? 1 : 0),
                  },
                }
              : f
          );
        } else {
          ctx.nextNavalFleets = [
            ...ctx.nextNavalFleets,
            {
              id: `fleet_ai_${nation.id}_${ctx.nextTick}`,
              ownerId: nation.id,
              name: `${resolveSeaRegionName(anchorCoords)} (${homePort.name})`,
              coords: anchorCoords,
              homePortTerritoryId: homePort.id,
              eraTier,
              ships: {
                heavy: classCycle === 'heavy' ? 1 : 0,
                ranged: classCycle === 'ranged' ? 1 : 0,
                fast: classCycle === 'fast' ? 1 : 0,
              },
              morale: 100,
              hpPct: 100,
            },
          ];
        }
      }
    }

    // 6c. Wartime blockade deployment: idle AI fleets sail to blockade nearby enemy coastal ports!
    const myFleets = ctx.nextNavalFleets.filter(
      (f) =>
        f.ownerId === nation.id &&
        !f.movingToCoords &&
        !activeBattleFleetIds.has(f.id) &&
        !isFleetProtectedFromNavalEngagement(f, ctx.nextTick) &&
        f.morale >= 45 &&
        f.hpPct >= 45 &&
        getTotalShipCount(f.ships) >= 2
    );
    if (myFleets.length === 0) continue;

    const activeEnemies = new Set<string>();
    for (const w of ctx.nextWars) {
      if (w.attackers.includes(nation.id)) {
        w.defenders.forEach((d) => activeEnemies.add(d));
      } else if (w.defenders.includes(nation.id)) {
        w.attackers.forEach((a) => activeEnemies.add(a));
      }
    }
    if (activeEnemies.size === 0) continue;

    const enemyCoastal = territoriesList.filter(
      (t) => t && activeEnemies.has(t.ownerId) && isTerritoryCoastal(t)
    );
    if (enemyCoastal.length === 0) continue;

    // Keep fleets already on blockade in place, while allowing another idle
    // fleet to deploy rather than letting the first one monopolize AI orders.
    const fleet = myFleets.find((f) => !enemyCoastal.some((port) =>
      Math.hypot(port.centroid[0] - f.coords[0], port.centroid[1] - f.coords[1]) <= 3.2
    ));
    if (!fleet) continue;
    enemyCoastal.sort(
      (a, b) =>
        Math.hypot(a.centroid[0] - fleet.coords[0], a.centroid[1] - fleet.coords[1]) -
        Math.hypot(b.centroid[0] - fleet.coords[0], b.centroid[1] - fleet.coords[1])
    );

    // Pick the nearest enemy coastal port within regional range (<= 22°) that has a valid water-only sea route
    for (const candidatePort of enemyCoastal.slice(0, 6)) {
      const distToEnemy = Math.hypot(
        candidatePort.centroid[0] - fleet.coords[0],
        candidatePort.centroid[1] - fleet.coords[1]
      );
      if (distToEnemy <= 3.2 || distToEnemy > 22) continue;

      const blockadeAnchor = computeOffshorePortAnchor(
        candidatePort,
        ctx.nextTerritories
      );
      const seaRoute = findNavalSeaRoute({
        fromCoords: fleet.coords,
        toCoords: blockadeAnchor,
        fromId: fleet.homePortTerritoryId,
        toId: candidatePort.id,
        moverNationId: nation.id,
        territories: ctx.nextTerritories,
        nations: ctx.nextNations,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
      });
      if (!seaRoute || seaRoute.length === 0) continue;

      const [firstLeg, ...restWaypoints] = seaRoute;
      ctx.nextNavalFleets = ctx.nextNavalFleets.map((f) =>
        f.id === fleet.id
          ? {
              ...f,
              moveFromCoords: [...f.coords] as [number, number],
              movingToCoords: [...firstLeg] as [number, number],
              seaWaypoints: restWaypoints.length > 0 ? restWaypoints : undefined,
              moveProgress: 0,
              targetSeaName: `${candidatePort.name} Ablukası`,
            }
          : f
      );
      break;
    }
  }
}
