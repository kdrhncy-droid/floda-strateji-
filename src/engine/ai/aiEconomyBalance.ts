import { BASE_ARMY_UPKEEP_PER_THOUSAND } from '../core/armyUpkeep';
import { GameModeId, Nation, Territory } from '../../types/game';
import { calculateProvinceDevelopment } from '../core/provinceDevelopmentCalc';
import { getTerritoryAssimilationEfficiency } from '../core/riseAndAssimilationHelpers';
import { computeCivilizationLegacyModifiers } from '../civilizationLegacyEngine';
import {
  calculateInfrastructureUpkeep,
  calculateOverextensionUpkeep,
  computeAdminCostMult,
} from '../simulationEngine';
import { calculateEconomyTechnologyModifiers } from '../core/techEconomyModifiers';
import { TechAdvantageModifiers } from '../researchAndAdvantagesEngine';
import {
  computeNationalSupplyCapacity,
  NationalSupplyCapacityProfile,
} from '../nationalSupplyEngine';
import { computeNationEnergyProfile } from '../energyAndConstructionEngine';
import {
  computeEmpireEconomyScale,
  dampenStackedIncomeMultiplier,
  DOMESTIC_TRADE_COEFF,
  PRODUCTION_INCOME_COEFF,
  STRAIT_TOLL_SCALE_LARGE,
  STRAIT_TOLL_SCALE_SMALL,
  TAX_INCOME_COEFF,
} from '../core/economyBalanceConstants';
import {
  computeInflationPenalty,
  computeSharedWarEconomyDrag,
  computeSharedWarUpkeepMult,
  RECENT_CONQUEST_ASSIMILATION_THRESHOLD,
} from '../core/snowballBalance';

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
  weeklyInflationPenalty: number;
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
  let recentConquestEffectiveCount = 0;
  let mintTaxBoost = 0;

  for (const t of ownedTerrs) {
    const provWeight = t.isDenseSubDistrict ? 0.12 : 1;
    effectiveEmpireProvs += provWeight;
    const assimEff = getTerritoryAssimilationEfficiency(t, nation.id);
    if (assimEff < 1.0) {
      unassimilatedCount += 1;
      if ((t.assimilation ?? 100) < RECENT_CONQUEST_ASSIMILATION_THRESHOLD) {
        recentConquestEffectiveCount += provWeight;
      }
    }
    const dev = calculateProvinceDevelopment(t, nation);
    const effectiveProd = dev.effectiveDailyGdp * assimEff;
    rawBaseProduction += effectiveProd;
    mintTaxBoost +=
      effectiveProd *
      // Gelir kısıtı: simulationEngine.ts mintTaxBoost ile parite (0,13 / 0,11).
      ((t.buildings?.mint || 0) * 0.13 + (t.buildings?.capitalPalace || 0) * 0.11);
  }

  const safeEffProvs = Math.max(1, effectiveEmpireProvs);
  const empireScale = computeEmpireEconomyScale(safeEffProvs);
  const baseProduction = rawBaseProduction * empireScale;
  const mintTaxBase = mintTaxBoost * empireScale;

  const warExhaustion = Math.max(0, Math.min(100, nation.warExhaustion || 0));
  const warEconomyDrag = computeSharedWarEconomyDrag(warExhaustion, activeWarCount);

  const economyTechModifiers = calculateEconomyTechnologyModifiers(unlockedTechs);
  const taxTechMult =
    economyTechModifiers.taxMultiplier +
    (enactedReforms.includes('ref_free_trade_zones') ? 0.2 : 0);

  const prodTechMult =
    1.0 +
    ((nation.budget?.economy ?? 25) - 25) * 0.008 +
    (economyTechModifiers.productionMultiplier - 1);

  const taxRateFactor = (nation.taxRate || 25) / 25;
  const stackedTaxBonusMult = dampenStackedIncomeMultiplier(
    taxTechMult * legMods.taxMult * advMods.taxProductionMult,
    1.65,
    0.42,
    2.55
  );
  const dailyTax =
    (baseProduction + mintTaxBase) *
    TAX_INCOME_COEFF *
    taxRateFactor *
    stackedTaxBonusMult *
    aiDiffIncomeMult *
    warEconomyDrag *
    crimeEconomyMultiplier;

  const energyProfile = computeNationEnergyProfile(nation, ownedTerrs);
  const stackedProdBonusMult = dampenStackedIncomeMultiplier(
    prodTechMult * legMods.productionMult * advMods.taxProductionMult,
    1.65,
    0.42,
    2.55
  );
  const dailyProd =
    baseProduction *
    PRODUCTION_INCOME_COEFF *
    stackedProdBonusMult *
    energyProfile.productionMultiplier *
    aiDiffIncomeMult *
    warEconomyDrag *
    crimeEconomyMultiplier;

  const dailyDomesticTrade =
    baseProduction *
    DOMESTIC_TRADE_COEFF *
    dampenStackedIncomeMultiplier(legMods.tradeMult, 1.6, 0.4, 2.45);
  const scaledWeeklyStraitTolls =
    weeklyStraitTolls * (provCount > 6 ? STRAIT_TOLL_SCALE_LARGE : STRAIT_TOLL_SCALE_SMALL);
  const dailyVassalIncome = vassalCount * 55;

  const grossWeeklyGain =
    Math.max(
      140,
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

  const warUpkeepMult = computeSharedWarUpkeepMult(
    warExhaustion,
    activeWarCount,
    aiSupply.upkeepSurchargeMult
  );

  const adminCostMult = computeAdminCostMult({
    courthouseDiscountSum,
    capitalPalaceLevels,
    nation,
  });
  const infrastructure = calculateInfrastructureUpkeep(ownedTerrs, adminCostMult);
  const overextensionWeekly =
    calculateOverextensionUpkeep(
      unassimilatedCount,
      infrastructure.effectiveProvinces,
      adminCostMult,
      recentConquestEffectiveCount
    ) * 7;
  const weeklyMilitaryUpkeep =
    Math.round(
      (totalAiGarrison / 1000) *
        upkeepRate *
        warUpkeepMult *
        legMods.armyUpkeepMult *
        7
    ) + overextensionWeekly;

  const weeklyInfrastructureUpkeep = infrastructure.totalGold * 7;
  const weeklyInflationPenalty = computeInflationPenalty(
    grossWeeklyGain,
    nation.inflation || 0
  );

  let netWeeklyGain = Math.round(
    grossWeeklyGain -
      weeklyMilitaryUpkeep -
      weeklyInfrastructureUpkeep -
      weeklyInflationPenalty
  );

  if (netWeeklyGain > 0) {
    const empireTreasuryScale = Math.max(1, Math.min(4.5, safeEffProvs / 30));
    if (nation.treasury > 26_000 * empireTreasuryScale) {
      netWeeklyGain = Math.round(netWeeklyGain * 0.16);
    } else if (nation.treasury > 15_000 * empireTreasuryScale) {
      netWeeklyGain = Math.round(netWeeklyGain * 0.34);
    } else if (nation.treasury > 7_500 * empireTreasuryScale) {
      netWeeklyGain = Math.round(netWeeklyGain * 0.62);
    }
  }

  return {
    grossWeeklyGain: Math.round(grossWeeklyGain),
    weeklyMilitaryUpkeep,
    weeklyInfrastructureUpkeep,
    weeklyInflationPenalty,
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
