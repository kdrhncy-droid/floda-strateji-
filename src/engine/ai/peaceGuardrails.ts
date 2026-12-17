import type { GameModeId, Territory } from '../../types/game';

/** WW2_1934 peace threshold multiplier (§4.5 balance): scales 1934 peace score thresholds by 1.25x. */
export const WW2_1934_PEACE_THRESHOLD_MULT = 1.25;

/** Full annexation of any multi-province nation requires the victor to hold >= 2x its provinces. */
export const FULL_ANNEX_MIN_PROVINCE_RATIO = 2;

/**
 * Returns true if the victor's province count satisfies the >=2x size guardrail for
 * full annexation. Single-province micro-states remain annexable so 1v1 wars do not deadlock.
 */
export function canFullAnnexTargetBySize(
  victorProvinceCount: number,
  targetProvinceCount: number
): boolean {
  if (targetProvinceCount <= 1) return true;
  return victorProvinceCount >= targetProvinceCount * FULL_ANNEX_MIN_PROVINCE_RATIO;
}

export function countUnoccupiedOwnedProvinces(
  territories: Record<string, Territory>,
  nationId: string
): number {
  let count = 0;
  for (const tid in territories) {
    const t = territories[tid];
    if (t && t.ownerId === nationId && !t.isOccupied) count++;
  }
  return count;
}

export function computeDictateTargetMaxProvs(params: {
  winnerPersonality: string;
  playerHomelandCount: number;
  mayFullAnnexPlayer: boolean;
  gameMode?: GameModeId;
}): number {
  const { winnerPersonality, playerHomelandCount, mayFullAnnexPlayer, gameMode } = params;
  const partialCap =
    playerHomelandCount <= 1
      ? playerHomelandCount
      : Math.min(
          playerHomelandCount - 1,
          Math.max(1, Math.floor(playerHomelandCount * (gameMode === 'WW2_1934' ? 0.35 : 0.45)))
        );
  const rawMax =
    winnerPersonality === 'CONQUEROR' || winnerPersonality === 'REVANCHIST'
      ? mayFullAnnexPlayer
        ? playerHomelandCount
        : partialCap
      : winnerPersonality === 'MERCHANT'
      ? Math.max(1, Math.min(3, Math.ceil(playerHomelandCount * 0.45)))
      : Math.max(1, Math.min(2, Math.ceil(playerHomelandCount * 0.35)));
  return mayFullAnnexPlayer
    ? rawMax
    : Math.min(rawMax, Math.max(1, playerHomelandCount - 1));
}
