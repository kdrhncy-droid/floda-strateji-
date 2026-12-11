import {
  ActiveWar,
  AiPersonality,
  ArmyMovement,
  CampaignDifficulty,
  DiplomaticRelation,
  GameModeId,
  IncomingDiplomaticOffer,
  Nation,
  Territory,
  WarJustification,
} from '../../types/game';
import { WAR_DECLARATION_BASE_AE } from '../core/diplomacyHelpers';
import { adjustAggressiveExpansionGain } from '../core/riseAndAssimilationHelpers';
import {
  applyRealisticWarDeclarationFallout,
  getRealisticGeopoliticsModifiers,
} from '../realisticGeopolitics';
import { canStartWarJustification, computeJustificationDurationDays } from '../warJustificationEngine';
import { AiAggressivenessLevel } from '../gameSettings';
import { computeCivilizationLegacyModifiers } from '../civilizationLegacyEngine';
import {
  ALLIANCE_DURATION_TICKS,
  BROKEN_ALLIANCE_TRUCE_TICKS,
  computeNationDiplomaticQuotas,
  countActiveDiplomaticPacts,
  evaluatePactGeopoliticalAcceptance,
} from '../diplomaticRealismEngine';
import { evacuateInvalidStationedArmies } from '../core/stationedArmyHelpers';
import { settleRemainingWarOccupationsAndSieges } from '../actions/peaceSettlementHelpers';
import {
  aiCanSignNonAggression,
  hasNonAggressionCapacity,
} from '../actions/diplomacy/pactCapacityRules';
import { AI_PERSONALITY_META } from '../seasonSupplyAndAiProfile';
import {
  getEmbargoingNationIds,
  getOrCreateRelation,
  isAtWar,
  resolveWarParticipants,
} from '../simulationEngine';
import { relationKey } from '../worldBuilder';
import {
  AiTurnResult,
  AllianceCompatibilityResult,
  computeRealmTotalTroops,
  seededHash,
  seededShuffle,
} from './aiSharedUtils';

/**
 * Scores geopolitical alliance compatibility between two nations and enforces
 * hard diplomatic guardrails (no allying with war enemies, embargoers,
 * vassals, or allies of our active war enemies).
 */
export function computeAllianceCompatibilityScore(params: {
  actor: Nation;
  peer: Nation;
  rel: DiplomaticRelation;
  wars: ActiveWar[];
  relations: Record<string, DiplomaticRelation>;
  nations: Record<string, Nation>;
  gameMode: GameModeId;
  threatNeighborIds: string[];
  actorPersonality?: string;
  isDirectNeighbor?: boolean;
  peerOwnsActorCore?: boolean;
}): AllianceCompatibilityResult {
  const {
    actor,
    peer,
    rel,
    wars,
    relations,
    nations,
    gameMode,
    threatNeighborIds,
    actorPersonality,
    isDirectNeighbor = false,
    peerOwnsActorCore = false,
  } = params;

  const zeroBlocked: AllianceCompatibilityResult = {
    blocked: true,
    score: -100,
    sharesCommonWarEnemy: false,
    sharesCommonThreat: false,
  };

  if (
    !actor ||
    !peer ||
    actor.id === peer.id ||
    actor.isEliminated ||
    peer.isEliminated
  ) {
    return zeroBlocked;
  }

  // Hard guardrails: active war, embargo, vassalage, or deep hatred
  if (isAtWar(wars, actor.id, peer.id)) return zeroBlocked;
  if (rel.hasEmbargo || getEmbargoingNationIds(rel).length > 0) {
    return zeroBlocked;
  }
  if (actor.vassalOf || peer.vassalOf) return zeroBlocked;
  if (rel.score <= -25) return zeroBlocked;

  // Never ally with a nation that is allied to one of our active war enemies (or vice versa)
  const actorEnemies = new Set<string>();
  const peerEnemies = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(actor.id)) {
      w.defenders.forEach((id) => actorEnemies.add(id));
    } else if (w.defenders.includes(actor.id)) {
      w.attackers.forEach((id) => actorEnemies.add(id));
    }
    if (w.attackers.includes(peer.id)) {
      w.defenders.forEach((id) => peerEnemies.add(id));
    } else if (w.defenders.includes(peer.id)) {
      w.attackers.forEach((id) => peerEnemies.add(id));
    }
  }

  for (const enemyId of actorEnemies) {
    const peerRelToEnemy = getOrCreateRelation(relations, peer.id, enemyId);
    if (peerRelToEnemy.isAllied || Boolean(peerRelToEnemy.allianceType)) {
      return zeroBlocked;
    }
  }
  for (const enemyId of peerEnemies) {
    const actorRelToEnemy = getOrCreateRelation(relations, actor.id, enemyId);
    if (actorRelToEnemy.isAllied || Boolean(actorRelToEnemy.allianceType)) {
      return zeroBlocked;
    }
  }

  let sharesCommonWarEnemy = false;
  for (const enemyId of actorEnemies) {
    if (peerEnemies.has(enemyId)) {
      sharesCommonWarEnemy = true;
      break;
    }
  }

  const sharesCommonThreat = threatNeighborIds.some((threatId) => {
    if (threatId === peer.id) return false;
    const peerRelToThreat = getOrCreateRelation(relations, peer.id, threatId);
    return (
      peerRelToThreat.score <= -15 ||
      (nations[threatId]?.aggressiveExpansion ?? 0) >= 35
    );
  });

  const actorLegDip = computeCivilizationLegacyModifiers(actor).diplomaticAcceptanceBonus;
  let score = rel.score * 0.75 + actorLegDip;
  if (sharesCommonWarEnemy) score += 32;
  if (sharesCommonThreat) score += 20;

  // Shared faith (stronger in 1440 historical era)
  if (actor.stateReligion && peer.stateReligion) {
    if (actor.stateReligion === peer.stateReligion) {
      score += gameMode === 'EMPIRES_1440' ? 12 : 4;
    } else if (gameMode === 'EMPIRES_1440') {
      score -= 6;
    }
  }

  // Ideology alignment (stronger in 2026 modern era)
  if (actor.ideology === peer.ideology) {
    score += gameMode !== 'EMPIRES_1440' ? 10 : 5;
  } else if (
    (actor.ideology === 'DEMOCRACY' &&
      (peer.ideology === 'AUTHORITARIAN' ||
        peer.ideology === 'MILITARY_JUNTA')) ||
    ((actor.ideology === 'AUTHORITARIAN' ||
      actor.ideology === 'MILITARY_JUNTA') &&
      peer.ideology === 'DEMOCRACY')
  ) {
    score -= 8;
  }

  // Existing diplomatic warmth & trust
  if (rel.hasTradeAgreement) score += 8;
  if (rel.hasNonAggression) score += 8;
  if (rel.hasMilitaryAccess) score += 4;

  // Aggressive expansion deterrence
  if ((peer.aggressiveExpansion || 0) >= 45) score -= 28;
  else if ((peer.aggressiveExpansion || 0) >= 30) score -= 14;

  // Border ambition / revanchist friction
  if (peerOwnsActorCore) score -= 24;
  if (
    isDirectNeighbor &&
    (actorPersonality === 'CONQUEROR' || actorPersonality === 'REVANCHIST') &&
    !sharesCommonThreat
  ) {
    score -= 8;
  }

  return {
    blocked: false,
    score: Math.round(score),
    sharesCommonWarEnemy,
    sharesCommonThreat,
  };
}

