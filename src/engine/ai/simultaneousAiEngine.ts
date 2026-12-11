import {
  ActiveWar,
  ArmyMovement,
  CampaignDifficulty,
  DiplomaticRelation,
  EnemyPeaceDictateOffer,
  GameModeId,
  IncomingDiplomaticOffer,
  Nation,
  PostPeaceAssimilationPrompt,
  Territory,
  WarJustification,
  WorldNewsEvent,
} from '../../types/game';
import { AiAggressivenessLevel } from '../gameSettings';
import { resolveNationAiPersonality } from '../seasonSupplyAndAiProfile';
import { evaluateAiCivilizationFormation } from '../actions/formableCivilizations';
import {
  evaluateAiBorderOffensiveOrBuildup,
  evaluateAiDomesticGovernanceAndBuild,
  evaluateAiTechAndModernization,
} from './aiDomesticAndEconomy';
import {
  evaluateAiAllyExpulsion,
  evaluateAiDiplomacyAndOffers,
  evaluateAiOffensiveWarDeclaration,
} from './aiPeaceAndDiplomacy';
import { evaluateAiVsAiPeaceSettlement } from './aiPeaceSettlements';
import { AiTurnResult, seededShuffle } from './aiSharedUtils';
import { computeNavalBlockadedTerritoryIds } from '../core/combatAndNavalCalc';
import { invalidateDiplomaticPactCache, invalidateTerritoryQuotaCache } from '../diplomacy/diplomaticQuotas';

const EMPTY_STRING_SET: ReadonlySet<string> = new Set<string>();

export interface AiWorldIndex {
  ownedByNation: Map<string, Territory[]>;
  totalTroopsByNation: Map<string, number>;
  pressureByOwner: Map<string, { rebels: number; sieged: number }>;
  lostCoreOwners: Set<string>;
  coreHoldersByOwner: Map<string, Set<string>>;
  warParticipantSet: Set<string>;
  alliedNationSet: Set<string>;
  livingAiIds: string[];
}

/**
 * Builds an O(N_territories + N_movements + N_wars + N_relations) world index ONCE
 * so every living AI nation can evaluate strategic decisions simultaneously in a single pass.
 */
export function buildAiWorldIndex(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  humanSet: ReadonlySet<string>;
}): AiWorldIndex {
  const { nations, territories, relations, wars, movements, humanSet } = params;

  const ownedByNation = new Map<string, Territory[]>();
  const totalTroopsByNation = new Map<string, number>();
  const pressureByOwner = new Map<string, { rebels: number; sieged: number }>();
  const lostCoreOwners = new Set<string>();
  const coreHoldersByOwner = new Map<string, Set<string>>();

  for (const tid in territories) {
    const t = territories[tid];
    if (!t) continue;
    totalTroopsByNation.set(
      t.ownerId,
      (totalTroopsByNation.get(t.ownerId) || 0) + (t.garrison || 0)
    );
    if (!t.isOccupied) {
      let list = ownedByNation.get(t.ownerId);
      if (!list) {
        list = [];
        ownedByNation.set(t.ownerId, list);
      }
      list.push(t);
    }
    if (t.rebelHeld || (t.siege && t.siege.attackerId !== t.ownerId)) {
      const entry = pressureByOwner.get(t.ownerId) ?? { rebels: 0, sieged: 0 };
      if (t.rebelHeld) entry.rebels += 1;
      if (t.siege && t.siege.attackerId !== t.ownerId) entry.sieged += 1;
      pressureByOwner.set(t.ownerId, entry);
    }
    if (t.coreOwnerId && t.coreOwnerId !== t.ownerId) {
      lostCoreOwners.add(t.coreOwnerId);
      let holders = coreHoldersByOwner.get(t.coreOwnerId);
      if (!holders) {
        holders = new Set<string>();
        coreHoldersByOwner.set(t.coreOwnerId, holders);
      }
      holders.add(t.ownerId);
    }
  }

  for (const mv of movements) {
    if (!mv) continue;
    totalTroopsByNation.set(
      mv.ownerId,
      (totalTroopsByNation.get(mv.ownerId) || 0) + (mv.troops || 0)
    );
  }

  const warParticipantSet = new Set<string>();
  for (const w of wars) {
    if (w.attackerId) warParticipantSet.add(w.attackerId);
    if (w.defenderId) warParticipantSet.add(w.defenderId);
    for (const a of w.attackers) warParticipantSet.add(a);
    for (const d of w.defenders) warParticipantSet.add(d);
  }

  const alliedNationSet = new Set<string>();
  for (const rk in relations) {
    const rel = relations[rk];
    if (!rel) continue;
    if (rel.isAllied || rel.allianceType) {
      alliedNationSet.add(rel.nationA);
      alliedNationSet.add(rel.nationB);
    }
  }

  const livingAiIds: string[] = [];
  for (const id of Object.keys(nations)) {
    if (humanSet.has(id)) continue;
    const nat = nations[id];
    if (!nat || nat.isEliminated) continue;
    if ((ownedByNation.get(id)?.length ?? 0) === 0) continue;
    livingAiIds.push(id);
  }

  return {
    ownedByNation,
    totalTroopsByNation,
    pressureByOwner,
    lostCoreOwners,
    coreHoldersByOwner,
    warParticipantSet,
    alliedNationSet,
    livingAiIds,
  };
}

