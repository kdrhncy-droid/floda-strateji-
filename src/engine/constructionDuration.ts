import type { Nation } from '../types/game';
import { computeTechAdvantageModifiers } from './researchAndAdvantagesEngine';
import { computeCivilizationLegacyModifiers } from './civilizationLegacyEngine';
import { computeNationFocusModifiers } from './nationalFocusEngine';

/** Multipliers shared by individual construction, batch construction and previews. */
export function getBuildingDurationMultiplier(nation: Nation): number {
  let multiplier = computeTechAdvantageModifiers(nation).buildDurationMult *
    computeCivilizationLegacyModifiers(nation).buildDurationMult *
    computeNationFocusModifiers(nation).buildDurationMult;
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
