import type { Nation, Territory } from '../../../types/game';
import {
  computeInvestInProvinceManpowerCost,
  computeResearchAcademyInvestmentCost,
  getNationLegacyPoints,
} from '../../civilizationLegacyEngine';
import { estimateProvinceEconomyInvestmentRoi } from '../../core/economyInvestmentRoi';
import { cleanProvinceName } from '../../../utils/formatters';

export interface BulkEconomyPackagePreview {
  batchSize: 1 | 3 | 5 | 10;
  label: string;
  subtitle: string;
  targetTerritoryIds: string[];
  targetNamesSummary: string;
  totalGoldCost: number;
  totalLegacyCost: number;
  totalGdpGain: number;
  estimatedDailyGoldGain: number;
  canAfford: boolean;
  availableSteps: number;
}

export interface BulkManpowerPackagePreview {
  batchSize: 1 | 3 | 5 | 10;
  label: string;
  subtitle: string;
  targetTerritoryIds: string[];
  targetNamesSummary: string;
  totalGoldCost: number;
  totalMonthlyManpowerGain: number;
  totalCapGain: number;
  canAfford: boolean;
  availableSteps: number;
}

export interface TechnologyInvestmentPackagePreview {
  tierCount: 1 | 2 | 3;
  label: string;
  subtitle: string;
  totalGoldCost: number;
  totalLegacyCost: number;
  permanentMonthlyScienceGain: number;
  permanentCapGain: number;
  instantResearchProgressGain: number;
  canAfford: boolean;
  isGrantOnly: boolean;
}

const BATCH_TIERS: Array<{
  size: 1 | 3 | 5 | 10;
  ecoLabel: string;
  ecoSub: string;
  mpLabel: string;
  mpSub: string;
}> = [
  {
    size: 1,
    ecoLabel: '1 Eyalet Yatırımı',
    ecoSub: 'En yüksek verimli tek şehir',
    mpLabel: '1 Şehir Seferberliği',
    mpSub: 'En uygun maliyetli tek şehir',
  },
  {
    size: 3,
    ecoLabel: '3 Eyalet Toplu Yatırım',
    ecoSub: 'Bölgesel kalkınma paketi',
    mpLabel: '3 Şehir Toplu Yatırım',
    mpSub: 'Bölgesel kışla & kura hamlesi',
  },
  {
    size: 5,
    ecoLabel: '5 Eyalet Toplu Yatırım',
    ecoSub: 'Orta ölçekli imar hamlesi',
    mpLabel: '5 Şehir Toplu Yatırım',
    mpSub: 'Orta ölçekli ihtiyat genişlemesi',
  },
  {
    size: 10,
    ecoLabel: '10 Eyalet Ulusal Hamle',
    ecoSub: 'Geniş çaplı ulusal yatırım',
    mpLabel: '10 Şehir Ulusal Seferberlik',
    mpSub: 'Ülke genelinde toplu insan gücü',
  },
];

/**
 * Simulates AoH3-style bulk province economy investment packages (1x, 3x, 5x, 10x)
 * with exact anti-snowball diminishing returns and progressive saturation costs.
 */