/**
 * Step 4B: Proactive AI-to-AI diplomacy, border friction, embargoes, and AI-to-Player live offers.
 */
export function evaluateAiDiplomacyAndOffers(params: {
  actorId: string;
  actorNation: Nation;
  playerNationId: string;
  ownedProvinces: Territory[];
  activeTerrs: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  nextTick: number;
  stepIndex: number;
  gameMode: GameModeId;
  actorPersonality: AiPersonality;
  hasActiveIncomingOffer: boolean;
  worldSeed?: number;
  aiAggressiveness?: AiAggressivenessLevel;
  campaignDifficulty?: CampaignDifficulty;
  precomputedTotalTroopsByNation?: ReadonlyMap<string, number>;
  precomputedCoreHoldersForActor?: ReadonlySet<string>;
  relationPatchOnly?: boolean;
}): {
  updatedRelations?: Record<string, DiplomaticRelation>;
  diploNewsItem?: AiTurnResult['newsItem'];
  incomingOffer?: IncomingDiplomaticOffer;
  updatedNation?: Nation;
} {
  const {
    actorId,
    actorNation,
    playerNationId,
    ownedProvinces,
    activeTerrs,
    nations,
    relations,
    wars,
    movements,
    nextTick,
    stepIndex,
    gameMode,
    actorPersonality,
    hasActiveIncomingOffer,
    worldSeed,
    precomputedTotalTroopsByNation,
    precomputedCoreHoldersForActor,
    relationPatchOnly = false,
  } = params;
  const realisticMods = getRealisticGeopoliticsModifiers(
    params.campaignDifficulty,
    params.aiAggressiveness
  );

  const makeRelUpdate = (key: string, nextRel: DiplomaticRelation): Record<string, DiplomaticRelation> =>
    relationPatchOnly ? { [key]: nextRel } : { ...relations, [key]: nextRel };
  const personalityMeta = AI_PERSONALITY_META[actorPersonality];
  let updatedRelations: Record<string, DiplomaticRelation> | undefined;
  let diploNewsItem: AiTurnResult['newsItem'] | undefined;
  let updatedNation: Nation | undefined;
  let incomingOffer: IncomingDiplomaticOffer | undefined;

  const neighborIds = new Set<string>();
  const regionalIds = new Set<string>();
  for (const p of ownedProvinces) {
    for (const nId of p.neighbors) {
      const nbTerr = activeTerrs[nId];
      const nbOwner = nbTerr?.ownerId;
      if (nbOwner && nbOwner !== actorId) {
        neighborIds.add(nbOwner);
        for (const hop2Id of nbTerr.neighbors) {
          const hop2Owner = activeTerrs[hop2Id]?.ownerId;
          if (hop2Owner && hop2Owner !== actorId && !neighborIds.has(hop2Owner)) {
            regionalIds.add(hop2Owner);
          }
        }
      }
    }
  }

  const actorTotalTroops =
    precomputedTotalTroopsByNation?.get(actorId) ??
    computeRealmTotalTroops(actorId, activeTerrs, movements);
  const threatNeighborIds = Array.from(neighborIds).filter((nId) => {
    const nbNat = nations[nId];
    if (!nbNat || nbNat.isEliminated) return false;
    const nbTroops =
      precomputedTotalTroopsByNation?.get(nId) ??
      computeRealmTotalTroops(nId, activeTerrs, movements);
    const nbRel = getOrCreateRelation(relations, actorId, nId);
    return (
      !nbRel.isAllied &&
      (nbNat.aggressiveExpansion >= 30 ||
        nbTroops >= actorTotalTroops * 1.25 ||
        nbRel.score <= -25)
    );
  });
  const hasStrongerOrHighAeNeighbor = threatNeighborIds.length > 0;

  const actorQuotas = computeNationDiplomaticQuotas(actorNation, activeTerrs);
  const actorPactCounts = countActiveDiplomaticPacts(actorId, nations, relations);
  const actorAllianceCount = actorPactCounts.activeAlliances;

  // 4B-1: Direct Neighbors + Regional Peers (Smart Compatibility, Warming, Pacts & Coalitions)
  const rawAiPeers = Array.from(
    new Set([...Array.from(neighborIds), ...Array.from(regionalIds)])
  ).filter(
    (id) => id !== playerNationId && nations[id] && !nations[id].isEliminated
  );
  const aiPeers =
    worldSeed !== undefined
      ? seededShuffle(rawAiPeers, worldSeed, `peers_${nextTick}_${actorId}`)
      : rawAiPeers;

  let peersHoldingActorCore: ReadonlySet<string>;
  if (precomputedCoreHoldersForActor) {
    peersHoldingActorCore = precomputedCoreHoldersForActor;
  } else {
    const set = new Set<string>();
    for (const t of Object.values(activeTerrs)) {
      if (t && t.coreOwnerId === actorId && t.ownerId !== actorId) {
        set.add(t.ownerId);
      }
    }
    peersHoldingActorCore = set;
  }

  for (const peerId of aiPeers) {
    const peer = nations[peerId];
    if (!peer || isAtWar(wars, actorId, peerId)) continue;

    const rel = getOrCreateRelation(relations, actorId, peerId);
    const rKey = relationKey(actorId, peerId);
    const compat = computeAllianceCompatibilityScore({
      actor: actorNation,
      peer,
      rel,
      wars,
      relations,
      nations,
      gameMode,
      threatNeighborIds,
      actorPersonality,
      isDirectNeighbor: neighborIds.has(peerId),
      peerOwnsActorCore: peersHoldingActorCore.has(peerId),
    });

    // Skip the costly geography and quota checks when this pair cannot form a
    // defensive pact anyway. These checks are pure and the decision is unchanged.
    const allianceCandidate =
      !compat.blocked &&
      !rel.isAllied &&
      !rel.allianceType &&
      (hasStrongerOrHighAeNeighbor ||
        compat.sharesCommonThreat ||
        compat.sharesCommonWarEnemy) &&
      (compat.score >= 28 ||
        (compat.sharesCommonThreat && rel.score >= 15) ||
        rel.score >= 25);
    const allianceReady =
      allianceCandidate &&
      evaluatePactGeopoliticalAcceptance({
        pactKind: 'DEFENSIVE_PACT',
        actor: actorNation,
        peer,
        rel,
        nations,
        territories: activeTerrs,
        relations,
        wars,
        gameMode,
      }).allowed;

    if (allianceReady) {
      updatedRelations = makeRelUpdate(rKey, {
        ...rel, score: Math.min(100, rel.score + 15), isAllied: true,
        allianceType: 'DEFENSIVE', allianceExpiresAtTick: nextTick + ALLIANCE_DURATION_TICKS,
        hasNonAggression: true, hasMilitaryAccess: true,
      });
      diploNewsItem = {
        title: `Bölgesel Savunma Paktı: ${actorNation.name} & ${peer.name}`,
        description: compat.sharesCommonWarEnemy
          ? `${actorNation.name} ve ${peer.name}, ortak savaş düşmanlarına karşı 5 yıllık savunma paktı kurdu.`
          : compat.sharesCommonThreat
          ? `${actorNation.name} ve ${peer.name}, ortak bölgesel tehditlere karşı 5 yıllık savunma paktı kurdu.`
          : `${actorNation.name} ve ${peer.name}, bölgesel güç dengesini korumak amacıyla 5 yıllık ortak savunma paktı imzaladı.`,
        type: 'COALITION',
      };
      break;
    }

    // 1B) Upgrade strong Defensive Pact to Offensive Coalition when interests align
    if (
      !compat.blocked &&
      rel.allianceType === 'DEFENSIVE' &&
      rel.score >= 45 &&
      (compat.sharesCommonThreat ||
        compat.sharesCommonWarEnemy ||
        actorPersonality === 'CONQUEROR' ||
        actorPersonality === 'REVANCHIST') &&
      (worldSeed === undefined ||
        seededHash(worldSeed, `off_upg_${nextTick}_${actorId}_${peerId}`) <
          0.45)
    ) {
      updatedRelations = makeRelUpdate(rKey, {
        ...rel, score: Math.min(100, rel.score + 8), isAllied: true,
        allianceType: 'OFFENSIVE', allianceExpiresAtTick: nextTick + ALLIANCE_DURATION_TICKS,
        hasMilitaryAccess: true,
      });
      diploNewsItem = {
        title: `Saldırı Koalisyonu: ${actorNation.name} & ${peer.name}`,
        description: `${actorNation.name} ile ${peer.name}, mevcut savunma paktını 5 yıllık ortak taarruz ittifakına yükseltti.`,
        type: 'COALITION',
      };
      break;
    }

    // 2) Sign Trade Agreement between peaceful non-hostile peers within trade quotas
    if (
      !compat.blocked &&
      !rel.hasTradeAgreement &&
      !rel.hasEmbargo &&
      actorPactCounts.activeTradePacts < actorQuotas.maxTradePacts &&
      rel.score >= (actorPersonality === 'MERCHANT' ? 0 : 6) &&
      countActiveDiplomaticPacts(peerId, nations, relations).activeTradePacts <
        computeNationDiplomaticQuotas(peer, activeTerrs).maxTradePacts
    ) {
      updatedRelations = makeRelUpdate(rKey, { ...rel, score: Math.min(100, rel.score + 8), hasTradeAgreement: true });
      break;
    }

    // 3) Sign Non-Aggression Pact between peaceful neighbors of comparable strength
    if (
      !compat.blocked &&
      neighborIds.has(peerId) &&
      !rel.hasNonAggression &&
      !rel.isAllied &&
      rel.score >= 10
    ) {
      const peerTroops =
        precomputedTotalTroopsByNation?.get(peerId) ??
        computeRealmTotalTroops(peerId, activeTerrs, movements);
      if (
        peerTroops >= actorTotalTroops * 0.7 &&
        peerTroops <= actorTotalTroops * 1.45 &&
        aiCanSignNonAggression(actorNation, peer, nations, activeTerrs, relations)
      ) {
        updatedRelations = makeRelUpdate(rKey, { ...rel, score: Math.min(100, rel.score + 6), hasNonAggression: true });
        break;
      }
    }

    // 4) Organic Diplomatic Warming: compatible peers gradually warm relations so natural alliances emerge
    if (
      !compat.blocked &&
      !rel.isAllied &&
      rel.score < 32 &&
      (compat.score >= 12 ||
        compat.sharesCommonThreat ||
        compat.sharesCommonWarEnemy) &&
      (worldSeed === undefined ||
        seededHash(worldSeed, `warm_${nextTick}_${actorId}_${peerId}`) < 0.42)
    ) {
      updatedRelations = makeRelUpdate(rKey, { ...rel, score: Math.min(100, rel.score + 1) });
      break;
    }
  }

  // A much weaker neighbour may cautiously seek accommodation, but never ends
  // a war or overrides treaties; the same relation is still free to deteriorate.
  if (!updatedRelations && worldSeed !== undefined && nextTick >= 12 &&
      seededHash(worldSeed, `appease_gate_${nextTick}_${actorId}`) < 0.2) {
    const stronger = Array.from(neighborIds).find((id) => {
      const peer = nations[id];
      const rel = getOrCreateRelation(relations, actorId, id);
      const strength = precomputedTotalTroopsByNation?.get(id) ?? computeRealmTotalTroops(id, activeTerrs, movements);
      return peer && !peer.isEliminated && !isAtWar(wars, actorId, id) &&
        rel.score < 0 && strength >= Math.max(5000, actorTotalTroops * 3);
    });
    if (stronger) {
      const key = relationKey(actorId, stronger);
      const rel = getOrCreateRelation(relations, actorId, stronger);
      updatedRelations = makeRelUpdate(key, { ...rel, score: Math.min(0, rel.score + 1) });
    }
  }

  // 4B-1C: Organic Border Friction (living world rivalries emerge dynamically across campaigns)
  if (
    !updatedRelations &&
    worldSeed !== undefined &&
    nextTick >= 12 &&
    (actorPersonality === 'CONQUEROR' ||
      actorPersonality === 'REVANCHIST' ||
      seededHash(worldSeed, `fric_roll_${nextTick}_${actorId}`) < 0.22)
  ) {
    const frictionCandidates = seededShuffle(
      Array.from(neighborIds).filter((nId) => {
        const nb = nations[nId];
        if (
          !nb ||
          nb.isEliminated ||
          nb.vassalOf === actorId ||
          actorNation.vassalOf === nId
        ) {
          return false;
        }
        const rel = getOrCreateRelation(relations, actorId, nId);
        return (
          !rel.isAllied &&
          !rel.allianceType &&
          !rel.hasNonAggression &&
          rel.truceUntilTick <= nextTick &&
          rel.score > -45 &&
          rel.score < 20
        );
      }),
      worldSeed,
      `fric_${nextTick}_${actorId}`
    );
    const frictionTargetId = frictionCandidates[0];
    if (
      frictionTargetId &&
      seededHash(worldSeed, `fric_exec_${nextTick}_${actorId}_${frictionTargetId}`) <
        0.35
    ) {
      const rel = getOrCreateRelation(relations, actorId, frictionTargetId);
      const rKey = relationKey(actorId, frictionTargetId);
      // Rare explicit insult rather than an extra event/action: pay the same
      // diplomacy cost and apply the same relation penalty as the player action.
      const lastInsult = actorNation.lastInsultTickByNation?.[frictionTargetId];
      const isInsult = frictionTargetId === playerNationId &&
        (actorNation.diplomacyPoints ?? 0) >= 10 &&
        (lastInsult === undefined || nextTick - lastInsult >= 180) &&
        seededHash(worldSeed, `fric_insult_${nextTick}_${actorId}`) < 0.12;
      const shouldReportRelationDamage =
        !isInsult &&
        frictionTargetId === playerNationId &&
        (lastInsult === undefined || nextTick - lastInsult >= 180);
      if (isInsult || shouldReportRelationDamage) {
        updatedNation = {
          ...actorNation,
          ...(isInsult
            ? {
                diplomacyPoints: (actorNation.diplomacyPoints ?? 0) - 10,
                prestige: Math.min(100, Number(((actorNation.prestige ?? 10) + 1).toFixed(1))),
              }
            : {}),
          lastInsultTickByNation: { ...actorNation.lastInsultTickByNation, [frictionTargetId]: nextTick },
        };
      }
      const newScore = Math.max(-100, rel.score - (isInsult ? 30 : 1));
      const lockDays = isInsult ? 180 : 120;
      const shouldLockImprove =
        frictionTargetId === playerNationId &&
        (isInsult || shouldReportRelationDamage);
      const nextImproveLockUntil = shouldLockImprove
        ? Math.max(rel.improveLockedUntilTick ?? 0, nextTick + lockDays)
        : rel.improveLockedUntilTick;
      updatedRelations = makeRelUpdate(rKey, {
        ...rel,
        score: newScore,
        ...(shouldLockImprove
          ? { improveLockedUntilTick: nextImproveLockUntil, improveLockedByNationId: actorId }
          : {}),
      });
      if (isInsult || shouldReportRelationDamage) {
        diploNewsItem = {
          title: isInsult ? `Diplomatik Hakaret: ${actorNation.name}` : `${actorNation.name} sizinle ilişkilerini düşürmeye başladı`,
          description: isInsult
            ? `${actorNation.name} devletimize hakaret içeren bir nota gönderdi. ${lockDays} gün boyunca normal ilişki geliştirme kapalı (Hediye gönderilebilir).`
            : `${actorNation.name} sizinle ilişkilerini düşürmeye başladı; ${lockDays} gün boyunca normal ilişki geliştirme kapalı (Hediye gönderilebilir).`,
          type: 'COALITION',
          diplomaticIncident: { kind: isInsult ? 'INSULT' : 'RELATION_DAMAGE', actorId, targetId: playerNationId, relationDelta: newScore - rel.score },
        };
      }
    }
  }

  // 4B-2: AI-to-AI / AI-to-Player Embargo against High-AE / Deeply Hostile Rivals
  const embargoEligibleTick = worldSeed !== undefined
    ? nextTick >= 18 && seededHash(worldSeed, `emb_gate_${nextTick}_${actorId}`) < 0.35
    : stepIndex % 4 === 0;

  if (!updatedRelations && embargoEligibleTick) {
    const candidateThreats = worldSeed !== undefined
      ? seededShuffle(threatNeighborIds, worldSeed, `emb_tgt_${nextTick}_${actorId}`)
      : threatNeighborIds;

    const embargoTargetId = candidateThreats.find((nId) => {
      const nbNat = nations[nId];
      if (!nbNat || nbNat.isEliminated || nbNat.vassalOf === actorId || actorNation.vassalOf === nId) return false;
      const rel = getOrCreateRelation(relations, actorId, nId);
      const alreadyEmbargoedByActor = getEmbargoingNationIds(rel).includes(actorId);
      const embargoAeCutoff = realisticMods.embargoAeThreshold;
      return !alreadyEmbargoedByActor && !rel.isAllied && !rel.allianceType && (nbNat.aggressiveExpansion >= embargoAeCutoff || rel.score <= -40);
    });

    if (embargoTargetId) {
      const targetNat = nations[embargoTargetId];
      const rel = getOrCreateRelation(relations, actorId, embargoTargetId);
      const rKey = relationKey(actorId, embargoTargetId);
      const nextEmbargoers = Array.from(new Set([...getEmbargoingNationIds(rel), actorId]));
      updatedRelations = makeRelUpdate(rKey, { ...rel, hasEmbargo: true, embargoingNationIds: nextEmbargoers, hasTradeAgreement: false, score: Math.max(-100, rel.score - 12) });
      if (embargoTargetId === playerNationId) {
        diploNewsItem = {
          title: `Ticaret Ambargosu: ${actorNation.name}`,
          description: `${actorNation.name}, yükselen gerilim ve agresif genişleme nedeniyle devletimize ticaret ambargosu başlattı.`,
          type: 'COALITION',
        };
      } else if (targetNat) {
        diploNewsItem = {
          title: `Ambargo: ${actorNation.name} → ${targetNat.name}`,
          description: `${actorNation.name}, ${targetNat.name} devletine ekonomik yaptırım ve ticaret ambargosu uyguladı.`,
          type: 'ECONOMY',
        };
      }
    }
  }

  // 4B-3: Proactive AI-to-Player Live Diplomatic Offers (with anti-spam per-relation cooldowns)
  if (
    !hasActiveIncomingOffer &&
    nextTick >= 18 &&
    nextTick % 24 === 0 &&
    (neighborIds.has(playerNationId) || regionalIds.has(playerNationId)) &&
    !isAtWar(wars, actorId, playerNationId)
  ) {
    const relWithPlayer = getOrCreateRelation(updatedRelations || relations, actorId, playerNationId);
    const offerCooldownUntil = relWithPlayer.militaryAccessOfferCooldownUntilTick ?? 0;
    if (nextTick >= offerCooldownUntil) {
      const playerTotalTroops =
        precomputedTotalTroopsByNation?.get(playerNationId) ??
        computeRealmTotalTroops(playerNationId, activeTerrs, movements);

      const playerNation = nations[playerNationId];
      const playerQuotas = playerNation
        ? computeNationDiplomaticQuotas(playerNation, activeTerrs)
        : { maxAlliances: 1, maxTradePacts: 3 };
      const playerPactCounts = countActiveDiplomaticPacts(playerNationId, nations, updatedRelations || relations);

      if (
        relWithPlayer.allianceType !== 'OFFENSIVE' &&
        relWithPlayer.score >= 62 &&
        hasStrongerOrHighAeNeighbor &&
        (relWithPlayer.isAllied ||
          (actorAllianceCount < actorQuotas.maxAlliances && playerPactCounts.activeAlliances < playerQuotas.maxAlliances))
      ) {
        incomingOffer = {
          id: `offer_${nextTick}_${actorId}`,
          fromNationId: actorId,
          kind: 'OFFENSIVE_PACT',
          createdTick: nextTick,
          expiresTick: nextTick + 22,
          message: `${actorNation.name} elçisi, yüksek dostluk ve ortak çıkarlar doğrultusunda 5 yıllık Tam Askerî İttifak teklif ediyor.`,
        };
      } else if (
        !relWithPlayer.isAllied &&
        !relWithPlayer.allianceType &&
        relWithPlayer.score >= 28 &&
        hasStrongerOrHighAeNeighbor &&
        actorAllianceCount < actorQuotas.maxAlliances &&
        playerPactCounts.activeAlliances < playerQuotas.maxAlliances
      ) {
        incomingOffer = {
          id: `offer_${nextTick}_${actorId}`,
          fromNationId: actorId,
          kind: 'DEFENSIVE_PACT',
          createdTick: nextTick,
          expiresTick: nextTick + 22,
          message: `${actorNation.name} elçisi, bölgesel tehditlere karşı 5 yıllık Karşılıklı Savunma Paktı teklif ediyor.`,
        };
      } else if (
        !relWithPlayer.hasTradeAgreement &&
        !relWithPlayer.hasEmbargo &&
        actorPactCounts.activeTradePacts < actorQuotas.maxTradePacts &&
        playerPactCounts.activeTradePacts < playerQuotas.maxTradePacts &&
        relWithPlayer.score >= (actorPersonality === 'MERCHANT' ? 8 : 14)
      ) {
        incomingOffer = {
          id: `offer_${nextTick}_${actorId}`,
          fromNationId: actorId,
          kind: 'TRADE',
          createdTick: nextTick,
          expiresTick: nextTick + 22,
          message: `${actorNation.name} (${personalityMeta.shortLabel}), karşılıklı ticaret gelirini artıracak Serbest Ticaret Anlaşması öneriyor.`,
        };
      } else if (
        neighborIds.has(playerNationId) &&
        !relWithPlayer.hasNonAggression &&
        !relWithPlayer.isAllied &&
        relWithPlayer.score >= 16 &&
        actorPactCounts.activeNonAggressionPacts < actorQuotas.maxNonAggression &&
        (!playerNation || hasNonAggressionCapacity(playerNation, nations, activeTerrs, relations))
      ) {
        incomingOffer = {
          id: `offer_${nextTick}_${actorId}`,
          fromNationId: actorId,
          kind: 'NON_AGGRESSION',
          createdTick: nextTick,
          expiresTick: nextTick + 22,
          message: `${actorNation.name}, ortak sınır güvenliği için Saldırmazlık Paktı imzalamak istiyor.`,
        };
      } else if (
        neighborIds.has(playerNationId) &&
        playerTotalTroops >= actorTotalTroops * 2.4 &&
        relWithPlayer.score >= -25 &&
        actorNation.treasury >= 650
      ) {
        const giftGold = Math.min(360, Math.max(160, Math.round(actorNation.treasury * 0.22)));
        incomingOffer = {
          id: `offer_${nextTick}_${actorId}`,
          fromNationId: actorId,
          kind: 'TRIBUTE_GIFT',
          goldGift: giftGold,
          createdTick: nextTick,
          expiresTick: nextTick + 22,
          message: `${actorNation.name}, askeri gücünüze hürmeten barışı korumak için ${giftGold} Altın iyi niyet hediyesi sunuyor.`,
        };
      }

      if (incomingOffer) {
        const rKeyPlayer = relationKey(actorId, playerNationId);
        const baseRels = updatedRelations || relations;
        updatedRelations = {
          ...baseRels,
          [rKeyPlayer]: { ...relWithPlayer, militaryAccessOfferCooldownUntilTick: nextTick + 180 },
        };
      }
    }
  }

  return { updatedRelations, diploNewsItem, incomingOffer, updatedNation };
}

