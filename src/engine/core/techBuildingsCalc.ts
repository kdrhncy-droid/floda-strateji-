import type { Territory, TerritoryBuildings } from '../../types/game';

/**
 * Modular helpers for the 7 tech-unlocked advanced buildings:
 * - fusionReactor (sci_4b): High clean energy + local GDP/research
 * - airDefenseComplex (mil_2b): Province defense + defender casualty reduction
 * - militaryAcademy (mil_3): Combat strength + manpower + garrison upkeep discount
 * - industrialComplex (eco_2): Heavy industrial GDP & production + research
 * - centralBankBranch (eco_3b): Local tax + trade + inflation suppression
 * - researchCenter (sci_5): High research output + research cap + legacy
 * - diplomaticEmbassy (adm_2b): Legacy + admin cost discount + unrest relief
 */
export interface AdvancedBuildingsProvinceBonus {
  extraResearchDaily: number;
  extraManpowerDaily: number;
  extraTradeWeight: number;
  extraTaxFraction: number;
  extraAdminDiscount: number;
  extraInflationRelief: number;
  extraGarrisonUpkeepDiscount: number;
}

export function computeAdvancedBuildingsProvinceEffects(
  bld: Partial<TerritoryBuildings>,
  assimEff: number,
  isBlockadedByFleet: boolean
): AdvancedBuildingsProvinceBonus {
  const fusion = bld.fusionReactor || 0;
  const milAcad = bld.militaryAcademy || 0;
  const indComp = bld.industrialComplex || 0;
  const bank = bld.centralBankBranch || 0;
  const resCenter = bld.researchCenter || 0;
  const embassy = bld.diplomaticEmbassy || 0;

  return {
    extraResearchDaily:
      (resCenter * 4.2 + indComp * 1.1 + fusion * 0.9) * assimEff,
    extraManpowerDaily: milAcad * 95 * assimEff,
    extraTradeWeight:
      bank * (isBlockadedByFleet ? 0.08 : 0.14) * assimEff,
    extraTaxFraction: bank * 0.2,
    extraAdminDiscount: Math.min(0.32, embassy * 0.08),
    extraInflationRelief: bank * 0.025,
    extraGarrisonUpkeepDiscount: Math.min(0.24, milAcad * 0.06),
  };
}

export function computeAdvancedBuildingsResearchContrib(
  bld: Partial<TerritoryBuildings>,
  assimEff: number
): { rawOutput: number; advancedCount: number; devLevels: number } {
  const fusion = bld.fusionReactor || 0;
  const indComp = bld.industrialComplex || 0;
  const resCenter = bld.researchCenter || 0;
  const embassy = bld.diplomaticEmbassy || 0;
  const bank = bld.centralBankBranch || 0;
  return {
    rawOutput: (resCenter * 52 + indComp * 14 + fusion * 12) * assimEff,
    advancedCount: (resCenter * 1.8 + indComp * 0.4 + fusion * 0.35) * assimEff,
    devLevels: fusion + indComp + bank + resCenter + embassy,
  };
}

export function computeAdvancedBuildingsManpowerCap(
  territories: Territory[],
  getAssimEff: (t: Territory) => number
): number {
  let bonus = 0;
  for (const t of territories) {
    const milAcad = t.buildings?.militaryAcademy || 0;
    if (milAcad > 0) {
      bonus += milAcad * 7_500 * getAssimEff(t);
    }
  }
  return bonus;
}

export function computeAdvancedBuildingsCombatDelta(
  territory: Territory | undefined,
  isDefender: boolean
): { combatDelta: number; defenderCasualtyReduction: number } {
  if (!territory?.buildings) {
    return { combatDelta: 0, defenderCasualtyReduction: 0 };
  }
  const ad = territory.buildings.airDefenseComplex || 0;
  const acad = territory.buildings.militaryAcademy || 0;
  const combatDelta =
    Math.min(0.24, acad * 0.06) + (isDefender ? ad * 0.22 : 0);
  const defenderCasualtyReduction = isDefender ? Math.min(0.2, ad * 0.05) : 0;
  return { combatDelta, defenderCasualtyReduction };
}

export const ADVANCED_BUILDING_MAINTENANCE_PER_LEVEL: Record<
  | 'fusionReactor'
  | 'airDefenseComplex'
  | 'militaryAcademy'
  | 'industrialComplex'
  | 'centralBankBranch'
  | 'researchCenter'
  | 'diplomaticEmbassy',
  number
> = {
  fusionReactor: 1.7,
  airDefenseComplex: 1.4,
  militaryAcademy: 1.5,
  industrialComplex: 1.6,
  centralBankBranch: 1.5,
  researchCenter: 1.9,
  diplomaticEmbassy: 1.2,
};
