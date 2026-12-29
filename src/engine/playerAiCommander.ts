import { getNationModernizedTier } from '../data/world2026Data';
import {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  AiCommanderDomainScope,
  AiCommanderStance,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
} from '../types/game';
import { AI_ARMY_SOFT_TARGET, countAiLandArmies } from './ai/armyConsolidation';
import {
  findArmyRouteAStar,
  sphericalDegDist,
} from './pathfindingEngine';
import { evaluatePlayerNavalAiCommander } from './playerNavalAiCommander';
import { scaleUnitComposition, subtractUnitComposition, computeTerrainDefenseMultiplier } from './ai/playerCommanderCombatHelpers';
import { isAtWar } from './simulationEngine';
import { checkStraitMilitaryBlockade, STRATEGIC_STRAITS } from './straitsAndTradeEngine';
import {
  consolidatePlayerCommanderRemnants,
  evaluatePeacetimePlayerConsolidation,
  isLockedRecoveringStack,
} from './ai/playerCommanderConsolidation';
import { runPlayerCommanderAmphibious } from './ai/playerCommanderAmphibious';
import { runPlayerCommanderRebelSuppression } from './ai/playerCommanderRebels';
import { runPlayerCommanderReserveAdvance } from './ai/playerCommanderReserves';
import {
  computePlayerFrontTheaters,
  type PlayerTheaterPlan,
} from './ai/playerCommanderTheaters';

export const MIN_AI_MARCH_TROOPS = 300;

export interface PlayerAiCommanderInput {
  tick: number;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles?: ActiveBattle[];
  navalBattles?: ActiveNavalBattle[];
  movements: ArmyMovement[];
  seaArmies?: SeaArmy[];
  navalFleets?: NavalFleet[];
  stance?: AiCommanderStance;
  scope?: AiCommanderDomainScope;
}

export interface PlayerAiCommanderOutput {
  updatedTerritories: Record<string, Territory>;
  updatedSeaArmies?: SeaArmy[];
  updatedNavalFleets?: NavalFleet[];
  newMovements: ArmyMovement[];
  actionCount: number;
  summaryToast?: string;
}

/**
 * Smart 5-Tier Player AI War Commander ("Yapay Zekâya Devret"):
 * - Strict Guardrails: NEVER declares wars, NEVER signs peace, NEVER disbands troops,
 *   NEVER leaves phantom 500-soldier garrisons behind in cities, NEVER chases distant
 *   undefended territories of secondary war allies, and NEVER overrides provinces that
 *   already have an active outgoing player movement.
 * - Priority 1: Relieve owned besieged provinces, struggling active battles & threatened capitals.
 * - Priority 2: Reinforce outnumbered war borders & reclaim lost core territories.
 * - Priority 3: Launch calculated offensives on winnable primary enemy provinces + Multi-Province Pincer
 *   Coordination (Kıskaç Harekatı).
 * - Priority 4: Advance 100% of idle rear/newly-recruited interior reserves toward the active frontline.
 * - Priority 5: Amphibious Coastal Landings & Anchored SeaArmy Disembarkation onto overseas/island primary enemy pockets.
 */