export interface SimultaneousAiBatchResult {
  updatedNations?: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
  updatedWars?: ActiveWar[];
  updatedRelations?: Record<string, DiplomaticRelation>;
  newMovements: ArmyMovement[];
  newWars: ActiveWar[];
  newWarJustifications: WarJustification[];
  newsItems: Array<{
    title: string;
    description: string;
    type: WorldNewsEvent['type'];
    diplomaticIncident?: WorldNewsEvent['diplomaticIncident'];
  }>;
  playerAlerts: string[];
  incomingOffers: IncomingDiplomaticOffer[];
  postPeaceAssimilationPrompt?: PostPeaceAssimilationPrompt;
  enemyWarJustificationAlertTarget?: WarJustification;
  pendingEnemyPeaceDictate?: EnemyPeaceDictateOffer;
  evaluatedActorCount: number;
}

/**
 * Evaluates strategic decisions for ALL living AI nations simultaneously in a single
 * indexed cycle, preventing 7-month per-nation waits while bounding war bursts and UI popups.
 */
/**
 * Ülke kimliğinden deterministik AI tur kovası üretir (0..count-1).
 * Hash kararlıdır: aynı ülke her zaman aynı kovada kalır, böylece bir ülke
 * `count` günde tam olarak bir kez değerlendirilir.
 */
