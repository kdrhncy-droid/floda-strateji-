import type { CampaignDifficulty, DiplomaticRelation, Nation, Territory } from '../types/game';
import type { AiAggressivenessLevel } from './gameSettings';
import { getCampaignDifficultyProfile } from './campaignDifficulty';
import { relationKey } from './worldBuilder';

export interface RealisticGeopoliticsModifiers {
  isRealistic: boolean;
  /** Multiplier applied to Aggressive Expansion earned from wars & annexations */
  aeGainMultiplier: number;
  /** AE level at which AI states launch defensive coalitions */
  coalitionAeThreshold: number;
  /** AE level at which threatened neighbors impose trade embargoes */
  embargoAeThreshold: number;
  /** AE level at which neighbors suffer severe diplomatic trust drop on player aggression */
  neighborBacklashPenalty: number;
  /** Extra resistance in peace negotiations so cheap concessions fail */
  peaceResistanceBonus: number;
  /** Ratio threshold for AI coalition retaliation */
  coalitionForceRatio: number;
}

/**
 * Computes active geopolitical consequence parameters from Campaign Difficulty
 * and AI Aggressiveness. When either is set to 'REALISTIC', unprovoked invasions
 * and rapid conquests provoke authentic diplomatic backlash, embargoes, and coalitions.
 */
export function getRealisticGeopoliticsModifiers(
  difficulty?: CampaignDifficulty,
  aiAggressiveness?: AiAggressivenessLevel
): RealisticGeopoliticsModifiers {
  const diffProfile = getCampaignDifficultyProfile(difficulty);
  const aggroRealistic = aiAggressiveness === 'REALISTIC';
  const isRealistic = diffProfile.id === 'REALISTIC' || aggroRealistic;

  const aeGainMultiplier = Number(
    (
      diffProfile.aggressiveExpansionMult *
      (aggroRealistic ? (diffProfile.id === 'REALISTIC' ? 1.12 : 1.45) : 1.0)
    ).toFixed(2)
  );

  const coalitionAeThreshold = Math.min(
    diffProfile.coalitionAeThreshold,
    aggroRealistic ? 65 : 100
  );

  const embargoAeThreshold = isRealistic ? 26 : 45;
  const neighborBacklashPenalty = isRealistic ? -18 : -6;
  const peaceResistanceBonus =
    diffProfile.peaceResistanceBonus +
    (aggroRealistic && diffProfile.id !== 'REALISTIC' ? 10 : 0);
  const coalitionForceRatio = aggroRealistic ? 0.94 : 1.1;

  return {
    isRealistic,
    aeGainMultiplier,
    coalitionAeThreshold,
    embargoAeThreshold,
    neighborBacklashPenalty,
    peaceResistanceBonus,
    coalitionForceRatio,
  };
}

/**
 * Applies immediate realistic neighbor diplomatic fallout when a nation launches
 * an offensive war in Realistic mode: nearby third-party states lose trust,
 * cancel trade agreements if alarmed, and lock normal relation-improvement temporarily.
 */
export function applyRealisticWarDeclarationFallout(params: {
  attackerId: string;
  defenderId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  tick: number;
  mods: RealisticGeopoliticsModifiers;
}): {
  relations: Record<string, DiplomaticRelation>;
  alarmedNationNames: string[];
  cancelledTradeCount: number;
} {
  const { attackerId, defenderId, nations, territories, relations, tick, mods } = params;
  if (!mods.isRealistic) {
    return { relations, alarmedNationNames: [], cancelledTradeCount: 0 };
  }

  // Gather direct neighbors of both the attacker and the defender
  const nearbyNationIds = new Set<string>();
  for (const t of Object.values(territories)) {
    if (!t) continue;
    if (t.ownerId === attackerId || t.ownerId === defenderId) {
      for (const nId of t.neighbors) {
        const nb = territories[nId];
        if (nb && nb.ownerId !== attackerId && nb.ownerId !== defenderId) {
          nearbyNationIds.add(nb.ownerId);
        }
      }
    }
  }

  const nextRelations: Record<string, DiplomaticRelation> = { ...relations };
  const alarmedNationNames: string[] = [];
  let cancelledTradeCount = 0;

  for (const nbId of nearbyNationIds) {
    const nbNation = nations[nbId];
    if (!nbNation || nbNation.isEliminated || nbNation.vassalOf === attackerId) continue;
    const rKey = relationKey(attackerId, nbId);
    const existing = nextRelations[rKey] ?? {
      nationA: attackerId < nbId ? attackerId : nbId,
      nationB: attackerId < nbId ? nbId : attackerId,
      score: 0,
      isAllied: false,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    };
    if (existing.isAllied) continue;

    const nextScore = Math.max(-100, existing.score + mods.neighborBacklashPenalty);
    const shouldCancelTrade = existing.hasTradeAgreement && nextScore < -15;
    if (shouldCancelTrade) cancelledTradeCount += 1;

    nextRelations[rKey] = {
      ...existing,
      score: nextScore,
      hasTradeAgreement: shouldCancelTrade ? false : existing.hasTradeAgreement,
      improveLockedUntilTick: Math.max(existing.improveLockedUntilTick ?? 0, tick + 90),
      improveLockedByNationId: nbId,
    };
    alarmedNationNames.push(nbNation.name);
  }

  return {
    relations: nextRelations,
    alarmedNationNames,
    cancelledTradeCount,
  };
}
