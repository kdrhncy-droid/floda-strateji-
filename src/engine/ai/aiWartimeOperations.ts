import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  CampaignDifficulty,
  DiplomaticRelation, GameModeId,
  IncomingDiplomaticOffer,
  Nation,
  NavalFleet,
  QueuedArmyRecruitment,
  SeaArmy,
  Territory,
} from '../../types/game';
import {
  calculateRecruitGoldCost,
  calculateRecruitmentDurationDays,
} from '../actions/recruitmentActions';
import {
  getOrCreateRelation,
  relationKey,
} from '../core/diplomacyHelpers';
import { MILITARY_ACCESS_DURATION_TICKS } from '../diplomaticRealismEngine';
import { AiAggressivenessLevel } from '../gameSettings';
import {
  canCrossBySeaWithoutViolatingNeutralLand,
  findArmyRouteAStar,
  findCorridorTransitNationsAStar,
  sphericalDegDist,
} from '../pathfindingEngine';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from '../seasonSupplyAndAiProfile';
import { AI_WARTIME_TREASURY_FLOOR } from './aiInvestmentPriority';
import { isTerritoryCoastal } from '../worldBuilder';
import { AI_ARMY_SOFT_TARGET, countAiLandArmies, isSimpleAiStack } from './armyConsolidation';
import { deductFromProvinceOwnArmy } from '../core/separateArmiesHelpers';
import { computeNavalBlockadedTerritoryIds } from '../core/combatAndNavalCalc';
import {
  computeSupplyChokepointImpactMap,
  SupplyChokepointImpact,
} from '../supplyLineEngine';
import {
  STRATEGIC_STRAIT_SHORE_SET,
  WartimeAiBatchResult,
  scaleUnitComp,
} from './aiSharedUtils';
import {
  computeAiWartimeMobilizationLimits,
  computeAiWartimePerFrontBatch,
  selectAiWartimeLevyTargets,
} from './aiMobilizationScale';
import { runAiMercenaryHiringPass } from '../mercenaryMarketEngine';

/**
 * Evaluates active wartime operations for AI nations currently in a war.
 * Runs daily (and on war declaration / mid-day) so enemy countries AND player allies actively mobilize reserves,
 * reinforce frontline provinces, relieve player sieges/battles, negotiate/demand military access corridors across neutral states,
 * launch counter-attacks, and execute valid open-water naval landings.
 */
