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
} from '../../types/game';
import { getRealisticGeopoliticsModifiers } from '../realisticGeopolitics';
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

    // 1-year peacetime alliance brake across scenarios (wartime common-enemy coalitions still allowed).
    const isYearOneBraked = nextTick < 365 && !compat.sharesCommonWarEnemy;

    const allianceCandidate =
      !isYearOneBraked &&
      !compat.blocked &&
      !rel.isAllied &&
      !rel.allianceType &&
      (hasStrongerOrHighAeNeighbor ||
        compat.sharesCommonThreat ||
        compat.sharesCommonWarEnemy) &&
      (compat.score >= 38 ||
        (compat.sharesCommonThreat && rel.score >= 22) ||
        rel.score >= 35) &&
      (compat.sharesCommonWarEnemy ||
        worldSeed === undefined ||
        seededHash(worldSeed, `def_gate_${nextTick}_${actorId}_${peerId}`) < 0.28);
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
      break;
    }

    // 1B) Upgrade strong Defensive Pact to Offensive Coalition only in shared war or overwhelming peacetime alignment
    if (
      !isYearOneBraked &&
      !compat.blocked &&
      rel.allianceType === 'DEFENSIVE' &&
      (compat.sharesCommonWarEnemy ||
        (rel.score >= 88 &&
          compat.score >= 58 &&
          compat.sharesCommonThreat &&
          (actorPersonality === 'CONQUEROR' || actorPersonality === 'REVANCHIST') &&
          (worldSeed === undefined ||
            seededHash(worldSeed, `off_upg_${nextTick}_${actorId}_${peerId}`) < 0.08)))
    ) {
      updatedRelations = makeRelUpdate(rKey, {
        ...rel, score: Math.min(100, rel.score + 8), isAllied: true,
        allianceType: 'OFFENSIVE', allianceExpiresAtTick: nextTick + ALLIANCE_DURATION_TICKS,
        hasMilitaryAccess: true,
      });
      break;
    }

    // 2) Sign Trade Agreement between peaceful non-hostile peers within trade quotas
    if (
      !compat.blocked &&
      !rel.hasTradeAgreement &&
      !rel.hasEmbargo &&
      actorPactCounts.activeTradePacts < actorQuotas.maxTradePacts &&
      rel.score >= (actorPersonality === 'MERCHANT' ? 4 : 10) &&
      (worldSeed === undefined ||
        seededHash(worldSeed, `trade_gate_${nextTick}_${actorId}_${peerId}`) < 0.45) &&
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
      rel.score >= 12 &&
      (worldSeed === undefined ||
        seededHash(worldSeed, `nap_gate_${nextTick}_${actorId}_${peerId}`) < 0.45)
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

    // 4) Organic Diplomatic Warming: compatible peers gradually warm relations at measured pace
    if (
      !compat.blocked &&
      !rel.isAllied &&
      rel.score < 32 &&
      (!isYearOneBraked || compat.sharesCommonThreat) &&
      (compat.score >= 18 ||
        compat.sharesCommonThreat ||
        compat.sharesCommonWarEnemy) &&
      (worldSeed === undefined ||
        seededHash(worldSeed, `warm_${nextTick}_${actorId}_${peerId}`) < 0.24)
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
      const newScore = Math.max(-100, rel.score - (isInsult ? 25 : 2));
      const insultLockDays = 30;
      const damageDurationDays = 30;
      const shouldLockImprove = frictionTargetId === playerNationId && isInsult;
      const shouldStartDamageCampaign =
        frictionTargetId === playerNationId && shouldReportRelationDamage;
      const nextImproveLockUntil = shouldLockImprove
        ? Math.max(rel.improveLockedUntilTick ?? 0, nextTick + insultLockDays)
        : rel.improveLockedUntilTick;
      updatedRelations = makeRelUpdate(rKey, {
        ...rel,
        score: newScore,
        ...(shouldLockImprove
          ? { improveLockedUntilTick: nextImproveLockUntil, improveLockedByNationId: actorId }
          : {}),
        ...(shouldStartDamageCampaign
          ? {
              aiDamageRelationsUntilTick: Math.max(
                rel.aiDamageRelationsUntilTick ?? 0,
                nextTick + damageDurationDays
              ),
              aiDamageRelationsActorId: actorId,
            }
          : {}),
      });
      if (isInsult || shouldReportRelationDamage) {
        diploNewsItem = {
          title: isInsult
            ? `Diplomatik Hakaret: ${actorNation.name}`
            : `${actorNation.name} sizinle ilişkilerini düşürmeye başladı`,
          description: isInsult
            ? `${actorNation.name} devletimize sert bir hakaret notası gönderdi (-25 ilişki). ${insultLockDays} gün boyunca normal elçi kapalı (Hediye gönderilebilir veya karşılık verilebilir).`
            : `${actorNation.name} sizinle ilişkilerini düşürmeye başladı (${damageDurationDays} gün boyunca ilişkiler yavaşça geriler; karşı elçiyle dengeleyebilirsiniz).`,
          type: 'COALITION',
          diplomaticIncident: {
            kind: isInsult ? 'INSULT' : 'RELATION_DAMAGE',
            actorId,
            targetId: playerNationId,
            relationDelta: newScore - rel.score,
          },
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
  newsItem?: AiTurnResult['newsItem'];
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

    const involvesPlayer =
      peer.id === playerNationId || actorId === playerNationId;

    return {
      updatedRelations,
      ...(evac.evacuatedCount > 0 || occSettled ? { updatedTerritories: clonedTerrs } : {}),
      ...(warsModified ? { updatedWars: nextWars } : {}),
      ...(involvesPlayer
        ? {
            newsItem: {
              title: `İttifaktan Çıkarma: ${actorNation.name} ✕ ${peer.name}`,
              description: `${actorNation.name}, ${reasonText} nedeniyle ${peer.name} devletini tek taraflı olarak ittifaktan çıkardı!`,
              type: 'COALITION' as const,
            },
          }
        : {}),
      ...(peer.id === playerNationId
        ? {
            playerAlert: `⚠️ İTTİFAKTAN KOVULDUK: ${actorNation.name}, ${reasonText} nedeniyle devletimizi ittifaktan çıkardı!`,
          }
        : {}),
    };
  }

  return null;
}

export {
  OPPORTUNISTIC_MIN_MULT,
  OPPORTUNISTIC_LOW_STABILITY,
  OPPORTUNISTIC_WAR_EXHAUSTION,
  computeOpportunisticWeaknessMultiplier,
  evaluateAiOffensiveWarDeclaration,
} from './aiOffensiveWarDeclaration';