export function computeBulkEconomyInvestmentPackages(
  nation: Nation,
  territories: Record<string, Territory>,
  preferredFirstTerritoryId?: string | null
): {
  packages: BulkEconomyPackagePreview[];
  nationalUtilizationPct: number;
  totalInvestedGdp: number;
  totalMaxCap: number;
} {
  const owned = Object.values(territories).filter(
    (t) => t && t.ownerId === nation.id && !t.isOccupied && !t.rebelHeld
  );
  const ownedCount = Math.max(1, owned.length);

  let totalInvestedGdp = 0;
  let totalMaxCap = 0;
  for (const t of owned) {
    const roi = estimateProvinceEconomyInvestmentRoi(t, nation, ownedCount);
    totalInvestedGdp += roi.currentInvested;
    totalMaxCap += roi.maxCap;
  }
  const nationalUtilizationPct =
    totalMaxCap > 0
      ? Math.min(100, Math.round((totalInvestedGdp / totalMaxCap) * 100))
      : 100;

  const availLegacy = getNationLegacyPoints(nation);

  const packages: BulkEconomyPackagePreview[] = BATCH_TIERS.map((tier) => {
    const simTerritories = new Map<string, Territory>(
      owned.map((t) => [t.id, { ...t }])
    );
    const chosenIds: string[] = [];
    const chosenNames: string[] = [];
    let totalGoldCost = 0;
    let totalLegacyCost = 0;
    let totalGdpGain = 0;
    let estimatedDailyGoldGain = 0;

    for (let step = 0; step < tier.size; step++) {
      let bestCandidate: {
        t: Territory;
        roi: ReturnType<typeof estimateProvinceEconomyInvestmentRoi>;
      } | null = null;

      if (step === 0 && preferredFirstTerritoryId && simTerritories.has(preferredFirstTerritoryId)) {
        const pref = simTerritories.get(preferredFirstTerritoryId)!;
        const prefRoi = estimateProvinceEconomyInvestmentRoi(pref, nation, ownedCount);
        if (prefRoi.remainingCap > 0) {
          bestCandidate = { t: pref, roi: prefRoi };
        }
      }

      if (!bestCandidate) {
        const candidates = Array.from(simTerritories.values())
          .map((t) => ({
            t,
            roi: estimateProvinceEconomyInvestmentRoi(t, nation, ownedCount),
          }))
          .filter((x) => x.roi.remainingCap > 0)
          .sort((a, b) => {
            const aPay = a.roi.paybackDays > 0 ? a.roi.paybackDays : 99999;
            const bPay = b.roi.paybackDays > 0 ? b.roi.paybackDays : 99999;
            if (aPay !== bPay) return aPay - bPay;
            return a.roi.goldCost - b.roi.goldCost;
          });
        bestCandidate = candidates[0] ?? null;
      }

      if (!bestCandidate) break;

      const { t, roi } = bestCandidate;
      // Progressive batch anti-snowball surcharge (+4% per simultaneous batch step after the 2nd)
      const batchAntiSnowballMult = step >= 2 ? 1 + (step - 1) * 0.04 : 1;
      const stepGold = Math.round(roi.goldCost * batchAntiSnowballMult);
      const stepLegacy = roi.legacyCost;
      const nextInvested = Math.min(roi.maxCap, roi.currentInvested + roi.gainGdp);
      const actualDelta = Math.max(1, nextInvested - roi.currentInvested);

      totalGoldCost += stepGold;
      totalLegacyCost += stepLegacy;
      totalGdpGain += actualDelta;
      estimatedDailyGoldGain += roi.estimatedDailyGoldGain;
      chosenIds.push(t.id);
      const cleanName = cleanProvinceName(t.name);
      if (!chosenNames.includes(cleanName)) {
        chosenNames.push(cleanName);
      }

      simTerritories.set(t.id, {
        ...t,
        baseGdp: (t.baseGdp || 20) + actualDelta,
        economyInvested: nextInvested,
      });
    }

    const summaryNames =
      chosenNames.length <= 2
        ? chosenNames.join(', ')
        : `${chosenNames.slice(0, 2).join(', ')} +${chosenNames.length - 2}`;

    return {
      batchSize: tier.size,
      label: tier.ecoLabel,
      subtitle: tier.ecoSub,
      targetTerritoryIds: chosenIds,
      targetNamesSummary: summaryNames || 'Tavan Dolu',
      totalGoldCost,
      totalLegacyCost,
      totalGdpGain,
      estimatedDailyGoldGain: Number(estimatedDailyGoldGain.toFixed(2)),
      availableSteps: chosenIds.length,
      canAfford:
        chosenIds.length > 0 &&
        nation.treasury >= totalGoldCost &&
        availLegacy >= totalLegacyCost,
    };
  });

  return {
    packages,
    nationalUtilizationPct,
    totalInvestedGdp,
    totalMaxCap,
  };
}

/**
 * Simulates AoH3-style bulk province manpower investment packages (1x, 3x, 5x, 10x)
 * with anti-snowball national saturation scaling so players feel steady growth without early-game manpower floods.
 */
export function computeBulkManpowerInvestmentPackages(
  nation: Nation,
  territories: Record<string, Territory>
): {
  packages: BulkManpowerPackagePreview[];
  nationalUtilizationPct: number;
  totalLevels: number;
  totalMaxLevels: number;
} {
  const owned = Object.values(territories).filter(
    (t) => t && t.ownerId === nation.id && !t.isOccupied && !t.rebelHeld
  );

  let totalLevels = 0;
  let totalMaxLevels = 0;
  for (const t of owned) {
    const info = computeInvestInProvinceManpowerCost(t, nation);
    totalLevels += info.currentLevel;
    totalMaxLevels += info.maxLevel;
  }
  const nationalUtilizationPct =
    totalMaxLevels > 0
      ? Math.min(100, Math.round((totalLevels / totalMaxLevels) * 100))
      : 100;

  const packages: BulkManpowerPackagePreview[] = BATCH_TIERS.map((tier) => {
    const simTerritories = new Map<string, Territory>(
      owned.map((t) => [t.id, { ...t }])
    );
    const chosenIds: string[] = [];
    const chosenNames: string[] = [];
    let totalGoldCost = 0;
    let totalMonthlyManpowerGain = 0;
    let totalCapGain = 0;

    for (let step = 0; step < tier.size; step++) {
      const candidates = Array.from(simTerritories.values())
        .map((t) => ({
          t,
          info: computeInvestInProvinceManpowerCost(t, nation),
        }))
        .filter((x) => x.info.currentLevel < x.info.maxLevel)
        .sort(
          (a, b) =>
            a.info.goldCost - b.info.goldCost ||
            Number(b.t.isCapital) - Number(a.t.isCapital)
        );

      const best = candidates[0];
      if (!best) break;

      const { t, info } = best;
      totalGoldCost += info.goldCost;
      totalMonthlyManpowerGain += info.monthlyManpowerGain;
      totalCapGain += info.capGain;
      chosenIds.push(t.id);
      const cleanName = cleanProvinceName(t.name);
      if (!chosenNames.includes(cleanName)) {
        chosenNames.push(cleanName);
      }

      simTerritories.set(t.id, {
        ...t,
        manpowerInvested: info.currentLevel + 1,
      });
    }

    const summaryNames =
      chosenNames.length <= 2
        ? chosenNames.join(', ')
        : `${chosenNames.slice(0, 2).join(', ')} +${chosenNames.length - 2}`;

    return {
      batchSize: tier.size,
      label: tier.mpLabel,
      subtitle: tier.mpSub,
      targetTerritoryIds: chosenIds,
      targetNamesSummary: summaryNames || 'Azami Kademe',
      totalGoldCost,
      totalMonthlyManpowerGain,
      totalCapGain,
      availableSteps: chosenIds.length,
      canAfford: chosenIds.length > 0 && nation.treasury >= totalGoldCost,
    };
  });

  return {
    packages,
    nationalUtilizationPct,
    totalLevels,
    totalMaxLevels,
  };
}

