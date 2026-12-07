import type { Nation, Territory } from '../../../types/game';
import type { EmpireActionPatch } from '../empireActionTypes';
import { computeNationConstructionCapacity } from '../../energyAndConstructionEngine';

export const CONSTRUCTION_OFFICE_MAX_TIER = 5;

export function computeConstructionOfficeUpgradeCost(tier: number): number {
  const nextTier = Math.max(0, Math.min(CONSTRUCTION_OFFICE_MAX_TIER, Math.floor(tier))) + 1;
  return Math.round(850 * Math.pow(nextTier, 1.7));
}

export function upgradeConstructionOfficeDomain(params: {
  nation: Nation | undefined;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nation, nations, territories, playerNationId } = params;
  if (!nation || nation.id !== playerNationId) return {};

  const currentTier = Math.max(0, Math.min(CONSTRUCTION_OFFICE_MAX_TIER, Math.floor(nation.constructionOfficeTier ?? 0)));
  if (currentTier >= CONSTRUCTION_OFFICE_MAX_TIER) {
    return { toastMessage: 'Ulusal Şantiye Müdürlüğü zaten 5. seviyede.' };
  }

  const cost = computeConstructionOfficeUpgradeCost(currentTier);
  if (nation.treasury < cost) {
    return { toastMessage: `Şantiye Müdürlüğünü yükseltmek için ${cost.toLocaleString('tr-TR')} Altın gerekli.` };
  }

  const currentCapacity = computeNationConstructionCapacity(nation, territories);
  if (currentCapacity.maxConcurrent >= 32) {
    return { toastMessage: 'Ulusal eşzamanlı şantiye sınırına ulaşıldı.' };
  }

  const nextTier = currentTier + 1;
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...nation,
        constructionOfficeTier: nextTier,
        treasury: nation.treasury - cost,
      },
    },
    toastMessage: `Ulusal Şantiye Müdürlüğü ${nextTier}. seviyeye yükseltildi: +1 eşzamanlı şantiye.`,
    soundCue: 'build',
  };
}
