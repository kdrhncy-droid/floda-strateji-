import { Nation, Territory } from '../../types/game';
import { computeCivilizationLegacyModifiers } from '../civilizationLegacyEngine';
import { calculateProvinceDevelopment } from '../simulationEngine';

export interface PeaceScoreCostContext {
  victorNation?: Nation;
  victorProvinceCount?: number;
  defeatedProvinceCount?: number;
}

/**
 * AoH3 `GV_Peace`-inspired Province Peace Score Cost (Hibrit Barış scale, v1.7.0):
 * - Scales with local province development & urbanization (`dev.developmentScore`)
 * - Standard (rural) provinces cost ~3..10 points, capitals / major cities ~11..16 points.
 * - `sovereigntyScale` is INVERTED vs. the old 100-point cap: the larger the victor empire is
 *   relative to the defeated nation, the CHEAPER its rural provinces become (0.85x / 0.75x / 0.65x)
 *   so multi-province empires can be dismantled in 2-3 wars instead of ~10 nibbled wars.
 * - Occupied provinces -24%, unoccupied +12%.
 * - Strong Core (`Öz Vatan`) / reconquest discount (-58%) and `CONQUEST_CLAIMS` Civilization Legacy (-6%..-18%).
 */
export function calculateProvincePeaceScoreCost(
  territory: Territory,
  ownerNation: Nation | undefined,
  isOccupiedByUs: boolean,
  context?: PeaceScoreCostContext
): number {
  const dev = calculateProvinceDevelopment(territory, ownerNation);
  const baseDevCost = Math.max(6, Math.min(16, 6 + dev.developmentScore * 0.12));

  const defeatedProvs = Math.max(1, context?.defeatedProvinceCount ?? 5);
  const victorProvs = Math.max(1, context?.victorProvinceCount ?? 10);
  const sizeRatio = victorProvs / defeatedProvs;

  // Capitals / major cities: 11..16 pts after multipliers
  const capitalBonus = territory.isCapital
    ? defeatedProvs <= 3
      ? 5
      : defeatedProvs <= 7
      ? 7
      : 9
    : 0;

  // Inverted sovereignty scale: big multi-province empires have cheaper rural provinces.
  let sovereigntyScale = 1.0;
  if (defeatedProvs <= 3) {
    sovereigntyScale = 1.0;
  } else if (defeatedProvs <= 6) {
    sovereigntyScale = 0.9;
  } else {
    sovereigntyScale = sizeRatio >= 6 ? 0.65 : sizeRatio >= 3 ? 0.75 : 0.85;
  }

  const rawCost = (baseDevCost + capitalBonus) * sovereigntyScale;
  let adjusted = isOccupiedByUs ? rawCost * 0.76 : rawCost * 1.12;

  if (context?.victorNation && territory.coreOwnerId === context.victorNation.id) {
    adjusted *= 0.42;
  }

  if (context?.victorNation) {
    const legMods = computeCivilizationLegacyModifiers(context.victorNation);
    adjusted *= legMods.peaceWarScoreCostMult;
    if (context.victorNation.unlockedTechs?.includes('adm_9')) {
      adjusted *= 0.9;
    }
  }

  return Math.max(2, Math.min(24, Math.round(adjusted)));
}
