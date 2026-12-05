import type { ActiveWar, Territory } from '../../types/game';

export type CampaignOutcome = 'VICTORY' | 'DEFEAT' | null;

/**
 * Evaluates whether the player has achieved campaign victory or suffered defeat.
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
  const all = Object.values(territories);
  if (all.length === 0) return null;
  let ownedCount = 0;
  let occupiedPlayerHomelandCount = 0;
  for (let i = 0; i < all.length; i++) {
    const t = all[i];
    if (t.ownerId === playerNationId) {
      ownedCount++;
    } else if (
      t.isOccupied &&
      (t.occupiedFromId ?? t.coreOwnerId) === playerNationId
    ) {
      occupiedPlayerHomelandCount++;
    }
  }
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
  if (!dismissedVictoryBanner && ownedCount >= Math.ceil(all.length * 0.45)) {
    return 'VICTORY';
  }
  return null;
}
