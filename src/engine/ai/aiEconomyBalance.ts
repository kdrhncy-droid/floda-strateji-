import { BASE_ARMY_UPKEEP_PER_THOUSAND } from '../core/armyUpkeep';
import { GameModeId, Nation, Territory } from '../../types/game';
import { calculateProvinceDevelopment } from '../core/provinceDevelopmentCalc';
import { getTerritoryAssimilationEfficiency } from '../core/riseAndAssimilationHelpers';
import { computeCivilizationLegacyModifiers } from '../civilizationLegacyEngine';
import {
  calculateInfrastructureUpkeep,
  computeAdminCostMult,
} from '../simulationEngine';
import { TechAdvantageModifiers } from '../researchAndAdvantagesEngine';
import {
  computeNationalSupplyCapacity,
  NationalSupplyCapacityProfile,
} from '../nationalSupplyEngine';
import { computeNationEnergyProfile } from '../energyAndConstructionEngine';

export interface AiWeeklyEconomyInput {
  nation: Nation;
  ownedTerrs: Territory[];
  totalAiGarrison: number;
  weeklyStraitTolls: number;
  activeWarCount: number;
  vassalCount: number;
  courthouseDiscountSum: number;
  capitalPalaceLevels: number;
  crimeEconomyMultiplier: number;
  advMods: TechAdvantageModifiers;
  legMods: ReturnType<typeof computeCivilizationLegacyModifiers>;
  aiDiffIncomeMult: number;
  nationalSupplyProfile?: NationalSupplyCapacityProfile;
  gameMode?: GameModeId;
}

export interface AiWeeklyEconomyResult {
  grossWeeklyGain: number;
  weeklyMilitaryUpkeep: number;
  weeklyInfrastructureUpkeep: number;
  netWeeklyGain: number;
  nextTreasury: number;
}

/** Haftalık parity hesabını bozmadan, AI hazine akışının günlük eşdeğerini verir. */
export function computeAiDailyEconomyNet(
  input: AiWeeklyEconomyInput
): number {
  return computeAiWeeklyEconomyNet(input).netWeeklyGain / 7;
}

/**
 * Computes weekly AI treasury net gain with 7-day parity to `calculateNationEconomy`
 * using pre-grouped owned provinces so weekly updates execute in O(N_territories) total.
 */
