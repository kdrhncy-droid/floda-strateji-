import type { GameModeId, Nation } from '../../types/game';
import { getTechTreeForMode } from '../../data/world2026Data';
import { areTechPrerequisitesMet } from '../../engine/techPrerequisiteUtils';

export interface ScienceResearchTierSummary {
  currentTier: number;
  activeResearchTier: number | null;
  maxResearchableTier: number;
}

/**
 * Summarizes the player's highest completed technology tier, active project tier,
 * and highest tier directly researchable now across the full campaign tree.
 */
export function getScienceResearchTierSummary(
  nation: Pick<Nation, 'unlockedTechs' | 'activeResearch'>,
  gameMode: GameModeId = 'STANDARD_2026'
): ScienceResearchTierSummary {
  const techTree = getTechTreeForMode(gameMode);
  const unlocked = new Set(nation.unlockedTechs ?? []);
  const currentTier = techTree.reduce(
    (tier, tech) => (unlocked.has(tech.id) ? Math.max(tier, tech.tier) : tier),
    0
  );
  const activeResearchTier = techTree.find(
    (tech) => tech.id === nation.activeResearch?.techId
  )?.tier ?? null;
  const maxCurrentlyEligibleTier = techTree.reduce(
    (tier, tech) =>
      !unlocked.has(tech.id) && areTechPrerequisitesMet(tech, nation.unlockedTechs ?? [])
        ? Math.max(tier, tech.tier)
        : tier,
    0
  );

  return {
    currentTier,
    activeResearchTier,
    maxResearchableTier: Math.max(currentTier, maxCurrentlyEligibleTier),
  };
}