export function evaluatePlayerAiCommander(
  input: PlayerAiCommanderInput
): PlayerAiCommanderOutput | null {
  const {
    tick,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    battles = [],
    navalBattles = [],
    movements,
    seaArmies = [],
    navalFleets = [],
    stance = 'BALANCED',
    scope = 'BOTH',
  } = input;

  const playerNation = nations[playerNationId];
  if (!playerNation || playerNation.isEliminated) return null;

  // Distinguish primary war targets (war leaders) from secondary co-belligerent allies!
  const enemyIds = new Set<string>();
  const primaryEnemyIds = new Set<string>();
  for (const w of wars) {
    const onAtt =
      w.attackerId === playerNationId || w.attackers.includes(playerNationId);
    const onDef =
      w.defenderId === playerNationId || w.defenders.includes(playerNationId);
    if (onAtt) {
      if (w.defenderId && w.defenderId !== playerNationId) {
        primaryEnemyIds.add(w.defenderId);
      }
      w.defenders.forEach((id) => {
        if (id !== playerNationId) enemyIds.add(id);
      });
    } else if (onDef) {
      if (w.attackerId && w.attackerId !== playerNationId) {
        primaryEnemyIds.add(w.attackerId);
      }
      w.attackers.forEach((id) => {
        if (id !== playerNationId) enemyIds.add(id);
      });
    }
  }

  // Fallback: if primaryEnemyIds is somehow empty, treat enemyIds as primary
  if (primaryEnemyIds.size === 0) {
    enemyIds.forEach((id) => primaryEnemyIds.add(id));
  }

  const navalResult =
    scope === 'NAVAL_ONLY' || scope === 'BOTH'
      ? evaluatePlayerNavalAiCommander({
          playerNationId,
          nations,
          territories,
          relations,
          wars,
          navalFleets,
          navalBattles,
          enemyIds,
          primaryEnemyIds,
          stance,
        })
      : null;

  if (scope === 'NAVAL_ONLY') {
    if (!navalResult || navalResult.navalActionCount === 0) {
      return null;
    }
    return {
      updatedTerritories: territories,
      updatedNavalFleets: navalResult.updatedFleets,
      newMovements: [],
      actionCount: navalResult.navalActionCount,
      summaryToast: `YZ Donanma Komutanı ${navalResult.navalActionCount} filoya rota verdi (${navalResult.navalLabels.slice(0, 2).join(', ')})`,
    };
  }

  const allTerritoriesList = Object.values(territories).filter((t): t is Territory =>
    Boolean(t)
  );
  const playerTerrIds = allTerritoriesList
    .filter((t) => t.ownerId === playerNationId)
    .map((t) => t.id);

  if (playerTerrIds.length === 0) return null;

  const rebelHeldPlayerProvinces = playerTerrIds
    .map((id) => territories[id])
    .filter((t): t is Territory => Boolean(t?.rebelHeld));
  const hasRebelProvinces = rebelHeldPlayerProvinces.length > 0;

  if (enemyIds.size === 0 && !hasRebelProvinces) {
    const peaceConsolidation = evaluatePeacetimePlayerConsolidation({
      tick, playerNationId, playerNation, playerTerrIds, territories, nations,
      relations, wars, battles, movements, navalFleets, enemyIds,
    });
    if (peaceConsolidation) {
      const peaceActions =
        peaceConsolidation.dispatchedMovements.length +
        peaceConsolidation.mergedInPlaceCount +
        (navalResult?.navalActionCount || 0);
      return {
        updatedTerritories: peaceConsolidation.updatedTerritories,
        ...(navalResult && navalResult.navalActionCount > 0
          ? { updatedNavalFleets: navalResult.updatedFleets }
          : {}),
        newMovements: peaceConsolidation.dispatchedMovements,
        actionCount: peaceActions,
        summaryToast:
          peaceConsolidation.dispatchedMovements.length > 0
            ? `YZ Komutanı ${peaceConsolidation.dispatchedMovements.length} dağınık birliği ana orduya birleştiriyor`
            : `YZ Komutanı ${peaceConsolidation.mergedInPlaceCount} parçalı birliği tek orduda birleştirdi`,
      };
    }

    if (navalResult && navalResult.navalActionCount > 0) {
      return {
        updatedTerritories: territories,
        updatedNavalFleets: navalResult.updatedFleets,
        newMovements: [],
        actionCount: navalResult.navalActionCount,
        summaryToast: `YZ Donanma Komutanı ${navalResult.navalActionCount} filoyu limana yönlendirdi`,
      };
    }
    return null;
  }

  const primaryEnemyRemainingProvinces = allTerritoriesList.filter((t) =>
    primaryEnemyIds.has(t.ownerId)
  );
  const allEnemyRemainingProvinces = allTerritoriesList.filter((t) =>
    enemyIds.has(t.ownerId)
  );
  // Focus offensive campaigns strictly on primary war targets while they hold any province
  const strategicEnemyProvinces =
    primaryEnemyRemainingProvinces.length > 0
      ? primaryEnemyRemainingProvinces
      : allEnemyRemainingProvinces;

  const enemyProvCountByNation: Record<string, number> = {};
  let totalStrategicEnemyGarrison = 0;
  for (const et of allEnemyRemainingProvinces) {
    enemyProvCountByNation[et.ownerId] =
      (enemyProvCountByNation[et.ownerId] || 0) + 1;
  }
  for (const et of strategicEnemyProvinces) {
    totalStrategicEnemyGarrison += et.garrison || 0;
  }

  const totalPlayerGarrison = playerTerrIds.reduce(
    (sum, id) => sum + (territories[id]?.garrison || 0),
    0
  );

  // Mop-Up Mode activates against the primary war target when <= 4 provinces remain and player outnumbers them >= 1.5x
  const isMopUpPhase =
    stance !== 'DEFENSIVE' &&
    strategicEnemyProvinces.length > 0 &&
    strategicEnemyProvinces.length <= 4 &&
    totalPlayerGarrison >= Math.max(2000, totalStrategicEnemyGarrison * 1.5);

  const straitSet = new Set(STRATEGIC_STRAITS.flatMap((s) => s.shoreIds));
  const battleMap = new Map<string, ActiveBattle>();
  for (const b of battles) {
    battleMap.set(b.territoryId, b);
  }

  const workingTerritories: Record<string, Territory> = { ...territories };
  const theaterPlan: PlayerTheaterPlan | null =
    enemyIds.size > 0
      ? computePlayerFrontTheaters({
          playerNationId,
          playerTerrIds,
          workingTerritories,
          enemyIds,
          primaryEnemyIds,
          hasPrimaryEnemiesRemaining: primaryEnemyRemainingProvinces.length > 0,
          battleMap,
          movements,
        })
      : null;

  const extraTheaterCount = Math.max(0, (theaterPlan?.theaters.length || 1) - 1);
  const stanceProfile =
    stance === 'AGGRESSIVE'
      ? {
          capitalReserve: isMopUpPhase ? 0 : 1200,
          borderReserve: isMopUpPhase ? 0 : 800,
          maxTotalMoves: 8 + Math.min(4, extraTheaterCount * 3),
          maxReliefDispatches: 2 + Math.min(2, extraTheaterCount),
          attackRatioThreshold: isMopUpPhase ? 0.85 : 0.98,
          overkillCap: isMopUpPhase ? 2.6 : 1.85,
          minSendable: MIN_AI_MARCH_TROOPS,
          rearThreshold: MIN_AI_MARCH_TROOPS,
        }
      : stance === 'DEFENSIVE'
      ? {
          capitalReserve: 4500,
          borderReserve: 2800,
          maxTotalMoves: 5 + Math.min(4, extraTheaterCount * 2),
          maxReliefDispatches: 4 + Math.min(2, extraTheaterCount),
          attackRatioThreshold: 1.45,
          overkillCap: 1.35,
          minSendable: 900,
          rearThreshold: 800,
        }
      : {
          capitalReserve: isMopUpPhase ? 0 : 2800,
          borderReserve: isMopUpPhase ? 0 : 1600,
          maxTotalMoves: 7 + Math.min(4, extraTheaterCount * 3),
          maxReliefDispatches: 2 + Math.min(2, extraTheaterCount),
          attackRatioThreshold: isMopUpPhase ? 0.9 : 1.12,
          overkillCap: isMopUpPhase ? 2.4 : 1.6,
          minSendable: MIN_AI_MARCH_TROOPS,
          rearThreshold: MIN_AI_MARCH_TROOPS,
        };

  // Respect any province where player (or prior pass) already has an active outgoing army
  const busyOriginIds = new Set<string>();
  const incomingPlayerTroopsByTarget: Record<string, number> = {};
  for (const mv of movements) {
    if (mv.ownerId !== playerNationId) continue;
    busyOriginIds.add(mv.fromTerritoryId);
    const destId = mv.finalDestinationId || mv.toTerritoryId;
    incomingPlayerTroopsByTarget[destId] =
      (incomingPlayerTroopsByTarget[destId] || 0) + mv.troops;
  }

  const workingSeaArmies: SeaArmy[] = [...seaArmies];
  let seaArmiesModified = false;
  const newMovements: ArmyMovement[] = [];
  const summaryLabels: string[] = [];

  /**
   * Computes how many soldiers must remain in `terr` when dispatching toward `targetToExcludeId`.
   * - Interior provinces (or borders where no OTHER armed enemy province exists): 0 reserve! Uses 100% of the army.
   * - DEFENSIVE stance facing armed enemies: preserves defensive frontier reserve.
   * - BALANCED/AGGRESSIVE facing a SECOND armed enemy flank (`otherEnemyNeighbors` with garrison > 0): keeps a proportional flank guard.
   */
  const getReserveForProvince = (
    terr: Territory,
    targetToExcludeId?: string
  ): number => {
    const recoveringReserve = (terr.ownArmies || []).reduce(
      (sum, st) =>
        sum + (isLockedRecoveringStack(st, playerNation.manpower || 0) ? st.troops : 0),
      0
    );
    const allEnemyNeighbors = terr.neighbors
      .map((nId) => workingTerritories[nId])
      .filter(
        (nb): nb is Territory =>
          Boolean(nb && nb.ownerId !== playerNationId && enemyIds.has(nb.ownerId))
      );

    if (allEnemyNeighbors.length === 0) return recoveringReserve;

    if (stance === 'DEFENSIVE') {
      const maxAdjEnemyGarrison = allEnemyNeighbors.reduce(
        (maxG, nb) => Math.max(maxG, nb.garrison || 0),
        0
      );
      if (maxAdjEnemyGarrison <= 0) return recoveringReserve;
      return Math.max(
        recoveringReserve,
        terr.isCapital ? stanceProfile.capitalReserve : stanceProfile.borderReserve
      );
    }

    const otherEnemyNeighbors = targetToExcludeId
      ? allEnemyNeighbors.filter((nb) => nb.id !== targetToExcludeId)
      : allEnemyNeighbors;

    if (otherEnemyNeighbors.length === 0) return recoveringReserve;

    const maxOtherEnemyGarrison = otherEnemyNeighbors.reduce(
      (maxG, nb) => Math.max(maxG, nb.garrison || 0),
      0
    );

    if (maxOtherEnemyGarrison <= 0) return recoveringReserve;

    const baseReserve = terr.isCapital
      ? stanceProfile.capitalReserve
      : stanceProfile.borderReserve;

    if (baseReserve <= 0) return recoveringReserve;

    const flankFactor = stance === 'AGGRESSIVE' ? 0.25 : 0.45;
    return Math.max(
      recoveringReserve,
      Math.min(baseReserve, Math.round(maxOtherEnemyGarrison * flankFactor))
    );
  };

  const canProvideReinforcement = (terr: Territory): boolean => {
    if (terr.ownerId !== playerNationId) return false;
    if (terr.rebelHeld) return false;
    if (busyOriginIds.has(terr.id)) return false;
    if (terr.siege || battleMap.has(terr.id)) return false;
    const reserve = getReserveForProvince(terr);
    return terr.garrison - reserve >= stanceProfile.minSendable;
  };

  const dispatchMovement = (params: {
    fromId: string;
    toId: string;
    troops: number;
    hops: string[];
    isAttack: boolean;
    isNaval?: boolean;
    fromCoords?: [number, number];
    allowSplit?: boolean;
  }) => {
    const { fromId, toId, troops, hops, isAttack, isNaval, fromCoords, allowSplit } = params;
    const src = workingTerritories[fromId];
    if (!src || troops < MIN_AI_MARCH_TROOPS || hops.length === 0) return;

    let sendTroops = Math.min(
      Math.floor(troops),
      Math.max(0, Math.floor(src.garrison))
    );
    // Consolidate a tiny remainder only where no defensive reserve is required and no intentional split was requested.
    const remainder = Math.floor(src.garrison) - sendTroops;
    if (
      remainder > 0 &&
      getReserveForProvince(src) === 0 &&
      (remainder < 1000 ||
        (!allowSplit &&
          (src.ownArmies?.length || 0) <= 1 &&
          countAiLandArmies(
            playerNationId,
            Object.values(workingTerritories),
            [...movements, ...newMovements]
          ) >= AI_ARMY_SOFT_TARGET))
    ) {
      sendTroops = Math.floor(src.garrison);
    }
    if (sendTroops < MIN_AI_MARCH_TROOPS) return;

    const sentUnits = scaleUnitComposition(src.units, src.garrison, sendTroops);
    const remUnits = subtractUnitComposition(
      src.units,
      src.garrison,
      sendTroops,
      sentUnits
    );

    const remainingGarrison = Math.max(0, src.garrison - sendTroops);
    workingTerritories[fromId] = {
      ...src,
      garrison: remainingGarrison,
      units: remUnits,
    };
    if (!allowSplit || remainingGarrison < MIN_AI_MARCH_TROOPS) {
      busyOriginIds.add(fromId);
    }
    incomingPlayerTroopsByTarget[toId] =
      (incomingPlayerTroopsByTarget[toId] || 0) + sendTroops;
    theaterPlan?.recordTheaterDispatch(fromId, toId, sendTroops);

    const firstHop = hops[0];
    const firstHopTerr = workingTerritories[firstHop];
    newMovements.push({
      id: `mv_ai_cmd_${tick}_${fromId}_${toId}_${newMovements.length}`,
      aiConsolidateOnArrival: 'single',
      ownerId: playerNationId,
      fromTerritoryId: fromId,
      toTerritoryId: firstHop,
      routeQueue: hops.slice(1),
      finalDestinationId: toId,
      ...(fromCoords ? { fromCoords } : {}),
      ...(isNaval ? { isNaval: true } : {}),
      troops: sendTroops,
      units: sentUnits,
      progress: 0,
      isAttack:
        isAttack ||
        Boolean(
          firstHopTerr &&
            ((firstHopTerr.ownerId !== playerNationId &&
              enemyIds.has(firstHopTerr.ownerId)) ||
              (firstHopTerr.ownerId === playerNationId &&
                firstHopTerr.rebelHeld))
        ),
    });
  };

  // =========================================================================
  // PRIORITY 1: Relieve Besieged Cities, Struggling Battles & Threatened Capitals
  // =========================================================================
  interface UrgentDefenseTask {
    targetId: string;
    urgency: number;
    neededTroops: number;
  }
  const urgentTasks: UrgentDefenseTask[] = [];

  if (enemyIds.size > 0) {
  for (const tId of playerTerrIds) {
    const t = workingTerritories[tId];
    if (!t || t.rebelHeld) continue;
    const activeBattle = battleMap.get(tId);
    const incoming = incomingPlayerTroopsByTarget[tId] || 0;

    if (t.siege) {
      const needed = Math.max(
        1500,
        Math.round(t.siege.attackerTroops * 1.25) - t.garrison - incoming
      );
      if (needed > 0) {
        urgentTasks.push({
          targetId: tId,
          urgency: (t.isCapital ? 5000 : 2500) + t.siege.progress * 25,
          neededTroops: needed,
        });
      }
      continue;
    }

    if (activeBattle && activeBattle.defenderId === playerNationId) {
      const needed = Math.max(
        0,
        Math.round(activeBattle.attackerTroops * 1.25) -
          activeBattle.defenderTroops -
          incoming
      );
      if (needed >= 600) {
        urgentTasks.push({
          targetId: tId,
          urgency: (t.isCapital ? 4800 : 2200) + needed * 0.2,
          neededTroops: needed,
        });
      }
      continue;
    }

    // Capital or frontier facing a stronger ARMED adjacent war enemy
    let maxEnemyNeighbor = 0;
    for (const nId of t.neighbors) {
      const nb = workingTerritories[nId];
      if (nb && nb.ownerId !== playerNationId && enemyIds.has(nb.ownerId) && nb.garrison > 0) {
        const pooledFriendlyAroundEnemy = nb.neighbors.reduce((sum, fnId) => {
          const fn = workingTerritories[fnId];
          return fn && fn.ownerId === playerNationId ? sum + fn.garrison : sum;
        }, 0);
        const canPincerThisEnemy =
          stance !== 'DEFENSIVE' &&
          pooledFriendlyAroundEnemy >= nb.garrison * 1.15;
        if (!canPincerThisEnemy) {
          maxEnemyNeighbor = Math.max(maxEnemyNeighbor, nb.garrison);
        }
      }
    }
    if (maxEnemyNeighbor > 0 && t.garrison + incoming < maxEnemyNeighbor * 0.85) {
      const deficit = Math.round(maxEnemyNeighbor * 1.05 - (t.garrison + incoming));
      if (deficit >= 900) {
        urgentTasks.push({
          targetId: tId,
          urgency: (t.isCapital ? 4200 : 1200) + deficit * 0.15,
          neededTroops: deficit,
        });
      }
    }
  }

  urgentTasks.sort((a, b) => b.urgency - a.urgency);

  let reliefDispatches = 0;
  for (const task of urgentTasks) {
    if (
      reliefDispatches >= stanceProfile.maxReliefDispatches ||
      newMovements.length >= stanceProfile.maxTotalMoves
    ) {
      break;
    }
    const destTerr = workingTerritories[task.targetId];
    if (!destTerr) continue;
    const destTheaterId = theaterPlan?.getTheaterId(task.targetId);

    const donors = playerTerrIds
      .filter((id) => id !== task.targetId)
      .map((id) => workingTerritories[id])
      .filter((t): t is Territory => Boolean(t && canProvideReinforcement(t)))
      .map((t) => {
        const dist = sphericalDegDist(t.centroid, destTerr.centroid);
        const touchesEnemy = t.neighbors.some((nId) => {
          const nb = workingTerritories[nId];
          return Boolean(
            nb &&
              nb.ownerId !== playerNationId &&
              enemyIds.has(nb.ownerId) &&
              (primaryEnemyIds.has(nb.ownerId) || nb.garrison > 0)
          );
        });
        const lockedOut = Boolean(
          theaterPlan?.isTheaterLockedOut(t.id, task.targetId, dist, touchesEnemy)
        );
        const sameTheater =
          destTheaterId === undefined ||
          theaterPlan?.getTheaterId(t.id) === destTheaterId;
        return {
          terr: t,
          surplus: Math.floor(t.garrison - getReserveForProvince(t)),
          dist,
          touchesEnemy,
          sameTheater,
          lockedOut,
        };
      })
      .filter((d) => !d.lockedOut)
      .sort((a, b) => {
        if (a.sameTheater !== b.sameTheater) return a.sameTheater ? -1 : 1;
        // Prefer interior donors over frontline armies for non-adjacent relief (> 2.5 deg)
        const aFrontPenalty = a.touchesEnemy && a.dist > 2.5 ? 4.0 : 0;
        const bFrontPenalty = b.touchesEnemy && b.dist > 2.5 ? 4.0 : 0;
        return a.dist + aFrontPenalty - (b.dist + bFrontPenalty) || b.surplus - a.surplus;
      });

    for (const d of donors.slice(0, 4)) {
      const route = findArmyRouteAStar({
        fromId: d.terr.id,
        toId: task.targetId,
        moverNationId: playerNationId,
        territories: workingTerritories,
        nations,
        relations,
        wars,
        navalFleets,
        allowTargetWarDeclaration: false,
      });
      if (!route.reachable || route.hops.length === 0) continue;

      // Detach a proportional relief column from large stacks instead of yanking a 40K-400K army off its sector for a small siege
      const isHugeStack = d.surplus >= 16_000 && task.neededTroops < d.surplus * 0.45;
      const isInteriorDonor = getReserveForProvince(d.terr) === 0;
      const sendAmount = isHugeStack
        ? Math.min(d.surplus, Math.max(4_000, Math.round(task.neededTroops * 1.65)))
        : isInteriorDonor || d.surplus <= Math.max(task.neededTroops * 1.6, 2500)
        ? d.surplus
        : Math.min(d.surplus, Math.max(task.neededTroops, Math.round(d.surplus * 0.8)));

      dispatchMovement({
        fromId: d.terr.id,
        toId: task.targetId,
        troops: sendAmount,
        hops: route.hops,
        isAttack: Boolean(destTerr.siege || battleMap.has(task.targetId)),
        allowSplit: isHugeStack,
      });
      reliefDispatches++;
      summaryLabels.push(`${destTerr.name} savunma/yardım`);
      break;
    }
  }
  }

  // =========================================================================
  // PRIORITY 1b (Ülkesiz/Barışsız İsyan Bastırma): Always crush rebel-held HOME provinces
  // =========================================================================
  runPlayerCommanderRebelSuppression({
    playerNationId,
    playerTerrIds,
    rebelHeldPlayerProvinces,
    workingTerritories,
    nations,
    relations,
    wars,
    navalFleets,
    maxTotalMoves: stanceProfile.maxTotalMoves,
    minSendable: stanceProfile.minSendable,
    busyOriginIds,
    battleMap,
    incomingPlayerTroopsByTarget,
    newMovements,
    summaryLabels,
    getReserveForProvince,
    dispatchMovement,
  });

  // =========================================================================
  // PRIORITY 2 & 3: Reclaim Lost Cores, Single-Province Offensives & Multi-Province Pincer Attacks (Kıskaç Harekatı)
  // =========================================================================
  if (enemyIds.size > 0) {
  const playerTierMod = 1 + getNationModernizedTier(playerNation) * 0.1;
  const offensiveCandidates: {
    fromId: string;
    toId: string;
    sendTroops: number;
    score: number;
  }[] = [];

  for (const srcId of playerTerrIds) {
    const src = workingTerritories[srcId];
    if (!src || src.rebelHeld || busyOriginIds.has(srcId) || src.siege || battleMap.has(srcId)) continue;

    for (const nbId of src.neighbors) {
      const enemyTerr = workingTerritories[nbId];
      if (!enemyTerr || enemyTerr.ownerId === playerNationId) continue;
      if (!enemyIds.has(enemyTerr.ownerId)) continue;
      if (!isAtWar(wars, playerNationId, enemyTerr.ownerId)) continue;

      const isPrimaryEnemy = primaryEnemyIds.has(enemyTerr.ownerId);
      const isRebelledCity = enemyTerr.rebelledFromOwnerId === playerNationId;
      const isLostCore =
        enemyTerr.coreOwnerId === playerNationId || isRebelledCity;

      // Do NOT divert armies into undefended (0-garrison) provinces of a secondary war ally
      // while the primary war enemy still holds territories (ally lands cannot be annexed in peace!)
      if (
        !isPrimaryEnemy &&
        !isLostCore &&
        primaryEnemyRemainingProvinces.length > 0 &&
        enemyTerr.garrison <= 0
      ) {
        continue;
      }

      const reserve = getReserveForProvince(src, nbId);
      const sendable = Math.floor(src.garrison - reserve);
      if (sendable < stanceProfile.minSendable) continue;

      const straitCheck = checkStraitMilitaryBlockade({
        fromId: srcId,
        toId: nbId,
        moverNationId: playerNationId,
        territories: workingTerritories,
        wars,
      });
      if (straitCheck.blocked) continue;

      const alreadyIncoming = incomingPlayerTroopsByTarget[nbId] || 0;
      const effectiveDefense =
        Math.max(400, enemyTerr.garrison) * computeTerrainDefenseMultiplier(enemyTerr);
      const effectiveOffense = (sendable + alreadyIncoming * 0.85) * playerTierMod;

      // Require realistic advantage per stance (slightly lower threshold when crushing internal rebellion!)
      const reqRatio = isRebelledCity
        ? Math.min(0.95, stanceProfile.attackRatioThreshold * 0.82)
        : stanceProfile.attackRatioThreshold;
      if (effectiveOffense < effectiveDefense * reqRatio) continue;

      // Skip target if already besieged cleanly by player with no enemy garrison remaining
      if (
        enemyTerr.siege &&
        enemyTerr.siege.attackerId === playerNationId &&
        enemyTerr.garrison <= 350 &&
        enemyTerr.siege.attackerTroops >= 800
      ) {
        continue;
      }

      // Skip target if we already have sufficient effectiveDefense marching on it
      if (
        alreadyIncoming >=
        Math.max(1800, effectiveDefense * stanceProfile.overkillCap)
      ) {
        continue;
      }

      const isLastPocket =
        isPrimaryEnemy && (enemyProvCountByNation[enemyTerr.ownerId] || 99) <= 3;
      const distPenalty = sphericalDegDist(src.centroid, enemyTerr.centroid) * 280;
      const strategicScore =
        (isPrimaryEnemy ? 8500 : -3500) +
        (isRebelledCity ? 12000 : 0) +
        (isLastPocket ? 5500 : 0) +
        (isLostCore ? 5000 : 0) +
        (enemyTerr.isCapital ? 4200 : 0) +
        (straitSet.has(enemyTerr.id) ? 2000 : 0) +
        (enemyTerr.baseGdp || 30) * 12 +
        (effectiveOffense - effectiveDefense) * 0.18 -
        enemyTerr.garrison * 0.15 -
        distPenalty;

      offensiveCandidates.push({
        fromId: srcId,
        toId: nbId,
        sendTroops: sendable,
        score: strategicScore,
      });
    }
  }

  offensiveCandidates.sort((a, b) => b.score - a.score);

  // Interleave offensive candidates across active theaters so West & East fronts attack simultaneously
  let orderedOffensives = offensiveCandidates;
  if (theaterPlan && theaterPlan.theaters.length >= 2 && offensiveCandidates.length > 1) {
    const buckets = new Map<number, typeof offensiveCandidates>();
    for (const c of offensiveCandidates) {
      const thId = theaterPlan.getTheaterId(c.fromId) ?? -1;
      let list = buckets.get(thId);
      if (!list) {
        list = [];
        buckets.set(thId, list);
      }
      list.push(c);
    }
    const interleaved: typeof offensiveCandidates = [];
    const queues = Array.from(buckets.values());
    let hasMore = true;
    while (hasMore) {
      hasMore = false;
      for (const q of queues) {
        const next = q.shift();
        if (next) {
          interleaved.push(next);
          hasMore = true;
        }
      }
    }
    orderedOffensives = interleaved;
  }

  // Track how many winnable enemy targets each large frontline stack borders for smart multi-target pushes
  const winnableTargetsBySrc = new Map<string, number>();
  for (const c of orderedOffensives) {
    winnableTargetsBySrc.set(c.fromId, (winnableTargetsBySrc.get(c.fromId) || 0) + 1);
  }

  for (const cand of orderedOffensives) {
    if (newMovements.length >= stanceProfile.maxTotalMoves) break;
    if (busyOriginIds.has(cand.fromId)) continue;
    const srcLive = workingTerritories[cand.fromId];
    const dst = workingTerritories[cand.toId];
    if (!srcLive || !dst) continue;
    const effDef = Math.max(400, dst.garrison) * computeTerrainDefenseMultiplier(dst);
    if (
      (incomingPlayerTroopsByTarget[cand.toId] || 0) >=
      Math.max(2200, effDef * stanceProfile.overkillCap)
    ) {
      continue;
    }

    const liveReserve = getReserveForProvince(srcLive, cand.toId);
    const liveSendable = Math.floor(srcLive.garrison - liveReserve);
    if (liveSendable < stanceProfile.minSendable) continue;

    const remainingTargets = winnableTargetsBySrc.get(cand.fromId) || 1;
    const canMultiPush = remainingTargets >= 2 && liveSendable >= 20_000;
    const dispatchTroops = canMultiPush
      ? Math.min(
          liveSendable,
          Math.max(8_000, Math.round(effDef * 2.3), Math.round(liveSendable / remainingTargets))
        )
      : liveSendable;
    winnableTargetsBySrc.set(cand.fromId, Math.max(0, remainingTargets - 1));

    dispatchMovement({
      fromId: cand.fromId,
      toId: cand.toId,
      troops: dispatchTroops,
      hops: [cand.toId],
      isAttack: true,
      allowSplit: canMultiPush && liveSendable - dispatchTroops >= 8_000,
    });
    summaryLabels.push(`${dst.name} taarruzu`);
  }

  // =========================================================================
  // PRIORITY 3B: Multi-Province Coordinated Pincer Assault ("Kıskaç Harekatı")
  // =========================================================================
  if (newMovements.length < stanceProfile.maxTotalMoves) {
    const borderEnemyTargets = strategicEnemyProvinces
      .filter((et) =>
        et.neighbors.some((nId) => workingTerritories[nId]?.ownerId === playerNationId)
      )
      .sort((a, b) => {
        const aPrimary = primaryEnemyIds.has(a.ownerId) ? 0 : 1;
        const bPrimary = primaryEnemyIds.has(b.ownerId) ? 0 : 1;
        if (aPrimary !== bPrimary) return aPrimary - bPrimary;
        const aLeft = enemyProvCountByNation[a.ownerId] || 99;
        const bLeft = enemyProvCountByNation[b.ownerId] || 99;
        return aLeft - bLeft || Number(b.isCapital) - Number(a.isCapital) || a.garrison - b.garrison;
      });

    for (const enemyTarget of borderEnemyTargets) {
      if (newMovements.length >= stanceProfile.maxTotalMoves) break;
      const alreadyIncoming = incomingPlayerTroopsByTarget[enemyTarget.id] || 0;
      const effectiveDefense =
        Math.max(400, enemyTarget.garrison) * computeTerrainDefenseMultiplier(enemyTarget);
      if (alreadyIncoming >= Math.max(2200, effectiveDefense * stanceProfile.overkillCap)) {
        continue;
      }

      const availableNeighborDonors = enemyTarget.neighbors
        .map((nId) => workingTerritories[nId])
        .filter((t): t is Territory => {
          if (!t || t.ownerId !== playerNationId || t.rebelHeld) return false;
          if (busyOriginIds.has(t.id) || t.siege || battleMap.has(t.id)) return false;
          const straitCheck = checkStraitMilitaryBlockade({
            fromId: t.id,
            toId: enemyTarget.id,
            moverNationId: playerNationId,
            territories: workingTerritories,
            wars,
          });
          if (straitCheck.blocked) return false;
          const reserve = getReserveForProvince(t, enemyTarget.id);
          return Math.floor(t.garrison - reserve) >= MIN_AI_MARCH_TROOPS;
        })
        .map((t) => ({
          terr: t,
          sendable: Math.floor(t.garrison - getReserveForProvince(t, enemyTarget.id)),
        }))
        .filter((d) => d.sendable >= MIN_AI_MARCH_TROOPS)
        .sort((a, b) => b.sendable - a.sendable);

      if (availableNeighborDonors.length === 0) continue;

      const combinedSendable = availableNeighborDonors.reduce((s, d) => s + d.sendable, 0);
      const combinedOffense = (combinedSendable + alreadyIncoming) * playerTierMod;
      const requiredThreshold = isMopUpPhase
        ? effectiveDefense * 0.9
        : effectiveDefense * stanceProfile.attackRatioThreshold;

      if (combinedOffense >= requiredThreshold) {
        let dispatchedForPincer = 0;
        for (const donor of availableNeighborDonors) {
          if (newMovements.length >= stanceProfile.maxTotalMoves) break;
          if (
            (incomingPlayerTroopsByTarget[enemyTarget.id] || 0) >=
            Math.max(2500, effectiveDefense * stanceProfile.overkillCap)
          ) {
            break;
          }
          dispatchMovement({
            fromId: donor.terr.id,
            toId: enemyTarget.id,
            troops: donor.sendable,
            hops: [enemyTarget.id],
            isAttack: true,
          });
          dispatchedForPincer++;
        }
        if (dispatchedForPincer > 0) {
          summaryLabels.push(`${enemyTarget.name} kıskaç taarruzu`);
        }
      }
    }
  }

  // PRIORITY 4 & 4B: Advance Interior Reserves & Mobilize Allied-Stationed Armies
  const { hasActivePrimaryLandFront } = runPlayerCommanderReserveAdvance({
    tick,
    playerNationId,
    playerTerrIds,
    workingTerritories,
    nations,
    relations,
    wars,
    navalFleets,
    enemyIds,
    primaryEnemyIds,
    primaryEnemyRemainingProvinces,
    strategicEnemyProvinces,
    allEnemyRemainingProvinces,
    stance,
    isMopUpPhase,
    maxTotalMoves: stanceProfile.maxTotalMoves,
    rearThreshold: stanceProfile.rearThreshold,
    attackRatioThreshold: stanceProfile.attackRatioThreshold,
    minAiMarchTroops: MIN_AI_MARCH_TROOPS,
    busyOriginIds,
    battleMap,
    incomingPlayerTroopsByTarget,
    newMovements,
    summaryLabels,
    theaterPlan,
    getReserveForProvince,
    dispatchMovement,
  });

  // PRIORITY 5: Amphibious Coastal Landings & Anchored SeaArmy Disembarkation
  if (
    runPlayerCommanderAmphibious({
      tick, playerNationId, playerNation, playerTerrIds, workingTerritories,
      workingSeaArmies, nations, relations, wars, navalFleets, primaryEnemyIds,
      primaryEnemyRemainingProvinces,
      hasActivePrimaryLandFront,
      isMopUpPhase,
      maxTotalMoves: stanceProfile.maxTotalMoves,
      overkillCap: stanceProfile.overkillCap,
      busyOriginIds, battleMap, incomingPlayerTroopsByTarget, newMovements,
      summaryLabels, getReserveForProvince, dispatchMovement,
    })
  ) {
    seaArmiesModified = true;
  }
  }

  // =========================================================================
  // PRIORITY 6: Gather & Merge Scattered Tiny Remnants (0.1–0.9K, e.g. 0.2K)
  // Combines same-province split stacks and marches sub-1K fragments to the
  // nearest main/frontline stack with mergeOnArrival: true.
  // =========================================================================
  const consolidationRes = consolidatePlayerCommanderRemnants({
    tick,
    playerNationId,
    playerNation,
    playerTerrIds,
    workingTerritories,
    nations,
    relations,
    wars,
    navalFleets,
    movements,
    newMovements,
    busyOriginIds,
    battleMap,
    enemyIds,
    maxRemainingMoves: Math.max(0, stanceProfile.maxTotalMoves - newMovements.length),
  });
  if (consolidationRes.dispatchedMovements.length > 0) {
    newMovements.push(...consolidationRes.dispatchedMovements);
    summaryLabels.push(...consolidationRes.summaryLabels);
  }
  if (consolidationRes.mergedInPlaceCount > 0 && summaryLabels.length === 0) {
    summaryLabels.push('ordu birleştirme');
  }

  const navalCount = navalResult?.navalActionCount || 0;
  const totalActions =
    newMovements.length + navalCount + consolidationRes.mergedInPlaceCount;
  if (totalActions === 0) {
    return null;
  }

  const combinedLabels = [
    ...summaryLabels,
    ...(navalResult?.navalLabels || []),
  ];

  return {
    updatedTerritories: workingTerritories,
    ...(seaArmiesModified ? { updatedSeaArmies: workingSeaArmies } : {}),
    ...(navalCount > 0 && navalResult
      ? { updatedNavalFleets: navalResult.updatedFleets }
      : {}),
    newMovements,
    actionCount: totalActions,
    summaryToast: `YZ Komutanı ${totalActions} emir verdi (${combinedLabels.slice(0, 2).join(', ')})`,
  };
}
