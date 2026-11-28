import { RESOURCE_INFO } from "../../data/world2026Data";
import { Nation, ResourceType, Territory } from "../../types/game";
import { calculateProvinceDevelopment } from "./provinceDevelopmentCalc";

export interface NationEconomyResourceSource {
  resource: ResourceType;
  label: string;
  name: string;
  shortName: string;
  icon: string;
  color: string;
  provinceCount: number;
  economyContribution: number;
  totalValue: number;
  sharePct: number;
}

export interface NationEconomyInvestmentLine {
  buildingId: string;
  id: string;
  label: string;
  totalLevels: number;
  estimatedEconomyValue: number;
  boostSummary: string;
}

export interface NationEconomySourcesSummary {
  nationId: string;
  totalEconomy: number;
  provinceCount: number;
  avgInvestmentMult: number;
  resourceSources: NationEconomyResourceSource[];
  investments: NationEconomyInvestmentLine[];
  currentEconomyValue: number;
  territoryCount: number;
  avgTechMult: number;
  resourceBreakdown: NationEconomyResourceSource[];
  investmentBreakdown: NationEconomyInvestmentLine[];
}

export function computeNationEconomySummary(
  nation: Nation,
  territories: Record<string, Territory>
): NationEconomySourcesSummary {
  const owned = Object.values(territories).filter(
    (t) => t && t.ownerId === nation.id
  );

  let currentEconomyValue = 0;
  let techMultSum = 0;
  let invMultSum = 0;
  const byResource = new Map<
    ResourceType,
    { provinceCount: number; totalValue: number }
  >();

  let factoryLvl = 0;
  let factoryContrib = 0;
  let tradeHubLvl = 0;
  let shipyardLvl = 0;
  let tradeContrib = 0;
  let mintLvl = 0;
  let granaryLvl = 0;
  let mintGranaryContrib = 0;
  let eduAndPalaceLvl = 0;
  let eduContrib = 0;

  for (const t of owned) {
    const dev = calculateProvinceDevelopment(t, nation);
    currentEconomyValue += dev.effectiveDailyGdp;
    techMultSum += dev.techInvestmentMult;
    invMultSum += dev.totalInvestmentMult;

    const prev = byResource.get(t.resource) || { provinceCount: 0, totalValue: 0 };
    byResource.set(t.resource, {
      provinceCount: prev.provinceCount + 1,
      totalValue: prev.totalValue + dev.effectiveDailyGdp,
    });

    const b = t.buildings || {
      factory: 0,
      tradeHub: 0,
      shipyard: 0,
      mint: 0,
      granary: 0,
      school: 0,
      highSchool: 0,
      university: 0,
      capitalPalace: 0,
    };
    const fL = b.factory || 0;
    const thL = b.tradeHub || 0;
    const syL = b.shipyard || 0;
    const mL = b.mint || 0;
    const gL = b.granary || 0;
    const eL =
      (b.school || 0) +
      (b.highSchool || 0) +
      (b.university || 0) +
      (b.capitalPalace || 0);

    factoryLvl += fL;
    tradeHubLvl += thL;
    shipyardLvl += syL;
    mintLvl += mL;
    granaryLvl += gL;
    eduAndPalaceLvl += eL;

    const unitBase = dev.baseResourceValue * 0.25;
    factoryContrib += fL * 0.36 * unitBase;
    tradeContrib += (thL * 0.22 + syL * 0.24) * unitBase;
    mintGranaryContrib += (mL * 0.16 + gL * 0.15) * unitBase;
    eduContrib +=
      ((b.university || 0) * 0.12 +
        (b.highSchool || 0) * 0.1 +
        (b.school || 0) * 0.06 +
        (b.capitalPalace || 0) * 0.18) *
      unitBase;
  }

  const denom = Math.max(1, currentEconomyValue);
  const resourceSources: NationEconomyResourceSource[] = Array.from(
    byResource.entries()
  )
    .map(([resource, agg]) => {
      const meta = RESOURCE_INFO[resource] || RESOURCE_INFO.TAHIL;
      const roundedVal = Math.round(agg.totalValue);
      return {
        resource,
        label: meta.name,
        name: meta.name,
        shortName: meta.shortName,
        icon: meta.icon,
        color: meta.color,
        provinceCount: agg.provinceCount,
        economyContribution: roundedVal,
        totalValue: roundedVal,
        sharePct: Math.max(1, Math.round((agg.totalValue / denom) * 100)),
      };
    })
    .sort((a, b) => b.totalValue - a.totalValue);

  const investments: NationEconomyInvestmentLine[] = [];
  if (factoryLvl > 0) {
    investments.push({
      buildingId: 'factory',
      id: 'factory',
      label: 'Sanayi & İmalathane Yatırımı',
      totalLevels: factoryLvl,
      estimatedEconomyValue: Math.max(1, Math.round(factoryContrib)),
      boostSummary: `+%${factoryLvl * 25} üretim tabanı`,
    });
  }
  if (tradeHubLvl + shipyardLvl > 0) {
    investments.push({
      buildingId: 'trade',
      id: 'trade',
      label: 'Ticaret & Tersane Ağı',
      totalLevels: tradeHubLvl + shipyardLvl,
      estimatedEconomyValue: Math.max(1, Math.round(tradeContrib)),
      boostSummary: `Sv.${tradeHubLvl} Ticaret · Sv.${shipyardLvl} Tersane`,
    });
  }
  if (mintLvl + granaryLvl > 0) {
    investments.push({
      buildingId: 'mint_granary',
      id: 'mint_granary',
      label: 'Darphane & Tarım Ambarları',
      totalLevels: mintLvl + granaryLvl,
      estimatedEconomyValue: Math.max(1, Math.round(mintGranaryContrib)),
      boostSummary: `Sv.${mintLvl} Darphane · Sv.${granaryLvl} Ambar`,
    });
  }
  if (eduAndPalaceLvl > 0) {
    investments.push({
      buildingId: 'edu_palace',
      id: 'edu_palace',
      label: 'Medrese, Üniversite & Saray',
      totalLevels: eduAndPalaceLvl,
      estimatedEconomyValue: Math.max(1, Math.round(eduContrib)),
      boostSummary: `Sv.${eduAndPalaceLvl} bilim/yönetim yatırımı`,
    });
  }

  const totalRounded = Math.round(currentEconomyValue);
  return {
    nationId: nation.id,
    totalEconomy: totalRounded,
    provinceCount: owned.length,
    avgInvestmentMult:
      owned.length > 0
        ? Number((invMultSum / owned.length).toFixed(2))
        : 1.0,
    resourceSources,
    investments,
    currentEconomyValue: totalRounded,
    territoryCount: owned.length,
    avgTechMult:
      owned.length > 0
        ? Number((techMultSum / owned.length).toFixed(2))
        : 1.0,
    resourceBreakdown: resourceSources,
    investmentBreakdown: investments,
  };
}