/**
 * Computes AoH3-style Technology & Science investment packages (1x, 2x, 3x) with
 * anti-snowball diminishing returns: as unlockedTechs and researchInvestmentTier rise,
 * costs scale upward and instant research grants taper gently.
 */
export function computeTechnologyInvestmentPackages(
  nation: Nation
): {
  packages: TechnologyInvestmentPackagePreview[];
  currentTier: number;
  maxTier: number;
  saturationDampenerPct: number;
} {
  const baseInfo = computeResearchAcademyInvestmentCost(nation);
  const availLegacy = getNationLegacyPoints(nation);
  const unlockedCount = (nation.unlockedTechs || []).length;
  const currentTier = baseInfo.currentTier;
  const maxTier = baseInfo.maxTier;

  // Anti-snowball dampener: early tech investments feel impactful, but high tech levels
  // taper the instant research bonus so the player cannot buy through the entire tech tree early.
  const saturationFactor = 1 / (1 + unlockedCount * 0.09 + currentTier * 0.11);
  const saturationDampenerPct = Math.round(saturationFactor * 100);

  const tierDefs: Array<{ count: 1 | 2 | 3; label: string; subtitle: string }> = [
    {
      count: 1,
      label: 'Darülfünun & Bilim Fonu (1 Kademe)',
      subtitle: 'Kalıcı aylık araştırma + anlık Ar-Ge ivmesi',
    },
    {
      count: 2,
      label: 'Ulusal Enstitü Hamlesi (2 Kademe)',
      subtitle: 'Orta ölçekli toplu teknoloji yatırımı',
    },
    {
      count: 3,
      label: 'Büyük Bilim Seferberliği (3 Kademe)',
      subtitle: 'Kapsamlı akademi ve laboratuvar atılımı',
    },
  ];

  const packages: TechnologyInvestmentPackagePreview[] = tierDefs.map((def) => {
    let simNation: Nation = { ...nation };
    let totalGoldCost = 0;
    let totalLegacyCost = 0;
    let permanentMonthlyScienceGain = 0;
    let permanentCapGain = 0;
    let instantResearchProgressGain = 0;
    let isGrantOnly = false;

    for (let s = 0; s < def.count; s++) {
      const info = computeResearchAcademyInvestmentCost(simNation);
      if (info.currentTier < info.maxTier) {
        totalGoldCost += info.goldCost;
        totalLegacyCost += info.legacyCost;
        permanentMonthlyScienceGain += 3.5;
        permanentCapGain += 6;
        const stepInstant = Math.max(
          14,
          Math.round(48 * (1 / (1 + unlockedCount * 0.09 + info.currentTier * 0.12)))
        );
        instantResearchProgressGain += stepInstant;
        simNation = {
          ...simNation,
          researchInvestmentTier: info.currentTier + 1,
        };
      } else {
        // When permanent Academy tiers are full, allow anti-snowball Ar-Ge Teşvik Fonu
        isGrantOnly = s === 0;
        const grantGold = Math.round(
          (620 + unlockedCount * 65 + s * 180) * (1 + s * 0.12)
        );
        const grantLegacy = Math.max(5, 6 + Math.floor(unlockedCount / 4) + s * 2);
        const stepInstant = Math.max(
          12,
          Math.round(52 * (1 / (1 + unlockedCount * 0.11 + s * 0.2)))
        );
        totalGoldCost += grantGold;
        totalLegacyCost += grantLegacy;
        instantResearchProgressGain += stepInstant;
      }
    }

    return {
      tierCount: def.count,
      label: def.label,
      subtitle: isGrantOnly
        ? 'Akademi tavanında anlık Ar-Ge teşvik paketi (azalan verim)'
        : def.subtitle,
      totalGoldCost,
      totalLegacyCost,
      permanentMonthlyScienceGain: Number(permanentMonthlyScienceGain.toFixed(1)),
      permanentCapGain,
      instantResearchProgressGain,
      isGrantOnly,
      canAfford:
        nation.treasury >= totalGoldCost && availLegacy >= totalLegacyCost,
    };
  });

  return {
    packages,
    currentTier,
    maxTier,
    saturationDampenerPct,
  };
}