export function computeAiWeeklyEconomyNet(
  input: AiWeeklyEconomyInput
): AiWeeklyEconomyResult {
  const {
    nation,
    ownedTerrs,
    totalAiGarrison,
    weeklyStraitTolls,
    activeWarCount,
    vassalCount,
    courthouseDiscountSum,
    capitalPalaceLevels,
    crimeEconomyMultiplier,
    advMods,
    legMods,
    aiDiffIncomeMult,
  } = input;

  const unlockedTechs = nation.unlockedTechs || [];
  const enactedReforms = nation.enactedReforms || [];
  const provCount = ownedTerrs.length;

  let rawBaseProduction = 0;
  let effectiveEmpireProvs = 0;
  let unassimilatedCount = 0;
  let mintTaxBoost = 0;

  for (const t of ownedTerrs) {
    effectiveEmpireProvs += t.isDenseSubDistrict ? 0.12 : 1;
    const assimEff = getTerritoryAssimilationEfficiency(t, nation.id);
    if (assimEff < 1.0) unassimilatedCount += 1;
    const dev = calculateProvinceDevelopment(t, nation);
    const effectiveProd = dev.effectiveDailyGdp * assimEff;
    rawBaseProduction += effectiveProd;
    mintTaxBoost +=
      effectiveProd *
      ((t.buildings?.mint || 0) * 0.14 + (t.buildings?.capitalPalace || 0) * 0.12);
  }

  const safeEffProvs = Math.max(1, effectiveEmpireProvs);
  const empireScale =
    safeEffProvs <= 2
      ? 1.0
      : Math.max(0.18, 1.56 / Math.pow(safeEffProvs, 0.68));
  const baseProduction = rawBaseProduction * empireScale;
  const mintTaxBase = mintTaxBoost * empireScale;

  const warExhaustion = Math.max(0, Math.min(100, nation.warExhaustion || 0));
  const warEconomyDrag =
    warExhaustion > 0 || activeWarCount > 1
      ? Math.max(
          0.45,
          1 -
            (warExhaustion / 100) * 0.36 -
            Math.max(0, activeWarCount - 1) * 0.06
        )
      : 1.0;

  let taxTechMult = 1.0;
  if (unlockedTechs.includes('eco_1')) taxTechMult += 0.15;
  if (unlockedTechs.includes('eco_3b')) taxTechMult += 0.12;
  if (unlockedTechs.includes('eco_4')) taxTechMult += 0.2;
  if (unlockedTechs.includes('eco_6')) taxTechMult += 0.2;
  if (unlockedTechs.includes('eco_8')) taxTechMult += 0.2;
  if (unlockedTechs.includes('eco_10')) taxTechMult += 0.25;
  if (enactedReforms.includes('ref_free_trade_zones')) taxTechMult += 0.2;

  let prodTechMult = 1.0 + (((nation.budget?.economy ?? 25) - 25) * 0.006);
  if (unlockedTechs.includes('eco_2')) prodTechMult += 0.25;
  if (unlockedTechs.includes('eco_6')) prodTechMult += 0.25;
  if (unlockedTechs.includes('eco_8')) prodTechMult += 0.25;
  if (unlockedTechs.includes('eco_10')) prodTechMult += 0.3;
  if (unlockedTechs.includes('sci_4')) prodTechMult += 0.35;

  const taxRateFactor = (nation.taxRate || 25) / 25;
  const dailyTax =
    (baseProduction + mintTaxBase) *
    0.42 *
    taxRateFactor *
    taxTechMult *
    legMods.taxMult *
    advMods.taxProductionMult *
    aiDiffIncomeMult *
    warEconomyDrag *
    crimeEconomyMultiplier;

  const energyProfile = computeNationEnergyProfile(nation, ownedTerrs);
  const dailyProd =
    baseProduction *
    0.34 *
    prodTechMult *
    energyProfile.productionMultiplier *
    legMods.productionMult *
    advMods.taxProductionMult *
    aiDiffIncomeMult *
    warEconomyDrag *
    crimeEconomyMultiplier;

  const dailyDomesticTrade = baseProduction * 0.16 * legMods.tradeMult;
  const scaledWeeklyStraitTolls =
    weeklyStraitTolls * (provCount > 6 ? 0.65 : 1.0);
  const dailyVassalIncome = vassalCount * 55;

  const grossWeeklyGain =
    Math.max(
      260,
      (dailyTax + dailyProd + dailyDomesticTrade + dailyVassalIncome) * 7
    ) + scaledWeeklyStraitTolls;

  let aiSupply = input.nationalSupplyProfile;
  if (!aiSupply) {
    const ownedTerrMap: Record<string, Territory> = {};
    for (const t of ownedTerrs) ownedTerrMap[t.id] = t;
    aiSupply = computeNationalSupplyCapacity({
      nation,
      territories: ownedTerrMap,
      nations: { [nation.id]: nation },
      totalActiveTroops: totalAiGarrison,
      precomputedOwnedProvs: ownedTerrs,
      gameMode: input.gameMode,
    });
  }

  let upkeepRate = BASE_ARMY_UPKEEP_PER_THOUSAND * (0.75 + (nation.budget?.military || 35) / 100);
  if (unlockedTechs.includes('mil_5')) upkeepRate *= 0.88;
  if (unlockedTechs.includes('mil_5b')) upkeepRate *= 0.9;
  if (enactedReforms.includes('ref_professional_army')) upkeepRate *= 0.9;
  if (nation.ideology === 'MILITARY_JUNTA') upkeepRate *= 0.82;

  const warUpkeepMult =
    (1 + activeWarCount * 0.22 + (warExhaustion / 100) * 0.55) *
    aiSupply.upkeepSurchargeMult;

  const adminCostMult = computeAdminCostMult({
    courthouseDiscountSum,
    capitalPalaceLevels,
    nation,
  });
  const overextensionWeekly = Math.round(
    unassimilatedCount * 4.5 * adminCostMult * 7
  );
  const weeklyMilitaryUpkeep =
    Math.round(
      (totalAiGarrison / 1000) *
        upkeepRate *
        warUpkeepMult *
        legMods.armyUpkeepMult *
        7
    ) + overextensionWeekly;

  const weeklyInfrastructureUpkeep =
    calculateInfrastructureUpkeep(ownedTerrs, adminCostMult).totalGold * 7;

  let netWeeklyGain = Math.round(
    grossWeeklyGain - weeklyMilitaryUpkeep - weeklyInfrastructureUpkeep
  );

  if (netWeeklyGain > 0) {
    if (nation.treasury > 38_000) {
      netWeeklyGain = Math.round(netWeeklyGain * 0.1);
    } else if (nation.treasury > 22_000) {
      netWeeklyGain = Math.round(netWeeklyGain * 0.25);
    } else if (nation.treasury > 11_000) {
      netWeeklyGain = Math.round(netWeeklyGain * 0.55);
    }
  }

  return {
    grossWeeklyGain: Math.round(grossWeeklyGain),
    weeklyMilitaryUpkeep,
    weeklyInfrastructureUpkeep,
    netWeeklyGain,
    nextTreasury: Math.max(0, nation.treasury + netWeeklyGain),
  };
}

/**
 * Computes AI manpower pool ceiling discounting dense subdistricts so mega-empires
 * don't stockpile 1.5M+ idle manpower.
 */
export function computeAiManpowerCap(
  ownedTerrs: Territory[],
  manpowerCapMult: number
): number {
  let effectiveMpProvs = 0;
  for (const t of ownedTerrs) {
    effectiveMpProvs += t.isDenseSubDistrict ? 0.32 : 1;
  }
  const baseCap = Math.min(
    680_000,
    Math.max(32_000, effectiveMpProvs * 9_500 + 22_000)
  );
  return Math.round(baseCap * manpowerCapMult);
}