/**
 * Evaluates whether `actorNation` should unilaterally expel (`KICK_ALLY`) an existing
 * AI or Player ally due to severe relation collapse, embargo, AE pariah status, core occupation,
 * or betrayal (allying with `actorNation`'s active war enemy).
 */
export function evaluateAiAllyExpulsion(params: {
  actorId: string;
  actorNation: Nation;
  playerNationId: string;
  activeTerrs: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  nextTick: number;
}): {
  updatedRelations: Record<string, DiplomaticRelation>;
  updatedTerritories?: Record<string, Territory>;
  updatedWars?: ActiveWar[];
  newsItem: AiTurnResult['newsItem'];
  playerAlert?: string;
} | null {
  const {
    actorId,
    actorNation,
    playerNationId,
    activeTerrs,
    nations,
    relations,
    wars,
    nextTick,
  } = params;

  // Fast O(N_nations) check: collect active allies first before scanning 3,080 territories!
  const activeAllyPeers: Array<{ peer: Nation; rel: DiplomaticRelation }> = [];
  for (const peer of Object.values(nations)) {
    if (!peer || peer.id === actorId || peer.isEliminated) continue;
    const rel = getOrCreateRelation(relations, actorId, peer.id);
    if (!rel.isAllied && !rel.allianceType) continue;
    if (isAtWar(wars, actorId, peer.id)) continue;
    activeAllyPeers.push({ peer, rel });
  }
  if (activeAllyPeers.length === 0) return null;

  const actorEnemies = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(actorId)) {
      w.defenders.forEach((id) => actorEnemies.add(id));
    } else if (w.defenders.includes(actorId)) {
      w.attackers.forEach((id) => actorEnemies.add(id));
    }
  }

  let coreHolders: Set<string> | null = null;

  for (const { peer, rel } of activeAllyPeers) {
    const alliedWithActorEnemy = Array.from(actorEnemies).some((enemyId) => {
      const peerRelEnemy = getOrCreateRelation(relations, peer.id, enemyId);
      return Boolean(peerRelEnemy.isAllied || peerRelEnemy.allianceType);
    });
    const hasEmbargo =
      Boolean(rel.hasEmbargo) || getEmbargoingNationIds(rel).length > 0;
    const severeRelationCollapse = rel.score <= -15;
    const aePariah = (peer.aggressiveExpansion || 0) >= 68 && rel.score < 18;
    let coreGrievance = false;
    if (
      !severeRelationCollapse &&
      !hasEmbargo &&
      !alliedWithActorEnemy &&
      !aePariah &&
      rel.score < 5
    ) {
      if (!coreHolders) {
        coreHolders = new Set<string>();
        for (const t of Object.values(activeTerrs)) {
          if (t && t.coreOwnerId === actorId && t.ownerId !== actorId) {
            coreHolders.add(t.ownerId);
          }
        }
      }
      coreGrievance = coreHolders.has(peer.id);
    }

    if (
      !severeRelationCollapse &&
      !hasEmbargo &&
      !alliedWithActorEnemy &&
      !aePariah &&
      !coreGrievance
    ) {
      continue;
    }

    const rKey = relationKey(actorId, peer.id);
    const updatedRelations: Record<string, DiplomaticRelation> = {
      ...relations,
      [rKey]: {
        ...rel,
        isAllied: false,
        allianceType: null,
        allianceExpiresAtTick: undefined,
        hasMilitaryAccess: false,
        militaryAccessExpiresAtTick: undefined,
        truceUntilTick: Math.max(
          rel.truceUntilTick || 0,
          nextTick + BROKEN_ALLIANCE_TRUCE_TICKS
        ),
        score: Math.max(-100, rel.score - 20),
      },
    };

    let warsModified = false;
    const opposingSideIds = new Set<string>();
    const nextWars = wars.map((w) => {
      if (w.attackerId === actorId && peer.id !== w.defenderId && w.attackers.includes(peer.id)) {
        warsModified = true;
        w.defenders.forEach((id) => opposingSideIds.add(id));
        return { ...w, attackers: w.attackers.filter((id) => id !== peer.id) };
      }
      if (w.defenderId === actorId && peer.id !== w.attackerId && w.defenders.includes(peer.id)) {
        warsModified = true;
        w.attackers.forEach((id) => opposingSideIds.add(id));
        return { ...w, defenders: w.defenders.filter((id) => id !== peer.id) };
      }
      return w;
    });

    const clonedTerrs = { ...activeTerrs };
    const clonedNations = { ...nations };
    const occSettled = warsModified && opposingSideIds.size > 0 && Object.values(clonedTerrs).some((t) => {
      if (!t?.isOccupied) return false;
      const rOwner = t.occupiedFromId ?? t.coreOwnerId;
      return Boolean((t.ownerId === peer.id && rOwner && opposingSideIds.has(rOwner)) || (rOwner === peer.id && opposingSideIds.has(t.ownerId)));
    });
    if (occSettled) {
      settleRemainingWarOccupationsAndSieges(clonedTerrs, clonedNations, [peer.id], Array.from(opposingSideIds), new Set<string>(), nextWars);
    }
    const evac = evacuateInvalidStationedArmies({
      territories: clonedTerrs,
      nations: clonedNations,
      relations: updatedRelations,
      wars: warsModified ? nextWars : wars,
      playerNationId,
    });

    const reasonText = alliedWithActorEnemy
      ? 'savaş düşmanlarıyla işbirliği'
      : hasEmbargo
      ? 'ticaret ambargosu krizi'
      : aePariah
      ? 'aşırı agresif genişleme'
      : coreGrievance
      ? 'öz vatan toprakları anlaşmazlığı'
      : 'çöken diplomatik ilişkiler';

    return {
      updatedRelations,
      ...(evac.evacuatedCount > 0 || occSettled ? { updatedTerritories: clonedTerrs } : {}),
      ...(warsModified ? { updatedWars: nextWars } : {}),
      newsItem: {
        title: `İttifaktan Çıkarma: ${actorNation.name} ✕ ${peer.name}`,
        description: `${actorNation.name}, ${reasonText} nedeniyle ${peer.name} devletini tek taraflı olarak ittifaktan çıkardı!`,
        type: 'COALITION',
      },
      ...(peer.id === playerNationId
        ? {
            playerAlert: `⚠️ İTTİFAKTAN KOVULDUK: ${actorNation.name}, ${reasonText} nedeniyle devletimizi ittifaktan çıkardı!`,
          }
        : {}),
    };
  }

  return null;
}