export function stableAiTurnBucket(nationId: string, count: number): number {
  const buckets = Math.max(1, Math.floor(count));
  let hash = 2166136261;
  for (let i = 0; i < nationId.length; i++) {
    hash ^= nationId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % buckets;
}

export function evaluateSimultaneousAiTurnBatch(params: {
  nextTick: number;
  gameMode: GameModeId;
  playerNationId: string;
  humanNationIds?: string[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  aiAggressiveness: AiAggressivenessLevel;
  campaignDifficulty?: CampaignDifficulty;
  worldSeed?: number;
  warJustifications?: WarJustification[];
  hasActiveIncomingOffer?: boolean;
  /**
   * v1.7.10 — AI turunu günlere yayma (kare takılmalarını önleme).
   * Ülke sayısı yüksekken her gün ülkelerin yalnızca 1/`nationBucketCount`'u
   * değerlendirilir; her ülke yine `nationBucketCount` günde bir kez tur alır.
   * Verilmezse tüm ülkeler tek turda değerlendirilir (eski davranış).
   */
  nationBucketIndex?: number;
  nationBucketCount?: number;
}): SimultaneousAiBatchResult {
  const {
    nextTick,
    gameMode,
    playerNationId,
    humanNationIds,
    nations,
    territories,
    relations,
    wars,
    movements,
    aiAggressiveness,
    campaignDifficulty,
    worldSeed,
    warJustifications = [],
    hasActiveIncomingOffer = false,
    nationBucketIndex = 0,
    nationBucketCount = 1,
  } = params;

  const bucketCount = Math.max(1, Math.floor(nationBucketCount));
  const bucketIndex = ((Math.floor(nationBucketIndex) % bucketCount) + bucketCount) % bucketCount;

  const humanSet = new Set<string>(
    [playerNationId, ...(humanNationIds ?? [])].filter(Boolean)
  );

  const index = buildAiWorldIndex({
    nations,
    territories,
    relations,
    wars,
    movements,
    humanSet,
  });

  const result: SimultaneousAiBatchResult = {
    newMovements: [],
    newWars: [],
    newWarJustifications: [],
    newsItems: [],
    playerAlerts: [],
    incomingOffers: [],
    evaluatedActorCount: 0,
  };

  if (index.livingAiIds.length === 0) return result;

  const baseStep = Math.max(0, Math.floor(nextTick / 3));
  const shuffledActors = seededShuffle(
    index.livingAiIds,
    worldSeed ?? 1440,
    `ai_simul_${baseStep}`
  );
  // Kova dağıtımı ülke kimliğine göre sabittir: aynı ülke her zaman aynı kovada,
  // böylece her ülke tam olarak `bucketCount` günde bir tur alır.
  const actorOrder =
    bucketCount > 1
      ? shuffledActors.filter((id) => stableAiTurnBucket(id, bucketCount) === bucketIndex)
      : shuffledActors;

  let activeNations = nations;
  let nationsCloned = false;
  let activeTerrs = territories;
  let terrsCloned = false;
  let activeRelations = relations;
  let relationsCloned = false;
  let activeWars = wars;
  let warsCloned = false;

  const activeJustifications = [...warJustifications];
  const livingAiCount = index.livingAiIds.length;

  const ensureNationsCloned = () => { if (!nationsCloned) { activeNations = { ...activeNations }; nationsCloned = true; } };
  const ensureTerrsCloned = () => { if (!terrsCloned) { activeTerrs = { ...activeTerrs }; terrsCloned = true; } };
  const ensureRelationsCloned = () => { if (!relationsCloned) { activeRelations = { ...activeRelations }; relationsCloned = true; } };
  const ensureWarsCloned = () => { if (!warsCloned) { activeWars = [...activeWars]; warsCloned = true; } };

  const applyNationPatch = (updated?: Record<string, Nation>) => {
    if (!updated) return;
    ensureNationsCloned();
    for (const k of Object.keys(updated)) { if (updated[k] !== activeNations[k]) activeNations[k] = updated[k]; }
  };
  const applyTerrPatch = (updated?: Record<string, Territory>) => {
    if (!updated) return;
    ensureTerrsCloned();
    for (const k of Object.keys(updated)) { if (updated[k] !== activeTerrs[k]) activeTerrs[k] = updated[k]; }
  };
  const applyRelationPatch = (updated?: Record<string, DiplomaticRelation>) => {
    if (!updated) return;
    ensureRelationsCloned();
    let pactFlagsChanged = false;
    for (const k of Object.keys(updated)) {
      const prev = activeRelations[k];
      const next = updated[k];
      if (next !== prev) {
        if (!prev || prev.isAllied !== next.isAllied || prev.allianceType !== next.allianceType ||
            prev.hasTradeAgreement !== next.hasTradeAgreement || prev.hasNonAggression !== next.hasNonAggression) {
          pactFlagsChanged = true;
        }
        activeRelations[k] = next;
      }
    }
    if (pactFlagsChanged) invalidateDiplomaticPactCache(activeRelations);
  };
  const recordTurnOutputs = (res: AiTurnResult) => {
    if (res.newsItem) result.newsItems.push(res.newsItem);
    if (res.playerAlert) result.playerAlerts.push(res.playerAlert);
    if (res.incomingOffer) result.incomingOffers.push(res.incomingOffer);
    if (res.newMovement) result.newMovements.push(res.newMovement);
    if (res.postPeaceAssimilationPrompt) {
      result.postPeaceAssimilationPrompt = res.postPeaceAssimilationPrompt;
    }
    if (res.startWarJustification) {
      const j = res.startWarJustification;
      if (
        !activeJustifications.some(
          (ex) => ex.attackerId === j.attackerId && ex.targetNationId === j.targetNationId
        )
      ) {
        activeJustifications.push(j);
        result.newWarJustifications.push(j);
      }
    }
    if (res.newWar) {
      ensureWarsCloned();
      activeWars.push(res.newWar);
      result.newWars.push(res.newWar);
      index.warParticipantSet.add(res.newWar.attackerId);
      index.warParticipantSet.add(res.newWar.defenderId);
      for (const a of res.newWar.attackers) index.warParticipantSet.add(a);
      for (const d of res.newWar.defenders) index.warParticipantSet.add(d);
    }
  };

  const maxNewWarsPerCycle =
    aiAggressiveness === 'PASSIVE'
      ? nextTick % 9 === 0
        ? 1
        : 0
      : aiAggressiveness === 'NORMAL'
      ? nextTick % 6 === 0
        ? 1
        : 0
      : aiAggressiveness === 'REALISTIC'
      ? nextTick % 4 === 0
        ? 1
        : 0
      : aiAggressiveness === 'AGGRESSIVE'
      ? 1
      : 2;
  // Kovalı çalışmada tur daha sık tetiklendiği için yığın başına yürüyüş bütçesi
  // bölünür; 3 günde bir toplam 8 yürüyüş kuralı korunur.
  const maxStagingMovesPerCycle = Math.max(1, Math.ceil(8 / bucketCount));
  let newWarsStartedThisCycle = 0;
  let stagingMovesThisCycle = 0;
  let offerBlockedForCycle = hasActiveIncomingOffer;
  const batchBlockadedPortIds = computeNavalBlockadedTerritoryIds(
    activeTerrs,
    activeWars
  );

  for (let i = 0; i < actorOrder.length; i++) {
    const actorId = actorOrder[i];
    let actorNation = activeNations[actorId];
    if (!actorNation || actorNation.isEliminated) continue;

    // Refresh actor's live owned non-occupied provinces lazily from activeTerrs
    const rawOwned = index.ownedByNation.get(actorId);
    if (!rawOwned || rawOwned.length === 0) continue;
    const ownedProvinces: Territory[] = [];
    for (const cached of rawOwned) {
      const live = activeTerrs[cached.id];
      if (live && live.ownerId === actorId && !live.isOccupied) {
        ownedProvinces.push(live);
      }
    }
    if (ownedProvinces.length === 0) continue;

    result.evaluatedActorCount += 1;
    let actorInAnyWar = index.warParticipantSet.has(actorId);

    // 0. AI-vs-AI Peace Settlements (only invoke when actor is actively at war)
    if (actorInAnyWar) {
      const peaceResult = evaluateAiVsAiPeaceSettlement({
        actorId,
        playerNationId,
        nextTick,
        nations: activeNations,
        territories: activeTerrs,
        relations: activeRelations,
        wars: activeWars,
        gameMode,
        campaignDifficulty,
        aiAggressiveness,
      });
      if (peaceResult) {
        applyNationPatch(peaceResult.updatedNations);
        applyTerrPatch(peaceResult.updatedTerritories);
        applyRelationPatch(peaceResult.updatedRelations);
        if (peaceResult.updatedWars) {
          ensureWarsCloned();
          activeWars = peaceResult.updatedWars;
          // Refresh war participant set & owned index after territorial transfers
          index.warParticipantSet.clear();
          for (const w of activeWars) {
            if (w.attackerId) index.warParticipantSet.add(w.attackerId);
            if (w.defenderId) index.warParticipantSet.add(w.defenderId);
            for (const a of w.attackers) index.warParticipantSet.add(a);
            for (const d of w.defenders) index.warParticipantSet.add(d);
          }
          if (peaceResult.updatedTerritories) {
            invalidateTerritoryQuotaCache(activeTerrs);
            index.ownedByNation.clear();
            for (const t of Object.values(activeTerrs)) {
              if (!t || t.isOccupied) continue;
              let list = index.ownedByNation.get(t.ownerId);
              if (!list) {
                list = [];
                index.ownedByNation.set(t.ownerId, list);
              }
              list.push(t);
            }
          }
        }
        recordTurnOutputs(peaceResult);
        continue;
      }
    }

    const actorPersonality = resolveNationAiPersonality(
      actorNation,
      activeTerrs,
      index.lostCoreOwners
    );

    // 1. Tech Progression & Army Modernization
    const techStep = evaluateAiTechAndModernization({
      actorId,
      actorNation,
      nations: activeNations,
      wars: activeWars,
      gameMode,
      aiAggressiveness,
      campaignDifficulty,
      actorPersonality,
      tick: nextTick,
    });
    actorNation = techStep.actorNation;
    applyNationPatch(techStep.updatedNations);

    // 1b. AI Formable Civilization Formation
    if (!actorInAnyWar) {
      const formableStep = evaluateAiCivilizationFormation({
        actorId,
        actorNation,
        nations: activeNations,
        territories: activeTerrs,
        wars: activeWars,
        tick: nextTick,
        gameMode,
        ownedProvinceCount: ownedProvinces.length,
        isAtPeace: true,
      });
      if (formableStep.formed) {
        applyNationPatch(formableStep.updatedNations);
        applyTerrPatch(formableStep.updatedTerritories);
        if (formableStep.newsEvent) {
          result.newsItems.push(formableStep.newsEvent);
        }
        continue;
      }
    }

    // 2. Domestic Governance, Peacetime Economy & Border Levies
    const domesticStep = evaluateAiDomesticGovernanceAndBuild({
      actorId,
      actorNation,
      ownedProvinces,
      nations: activeNations,
      territories: activeTerrs,
      relations: activeRelations,
      wars: activeWars,
      nextTick,
      stepIndex: baseStep * Math.max(1, livingAiCount) + i,
      gameMode,
      aiAggressiveness,
      campaignDifficulty,
      actorPersonality,
      actorInAnyWar,
      precomputedBlockadedIds: batchBlockadedPortIds,
      precomputedTotalActiveTroops: index.totalTroopsByNation.get(actorId) || 0,
      territoryPatchOnly: true,
    });
    actorNation = domesticStep.actorNation;
    applyNationPatch(domesticStep.updatedNations);
    applyTerrPatch(domesticStep.updatedTerritories);

    // 3 & 4. Tactical Border War Offensives & Reserve Redeployment
    if (actorInAnyWar || stagingMovesThisCycle < maxStagingMovesPerCycle) {
      const maneuverResult = evaluateAiBorderOffensiveOrBuildup({
        actorId,
        actorNation,
        playerNationId,
        ownedProvinces,
        activeTerrs,
        nations: activeNations,
        relations: activeRelations,
        wars: activeWars,
        nextTick,
        actorPersonality,
        actorInAnyWar,
        aiAggressiveness,
        campaignDifficulty,
        territoryPatchOnly: true,
      });
      if (maneuverResult) {
        applyNationPatch(maneuverResult.updatedNations);
        applyTerrPatch(maneuverResult.updatedTerritories);
        if (maneuverResult.newMovement) {
          result.newMovements.push(maneuverResult.newMovement);
          if (!maneuverResult.newMovement.isAttack) {
            stagingMovesThisCycle += 1;
          }
        }
        if (maneuverResult.newsItem) result.newsItems.push(maneuverResult.newsItem);
        if (maneuverResult.playerAlert) {
          result.playerAlerts.push(maneuverResult.playerAlert);
        }
      }
    }

    // 4A. Alliance Discipline (only check nations that actually have allies)
    if (index.alliedNationSet.has(actorId)) {
      const expulsionStep = evaluateAiAllyExpulsion({
        actorId,
        actorNation,
        playerNationId,
        activeTerrs,
        nations: activeNations,
        relations: activeRelations,
        wars: activeWars,
        nextTick,
      });
      if (expulsionStep) {
        applyRelationPatch(expulsionStep.updatedRelations);
        applyTerrPatch(expulsionStep.updatedTerritories);
        if (expulsionStep.updatedWars) {
          ensureWarsCloned();
          activeWars = expulsionStep.updatedWars;
          index.warParticipantSet.clear();
          for (const w of activeWars) {
            if (w.attackerId) index.warParticipantSet.add(w.attackerId);
            if (w.defenderId) index.warParticipantSet.add(w.defenderId);
            for (const a of w.attackers) index.warParticipantSet.add(a);
            for (const d of w.defenders) index.warParticipantSet.add(d);
          }
        }
        if (expulsionStep.newsItem) result.newsItems.push(expulsionStep.newsItem);
        if (expulsionStep.playerAlert) {
          result.playerAlerts.push(expulsionStep.playerAlert);
        }
        continue;
      }
    }

    // 4B. Proactive Peacetime Diplomacy & Live Offers
    if (!actorInAnyWar) {
      const diploStep = evaluateAiDiplomacyAndOffers({
        actorId,
        actorNation,
        playerNationId,
        ownedProvinces,
        activeTerrs,
        nations: activeNations,
        relations: activeRelations,
        wars: activeWars,
        movements,
        nextTick,
        stepIndex: baseStep + i,
        gameMode,
        actorPersonality,
        hasActiveIncomingOffer: offerBlockedForCycle,
        worldSeed,
        aiAggressiveness,
        campaignDifficulty,
        precomputedTotalTroopsByNation: index.totalTroopsByNation,
        precomputedCoreHoldersForActor: index.coreHoldersByOwner.get(actorId) ?? EMPTY_STRING_SET,
        relationPatchOnly: true,
      });
      if (diploStep.updatedNation) {
        applyNationPatch({ [actorId]: diploStep.updatedNation });
        actorNation = diploStep.updatedNation;
      }
      applyRelationPatch(diploStep.updatedRelations);
      if (diploStep.diploNewsItem) result.newsItems.push(diploStep.diploNewsItem);
      if (diploStep.incomingOffer) {
        result.incomingOffers.push(diploStep.incomingOffer);
        offerBlockedForCycle = true;
      }
    }

    // 5. Coalition-Aware Offensive War Declaration
    actorInAnyWar = index.warParticipantSet.has(actorId);
    if (!actorInAnyWar && newWarsStartedThisCycle < maxNewWarsPerCycle) {
      const warDeclResult = evaluateAiOffensiveWarDeclaration({
        actorId,
        actorNation,
        playerNationId,
        humanNationIds,
        ownedProvinces,
        activeTerrs,
        nations: activeNations,
        relations: activeRelations,
        wars: activeWars,
        movements,
        nextTick,
        aiAggressiveness,
        campaignDifficulty,
        actorPersonality,
        actorInAnyWar,
        worldSeed,
        warJustifications: activeJustifications,
        precomputedTotalTroopsByNation: index.totalTroopsByNation,
        precomputedPressureByOwner: index.pressureByOwner,
        precomputedLivingAiNationCount: livingAiCount,
      });
      if (warDeclResult) {
        applyNationPatch(warDeclResult.updatedNations);
        applyTerrPatch(warDeclResult.updatedTerritories);
        applyRelationPatch(warDeclResult.updatedRelations);
        recordTurnOutputs(warDeclResult);
        if (warDeclResult.newWar) newWarsStartedThisCycle += 1;
      }
    }
  }
  if (nationsCloned) result.updatedNations = activeNations;
  if (terrsCloned) result.updatedTerritories = activeTerrs;
  if (relationsCloned) result.updatedRelations = activeRelations;
  if (warsCloned) result.updatedWars = activeWars;
  return result;
}