export function evaluateWartimeAiOperations(params: {
  nextTick: number;
  playerNationId: string;
  humanNationIds?: string[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles?: ActiveBattle[];
  movements: ArmyMovement[];
  seaArmies?: SeaArmy[];
  navalFleets?: NavalFleet[];
  aiAggressiveness: AiAggressivenessLevel;
  campaignDifficulty?: CampaignDifficulty;
  gameMode?: GameModeId;
  maxActionsPerPass?: number;
  maxActorsScanned?: number;
  hasActiveIncomingOffer?: boolean;
}): WartimeAiBatchResult | null {
  const {
    nextTick,
    playerNationId,
    humanNationIds,
    nations,
    territories,
    relations,
    wars,
    battles = [],
    movements,
    seaArmies = [],
    navalFleets = [],
    aiAggressiveness,
    campaignDifficulty,
    gameMode = 'EMPIRES_1440',
    maxActionsPerPass = 5,
    maxActorsScanned,
    hasActiveIncomingOffer = false,
  } = params;

  if (wars.length === 0) return null;
  const humanSet = new Set<string>(
    [playerNationId, ...(humanNationIds ?? [])].filter(Boolean)
  );

  // Build O(1) enemy lookup sets and distinguish primary war leaders from secondary co-belligerent allies
  const warAiSet = new Set<string>();
  const enemyIdsByNation = new Map<string, Set<string>>();
  const primaryEnemyIdsByNation = new Map<string, Set<string>>();
  const addEnemyEdge = (a: string, b: string, isPrimary = false) => {
    if (!a || !b || a === b) return;
    let set = enemyIdsByNation.get(a);
    if (!set) {
      set = new Set<string>();
      enemyIdsByNation.set(a, set);
    }
    set.add(b);
    if (isPrimary) {
      let pSet = primaryEnemyIdsByNation.get(a);
      if (!pSet) {
        pSet = new Set<string>();
        primaryEnemyIdsByNation.set(a, pSet);
      }
      pSet.add(b);
    }
  };

  for (const w of wars) {
    const attSide = w.attackers.length > 0 ? w.attackers : [w.attackerId];
    const defSide = w.defenders.length > 0 ? w.defenders : [w.defenderId];
    for (const a of attSide) {
      if (a && !humanSet.has(a) && nations[a] && !nations[a].isEliminated) {
        warAiSet.add(a);
      }
      if (w.defenderId) {
        addEnemyEdge(a, w.defenderId, true);
      }
      for (const d of defSide) {
        addEnemyEdge(a, d, d === w.defenderId && a === w.attackerId);
        addEnemyEdge(d, a, a === w.attackerId && d === w.defenderId);
      }
    }
    for (const d of defSide) {
      if (d && !humanSet.has(d) && nations[d] && !nations[d].isEliminated) {
        warAiSet.add(d);
      }
      if (w.attackerId) {
        addEnemyEdge(d, w.attackerId, true);
      }
    }
    if (w.attackerId && w.defenderId) {
      addEnemyEdge(w.attackerId, w.defenderId, true);
      addEnemyEdge(w.defenderId, w.attackerId, true);
      if (
        !humanSet.has(w.attackerId) &&
        nations[w.attackerId] &&
        !nations[w.attackerId].isEliminated
      ) {
        warAiSet.add(w.attackerId);
      }
      if (
        !humanSet.has(w.defenderId) &&
        nations[w.defenderId] &&
        !nations[w.defenderId].isEliminated
      ) {
        warAiSet.add(w.defenderId);
      }
    }
  }
  if (warAiSet.size === 0) return null;

  const playerEnemies = enemyIdsByNation.get(playerNationId);
  const playerWarAllies = new Set<string>();
  for (const w of wars) {
    const attSide = w.attackers.length > 0 ? w.attackers : [w.attackerId];
    const defSide = w.defenders.length > 0 ? w.defenders : [w.defenderId];
    if (attSide.includes(playerNationId)) {
      attSide.forEach((id) => {
        if (id && id !== playerNationId && nations[id] && !nations[id].isEliminated) {
          playerWarAllies.add(id);
        }
      });
    } else if (defSide.includes(playerNationId)) {
      defSide.forEach((id) => {
        if (id && id !== playerNationId && nations[id] && !nations[id].isEliminated) {
          playerWarAllies.add(id);
        }
      });
    }
  }

  // Prioritize AI nations directly in player wars (both playerEnemies AND playerWarAllies); rotate other AI-vs-AI combatants
  const warAiIds = Array.from(warAiSet).sort((a, b) => {
    const aPlayerWar = playerEnemies?.has(a) || playerWarAllies.has(a) ? 0 : 1;
    const bPlayerWar = playerEnemies?.has(b) || playerWarAllies.has(b) ? 0 : 1;
    if (aPlayerWar !== bPlayerWar) return aPlayerWar - bPlayerWar;
    return (
      ((nextTick + a.charCodeAt(0)) % 7) - ((nextTick + b.charCodeAt(0)) % 7)
    );
  });

  // Single O(N) pass over territories to index owned provinces, coastal provinces, and lost cores
  const provsByOwner = new Map<string, Territory[]>();
  const coastalProvsByOwner = new Map<string, Territory[]>();
  const lostCoreOwnerIds = new Set<string>();
  for (const t of Object.values(territories)) {
    if (!t || !t.ownerId) continue;
    let list = provsByOwner.get(t.ownerId);
    if (!list) {
      list = [];
      provsByOwner.set(t.ownerId, list);
    }
    list.push(t);
    if (t.centroid && isTerritoryCoastal(t)) {
      let cList = coastalProvsByOwner.get(t.ownerId);
      if (!cList) {
        cList = [];
        coastalProvsByOwner.set(t.ownerId, cList);
      }
      cList.push(t);
    }
    if (t.coreOwnerId && t.coreOwnerId !== t.ownerId) {
      lostCoreOwnerIds.add(t.coreOwnerId);
    }
  }

  let sharedBlockadedPortIds: Set<string> | null = null;
  const supplyChokepointCache = new Map<
    string,
    Record<string, SupplyChokepointImpact>
  >();
  const getCachedSupplyChokepoints = (
    targetNationId: string
  ): Record<string, SupplyChokepointImpact> => {
    const cached = supplyChokepointCache.get(targetNationId);
    if (cached) return cached;
    if (!sharedBlockadedPortIds) {
      sharedBlockadedPortIds = computeNavalBlockadedTerritoryIds(
        territories,
        wars,
        seaArmies
      );
    }
    const computed = computeSupplyChokepointImpactMap({
      nationId: targetNationId,
      territories: nextTerritories,
      nations: nextNations,
      relations: nextRelations,
      wars,
      seaArmies,
      precomputedOwnedProvs: provsByOwner.get(targetNationId),
      precomputedBlockadedIds: sharedBlockadedPortIds,
      frontlineOnly: true,
    });
    supplyChokepointCache.set(targetNationId, computed);
    return computed;
  };

  // Single O(M) pass over movements to pre-index active counts, origins, targets, naval flags, and incoming attacks
  const activeMoveCountByOwner = new Map<string, number>();
  const marchingFromKeys = new Set<string>();
  const targetedKeys = new Set<string>();
  const navalMoveOwners = new Set<string>();
  const incomingAttackByTerr = new Map<
    string,
    { total: number; byOwner: Map<string, number> }
  >();

  for (const m of movements) {
    activeMoveCountByOwner.set(
      m.ownerId,
      (activeMoveCountByOwner.get(m.ownerId) || 0) + 1
    );
    marchingFromKeys.add(`${m.ownerId}|${m.fromTerritoryId}`);
    if (m.toTerritoryId) {
      targetedKeys.add(`${m.ownerId}|${m.toTerritoryId}`);
    }
    if (m.isNaval) {
      navalMoveOwners.add(m.ownerId);
    }
    if (m.isAttack && m.toTerritoryId) {
      let entry = incomingAttackByTerr.get(m.toTerritoryId);
      if (!entry) {
        entry = { total: 0, byOwner: new Map<string, number>() };
        incomingAttackByTerr.set(m.toTerritoryId, entry);
      }
      entry.total += m.troops;
      entry.byOwner.set(m.ownerId, (entry.byOwner.get(m.ownerId) || 0) + m.troops);
    }
  }

  // Lazy copy-on-write maps so no-op passes do zero 900-entry object clones
  let nationsCloned = false;
  let territoriesCloned = false;
  let relationsCloned = false;
  let nextNations: Record<string, Nation> = nations;
  let nextTerritories: Record<string, Territory> = territories;
  let nextRelations: Record<string, DiplomaticRelation> = relations;
  let incomingOffer: IncomingDiplomaticOffer | undefined;
  const writeNation = (id: string, nat: Nation) => {
    if (!nationsCloned) {
      nextNations = { ...nations };
      nationsCloned = true;
    }
    nextNations[id] = nat;
  };
  const writeTerritory = (id: string, terr: Territory) => {
    if (!territoriesCloned) {
      nextTerritories = { ...territories };
      territoriesCloned = true;
    }
    nextTerritories[id] = terr;
  };
  const writeRelation = (key: string, rel: DiplomaticRelation) => {
    if (!relationsCloned) {
      nextRelations = { ...relations };
      relationsCloned = true;
    }
    nextRelations[key] = rel;
    relationVersion++;
  };

  // Route topology is stable during this pass. Diplomatic access can change while
  // an actor negotiates a corridor, so relationVersion is part of each cache key.
  let relationVersion = 0;
  const armyRouteCache = new Map<
    string,
    ReturnType<typeof findArmyRouteAStar>
  >();
  const corridorRouteCache = new Map<
    string,
    ReturnType<typeof findCorridorTransitNationsAStar>
  >();
  const seaCrossingCache = new Map<string, boolean>();
  const getCachedArmyRoute = (
    params: Parameters<typeof findArmyRouteAStar>[0]
  ): ReturnType<typeof findArmyRouteAStar> => {
    const key = [
      relationVersion,
      params.fromId,
      params.toId,
      params.moverNationId,
      params.allowTargetWarDeclaration === false ? 'no-war' : 'war',
    ].join('|');
    const cached = armyRouteCache.get(key);
    if (cached) return cached;
    const route = findArmyRouteAStar({
      ...params,
      territories: nextTerritories,
      nations: nextNations,
      relations: nextRelations,
    });
    armyRouteCache.set(key, route);
    return route;
  };
  const getCachedCorridorRoute = (
    params: Parameters<typeof findCorridorTransitNationsAStar>[0]
  ): ReturnType<typeof findCorridorTransitNationsAStar> => {
    const key = [relationVersion, params.fromId, params.toId, params.moverNationId].join('|');
    const cached = corridorRouteCache.get(key);
    if (cached) return cached;
    const corridor = findCorridorTransitNationsAStar({
      ...params,
      territories: nextTerritories,
      nations: nextNations,
      relations: nextRelations,
    });
    corridorRouteCache.set(key, corridor);
    return corridor;
  };
  const canCachedSeaCross = (params: Parameters<typeof canCrossBySeaWithoutViolatingNeutralLand>[0]): boolean => {
    const key = [relationVersion, params.fromId, params.toId, params.moverNationId].join('|');
    const cached = seaCrossingCache.get(key);
    if (cached !== undefined) return cached;
    const allowed = canCrossBySeaWithoutViolatingNeutralLand(params);
    seaCrossingCache.set(key, allowed);
    return allowed;
  };

  const newMovements: ArmyMovement[] = [];
  const newsItems: WartimeAiBatchResult['newsItems'] = [];
  const playerAlerts: string[] = [];
  let actionsCount = 0;
  let actorsScanned = 0;

  const recordNewMovement = (mv: ArmyMovement) => {
    newMovements.push({ ...mv, aiConsolidateOnArrival: 'all' });
    activeMoveCountByOwner.set(
      mv.ownerId,
      (activeMoveCountByOwner.get(mv.ownerId) || 0) + 1
    );
    marchingFromKeys.add(`${mv.ownerId}|${mv.fromTerritoryId}`);
    if (mv.toTerritoryId) {
      targetedKeys.add(`${mv.ownerId}|${mv.toTerritoryId}`);
    }
    if (mv.isNaval) {
      navalMoveOwners.add(mv.ownerId);
    }
  };

  for (const actorId of warAiIds) {
    if (actionsCount >= maxActionsPerPass) break;
    const isPlayerWarAlly = playerWarAllies.has(actorId);
    const isPlayerEnemy = Boolean(playerEnemies?.has(actorId));
    const isPlayerWarActor = isPlayerWarAlly || isPlayerEnemy;
    if (
      maxActorsScanned !== undefined &&
      actorsScanned >= maxActorsScanned &&
      !isPlayerWarActor
    ) {
      break;
    }
    actorsScanned++;

    let actorNation = nextNations[actorId];
    if (!actorNation || actorNation.isEliminated) continue;

    const baseOwnedProvs = provsByOwner.get(actorId);
    if (!baseOwnedProvs || baseOwnedProvs.length === 0) continue;

    // Allow major nations and player-war participants (enemies & allies) to march 4-5 armies simultaneously!
    const existingAiMoves = activeMoveCountByOwner.get(actorId) || 0;
    const maxConcurrentMoves =
      isPlayerWarActor || baseOwnedProvs.length >= 6
        ? baseOwnedProvs.length >= 10
          ? 5
          : 4
        : 2;
    if (existingAiMoves >= maxConcurrentMoves) continue;

    const ownedProvs = baseOwnedProvs.map((p) => nextTerritories[p.id]);
    const actorEnemies = enemyIdsByNation.get(actorId);
    if (!actorEnemies || actorEnemies.size === 0) continue;

    // Identify frontline provinces (directly bordering a war enemy) and threatened homeland/sieged provinces
    const frontlineProvs = ownedProvs.filter((p) =>
      p.neighbors.some((nbId) => {
        const nb = nextTerritories[nbId];
        return Boolean(
          nb && nb.ownerId !== actorId && actorEnemies.has(nb.ownerId)
        );
      })
    );

    const straitShoreSet = STRATEGIC_STRAIT_SHORE_SET;

    // Identify highest-threat friendly province (under siege, capital bordering stronger enemy, or outnumbered border)
    const getProvinceThreatScore = (p: Territory): number => {
      let adjacentEnemyTroops = 0;
      for (const nbId of p.neighbors) {
        const nb = nextTerritories[nbId];
        if (nb && nb.ownerId !== actorId && actorEnemies.has(nb.ownerId)) {
          adjacentEnemyTroops += nb.garrison || 0;
        }
      }
      const inc = incomingAttackByTerr.get(p.id);
      const incomingEnemyTroops = inc
        ? inc.total - (inc.byOwner.get(actorId) || 0)
        : 0;
      const totalThreat = adjacentEnemyTroops * 0.55 + incomingEnemyTroops;
      const deficit = totalThreat - p.garrison;
      let score = deficit;
      if (p.siege) score += 18000;
      if (p.isCapital || p.id === actorNation.capitalTerritoryId) score += 12000;
      if (straitShoreSet.has(p.id)) score += 4500;
      return score;
    };

    const threatenedProvs = [...frontlineProvs].sort(
      (a, b) => getProvinceThreatScore(b) - getProvinceThreatScore(a)
    );

    // Step 1: Fair Wartime Mobilization — AI pays player-parity gold & war-exhaustion costs and trains troops via recruitmentQueue
    const activeTrainingProvCount = ownedProvs.filter(
      (p) => (p.recruitmentQueue?.length || 0) > 0
    ).length;
    const minUnitGoldCost = calculateRecruitGoldCost('MIXED', 1000, actorNation);
    const { maxConcurrentTraining, maxLevyFronts } =
      computeAiWartimeMobilizationLimits({
        provinceCount: ownedProvs.length,
        activeTrainingProvCount,
        treasury: actorNation.treasury,
        manpower: actorNation.manpower,
        minUnitGoldCost,
        aiAggressiveness,
      });

    if (
      activeTrainingProvCount < maxConcurrentTraining &&
      maxLevyFronts > 0 &&
      actorNation.treasury >= minUnitGoldCost &&
      actorNation.manpower >= 1200
    ) {
      const personality = resolveNationAiPersonality(
        actorNation,
        nextTerritories,
        lostCoreOwnerIds
      );
      const scaleBonus = Math.min(2200, Math.max(0, ownedProvs.length - 1) * 300);
      const personalityLevyMult =
        personality === 'CONQUEROR' || personality === 'REVANCHIST'
          ? 1.12
          : personality === 'DEFENDER'
          ? 1.02
          : 0.92;
      const baseLevyCap = Math.round(
        ((aiAggressiveness === 'CHAOS' || aiAggressiveness === 'AGGRESSIVE'
          ? 2400
          : 1800) +
          scaleBonus) *
          personalityLevyMult
      );

      // Allow wartime AI to forward-mobilize & stage levies inside newly captured frontline cities (unrest < 75)
      const isEligibleForQueue = (p: Territory) =>
        !p.siege &&
        (!p.isOccupied ||
          ((p.occupiedById === actorId || p.ownerId === actorId) &&
            (p.unrest || 0) < 75)) &&
        (!p.recruitmentQueue || p.recruitmentQueue.length === 0);

      const unbesiegedThreatened = threatenedProvs.filter(isEligibleForQueue);
      const unbesiegedFrontline = frontlineProvs.filter(isEligibleForQueue);
      const levyTargets = selectAiWartimeLevyTargets({
        maxLevyFronts,
        unbesiegedThreatened,
        unbesiegedFrontline,
        ownedProvs,
        capitalTerritoryId: actorNation.capitalTerritoryId,
        isEligibleForQueue,
        getProvinceThreatScore,
        isCoastal: isTerritoryCoastal,
      });

      for (const bolsterTarget of levyTargets) {
        const liveTarget = nextTerritories[bolsterTarget.id] || bolsterTarget;
        const maxGarrisonCap = Math.min(46000, 26000 + ownedProvs.length * 1800);
        const enemyOccupiedAgainstUs =
          Boolean(
            liveTarget.isOccupied &&
              liveTarget.occupiedById &&
              liveTarget.occupiedById !== actorId &&
              liveTarget.ownerId !== actorId
          );
        if (
          enemyOccupiedAgainstUs ||
          liveTarget.siege ||
          (liveTarget.recruitmentQueue?.length || 0) > 0 ||
          liveTarget.garrison >= maxGarrisonCap ||
          actorNation.manpower < 1200
        ) {
          continue;
        }
        const reserveFloor = liveTarget.isCapital ? 0 : 1200;
        const availableMp = Math.max(0, actorNation.manpower - reserveFloor);
        const targetBatch = computeAiWartimePerFrontBatch(
          baseLevyCap,
          levyTargets.length,
          availableMp
        );
        const costPer1k = Math.max(
          100,
          calculateRecruitGoldCost('MIXED', 1000, actorNation)
        );
        // Savaşta da hazineyi sıfırlamayalım: acil bina/araştırma için küçük bir taban kalır.
        const wartimeSpendable = Math.max(
          0,
          actorNation.treasury - AI_WARTIME_TREASURY_FLOOR
        );
        const maxAffordableByGold =
          Math.floor(((wartimeSpendable / costPer1k) * 1000) / 500) * 500;
        const levyTroops = Math.min(targetBatch, maxAffordableByGold);
        const goldCost =
          levyTroops >= 1000
            ? calculateRecruitGoldCost('MIXED', levyTroops, actorNation)
            : Infinity;

        if (levyTroops >= 1000 && actorNation.treasury >= goldCost) {
          actorNation = {
            ...actorNation,
            treasury: Math.max(0, actorNation.treasury - goldCost),
            manpower: Math.max(0, actorNation.manpower - levyTroops),
          };
          writeNation(actorId, actorNation);

          const infCount = Math.round(levyTroops * 0.62);
          const armCount = Math.round(levyTroops * 0.25);
          const airCount = Math.max(0, levyTroops - infCount - armCount);
          const totalDays = calculateRecruitmentDurationDays(levyTroops, 'MIXED', liveTarget, actorNation);
          const queuedItem: QueuedArmyRecruitment = {
            id: `ai_war_rec_${nextTick}_${liveTarget.id}`, unitType: 'MIXED', label: 'Savaş Seferberliği',
            troops: levyTroops, units: { infantry: infCount, armor: armCount, airDrone: airCount },
            progressDays: 0, totalDays, goldCost,
          };
          writeTerritory(liveTarget.id, { ...liveTarget, recruitmentQueue: [...(liveTarget.recruitmentQueue || []), queuedItem] });
        }
      }
    }

    const refreshedAfterLevy = ownedProvs.map((p) => nextTerritories[p.id]);
    const liveTrainingCount = refreshedAfterLevy.filter((p) => (p.recruitmentQueue?.length || 0) > 0).length;
    if (liveTrainingCount < maxConcurrentTraining || actorNation.manpower < 3800 || refreshedAfterLevy.some((p) => Boolean(p.siege))) {
      actorNation = runAiMercenaryHiringPass({
        actorNation, nextTick, nextNations, nextTerritories, nextRelations, wars, aiAggressiveness,
        ownedProvs: refreshedAfterLevy, threatenedProvs: threatenedProvs.map((p) => nextTerritories[p.id]),
        actorEnemies, gameMode, writeNation, writeTerritory,
      });
    }

    // Refresh ownedProvs after potential levy & mercenary hire
    const refreshedOwned = ownedProvs.map((p) => nextTerritories[p.id]);

    // Defend besieged owned cities before ordering any new invasion. Include
    // allied player cities only when our own homeland is not under siege.
    const activeBattleIds = new Set(battles.map((battle) => battle.territoryId));
    const ownSieges = refreshedOwned.filter(p => p.siege && p.siege.attackerTroops > 0 && actorEnemies.has(p.siege.attackerId));
    const alliedSieges = isPlayerWarAlly
      ? (provsByOwner.get(playerNationId) || []).map(p => nextTerritories[p.id])
          .filter(p => p?.siege && p.siege.attackerTroops > 0 && actorEnemies.has(p.siege.attackerId))
      : [];
    const reliefTargets = [...ownSieges, ...alliedSieges].sort((a, b) => {
      const score = (p: Territory) => (p.ownerId === actorId ? 100000 : 0) +
        (p.isCapital || p.id === nextNations[p.ownerId]?.capitalTerritoryId ? 10000 : 0) +
        (p.siege?.progress || 0) * 100;
      return score(b) - score(a);
    });
    let launchedRelief = false;
    for (const target of reliefTargets) {
      if (!target.siege) continue;
      const reliefBattle = battles.find(b => b.territoryId === target.id && b.attackerId === target.siege?.attackerId);
      if (activeBattleIds.has(target.id) && !reliefBattle) continue;
      const defenders = reliefBattle?.defenderTroops ?? target.garrison;
      const besiegers = reliefBattle?.attackerTroops ?? target.siege.attackerTroops;
      const incoming = [...movements, ...newMovements].filter(m =>
        m.ownerId === actorId && !m.isAttack && !m.isNaval &&
        (m.finalDestinationId || m.toTerritoryId) === target.id
      ).reduce((sum, m) => sum + m.troops, 0);
      const required = Math.max(351, Math.ceil(besiegers * 0.8));
      if (defenders + incoming >= required) continue;
      const donors = refreshedOwned.filter(p => p && p.id !== target.id &&
        !p.siege && !p.rebelHeld && !activeBattleIds.has(p.id) &&
        !marchingFromKeys.has(`${actorId}|${p.id}`) && p.garrison >= 600 &&
        (!p.ownArmies || p.ownArmies.every(isSimpleAiStack)));
      const options = donors.flatMap(p => {
        const exposed = p.isCapital || p.id === actorNation.capitalTerritoryId ||
          p.neighbors.some(id => actorEnemies.has(nextTerritories[id]?.ownerId));
        const reserve = exposed ? Math.min(500, p.garrison) : 0;
        const send = Math.max(0, Math.floor(p.garrison - reserve));
        if (send < 351) return [];
        const route = getCachedArmyRoute({ fromId: p.id, toId: target.id, moverNationId: actorId,
          territories: nextTerritories, nations: nextNations, relations: nextRelations, wars, navalFleets });
        return route.reachable && route.hops.length ? [{ p, send, route }] : [];
      }).sort((a, b) => a.route.hops.length - b.route.hops.length || b.send - a.send);
      // Several nearby detachments can jointly relieve a siege, but do not
      // start feeding small armies into a battle they cannot collectively win.
      if (defenders + incoming + options.reduce((sum, option) => sum + option.send, 0) < required) continue;
      const option = options[0];
      if (!option) continue;
      const detachment = deductFromProvinceOwnArmy(option.p, option.send);
      if (detachment.movedTroops < 351) continue;
      writeTerritory(option.p.id, detachment.updatedTerritory);
      recordNewMovement({
        id: `ai_relief_${nextTick}_${option.p.id}_${target.id}`,
        ownerId: actorId, fromTerritoryId: option.p.id, toTerritoryId: option.route.hops[0],
        finalDestinationId: target.id, routeQueue: option.route.hops.slice(1),
        troops: detachment.movedTroops, units: detachment.sentUnits, progress: 0, isAttack: false,
      });
      actionsCount++;
      launchedRelief = true;
      break;
    }
    if (launchedRelief || ownSieges.length > 0) continue;

    // Retain emergency support for threatened capitals and allied player battles
    // when no homeland siege is demanding the available armies.
    const ownThreatenedCapital = refreshedOwned.find(p => !p.siege &&
      (p.isCapital || p.id === actorNation.capitalTerritoryId) && getProvinceThreatScore(p) > 7500);
    const alliedThreat = isPlayerWarAlly ? (provsByOwner.get(playerNationId) || [])
      .map(p => nextTerritories[p.id]).find(p => !p.siege &&
        (activeBattleIds.has(p.id) || ((p.isCapital || p.id === nextNations[playerNationId]?.capitalTerritoryId) &&
          p.neighbors.some(id => actorEnemies.has(nextTerritories[id]?.ownerId) && (nextTerritories[id]?.garrison || 0) >= 2000)))) : undefined;
    const emergencyTarget = ownThreatenedCapital || alliedThreat;
    if (emergencyTarget && ![...movements, ...newMovements].some(m => m.ownerId === actorId &&
        !m.isAttack && (m.finalDestinationId || m.toTerritoryId) === emergencyTarget.id)) {
      const candidates = refreshedOwned.filter(p => p.id !== emergencyTarget.id && !p.siege &&
        !p.rebelHeld && !activeBattleIds.has(p.id) && p.garrison >= (emergencyTarget.ownerId === actorId ? 8500 : 2600) &&
        !marchingFromKeys.has(`${actorId}|${p.id}`) && (!p.ownArmies || p.ownArmies.every(isSimpleAiStack)))
        .sort((a, b) => b.garrison - a.garrison);
      for (const donor of candidates) {
        const route = getCachedArmyRoute({ fromId: donor.id, toId: emergencyTarget.id, moverNationId: actorId,
          territories: nextTerritories, nations: nextNations, relations: nextRelations, wars, navalFleets });
        if (!route.reachable || !route.hops.length) continue;
        const detachment = deductFromProvinceOwnArmy(donor, Math.round(donor.garrison * (emergencyTarget.ownerId === actorId ? 0.65 : 0.78)));
        if (!detachment.movedTroops) continue;
        writeTerritory(donor.id, detachment.updatedTerritory);
        recordNewMovement({ id: `ai_relief_${nextTick}_${donor.id}_${emergencyTarget.id}`,
          ownerId: actorId, fromTerritoryId: donor.id, toTerritoryId: route.hops[0],
          finalDestinationId: emergencyTarget.id, routeQueue: route.hops.slice(1),
          troops: detachment.movedTroops, units: detachment.sentUnits, progress: 0, isAttack: false });
        actionsCount++;
        launchedRelief = true;
        break;
      }
    }
    if (launchedRelief) continue;

    // Gather small, ordinary units in safe rear cities instead of leaving
    // scattered fractions forever. Never touch combat/recovery/special stacks.
    const safeRear = (p: Territory) => !p.isCapital && p.id !== actorNation.capitalTerritoryId &&
      !p.isOccupied && !p.rebelHeld && !p.siege && !activeBattleIds.has(p.id) &&
      p.neighbors.length > 0 && p.neighbors.every(id => nextTerritories[id]?.ownerId === actorId);
    let gathered = false;
    for (const source of refreshedOwned) {
      if (!safeRear(source) || source.garrison < 1 || source.garrison > 1000 ||
          marchingFromKeys.has(`${actorId}|${source.id}`) ||
          (source.ownArmies && !source.ownArmies.every(isSimpleAiStack))) continue;
      const destination = source.neighbors.map(id => nextTerritories[id]).filter((p): p is Territory =>
        Boolean(p && p.ownerId === actorId && safeRear(p) && p.garrison > 0 &&
          !marchingFromKeys.has(`${actorId}|${p.id}`) &&
          (!p.ownArmies || p.ownArmies.every(isSimpleAiStack)) &&
          (p.garrison > source.garrison || (p.garrison === source.garrison && p.id < source.id))))
        .sort((a, b) => b.garrison - a.garrison || a.id.localeCompare(b.id))[0];
      if (!destination) continue;
      const detachment = deductFromProvinceOwnArmy(source, source.garrison);
      if (!detachment.movedTroops) continue;
      writeTerritory(source.id, detachment.updatedTerritory);
      recordNewMovement({ id: `ai_gather_${nextTick}_${source.id}_${destination.id}`,
        ownerId: actorId, fromTerritoryId: source.id, toTerritoryId: destination.id,
        finalDestinationId: destination.id, troops: detachment.movedTroops,
        units: detachment.sentUnits, progress: 0, isAttack: false });
      actionsCount++;
      gathered = true;
      break;
    }
    if (gathered) continue;

    // Step 2: Strategic Border Counter-Attack / Offensive Sortie
    const actorPrimaryEnemies =
      primaryEnemyIdsByNation.get(actorId) || actorEnemies;
    const actorHomelandCenter =
      nextTerritories[actorNation.capitalTerritoryId]?.centroid ||
      refreshedOwned[0]?.centroid;

    const allEnemyWarProvs: Territory[] = [];
    const primaryEnemyWarProvs: Territory[] = [];
    for (const enemyId of actorEnemies) {
      const eList = provsByOwner.get(enemyId);
      if (!eList) continue;
      for (const ep of eList) {
        const liveEp = nextTerritories[ep.id];
        if (!liveEp) continue;
        allEnemyWarProvs.push(liveEp);
        if (actorPrimaryEnemies.has(enemyId)) {
          primaryEnemyWarProvs.push(liveEp);
        }
      }
    }
    const strategicEnemyWarProvs =
      primaryEnemyWarProvs.length > 0 ? primaryEnemyWarProvs : allEnemyWarProvs;

    // Only a bordering enemy can be attacked by this pass immediately. Computing
    // chokepoints for every distant co-belligerent made large wars repeat the same
    // full BFS work for targets that could not be selected this tick.
    const supplyRelevantEnemyIds = new Set<string>();
    for (const frontline of frontlineProvs) {
      for (const nbId of frontline.neighbors) {
        const ownerId = nextTerritories[nbId]?.ownerId;
        if (ownerId && actorPrimaryEnemies.has(ownerId)) {
          supplyRelevantEnemyIds.add(ownerId);
        }
      }
    }

    // Precompute only bordering enemy supply-corridor bottlenecks so AI prioritizes
    // severing supply lines without scanning remote theaters.
    const enemySupplyChokepoints = new Map<string, SupplyChokepointImpact>();
    for (const enemyId of actorPrimaryEnemies) {
      if (!supplyRelevantEnemyIds.has(enemyId)) continue;
      const impactMap = getCachedSupplyChokepoints(enemyId);
      for (const [provId, imp] of Object.entries(impactMap)) {
        enemySupplyChokepoints.set(provId, imp);
      }
    }

    const scoreEnemyTarget = (
      enemyTerr: Territory,
      refCoords?: [number, number]
    ): number => {
      const isPrimary = actorPrimaryEnemies.has(enemyTerr.ownerId);
      // Dampen raw garrison weight so distant 0-garrison provinces never outweigh close primary targets!
      let priority = -Math.min(12000, enemyTerr.garrison) * 0.45;
      priority += isPrimary ? 9000 : -5500;
      if (enemyTerr.coreOwnerId === actorId) priority += 6500; // Reclaim occupied homeland first
      if (
        enemyTerr.isCapital ||
        enemyTerr.id === nextNations[enemyTerr.ownerId]?.capitalTerritoryId
      ) {
        priority += isPrimary ? 5200 : 1200;
      }
      if (straitShoreSet.has(enemyTerr.id)) priority += 2400;

      // Strategic supply-line cutting: prioritize chokepoints that encircle enemy armies or sever capital corridors
      const supplyCut = enemySupplyChokepoints.get(enemyTerr.id);
      if (supplyCut) {
        if (supplyCut.severedSupplyProvinces > 0) {
          priority +=
            5400 +
            Math.min(
              6800,
              supplyCut.severedSupplyProvinces * 1800 +
                supplyCut.severedSupplyTroops * 0.22
            );
        } else if (supplyCut.severedCapitalLandProvinces > 0) {
          priority +=
            3600 +
            Math.min(
              4800,
              supplyCut.severedCapitalLandProvinces * 1300 +
                supplyCut.severedCapitalLandTroops * 0.15
            );
        }
      }

      if ((enemyTerr.unsuppliedDays || 0) > 0) {
        priority += (enemyTerr.unsuppliedDays || 0) > 5 ? 4800 : 2500;
      }
      if (enemyTerr.ownerId === playerNationId && isPrimary) priority += 2200;
      if (enemyTerr.terrain === 'DAGLIK') priority -= 2200;
      priority -= (enemyTerr.buildings?.fortress || 0) * 1600;
      const origin = refCoords || actorHomelandCenter;
      if (origin && enemyTerr.centroid) {
        priority -= sphericalDegDist(origin, enemyTerr.centroid) * 520;
      }
      return priority;
    };

    const actorTotalGarrison = refreshedOwned.reduce(
      (sum, p) => sum + (p?.garrison || 0),
      0
    );
    const enemyTotalGarrison = strategicEnemyWarProvs.reduce(
      (sum, p) => sum + (p?.garrison || 0),
      0
    );
    const isEnemyMopUp =
      strategicEnemyWarProvs.length > 0 &&
      ((strategicEnemyWarProvs.length <= 3 &&
        refreshedOwned.length > strategicEnemyWarProvs.length &&
        actorTotalGarrison >= Math.max(4000, enemyTotalGarrison * 2.0)) ||
        (enemyTotalGarrison <= 2200 && actorTotalGarrison >= 2400));

    const hasWeakAdjacentEnemy = frontlineProvs.some((p) =>
      p.neighbors.some((nbId) => {
        const nb = nextTerritories[nbId];
        return Boolean(
          nb &&
            nb.ownerId !== actorId &&
            actorEnemies.has(nb.ownerId) &&
            nb.garrison <= 800
        );
      })
    );

    const aggressiveCleanupMode = isEnemyMopUp || hasWeakAdjacentEnemy;

    let launchedSortie = false;
    const minCandidateGarrison = aggressiveCleanupMode
      ? 1200
      : isPlayerWarAlly
      ? 3200
      : 6500;
    const sortieCandidates = refreshedOwned
      .filter((p) => {
        if (!p || p.siege) return false;
        // Newly captured frontline spearhead cities (`isOccupied`) keep pushing forward with smaller surviving forces!
        const effectiveMin =
          p.isOccupied && p.ownerId === actorId
            ? Math.min(minCandidateGarrison, 2200)
            : minCandidateGarrison;
        return p.garrison >= effectiveMin;
      })
      .sort((a, b) => {
        const spearheadA = a.isOccupied ? 2400 : 0;
        const spearheadB = b.isOccupied ? 2400 : 0;
        return b.garrison + spearheadB - (a.garrison + spearheadA);
      });

    for (const srcProv of sortieCandidates) {
      if (marchingFromKeys.has(`${actorId}|${srcProv.id}`)) continue;

      const enemyNeighbors = srcProv.neighbors
        .map((nId) => nextTerritories[nId])
        .filter((nTerr): nTerr is Territory => {
          if (
            !nTerr ||
            nTerr.ownerId === actorId ||
            !actorEnemies.has(nTerr.ownerId)
          ) {
            return false;
          }
          // Never skip player territories! Only skip empty provinces of secondary AI allies while primary enemies still stand.
          if (
            nTerr.ownerId !== playerNationId &&
            !actorPrimaryEnemies.has(nTerr.ownerId) &&
            nTerr.coreOwnerId !== actorId &&
            primaryEnemyWarProvs.length > 0 &&
            nTerr.garrison <= 0
          ) {
            return false;
          }
          return true;
        })
        .sort(
          (a, b) =>
            scoreEnemyTarget(b, srcProv.centroid) -
            scoreEnemyTarget(a, srcProv.centroid)
        );

      if (enemyNeighbors.length === 0) continue;

      // Never strip our capital bare if multiple strong enemies border it
      const isSrcCapital =
        srcProv.isCapital || srcProv.id === actorNation.capitalTerritoryId;
      const isCapturedSpearhead = Boolean(
        srcProv.isOccupied && srcProv.ownerId === actorId && !isSrcCapital
      );
      const sendRatio = aggressiveCleanupMode
        ? isSrcCapital
          ? 0.68
          : 0.8
        : isCapturedSpearhead
        ? 0.76
        : isPlayerWarAlly
        ? isSrcCapital
          ? 0.62
          : 0.78
        : isSrcCapital
        ? 0.52
        : srcProv.garrison >= 14000
        ? 0.72
        : 0.6;
      // Keep the chosen defensive reserve without creating troops: older code
      // applied a reserve floor after dispatching, duplicating that difference.
      const reserve = aggressiveCleanupMode ? 500 : isCapturedSpearhead ? 600 : srcProv.garrison >= 5000 ? 2000 : 1000;
      const dispatchable = Math.max(0, Math.min(
        Math.round(srcProv.garrison * sendRatio),
        Math.floor(srcProv.garrison - reserve)
      ));
      const minDispatchFloor = aggressiveCleanupMode
        ? 600
        : isCapturedSpearhead
        ? 1400
        : isPlayerWarAlly
        ? 1600
        : 3500;
      if (dispatchable < minDispatchFloor) continue;

      const viableTarget = enemyNeighbors.find((enemyTerr) => {
        const alreadyTargetedByUs = targetedKeys.has(
          `${actorId}|${enemyTerr.id}`
        );
        if (alreadyTargetedByUs && !aggressiveCleanupMode) return false;

        const isWeakTarget = enemyTerr.garrison <= 800;
        const isSupplyCutTarget = enemySupplyChokepoints.has(enemyTerr.id);
        const isRealisticCampaign = campaignDifficulty === 'REALISTIC';
        const baseMinRatio =
          aiAggressiveness === 'PASSIVE'
            ? 1.2
            : aiAggressiveness === 'REALISTIC'
            ? 1.04
            : aiAggressiveness === 'NORMAL'
            ? isRealisticCampaign
              ? 1.04
              : 0.96
            : aiAggressiveness === 'AGGRESSIVE'
            ? 0.82
            : 0.68;

        const effectiveRatio = isSupplyCutTarget
          ? baseMinRatio * 0.88
          : baseMinRatio;

        const terrainFortFactor =
          1 +
          (enemyTerr.terrain === 'DAGLIK'
            ? 0.18
            : enemyTerr.terrain === 'METROPOL'
            ? 0.1
            : 0) +
          (enemyTerr.buildings?.fortress || 0) * 0.08;
        const requiredTroops = isWeakTarget
          ? Math.max(600, Math.round(enemyTerr.garrison * 1.1))
          : Math.max(
              isEnemyMopUp || isCapturedSpearhead
                ? 800
                : isPlayerWarAlly
                ? 1600
                : 2600,
              enemyTerr.garrison *
                (isEnemyMopUp ? effectiveRatio * 0.85 : effectiveRatio) *
                terrainFortFactor
            );

        return (
          dispatchable >= requiredTroops ||
          (dispatchable >= 18000 && dispatchable >= enemyTerr.garrison * 0.95)
        );
      });

      if (viableTarget) {
        const sendUnits = scaleUnitComp(srcProv.units, dispatchable / Math.max(1, srcProv.garrison));
        const remainingGarrison = srcProv.garrison - dispatchable;
        writeTerritory(srcProv.id, {
          ...srcProv,
          garrison: remainingGarrison,
          units: scaleUnitComp(
            srcProv.units,
            remainingGarrison / Math.max(1, srcProv.garrison)
          ),
        });

        recordNewMovement({
          id: `ai_war_mv_${nextTick}_${srcProv.id}_${viableTarget.id}`,
          ownerId: actorId,
          fromTerritoryId: srcProv.id,
          toTerritoryId: viableTarget.id,
          finalDestinationId: viableTarget.id,
          troops: dispatchable,
          units: sendUnits,
          progress: 0,
          isAttack: true,
        });

        if (viableTarget.ownerId === playerNationId) {
          const threatenedPlayerChoke = enemySupplyChokepoints.get(
            viableTarget.id
          );
          if (threatenedPlayerChoke) {
            const sevCount = Math.max(
              threatenedPlayerChoke.severedSupplyProvinces,
              threatenedPlayerChoke.severedCapitalLandProvinces
            );
            playerAlerts.push(
              `İkmal Hattı Tehlikede! ${actorNation.name} ordusu (${dispatchable.toLocaleString('tr-TR')} asker) ${viableTarget.name} koridoruna yürüyor — düşerse ${sevCount} eyaletimizin ikmal bağlantısı kesilecek!`
            );
            newsItems.push({
              title: `İkmal Hattı Tehlikede: ${viableTarget.name}`,
              description: `${actorNation.name} komutanlığı, ${sevCount} eyaletimizin başkent ikmal bağlantısını kesmek için ${viableTarget.name} koridoruna taarruz başlattı!`,
              type: 'WAR',
            });
          } else {
            playerAlerts.push(
              `DÜŞMAN TAARRUZU: ${actorNation.name} ordusu (${dispatchable.toLocaleString('tr-TR')} asker) ${srcProv.name} üzerinden ${viableTarget.name} eyaletimize saldırıya geçti!`
            );
            newsItems.push({
              title: `${actorNation.name} Karşı Taarruzu: ${viableTarget.name}`,
              description: `${actorNation.name} komutanlığı ${srcProv.name} cephesinden ${viableTarget.name} eyaletimize ${dispatchable.toLocaleString('tr-TR')} kişilik orduyla taarruz başlattı!`,
              type: 'WAR',
            });
          }
        }

        actionsCount++;
        launchedSortie = true;
        break;
      }
    }

    // Step 2B: Multi-Province Coordinated Pincer on Remaining Enemy Holdouts
    if (!launchedSortie && isEnemyMopUp && strategicEnemyWarProvs.length > 0) {
      const sortedHoldouts = [...strategicEnemyWarProvs].sort(
        (a, b) => scoreEnemyTarget(b) - scoreEnemyTarget(a)
      );
      for (const enemyHoldout of sortedHoldouts) {
        const adjDonors = enemyHoldout.neighbors
          .map((nId) => nextTerritories[nId])
          .filter(
            (p): p is Territory =>
              Boolean(p) &&
              p.ownerId === actorId &&
              !p.siege &&
              p.garrison >= 1600 &&
              !marchingFromKeys.has(`${actorId}|${p.id}`)
          );
        if (adjDonors.length < 2) continue;
        const pooledSendable = adjDonors.reduce(
          (sum, d) => sum + Math.max(0, d.garrison - 750),
          0
        );
        if (pooledSendable >= Math.max(1800, enemyHoldout.garrison * 1.05)) {
          for (const donor of adjDonors.slice(0, 3)) {
            const sendAmt = Math.max(0, donor.garrison - 750);
            if (sendAmt < 600) continue;
            const ratio = sendAmt / Math.max(1, donor.garrison);
            writeTerritory(donor.id, {
              ...donor,
              garrison: 750,
              units: scaleUnitComp(donor.units, 1 - ratio),
            });
            recordNewMovement({
              id: `ai_pincer_mv_${nextTick}_${donor.id}_${enemyHoldout.id}`,
              ownerId: actorId,
              fromTerritoryId: donor.id,
              toTerritoryId: enemyHoldout.id,
              finalDestinationId: enemyHoldout.id,
              troops: sendAmt,
              units: scaleUnitComp(donor.units, ratio),
              progress: 0,
              isAttack: true,
            });
          }
          actionsCount++;
          launchedSortie = true;
          break;
        }
      }
    }

    if (launchedSortie) continue;

    // Step 3: Multi-Hop Frontline Concentration, Allied War Expedition & Undefended Enemy Mop-Up March
    const rearMinGarrison = isPlayerWarAlly
      ? 1800
      : aggressiveCleanupMode
      ? 1800
      : 6000;
    const rearStrongProvs = refreshedOwned
      .filter(
        (p) =>
          p.garrison >= rearMinGarrison &&
          !marchingFromKeys.has(`${actorId}|${p.id}`) &&
          !p.neighbors.some((nbId) => {
            const nb = nextTerritories[nbId];
            return Boolean(
              nb && nb.ownerId !== actorId && actorEnemies.has(nb.ownerId)
            );
          })
      )
      .sort((a, b) => b.garrison - a.garrison);

    if (rearStrongProvs.length > 0) {
      const srcRear = rearStrongProvs[0];
      const primaryFrontlineProvs = frontlineProvs.filter((p) =>
        p.neighbors.some((nbId) => {
          const nb = nextTerritories[nbId];
          return Boolean(nb && actorPrimaryEnemies.has(nb.ownerId));
        })
      );
      const preferredFrontline =
        primaryFrontlineProvs.length > 0 ? primaryFrontlineProvs : frontlineProvs;
      const enemyTerritories = [...strategicEnemyWarProvs].sort(
        (a, b) =>
          scoreEnemyTarget(b, srcRear.centroid) -
          scoreEnemyTarget(a, srcRear.centroid)
      );
      const undefendedEnemyProv = enemyTerritories.find(
        (et) => et.garrison <= 800 && !et.siege && !targetedKeys.has(`${actorId}|${et.id}`)
      );
      // Player war allies without their own land border march through player/allied territory straight into the shared war front!
      const targetDest =
        threatenedProvs[0] ||
        (isPlayerWarAlly && enemyTerritories[0] ? enemyTerritories[0] : null) ||
        (undefendedEnemyProv && srcRear.garrison >= 1800 ? undefendedEnemyProv : null) ||
        (isEnemyMopUp && enemyTerritories[0] ? enemyTerritories[0] : null) ||
        [...preferredFrontline].sort((a, b) => {
          // Prioritize reinforcing newly captured frontline spearhead cities (`isOccupied`) so offensives sustain momentum
          const effA = a.garrison - (a.isOccupied ? 4500 : 0);
          const effB = b.garrison - (b.isOccupied ? 4500 : 0);
          return effA - effB;
        })[0] ||
        enemyTerritories[0];

      if (targetDest && targetDest.id !== srcRear.id) {
        let route = getCachedArmyRoute({
          fromId: srcRear.id,
          toId: targetDest.id,
          moverNationId: actorId,
          territories: nextTerritories,
          nations: nextNations,
          relations: nextRelations,
          wars,
          navalFleets,
          allowTargetWarDeclaration: false,
        });

        // Step 3B: Borderless Warring Nations — Obtain Military Access via Diplomacy, Gold Offer, or Ultimatum!
        if (!route.reachable && frontlineProvs.length === 0) {
          const corridor = getCachedCorridorRoute({
            fromId: srcRear.id,
            toId: targetDest.id,
            moverNationId: actorId,
            territories: nextTerritories,
            nations: nextNations,
            relations: nextRelations,
            wars,
          });
          const bufferId = corridor.firstBlockingNationId;
          const bufferNation = bufferId ? nextNations[bufferId] : undefined;
          const alliedToActorEnemy = Boolean(
            bufferId &&
              Array.from(actorEnemies).some((eId) => {
                const r = getOrCreateRelation(nextRelations, bufferId, eId);
                return r.isAllied || Boolean(r.allianceType);
              })
          );

          if (
            bufferId &&
            bufferNation &&
            !bufferNation.isEliminated &&
            !actorEnemies.has(bufferId) &&
            !alliedToActorEnemy
          ) {
            const relBuf = getOrCreateRelation(nextRelations, actorId, bufferId);
            const rKeyBuf = relationKey(actorId, bufferId);
            const bufProvs = provsByOwner.get(bufferId) || [];
            const offerGold = Math.max(
              120,
              Math.min(
                380,
                Math.round(
                  ((110 + Math.min(8, Math.max(1, bufProvs.length)) * 22) *
                    (relBuf.score < -15 ? 1.35 : relBuf.score < 0 ? 1.15 : 1.0)) /
                    10
                ) * 10
              )
            );

            if (bufferId === playerNationId) {
              const accessCooldownUntil =
                relBuf.militaryAccessOfferCooldownUntilTick ?? 0;
              if (
                corridor.transitNationIds.length <= 1 &&
                !hasActiveIncomingOffer &&
                !incomingOffer &&
                !relBuf.hasMilitaryAccess &&
                !relBuf.hasEmbargo &&
                relBuf.score >= -15 &&
                nextTick >= accessCooldownUntil &&
                actorNation.treasury >= offerGold + 180
              ) {
                writeRelation(rKeyBuf, {
                  ...relBuf,
                  militaryAccessOfferCooldownUntilTick: nextTick + 180,
                });
                incomingOffer = {
                  id: `offer_acc_${nextTick}_${actorId}`,
                  fromNationId: actorId,
                  kind: 'MILITARY_ACCESS',
                  goldGift: offerGold,
                  createdTick: nextTick,
                  expiresTick: nextTick + 22,
                  message: `${actorNation.name}, ortak kara sınırı olmayan düşman cephesine ulaşabilmek için topraklarınızdan geçici Askerî Geçiş İzni talep ediyor.`,
                };
                actionsCount++;
                continue;
              }
            } else if (!relBuf.hasMilitaryAccess) {
              let accessSecured = false;
              const bufArmy = bufProvs.reduce(
                (s, p) => s + (nextTerritories[p.id]?.garrison || 0),
                0
              );
              let bufAllyArmy = 0;
              for (const other of Object.values(nextNations)) {
                if (
                  !other ||
                  other.isEliminated ||
                  other.id === actorId ||
                  other.id === bufferId
                ) {
                  continue;
                }
                const r = getOrCreateRelation(nextRelations, bufferId, other.id);
                if (r.isAllied || Boolean(r.allianceType)) {
                  const oProvs = provsByOwner.get(other.id) || [];
                  bufAllyArmy += oProvs.reduce(
                    (s, p) => s + (nextTerritories[p.id]?.garrison || 0),
                    0
                  );
                }
              }
              const effectiveBufStrength = Math.max(
                2500,
                bufArmy + Math.round(bufAllyArmy * 0.3)
              );
              const bufPers = resolveNationAiPersonality(
                bufferNation,
                nextTerritories,
                lostCoreOwnerIds
              );
              const reqUltRatio = Number(
                (1.35 * AI_PERSONALITY_META[bufPers].ultimatumResistance).toFixed(
                  2
                )
              );

              if (relBuf.score >= 5 && !relBuf.hasEmbargo) {
                // 1. Friendly Diplomatic Military Access
                writeRelation(rKeyBuf, {
                  ...relBuf,
                  hasMilitaryAccess: true,
                  militaryAccessExpiresAtTick:
                    nextTick + MILITARY_ACCESS_DURATION_TICKS,
                  score: Math.min(100, relBuf.score + 6),
                });
                accessSecured = true;
              } else if (
                !relBuf.isAllied &&
                !relBuf.allianceType &&
                !relBuf.hasNonAggression &&
                actorTotalGarrison >= effectiveBufStrength * reqUltRatio
              ) {
                // 2. Ultimatum to Weaker Buffer Country
                writeRelation(rKeyBuf, {
                  ...relBuf,
                  hasMilitaryAccess: true,
                  militaryAccessExpiresAtTick:
                    nextTick + MILITARY_ACCESS_DURATION_TICKS,
                  score: Math.max(-100, relBuf.score - 20),
                });
                newsItems.push({
                  title: `Geçiş Ültimatomu: ${actorNation.name} → ${bufferNation.name}`,
                  description: `${actorNation.name}, askeri üstünlüğünü kullanarak aradaki ${bufferNation.name} devletine ültimatom gönderdi ve cepheye yürümek için Askerî Geçiş İzni aldı.`,
                  type: 'WAR',
                });
                accessSecured = true;
              } else if (
                !relBuf.hasEmbargo &&
                relBuf.score >= -35 &&
                actorNation.treasury >= offerGold + 180
              ) {
                // 3. Paid Gold Offer for Transit Corridor
                actorNation = {
                  ...actorNation,
                  treasury: Math.max(0, actorNation.treasury - offerGold),
                };
                writeNation(actorId, actorNation);
                writeNation(bufferId, {
                  ...bufferNation,
                  treasury: (bufferNation.treasury || 0) + offerGold,
                });
                writeRelation(rKeyBuf, {
                  ...relBuf,
                  hasMilitaryAccess: true,
                  militaryAccessExpiresAtTick:
                    nextTick + MILITARY_ACCESS_DURATION_TICKS,
                  score: Math.min(100, relBuf.score + 10),
                });
                newsItems.push({
                  title: `Geçiş Antlaşması: ${actorNation.name} & ${bufferNation.name}`,
                  description: `${actorNation.name}, cepheye ulaşabilmek için ${offerGold} Altın ödeyerek ${bufferNation.name} topraklarından geçici Askerî Geçiş İzni aldı.`,
                  type: 'PEACE',
                });
                accessSecured = true;
              }

              if (accessSecured) {
                route = getCachedArmyRoute({
                  fromId: srcRear.id,
                  toId: targetDest.id,
                  moverNationId: actorId,
                  territories: nextTerritories,
                  nations: nextNations,
                  relations: nextRelations,
                  wars,
                  navalFleets,
                  allowTargetWarDeclaration: false,
                });
                if (!route.reachable) {
                  actionsCount++;
                  continue;
                }
              }
            }
          }
        }

        if (route.reachable && route.hops.length > 0) {
          const firstHopId = route.hops[0];
          const firstHopTerr = nextTerritories[firstHopId];
          const safeInterior = !srcRear.isCapital && srcRear.neighbors.every((id) => nextTerritories[id]?.ownerId === actorId);
          const overTarget = countAiLandArmies(actorId, Object.values(nextTerritories), [...movements, ...newMovements]) >= AI_ARMY_SOFT_TARGET;
          const moveRatio = safeInterior && overTarget ? 1 : isPlayerWarAlly
            ? 0.82
            : aggressiveCleanupMode
            ? 0.78
            : 0.65;
          const moveTroops = Math.round(srcRear.garrison * moveRatio);

          writeTerritory(srcRear.id, {
            ...srcRear,
            garrison: srcRear.garrison - moveTroops,
            units: scaleUnitComp(srcRear.units, 1 - moveRatio),
          });

          const isFinalEnemy = Boolean(
            targetDest.ownerId !== actorId &&
              actorEnemies.has(targetDest.ownerId)
          );
          const isFirstHopAttack = Boolean(
            isFinalEnemy ||
              (firstHopTerr &&
                firstHopTerr.ownerId !== actorId &&
                actorEnemies.has(firstHopTerr.ownerId))
          );

          recordNewMovement({
            id: `ai_war_march_${nextTick}_${srcRear.id}`,
            ownerId: actorId,
            fromTerritoryId: srcRear.id,
            toTerritoryId: firstHopId,
            finalDestinationId: targetDest.id,
            routeQueue: route.hops.slice(1),
            troops: moveTroops,
            units: scaleUnitComp(srcRear.units, moveRatio),
            progress: 0,
            isAttack: isFirstHopAttack,
          });

          if (isFirstHopAttack && firstHopTerr?.ownerId === playerNationId) {
            playerAlerts.push(
              `DÜŞMAN TAARRUZU: ${actorNation.name} ordusu (${moveTroops.toLocaleString('tr-TR')} asker) ${firstHopTerr.name} eyaletimize yürüyor!`
            );
          }

          actionsCount++;
          continue;
        }
      }
    }

    // Step 4: Wartime Naval Operations — Counter-Blockade Interception & Amphibious Coastal Landings
    if (navalMoveOwners.has(actorId)) continue;

    const actorCoastalList = coastalProvsByOwner.get(actorId);
    if (!actorCoastalList || actorCoastalList.length === 0) continue;

    const coastalStrongProvs = actorCoastalList
      .map((p) => nextTerritories[p.id])
      .filter(
        (p) =>
          p &&
          p.garrison >= (isPlayerWarAlly ? 2400 : 6500) &&
          !p.siege &&
          Boolean(p.centroid)
      )
      .sort((a, b) => b.garrison - a.garrison);
    if (coastalStrongProvs.length === 0) continue;

    const srcCoast = coastalStrongProvs[0];
    const navalSendRatio = isPlayerWarAlly
      ? 0.78
      : srcCoast.isCapital
      ? 0.45
      : 0.55;
    const navalTroops = Math.round(srcCoast.garrison * navalSendRatio);
    if (navalTroops < (isPlayerWarAlly ? 1600 : 3000)) continue;

    // 4A. Counter-Fleet: intercept a hostile SeaArmy blockading our coastline
    const hostileNearFleet = seaArmies
      .filter(
        (f) =>
          f.ownerId !== actorId &&
          actorEnemies.has(f.ownerId) &&
          navalTroops >= f.troops * 0.85 &&
          coastalStrongProvs.some(
            (cp) =>
              Math.hypot(
                f.coords[0] - cp.centroid[0],
                f.coords[1] - cp.centroid[1]
              ) <= 7.5
          )
      )
      .sort((a, b) => a.troops - b.troops)[0];

    if (hostileNearFleet) {
      const remainingGarrison = Math.max(2500, srcCoast.garrison - navalTroops);
      writeTerritory(srcCoast.id, {
        ...srcCoast,
        garrison: remainingGarrison,
        units: scaleUnitComp(
          srcCoast.units,
          remainingGarrison / Math.max(1, srcCoast.garrison)
        ),
      });
      recordNewMovement({
        id: `ai_naval_int_${nextTick}_${srcCoast.id}`,
        ownerId: actorId,
        fromTerritoryId: srcCoast.id,
        toTerritoryId: srcCoast.id,
        fromCoords: srcCoast.centroid,
        toCoords: hostileNearFleet.coords,
        targetSeaName: hostileNearFleet.name,
        isNaval: true,
        troops: navalTroops,
        units: scaleUnitComp(srcCoast.units, navalSendRatio),
        progress: 0,
        isAttack: true,
      });
      if (hostileNearFleet.ownerId === playerNationId) {
        playerAlerts.push(
          `DÜŞMAN DONANMASI: ${actorNation.name} filosu (${(navalTroops / 1000).toFixed(1)}B asker) ${hostileNearFleet.name} birliğimize saldırmak üzere denize açıldı!`
        );
      }
      actionsCount++;
      continue;
    }

    // 4B. Amphibious Assault: cross open water to invade a vulnerable PRIMARY enemy coastal province
    // Never sail across the world to attack distant undefended provinces of a secondary war ally!
    const hasPrimaryLandFront = frontlineProvs.some((p) =>
      p.neighbors.some((nbId) => {
        const nb = nextTerritories[nbId];
        return Boolean(nb && actorPrimaryEnemies.has(nb.ownerId));
      })
    );
    const maxAmphibRange = hasPrimaryLandFront ? 7.5 : 26;
    const coastalEnemyPool =
      primaryEnemyWarProvs.length > 0 ? actorPrimaryEnemies : actorEnemies;
    const candidateCoastalTargets: Territory[] = [];
    for (const enemyId of coastalEnemyPool) {
      const eCoast = coastalProvsByOwner.get(enemyId);
      if (!eCoast) continue;
      for (const rawT of eCoast) {
        const t = nextTerritories[rawT.id];
        if (!t || t.ownerId !== enemyId || !t.centroid) continue;
        if (targetedKeys.has(`${actorId}|${t.id}`)) continue;
        const dist = Math.hypot(
          srcCoast.centroid[0] - t.centroid[0],
          srcCoast.centroid[1] - t.centroid[1]
        );
        if (
          dist <= maxAmphibRange &&
          navalTroops >= Math.max(3000, t.garrison * 1.05)
        ) {
          candidateCoastalTargets.push(t);
        }
      }
    }
    candidateCoastalTargets.sort(
      (a, b) =>
        scoreEnemyTarget(b, srcCoast.centroid) -
        scoreEnemyTarget(a, srcCoast.centroid)
    );

    let amphibTarget: Territory | undefined;
    for (const t of candidateCoastalTargets) {
      if (
        canCachedSeaCross({
          fromCoords: srcCoast.centroid,
          toCoords: t.centroid,
          fromId: srcCoast.id,
          toId: t.id,
          moverNationId: actorId,
          territories: nextTerritories,
          nations: nextNations,
          relations: nextRelations,
          wars,
          navalFleets,
        })
      ) {
        amphibTarget = t;
        break;
      }
    }
    if (amphibTarget) {
      const remainingGarrison = Math.max(2500, srcCoast.garrison - navalTroops);
      writeTerritory(srcCoast.id, {
        ...srcCoast,
        garrison: remainingGarrison,
        units: scaleUnitComp(
          srcCoast.units,
          remainingGarrison / Math.max(1, srcCoast.garrison)
        ),
      });
      recordNewMovement({
        id: `ai_amphib_${nextTick}_${srcCoast.id}_${amphibTarget.id}`,
        ownerId: actorId,
        fromTerritoryId: srcCoast.id,
        toTerritoryId: amphibTarget.id,
        finalDestinationId: amphibTarget.id,
        fromCoords: srcCoast.centroid,
        isNaval: true,
        troops: navalTroops,
        units: scaleUnitComp(srcCoast.units, navalSendRatio),
        progress: 0,
        isAttack: true,
      });
      if (amphibTarget.ownerId === playerNationId) {
        playerAlerts.push(
          `AMFİBİ ÇIKARMA UYARISI: ${actorNation.name} donanması (${(navalTroops / 1000).toFixed(1)}B asker) ${amphibTarget.name} kıyımıza çıkarma başlattı!`
        );
        newsItems.push({
          title: `Amfibi Çıkarma: ${amphibTarget.name}`,
          description: `${actorNation.name} donanması ${srcCoast.name} limanından açılarak ${amphibTarget.name} kıyısına çıkarma harekatı başlattı.`,
          type: 'WAR',
        });
      }
      actionsCount++;
    }
  }

  if (
    actionsCount === 0 &&
    newMovements.length === 0 &&
    playerAlerts.length === 0 &&
    !relationsCloned &&
    !nationsCloned &&
    !territoriesCloned &&
    !incomingOffer
  ) {
    return null;
  }

  return {
    updatedTerritories: nextTerritories,
    updatedNations: nextNations,
    ...(relationsCloned ? { updatedRelations: nextRelations } : {}),
    ...(incomingOffer ? { incomingOffer } : {}),
    newMovements,
    newsItems,
    playerAlerts,
  };
}