/**
 * v1.7.0 Fırsatçı Yapay Zekâ (Opportunistic AI): how weak or distracted a potential target is right now.
 * The returned multiplier (<1 = easier prey) relaxes BOTH the empire-coalition and the border-garrison
 * thresholds. A healthy, peaceful, stable target yields exactly 1.0 — opportunism never makes a strong
 * neighbour more attractive, it only rewards striking while the iron is hot.
 */
export const OPPORTUNISTIC_MIN_MULT = 0.5;
export const OPPORTUNISTIC_LOW_STABILITY = 45;
export const OPPORTUNISTIC_WAR_EXHAUSTION = 35;

export function computeOpportunisticWeaknessMultiplier(params: {
  targetNation: Nation;
  targetActiveWarCount: number;
  targetRebelProvinceCount: number;
  targetSiegedProvinceCount: number;
  /** 0..1 — target manpower relative to its cap (optional) */
  targetManpowerRatio?: number;
}): { multiplier: number; reasons: string[] } {
  const {
    targetNation,
    targetActiveWarCount,
    targetRebelProvinceCount,
    targetSiegedProvinceCount,
    targetManpowerRatio,
  } = params;
  let mult = 1;
  const reasons: string[] = [];
  if (targetActiveWarCount > 0) {
    mult *= Math.max(0.6, 1 - targetActiveWarCount * 0.15);
    reasons.push(`${targetActiveWarCount} aktif savaş`);
  }
  if (targetRebelProvinceCount > 0) {
    mult *= Math.max(0.76, 1 - targetRebelProvinceCount * 0.08);
    reasons.push(`${targetRebelProvinceCount} isyancı eyaleti`);
  }
  if (targetSiegedProvinceCount > 0) {
    mult *= Math.max(0.8, 1 - targetSiegedProvinceCount * 0.07);
    reasons.push(`${targetSiegedProvinceCount} kuşatma altındaki şehir`);
  }
  const stability = targetNation.stability ?? 50;
  if (stability < OPPORTUNISTIC_LOW_STABILITY) {
    mult *=
      1 -
      Math.min(
        0.2,
        ((OPPORTUNISTIC_LOW_STABILITY - stability) / OPPORTUNISTIC_LOW_STABILITY) * 0.2
      );
    reasons.push(`istikrarsızlık (%${Math.round(stability)})`);
  }
  const we = targetNation.warExhaustion ?? 0;
  if (we >= OPPORTUNISTIC_WAR_EXHAUSTION) {
    mult *= 1 - Math.min(0.25, ((we - OPPORTUNISTIC_WAR_EXHAUSTION) / 65) * 0.25);
    reasons.push(`savaş yorgunluğu (%${Math.round(we)})`);
  }
  if (targetManpowerRatio !== undefined && targetManpowerRatio < 0.3) {
    mult *= 0.88;
    reasons.push('tükenmiş insan gücü');
  }
  return {
    multiplier: Math.max(OPPORTUNISTIC_MIN_MULT, Math.min(1, mult)),
    reasons,
  };
}

