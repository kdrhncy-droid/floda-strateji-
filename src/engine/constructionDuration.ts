import type { GameModeId, Nation } from '../types/game';
import { computeTechAdvantageModifiers } from './researchAndAdvantagesEngine';
import { computeCivilizationLegacyModifiers } from './civilizationLegacyEngine';
import { computeNationFocusModifiers } from './nationalFocusEngine';

/**
 * Multipliers shared by individual construction, batch construction and previews.
 *
 * `campaignGameMode` MUST be passed by every caller: historical focus packs are
 * mode-scoped, so omitting it silently drops focus construction bonuses for
 * nations whose focuses only exist in WW2_1934 (or any other campaign mode).
 */
export function getBuildingDurationMultiplier(
  nation: Nation,
  campaignGameMode: GameModeId = 'STANDARD_2026'
): number {
  let multiplier = computeTechAdvantageModifiers(nation).buildDurationMult *
    computeCivilizationLegacyModifiers(nation).buildDurationMult *
    computeNationFocusModifiers(nation, campaignGameMode).buildDurationMult;
  if (nation.unlockedTechs?.includes('adm_3b')) multiplier *= 0.82;
  if (nation.unlockedTechs?.includes('eco_11b')) multiplier *= 0.9;
  return multiplier;
}

/** Actual construction time, excluding time waiting behind other items in the queue. */
export function calculateBuildingConstructionDays(
  baseDays: number | null | undefined,
  currentLevel: number,
  durationMultiplier: number,
): number {
  const base = Math.max(110, (baseDays ?? 145) + currentLevel * 65);
  return Math.max(60, Math.round(base * durationMultiplier));
}
