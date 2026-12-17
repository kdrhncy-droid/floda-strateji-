import type { ActiveWar, Territory } from '../../types/game';
import {
  evaluateVictoryProgress,
  GRAND_VICTORY_WORLD_SHARE_RATIO,
  STAGED_VICTORY_MIN_MAP_PROVINCES,
} from './victoryProgress';

export type CampaignOutcome = 'VICTORY' | 'DEFEAT' | null;

export {
  classifyTerritoryContinent,
  evaluateVictoryProgress,
  GRAND_VICTORY_WORLD_SHARE_RATIO,
  STAGED_VICTORY_MIN_MAP_PROVINCES,
  type ContinentDominanceStat,
  type ContinentId,
  type VictoryMilestoneItem,
  type VictoryProgressSummary,
  type VictoryTierId,
} from './victoryProgress';

/**
 * Evaluates whether the player has achieved campaign victory or suffered defeat.
 * Victory triggers at staged Tier 3 (Küresel Süper Güç: Victory Score >= 75 or
 * >= 25% world share & >= 30% GDP share on full campaign maps) OR classic Tier 4
 * (>= 45% world territory control on any map).
 * Defers DEFEAT while an Enemy Peace Dictate modal is pending or player homeland
 * remains wartime-occupied during an active war.
 */
export function evaluateCampaignOutcome(
  territories: Record<string, Territory>,
  playerNationId: string,
  dismissedVictoryBanner: boolean,
  options?: {
    hasPendingEnemyPeaceDictate?: boolean;
    activeWars?: ActiveWar[];
  }
): CampaignOutcome {
  let totalCount = 0;
  let ownedCount = 0;
  let occupiedPlayerHomelandCount = 0;
  for (const id in territories) {
    const t = territories[id];
    if (!t) continue;
    totalCount++;
    if (t.ownerId === playerNationId) {
      ownedCount++;
      if (dismissedVictoryBanner) return null;
    } else if (
      t.isOccupied &&
      (t.occupiedFromId ?? t.coreOwnerId) === playerNationId
    ) {
      occupiedPlayerHomelandCount++;
    }
  }
  if (totalCount === 0) return null;
  if (ownedCount === 0) {
    const hasActivePlayerWar = Boolean(
      options?.activeWars?.some(
        (w) =>
          w.attackerId === playerNationId ||
          w.defenderId === playerNationId ||
          w.attackers.includes(playerNationId) ||
          w.defenders.includes(playerNationId)
      )
    );
    if (
      options?.hasPendingEnemyPeaceDictate ||
      (occupiedPlayerHomelandCount > 0 && hasActivePlayerWar)
    ) {
      return null;
    }
    return 'DEFEAT';
  }
  if (!dismissedVictoryBanner) {
    if (ownedCount >= Math.ceil(totalCount * GRAND_VICTORY_WORLD_SHARE_RATIO)) {
      return 'VICTORY';
    }
    if (
      totalCount >= STAGED_VICTORY_MIN_MAP_PROVINCES &&
      evaluateVictoryProgress(territories, playerNationId).isCampaignVictoryReached
    ) {
      return 'VICTORY';
    }
  }
  return null;
}