/**
 * Step 5: Strategic coalition-aware war evaluation and declaration.
 */
export function evaluateAiOffensiveWarDeclaration(params: {
  actorId: string;
  actorNation: Nation;
  playerNationId: string;
  humanNationIds?: string[];
  ownedProvinces: Territory[];
  activeTerrs: Record<string, Territory>;
  nations: Record<string, Nation>;
  updatedNations?: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  updatedRelations?: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  nextTick: number;
  aiAggressiveness: AiAggressivenessLevel;
  campaignDifficulty?: CampaignDifficulty;
  actorPersonality: AiPersonality;
  actorInAnyWar: boolean;
  worldSeed?: number;
  warJustifications?: WarJustification[];
  precomputedTotalTroopsByNation?: ReadonlyMap<string, number>;
  precomputedPressureByOwner?: Map<string, { rebels: number; sieged: number }>;
  precomputedLivingAiNationCount?: number;
}): AiTurnResult | null {
  const {
    actorId,
    actorNation,
    playerNationId,
    humanNationIds,
    ownedProvinces,
    activeTerrs,
    nations,
    updatedNations,
    updatedTerritories,
    relations,
    updatedRelations,
    wars,
    movements,
    nextTick,
    aiAggressiveness,
    campaignDifficulty,
    actorPersonality,
    actorInAnyWar,
    worldSeed,
    warJustifications,
    precomputedTotalTroopsByNation,
    precomputedPressureByOwner,
    precomputedLivingAiNationCount,
  } = params;

  const humanSet = new Set<string>(
    [playerNationId, ...(humanNationIds ?? [])].filter(Boolean)
  );

  const realisticMods = getRealisticGeopoliticsModifiers(
    campaignDifficulty,
    aiAggressiveness
  );
  const personalityMeta = AI_PERSONALITY_META[actorPersonality];
  const isMasterAiDifficulty =
    aiAggressiveness === 'REALISTIC' ||
    aiAggressiveness === 'AGGRESSIVE' ||
    aiAggressiveness === 'CHAOS' ||
    campaignDifficulty === 'REALISTIC' ||
    campaignDifficulty === 'LEGENDARY';
  const effectiveCoalitionAe = realisticMods.coalitionAeThreshold;

  const livingAiNationCount =
    precomputedLivingAiNationCount ??
    Object.values(nations).filter(
      (n) => n && !n.isEliminated && !humanSet.has(n.id)
    ).length;
  const maxAllowedGlobalWars =
    (aiAggressiveness === 'PASSIVE'
      ? 2
      : aiAggressiveness === 'NORMAL' || aiAggressiveness === 'REALISTIC'
      ? 3
      : aiAggressiveness === 'AGGRESSIVE'
      ? 4
      : 6) + Math.floor(livingAiNationCount / 22);

  const localRatioThreshold =
    aiAggressiveness === 'PASSIVE'
      ? 1.85
      : aiAggressiveness === 'NORMAL'
      ? realisticMods.isRealistic
        ? 1.24
        : 1.32
      : aiAggressiveness === 'REALISTIC'
      ? 1.24
      : aiAggressiveness === 'AGGRESSIVE'
      ? 1.22
      : 1.15;

  const coalitionRatioThreshold =
    aiAggressiveness === 'PASSIVE'
      ? 1.5
      : aiAggressiveness === 'NORMAL'
      ? realisticMods.isRealistic
        ? 0.96
        : 1.1
      : aiAggressiveness === 'REALISTIC'
      ? 0.94
      : aiAggressiveness === 'AGGRESSIVE'
      ? 1.12
      : 1.06;

  const minWarStability = isMasterAiDifficulty ? 52 : 42;
  const minWarManpower = isMasterAiDifficulty ? 7000 : 3500;
  const minWarTreasury = isMasterAiDifficulty ? 450 : 150;

  const actorReadyForOffensiveWar =
    !actorInAnyWar &&
    actorNation.stability >= minWarStability &&
    actorNation.manpower >= minWarManpower &&
    actorNation.treasury >= minWarTreasury &&
    wars.length < maxAllowedGlobalWars;

  if (!actorReadyForOffensiveWar) return null;

  // v1.7.0 Fırsatçı YZ: domestic pressure per owner (rebel-held provinces + cities under siege), built lazily or reused from world index
  let pressureByOwner: Map<string, { rebels: number; sieged: number }> | null =
    precomputedPressureByOwner ?? null;
  const getPressureByOwner = (): Map<string, { rebels: number; sieged: number }> => {
    if (pressureByOwner) return pressureByOwner;
    const map = new Map<string, { rebels: number; sieged: number }>();
    for (const t of Object.values(activeTerrs)) {
      if (!t) continue;
      const entry = map.get(t.ownerId) ?? { rebels: 0, sieged: 0 };
      if (t.rebelHeld) entry.rebels += 1;
      if (t.siege && t.siege.attackerId !== t.ownerId) entry.sieged += 1;
      map.set(t.ownerId, entry);
    }
    pressureByOwner = map;
    return map;
  };
  const troopLookup = (nationId: string): number =>
    precomputedTotalTroopsByNation?.get(nationId) ??
    computeRealmTotalTroops(nationId, activeTerrs, movements);

  const candidateProvs =
    worldSeed !== undefined
      ? seededShuffle(
          ownedProvinces,
          worldSeed,
          `war_prov_${nextTick}_${actorId}`
        )
      : ownedProvinces;

  for (const prov of candidateProvs) {
    const currProv = activeTerrs[prov.id];
    if (!currProv || currProv.garrison < 4500) continue;

    const candidateNeighbors =
      worldSeed !== undefined
        ? seededShuffle(
            currProv.neighbors,
            worldSeed,
            `war_nb_${nextTick}_${currProv.id}`
          )
        : currProv.neighbors;

    // (holder object: TS cannot see assignments made inside the `find` callback below)
    const opportunityHolder: {
      value: { multiplier: number; reasons: string[] } | null;
    } = { value: null };
    const candidateTargetId = candidateNeighbors.find((nId) => {
      const nTerr = activeTerrs[nId];
      if (!nTerr || nTerr.ownerId === actorId) return false;
      const targetOwner = nations[nTerr.ownerId];
      if (
        !targetOwner ||
        targetOwner.isEliminated ||
        targetOwner.vassalOf === actorId ||
        actorNation.vassalOf === targetOwner.id
      ) {
        return false;
      }
      if (isAtWar(wars, actorId, targetOwner.id)) return false;

      const rel = getOrCreateRelation(
        updatedRelations || relations,
        actorId,
        targetOwner.id
      );
      if (
        rel.isAllied ||
        rel.hasNonAggression ||
        rel.truceUntilTick > nextTick ||
        rel.score > 25
      ) {
        return false;
      }

      // Human-targeted non-coalition attacks require a justification first.
      if (humanSet.has(targetOwner.id) && targetOwner.aggressiveExpansion < effectiveCoalitionAe &&
          warJustifications !== undefined && !canStartWarJustification(rel.score)) {
        return false;
      }

      const simParticipants = resolveWarParticipants(
        actorId,
        targetOwner.id,
        updatedRelations || relations,
        nations,
        undefined,
        nextTick
      );
      const attackerCoalitionTroops = simParticipants.attackers.reduce(
        (sum, id) => sum + troopLookup(id),
        0
      );
      const defenderCoalitionTroops = simParticipants.defenders.reduce(
        (sum, id) => sum + troopLookup(id),
        0
      );

      const targetDistractedWars = wars.filter(
        (w) =>
          w.attackers.includes(targetOwner.id) ||
          w.defenders.includes(targetOwner.id)
      ).length;
      const targetPressure = getPressureByOwner().get(targetOwner.id) ?? {
        rebels: 0,
        sieged: 0,
      };
      // v1.7.0 Fırsatçı YZ: distracted / unstable / exhausted / rebellion-ridden targets need far
      // less superiority before the AI strikes.
      const opportunity = computeOpportunisticWeaknessMultiplier({
        targetNation: targetOwner,
        targetActiveWarCount: targetDistractedWars,
        targetRebelProvinceCount: targetPressure.rebels,
        targetSiegedProvinceCount: targetPressure.sieged,
      });
      const distractionDiscount = opportunity.multiplier;

      const isRevanchistCoreClaim =
        actorPersonality === 'REVANCHIST' && nTerr.coreOwnerId === actorId;
      const baseWarMod = isRevanchistCoreClaim
        ? 0.75
        : personalityMeta.warReadinessMod;
      const seedJitter =
        worldSeed !== undefined
          ? 0.9 +
            seededHash(
              worldSeed,
              `war_mod_${nextTick}_${actorId}_${targetOwner.id}`
            ) *
              0.22
          : 1;
      const pWarMod = baseWarMod * seedJitter;

      const isHighAeCoalition =
        targetOwner.aggressiveExpansion >= effectiveCoalitionAe &&
        attackerCoalitionTroops >= defenderCoalitionTroops * 0.75;
      const hasEmpireAdvantage =
        attackerCoalitionTroops >=
        defenderCoalitionTroops *
          coalitionRatioThreshold *
          distractionDiscount *
          pWarMod;
      const hasBorderAdvantage =
        currProv.garrison >=
        nTerr.garrison * localRatioThreshold * distractionDiscount * pWarMod;

      if (isHighAeCoalition || (hasEmpireAdvantage && hasBorderAdvantage)) {
        opportunityHolder.value =
          opportunity.multiplier < 0.92 && opportunity.reasons.length > 0 ? opportunity : null;
      }
      return isHighAeCoalition || (hasEmpireAdvantage && hasBorderAdvantage);
    });

    const candidateOpportunity = opportunityHolder.value;
    if (candidateTargetId) {
      const targetTerr = activeTerrs[candidateTargetId];
      const targetOwner = nations[targetTerr.ownerId];
      if (targetOwner) {
        const isCoalition = targetOwner.aggressiveExpansion >= effectiveCoalitionAe;

        // When AI prepares to attack a human player (non-coalition), start a 2-month War Justification
        // so the player receives an intelligence warning, the game auto-pauses, and they have time to prepare defenses or diplomacy!
        if (
          humanSet.has(targetOwner.id) &&
          !isCoalition &&
          warJustifications !== undefined
        ) {
          const targetHumanId = targetOwner.id;
          const alreadyJustifying = warJustifications.some(
            (j) =>
              j.attackerId === actorId && j.targetNationId === targetHumanId
          );
          if (alreadyJustifying) {
            return null;
          }
          const relToPlayer = getOrCreateRelation(
            updatedRelations || relations,
            actorId,
            targetHumanId
          );
          const durationDays = computeJustificationDurationDays({
            attacker: actorNation,
            relationScore: relToPlayer.score,
            isAi: true,
          });
          const justification: WarJustification = {
            id: `ai_just_${nextTick}_${actorId}_${targetHumanId}`,
            attackerId: actorId,
            targetNationId: targetHumanId,
            startedTick: nextTick,
            durationDays,
            readyTick: nextTick + durationDays,
            calledAllyIds: [],
            status: 'PREPARING',
          };
          return {
            updatedNations,
            updatedTerritories,
            updatedRelations,
            startWarJustification: justification,
            newsItem: {
              title: `Savaş Tehdidi: ${actorNation.name}`,
              description: `İstihbarat raporları ${actorNation.name} devletinin ${targetOwner.name} sınırında savaş sebebi hazırladığını tespit etti. Yaklaşık ${durationDays} gün içinde savaş ilan edebilir!${
                candidateOpportunity
                  ? ` Bizi zayıf gördüler: ${candidateOpportunity.reasons.join(', ')}.`
                  : ''
              }`,
              type: 'WAR',
            },
            playerAlert: `SAVAŞ TEHDİDİ: ${actorNation.name} bize karşı savaş sebebi arıyor! Yaklaşık ${durationDays} gün içinde savaş açabilir.${
              candidateOpportunity ? ` (Fırsatçı değerlendirme: ${candidateOpportunity.reasons.join(', ')})` : ''
            }`,
          };
        }

        const resolution = resolveWarParticipants(
          actorId,
          targetOwner.id,
          updatedRelations || relations,
          nations,
          undefined,
          nextTick
        );

        const playerNation = nations[playerNationId];
        const playerIsSubject =
          playerNation?.vassalOf === actorId ||
          playerNation?.vassalOf === targetOwner.id;

        const playerInvitedOffensive =
          targetOwner.id !== playerNationId &&
          !playerIsSubject &&
          resolution.attackers.includes(playerNationId);
        const playerInvitedDefensive =
          targetOwner.id !== playerNationId &&
          !playerIsSubject &&
          resolution.defenders.includes(playerNationId);

        const initialAttackers = playerInvitedOffensive
          ? resolution.attackers.filter((id) => id !== playerNationId)
          : resolution.attackers;
        const initialDefenders = playerInvitedDefensive
          ? resolution.defenders.filter((id) => id !== playerNationId)
          : resolution.defenders;

        const defAllyNames = resolution.defensiveAlliesCalled
          .filter((id) => !playerInvitedDefensive || id !== playerNationId)
          .map((id) => nations[id]?.name)
          .filter(Boolean);
        const attAllyNames = resolution.offensiveAlliesCalled
          .filter((id) => !playerInvitedOffensive || id !== playerNationId)
          .map((id) => nations[id]?.name)
          .filter(Boolean);

        let allyDesc = '';
        if (defAllyNames.length > 0) {
          allyDesc += ` Savunma paktı uyarınca (${defAllyNames.join(', ')}) savunmaya katıldı.`;
        }
        if (attAllyNames.length > 0) {
          allyDesc += ` Saldırı paktı müttefikleri (${attAllyNames.join(', ')}) taarruza katıldı.`;
        }

        const newWar: ActiveWar = {
          id: `ai_war_${nextTick}_${actorId}`,
          name: isCoalition
            ? `${actorNation.name} Koalisyon Müdahalesi (${targetOwner.name})`
            : `${actorNation.name} - ${targetOwner.name} Savaşı`,
          attackerId: actorId,
          defenderId: targetOwner.id,
          attackers: initialAttackers,
          defenders: initialDefenders,
          startedTick: nextTick,
          attackerWarScore: 0,
          casualtiesAttacker: 0,
          casualtiesDefender: 0,
        };

        let callToArmsOffer: IncomingDiplomaticOffer | undefined;
        let alertMessage: string | undefined;
        if (targetOwner.id === playerNationId) {
          alertMessage = `DİKKAT: ${actorNation.name} devletimize savaş ilan etti!`;
        } else if (playerInvitedDefensive) {
          callToArmsOffer = {
            id: `cta_def_${nextTick}_${targetOwner.id}_${actorId}`,
            fromNationId: targetOwner.id,
            kind: 'CALL_TO_ARMS_DEFENSIVE',
            warId: newWar.id,
            targetNationId: actorId,
            createdTick: nextTick,
            expiresTick: nextTick + 14,
            message: `Müttefikiniz ${targetOwner.name}, ${actorNation.name} saldırısına uğradı! Savunma paktı gereği savaşa katılmak istiyor musunuz?`,
          };
          alertMessage = `SAVAŞ ÇAĞRISI: Müttefikiniz ${targetOwner.name}, ${actorNation.name} karşısında savunma desteği talep ediyor!`;
        } else if (playerInvitedOffensive) {
          callToArmsOffer = {
            id: `cta_off_${nextTick}_${actorId}_${targetOwner.id}`,
            fromNationId: actorId,
            kind: 'CALL_TO_ARMS_OFFENSIVE',
            warId: newWar.id,
            targetNationId: targetOwner.id,
            createdTick: nextTick,
            expiresTick: nextTick + 14,
            message: `Müttefikiniz ${actorNation.name}, ${targetOwner.name} devletine savaş açtı ve taarruza katılmanızı teklif ediyor.`,
          };
          alertMessage = `SAVAŞ DAVETİ: Müttefikiniz ${actorNation.name}, ${targetOwner.name} savaşına katılmanızı istiyor.`;
        } else if (initialDefenders.includes(playerNationId)) {
          alertMessage = `HİMAYE SAVAŞI: Metbu devletiniz ${targetOwner.name} yanında savaşa dahil oldunuz.`;
        } else if (initialAttackers.includes(playerNationId)) {
          alertMessage = `HİMAYE SAVAŞI: Metbu devletiniz ${actorNation.name} yanında savaşa dahil oldunuz.`;
        }

        const aiWarAeGain = isCoalition
          ? 0
          : adjustAggressiveExpansionGain(
              actorNation,
              Math.max(2, Math.round(WAR_DECLARATION_BASE_AE * realisticMods.aeGainMultiplier))
            );
        const nextNationsAfterWarAe: Record<string, Nation> | undefined =
          aiWarAeGain > 0
            ? {
                ...(updatedNations || nations),
                [actorId]: {
                  ...actorNation,
                  aggressiveExpansion: Math.min(
                    100,
                    Number(((actorNation.aggressiveExpansion || 0) + aiWarAeGain).toFixed(1))
                  ),
                },
              }
            : updatedNations;

        const baseRelations = updatedRelations || relations;
        const nextRelationsAfterFallout = isCoalition
          ? updatedRelations
          : realisticMods.isRealistic
          ? applyRealisticWarDeclarationFallout({
              attackerId: actorId,
              defenderId: targetOwner.id,
              nations: nextNationsAfterWarAe || nations,
              territories: activeTerrs,
              relations: baseRelations,
              tick: nextTick,
              mods: realisticMods,
            }).relations
          : updatedRelations;

        return {
          updatedNations: nextNationsAfterWarAe,
          updatedTerritories,
          updatedRelations: nextRelationsAfterFallout,
          newWar,
          ...(callToArmsOffer ? { incomingOffer: callToArmsOffer } : {}),
          newsItem: {
            title: newWar.name,
            description:
              (isCoalition
                ? `${actorNation.name}, aşırı genişleyen ${targetOwner.name} devletine karşı Koalisyon Savaşı başlattı!`
                : `${actorNation.name}, sınır komşusu ${targetOwner.name} devletine (${targetTerr.name} cephesinden) savaş ilan etti.`) +
              (candidateOpportunity
                ? ` Fırsatçı saldırı: ${targetOwner.name} şu anda zayıf (${candidateOpportunity.reasons.join(', ')}).`
                : '') +
              allyDesc,
            type: isCoalition ? 'COALITION' : 'WAR',
          },
          playerAlert: alertMessage,
        };
      }
    }
  }

  return null;
}
