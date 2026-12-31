import { BASE_ARMY_UPKEEP_PER_THOUSAND } from './core/armyUpkeep';
import {
  IDEOLOGIES,
} from "../data/world2026Data";
import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  CampaignDifficulty,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
  TerritoryBuildings,
  ResourceType,
  UnitComposition,
} from "../types/game";
import {
  calculateNationResearchProfile,
  computeTechAdvantageModifiers,
  type NationResearchProfile,
} from "./researchAndAdvantagesEngine";
import { computeCivilianIncomeMult } from "./industrialEquipmentEngine";
import {
  computeCivilizationLegacyModifiers,
  computeNationCrimeProfile,
  computeNationLegacyBreakdown,
} from "./civilizationLegacyEngine";
import {
  computeBattleAndSiegeTroops,
  computeNationalSupplyCapacity,
  NationalSupplyCapacityProfile,
} from "./nationalSupplyEngine";
import {
  getCampaignDifficultyProfile,
  getEarlyGameDifficultyMultiplier,
} from "./campaignDifficulty";
import {
  calculateNationTradeAndStraits,
  NationTradeAndStraitsSummary,
} from "./straitsAndTradeEngine";
import { getRulerModifiers } from "./dynastyAndSuccessionEngine";
import { computeOverlordVassalLedger } from "./vassalGovernanceEngine";
import { computeNationFocusModifiers } from "./nationalFocusEngine";
import {
  adjustAggressiveExpansionGain,
  adjustOccupiedUnrestDrift,
  computeCompletedRiseEraBonuses,
  getTerritoryAssimilationEfficiency,
} from "./core/riseAndAssimilationHelpers";
import {
  computeCombatStrength,
  computeNationNavalBonus,
  computeNavalBlockadedTerritoryIds,
  formatGameDate,
  resolveSeaRegionName,
} from "./core/combatAndNavalCalc";
import { addUnitCompositions } from "./core/unitHelpers";
import { computeNationNavalUpkeep } from "./navalFleetEngine";
import { getNavalFleetBlockadedTerritoryIds } from "./navalBlockadeMemo";
import {
  computeNationEnergyProfile,
  type NationEnergyProfile,
} from "./energyAndConstructionEngine";
import {
  ADVANCED_BUILDING_MAINTENANCE_PER_LEVEL,
  computeAdvancedBuildingsManpowerCap,
  computeAdvancedBuildingsProvinceEffects,
} from "./core/techBuildingsCalc";
import { computeExtendedTechAdvantageBonuses } from "./techAdvantageExtended";
import { calculateEconomyTechnologyModifiers } from "./core/techEconomyModifiers";

export {
  adjustAggressiveExpansionGain,
  adjustOccupiedUnrestDrift,
  computeCompletedRiseEraBonuses,
  getTerritoryAssimilationEfficiency,
  computeCombatStrength,
  computeNationNavalBonus,
  computeNavalBlockadedTerritoryIds,
  formatGameDate,
  resolveSeaRegionName,
};

import {
  calculateProjectedPeaceAE,
  evaluateWorldCoalitionAt100AE,
  getEmbargoingNationIds,
  getOrCreateRelation,
  isAtWar,
  isNationEmbargoed,
  isNationEmbargoing,
  relationKey,
  WAR_DECLARATION_BASE_AE,
} from './core/diplomacyHelpers';

export {
  calculateProjectedPeaceAE,
  evaluateWorldCoalitionAt100AE,
  getEmbargoingNationIds,
  getOrCreateRelation,
  isAtWar,
  isNationEmbargoed,
  isNationEmbargoing,
  relationKey,
  WAR_DECLARATION_BASE_AE,
};

export interface NationEconomyBreakdown {
  territoryCount: number;
  totalPopulation: number;
  totalGarrison: number;
  totalUnits: UnitComposition;
  taxIncome: number;
  productionIncome: number;
  tradeIncome: number;
  straitTollIncome: number;
  caravanTradeIncome: number;
  seizedBlockadeIncome: number;
  blockadePenaltyLoss: number;
  tradeDetails: NationTradeAndStraitsSummary;
  concessionIncome?: number;
  concessionOutflow?: number;
  vassalIncome: number;
  vassalTributeOut: number;
  militaryUpkeep: number;
  /** Daily assimilation/overextension upkeep after applying the empire-size softening factor. */
  overextensionUpkeep: number;
  /** v1.7.0 Gerçekçi Giderler: daily maintenance of every building level (forts, roads, schools, ports...) */
  buildingMaintenanceUpkeep: number;
  /** v1.7.0 Gerçekçi Giderler: daily provincial governance cost (governors, tax collectors, couriers) */
  governanceUpkeep: number;
  /** v1.7.0 Gerçekçi Giderler: building maintenance + governance (already reduced by courthouse / palace / admin techs) */
  infrastructureUpkeep: number;
  navalUpkeep?: number;
  totalWarships?: number;
  inflationPenalty: number;
  inflationRelief: number;
  netDailyGold: number;
  dailyResearch: number;
  monthlyResearchGain: number;
  maxMonthlyResearchCap: number;
  effectiveMonthlyResearch: number;
  researchProfile: NationResearchProfile;
  dailyManpower: number;
  monthlyLegacyGain: number;
  dailyLegacyGain: number;
  activeWarCount?: number;
  warExhaustion?: number;
  warUpkeepSurchargePct?: number;
  crimeRatePct: number;
  crimeEconomyPenaltyPct: number;
  crimeGoldLoss: number;
  nationalSupply?: NationalSupplyCapacityProfile;
  energyProfile?: NationEnergyProfile;
}

// v1.7.0 Gerçekçi Giderler (Realistic Expenses)
// Every built level costs daily gold maintenance — a fortress needs engineers, a road network needs
// repair gangs, a university needs stipends — and every province costs a base governance fee. Both are
// reduced by courthouses / capital palace (−) and adm_10 / adm_11 (−), so administration tech pays off.
export const BUILDING_MAINTENANCE_GOLD_PER_LEVEL: Record<keyof TerritoryBuildings, number> = {
  factory: 0.45,
  barracks: 0.35,
  fortress: 0.75,
  university: 0.8,
  tradeHub: 0.55,
  supplyDepot: 0.25,
  shipyard: 0.85,
  mint: 0.75,
  granary: 0.25,
  school: 0.25,
  highSchool: 0.4,
  capitalPalace: 1.75,
  armyHearth: 0.4,
  artilleryFoundry: 0.85,
  courthouse: 0.4,
  roadNetwork: 0.5,
  observatory: 0.75,
  monument: 0.6,
  nationalMuseum: 0.8,
  powerPlant: 0, hospital: 0.55, policeStation: 0.45, weaponsFactory: 0.5, tankFactory: 0.65, oilRefinery: 0.55, ...ADVANCED_BUILDING_MAINTENANCE_PER_LEVEL,
};
/** Provinces a court administers directly without extra bureaucracy. */
export const FREE_GOVERNED_PROVINCES = 12;
export const PROVINCE_GOVERNANCE_GOLD_PER_DAY = 1.15;
export const DENSE_DISTRICT_GOVERNANCE_FACTOR = 0.25;

export function getEffectiveMaintenanceLevelWeight(level: number): number {
  const lvl = Math.max(0, Math.floor(level));
  if (lvl <= 2) return lvl;
  return Number((lvl + Math.pow(lvl - 2, 1.55) * 0.7).toFixed(2));
}

/** Administrative efficiency multiplier shared by overextension + infrastructure upkeep. */
export function computeAdminCostMult(params: {
  courthouseDiscountSum: number;
  capitalPalaceLevels: number;
  nation: Nation | undefined;
}): number {
  const { courthouseDiscountSum, capitalPalaceLevels, nation } = params;
  const techs = nation?.unlockedTechs || [];
  let mult = Math.max(
    0.56,
    1 -
      Math.min(0.28, courthouseDiscountSum * 0.08) -
      Math.min(0.2, capitalPalaceLevels * 0.08)
  );
  if (techs.includes('adm_10')) mult *= 0.8;
  if (techs.includes('adm_11')) mult *= 0.8;
  return mult;
}

/**
 * Daily infrastructure bill of a list of owned (non-occupied, non-rebel) provinces.
 * Returns raw building maintenance, governance cost and the admin-adjusted total (rounded).
 */
export function calculateInfrastructureUpkeep(
  ownedTerritories: Territory[],
  adminCostMult: number
): {
  totalBuildingLevels: number;
  effectiveProvinces: number;
  buildingMaintenanceGold: number;
  governanceGold: number;
  totalGold: number;
} {
  let totalBuildingLevels = 0;
  let buildingMaintenanceGold = 0;
  let effectiveProvinces = 0;
  for (const t of ownedTerritories) {
    if (!t) continue;
    const bld = (t.buildings || {}) as Partial<TerritoryBuildings>;
    for (const key of Object.keys(BUILDING_MAINTENANCE_GOLD_PER_LEVEL) as (keyof TerritoryBuildings)[]) {
      const lvl = Math.max(0, Math.floor(bld[key] || 0));
      if (lvl <= 0) continue;
      totalBuildingLevels += lvl;
      buildingMaintenanceGold += getEffectiveMaintenanceLevelWeight(lvl) * BUILDING_MAINTENANCE_GOLD_PER_LEVEL[key];
    }
    effectiveProvinces += t.isDenseSubDistrict ? DENSE_DISTRICT_GOVERNANCE_FACTOR : 1;
  }
  // Every province beyond the directly-governed allowance needs a provincial bureaucracy
  const governanceGold =
    Math.max(0, effectiveProvinces - FREE_GOVERNED_PROVINCES) * PROVINCE_GOVERNANCE_GOLD_PER_DAY;
  const totalGold = Math.round((buildingMaintenanceGold + governanceGold) * adminCostMult);
  return {
    totalBuildingLevels,
    effectiveProvinces,
    buildingMaintenanceGold: Number((buildingMaintenanceGold * adminCostMult).toFixed(1)),
    governanceGold: Number((governanceGold * adminCostMult).toFixed(1)),
    totalGold,
  };
}

export { calculateOverextensionUpkeep, OVEREXTENSION_GOLD_PER_PROVINCE } from "./core/economyBalanceConstants";

type ResourceEconomicEffect = {
  taxPct?: number;
  productionPct?: number;
  tradePct?: number;
  researchFlat?: number;
  manpowerPct?: number;
  militaryUpkeepReductionPct?: number;
};

// AOH3-style resource identity: owning a source of a resource gives
// one national specialization bonus. Local resource value scales strongly with province buildings & tech investment.
const RESOURCE_ECONOMIC_EFFECTS: Partial<
  Record<ResourceType, ResourceEconomicEffect>
> = {
  KERESTE: { productionPct: 5, militaryUpkeepReductionPct: 3 },
  SIGIR: { manpowerPct: 7, productionPct: 3 },
  PAMUK: { productionPct: 6, tradePct: 6 },
  TAHIL: { manpowerPct: 8 },
  DEMIR_CELIK: { militaryUpkeepReductionPct: 5 },
  ALTIN: { taxPct: 10, productionPct: 5 },
  PETROL: { productionPct: 8 },
  DOGALGAZ: { productionPct: 6, tradePct: 4 },
  YARI_ILETKEN: { researchFlat: 2.5 },
  TICARET_BOGAZI: { tradePct: 12 },
  NADIR_TOPRAK: { productionPct: 4, researchFlat: 1.5 },
  FINANS_MERKEZI: { taxPct: 12 },
  KOMUR: { productionPct: 7 },
  BAKIR: { productionPct: 5, militaryUpkeepReductionPct: 4 },
  IPEK_BAHARAT: { tradePct: 10, taxPct: 4 },
  ZEYTIN_MEYVE: { manpowerPct: 5, tradePct: 5 },
  BALIK_DENIZ: { manpowerPct: 6, tradePct: 4 },
  MERMER_TAS: { productionPct: 5, taxPct: 3 },
};

import {
  calculateProvinceDevelopment,
  type ProvinceDevelopmentBreakdown,
} from "./core/provinceDevelopmentCalc";
import { calculateOverextensionUpkeep, CARAVAN_TRADE_SCALE_LARGE, CARAVAN_TRADE_SCALE_SMALL, computeEmpireEconomyScale, dampenStackedIncomeMultiplier, DOMESTIC_TRADE_COEFF, MINT_TAX_FRAC, PALACE_TAX_FRAC, PRODUCTION_INCOME_COEFF, ROAD_NETWORK_TRADE_WEIGHT, SHIPYARD_INCOME_WEIGHT, STRAIT_TOLL_SCALE_LARGE, STRAIT_TOLL_SCALE_SMALL, TAX_INCOME_COEFF, TRADE_HUB_INCOME_WEIGHT } from "./core/economyBalanceConstants";
import { computeInflationPenalty, computeSharedWarEconomyDrag, computeSharedWarUpkeepMult, RECENT_CONQUEST_ASSIMILATION_THRESHOLD } from "./core/snowballBalance";
import { computeNationConcessionCashflow, computeOwnedPortBlockadeRatio } from "./economy/tradeConcessionEngine";
import {
  computeNationEconomySummary,
  type NationEconomyInvestmentLine,
  type NationEconomyResourceSource,
  type NationEconomySourcesSummary,
} from "./core/economySourcesSummary";

export {
  calculateProvinceDevelopment,
  type ProvinceDevelopmentBreakdown,
  computeNationEconomySummary,
  type NationEconomyInvestmentLine,
  type NationEconomyResourceSource,
  type NationEconomySourcesSummary,
};

export interface WarParticipantsResolution {
  attackers: string[];
  defenders: string[];
  offensiveAlliesCalled: string[];
  defensiveAlliesCalled: string[];
}

/**
 * Resolves war coalition participants based on Defensive and Offensive Pacts:
 * - Attacker side: ONLY nations with an OFFENSIVE pact ('OFFENSIVE') join the attack.
 *   Defensive pact allies DO NOT participate in offensive wars.
 * - Defender side: Defender is attacked, so BOTH 'DEFENSIVE' and 'OFFENSIVE' pacts
 *   trigger to defend their ally against foreign aggression!
 */
export function resolveWarParticipants(
  attackerId: string,
  defenderId: string,
  relations: Record<string, DiplomaticRelation>,
  nations: Record<string, Nation>,
  calledAllyIds?: string[],
  tick?: number
): WarParticipantsResolution {
  const attackers = new Set<string>([attackerId]);
  const defenders = new Set<string>([defenderId]);
  const offensiveAlliesCalled: string[] = [];
  const defensiveAlliesCalled: string[] = [];

  const selectiveAllySet =
    calledAllyIds !== undefined ? new Set(calledAllyIds) : null;

  // Attacker side:
  // - Default (calledAllyIds === undefined): ONLY Offensive Pact allies join automatically
  // - Selective (calledAllyIds provided from War Declaration UI): ONLY explicitly checked allies/vassals join
  Object.values(relations).forEach((rel) => {
    const isAttackerPartner =
      rel.nationA === attackerId || rel.nationB === attackerId;
    if (!isAttackerPartner) return;

    const partnerId = rel.nationA === attackerId ? rel.nationB : rel.nationA;
    if (partnerId === defenderId) return;
    const partnerNation = nations[partnerId];
    if (!partnerNation || partnerNation.isEliminated) return;

    if (selectiveAllySet) {
      if (
        selectiveAllySet.has(partnerId) &&
        (rel.allianceType === 'OFFENSIVE' ||
          (rel.isAllied && !rel.allianceType) ||
          partnerNation.vassalOf === attackerId)
      ) {
        attackers.add(partnerId);
        offensiveAlliesCalled.push(partnerId);
      }
    } else if (rel.allianceType === 'OFFENSIVE') {
      attackers.add(partnerId);
      offensiveAlliesCalled.push(partnerId);
    }
  });

  if (selectiveAllySet) {
    Object.values(nations).forEach((n) => {
      if (
        n.vassalOf === attackerId &&
        !n.isEliminated &&
        n.id !== defenderId &&
        selectiveAllySet.has(n.id) &&
        !attackers.has(n.id)
      ) {
        attackers.add(n.id);
        offensiveAlliesCalled.push(n.id);
      }
    });
  }

  // Defender side: Target is attacked -> Both Defensive Pacts and Offensive Pacts trigger to defend!
  Object.values(relations).forEach((rel) => {
    const isDefenderPartner =
      rel.nationA === defenderId || rel.nationB === defenderId;
    if (!isDefenderPartner) return;

    const partnerId = rel.nationA === defenderId ? rel.nationB : rel.nationA;
    if (attackers.has(partnerId)) return;
    const partnerNation = nations[partnerId];
    if (!partnerNation || partnerNation.isEliminated) return;

    if (
      rel.allianceType === 'DEFENSIVE' ||
      rel.allianceType === 'OFFENSIVE' ||
      (rel.isAllied && !rel.allianceType)
    ) {
      defenders.add(partnerId);
      defensiveAlliesCalled.push(partnerId);
    }
  });

  // Vassals of defender automatically defend
  Object.values(nations).forEach((n) => {
    if (n.vassalOf === defenderId && !n.isEliminated && !attackers.has(n.id)) {
      defenders.add(n.id);
      defensiveAlliesCalled.push(n.id);
    }
  });

  // Once a side's alliance pact calls it into a newly declared war, a bilateral
  // truce with the opposing coalition is broken by the war rather than silently
  // removing the ally from the participant list. War declaration callers clear
  // those opposing truces and non-aggression pacts together with the other
  // incompatible treaties. Direct declarations against an active truce remain
  // blocked by the declaration action itself; this only resolves coalition entry.
  void tick;
  return {
    attackers: Array.from(attackers),
    defenders: Array.from(defenders),
    offensiveAlliesCalled: offensiveAlliesCalled.filter(id => attackers.has(id)),
    defensiveAlliesCalled: defensiveAlliesCalled.filter(id => defenders.has(id)),
  };
}

export function getWarScoreForNation(
  war: ActiveWar,
  nationId: string
): number | null {
  if (war.attackers?.includes(nationId) || war.attackerId === nationId) {
    return war.attackerWarScore;
  }
  if (war.defenders?.includes(nationId) || war.defenderId === nationId) {
    return -war.attackerWarScore;
  }
  return null;
}

export function calculateNationEconomy(
  nation: Nation,
  territories: Record<string, Territory>,
  nations: Record<string, Nation>,
  relations: Record<string, DiplomaticRelation>,
  activeMovements: ArmyMovement[],
  wars: ActiveWar[] = [],
  gameMode: GameModeId = 'EMPIRES_1440',
  seaArmies: SeaArmy[] = [],
  options?: {
    tick?: number;
    campaignDifficulty?: CampaignDifficulty;
    isPlayer?: boolean;
    navalFleets?: NavalFleet[];
    battles?: ActiveBattle[];
  }
): NationEconomyBreakdown {
  const allHeldTerritories: Territory[] = [];
  const ownedTerritories: Territory[] = [];
  let stationedTroops = 0;
  let totalUnits: UnitComposition = { infantry: 0, armor: 0, airDrone: 0 };
  for (const tid in territories) {
    const t = territories[tid];
    if (!t) continue;
    if (t.ownerId === nation.id) {
      allHeldTerritories.push(t);
      if (!t.isOccupied && !t.rebelHeld) ownedTerritories.push(t);
    }
    const sa = t.stationedArmies;
    if (sa && sa.length > 0) {
      for (let i = 0; i < sa.length; i++) {
        const st = sa[i];
        if (!st || st.ownerId !== nation.id || st.troops <= 0) continue;
        stationedTroops += st.troops;
        if (st.units) totalUnits = addUnitCompositions(totalUnits, st.units);
      }
    }
  }

  const ideology = IDEOLOGIES[nation.ideology] || IDEOLOGIES.MONARCHY;
  const riseBonuses = computeCompletedRiseEraBonuses(nation);
  let totalPopulation = 0;
  let effectiveManpowerPop = 0;
  let totalGarrison = 0;
  let effectiveUpkeepGarrison = 0;
  let baseProduction = 0;
  let universityOutput = 0;
  let barracksManpower = 0;
  let granaryManpower = 0;
  let hospitalManpower = 0;
  let manpowerInvestmentDailyBonus = 0;
  let tradeHubBonus = 0;
  let shipyardBonus = 0;
  let tradeHubLevels = 0;
  let mintLevels = 0;
  let mintTaxBoost = 0;
  let courthouseAdminDiscountSum = 0;
  let capitalPalaceLevels = 0;
  let unassimilatedProvinceCount = 0;
  const resourceEffects = {
    taxPct: 0,
    productionPct: 0,
    tradePct: 0,
    researchFlat: 0,
    manpowerPct: 0,
    militaryUpkeepReductionPct: 0,
  };
  const claimedResourceBonuses = new Set<ResourceType>();

  const activeWarCount = (wars || []).filter(
    (w) =>
      w &&
      (w.attackerId === nation.id ||
        w.defenderId === nation.id ||
        w.attackers?.includes(nation.id) ||
        w.defenders?.includes(nation.id))
  ).length;
  const warExhaustion = Math.max(0, Math.min(100, nation.warExhaustion || 0));

  const navalBlockadedSet =
    options?.navalFleets !== undefined
      ? getNavalFleetBlockadedTerritoryIds(
          territories,
          wars,
          options.navalFleets
        )
      : computeNavalBlockadedTerritoryIds(territories, wars, seaArmies);

  // Occupying armies stationed inside wartime-occupied cities still belong to `nation` and require upkeep!
  let advancedInflationRelief = 0;
  let recentConquestEffectiveCount = 0;
  allHeldTerritories.forEach((t) => {
    const provGarrison = t.garrison || 0;
    totalGarrison += provGarrison;
    const hearthLvl = !t.isOccupied ? t.buildings?.armyHearth || 0 : 0;
    const acadDisc = !t.isOccupied ? Math.min(0.24, (t.buildings?.militaryAcademy || 0) * 0.06) : 0;
    const hearthDiscount = Math.min(0.68, hearthLvl * 0.12 + acadDisc);
    effectiveUpkeepGarrison += provGarrison * (1 - hearthDiscount);

    if (t.units) {
      totalUnits = addUnitCompositions(totalUnits, t.units);
    }
  });

  ownedTerritories.forEach((t) => {
    const assimEff = getTerritoryAssimilationEfficiency(t, nation.id);
    if (assimEff < 1.0) {
      unassimilatedProvinceCount++;
      if ((t.assimilation ?? 100) < RECENT_CONQUEST_ASSIMILATION_THRESHOLD) {
        recentConquestEffectiveCount += t.isDenseSubDistrict ? 0.12 : 1;
      }
    }
    totalPopulation += t.population || 0;
    effectiveManpowerPop += (t.population || 0) * assimEff;

    const dev = calculateProvinceDevelopment(t, nation);
    const bld = t.buildings || { factory: 0, barracks: 0, armyHearth: 0, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0, shipyard: 0, mint: 0, granary: 0 };
    const advBld = computeAdvancedBuildingsProvinceEffects(bld, assimEff, navalBlockadedSet.has(t.id));

    const isBlockadedByFleet = navalBlockadedSet.has(t.id);
    const rawEffectiveProd = isBlockadedByFleet ? dev.effectiveDailyGdp * 0.75 : dev.effectiveDailyGdp;
    const effectiveProd = rawEffectiveProd * assimEff;
    baseProduction += effectiveProd;
    universityOutput +=
      ((bld.university || 0) * 2.1 + (bld.observatory || 0) * 2.3 + (bld.highSchool || 0) * 1.5 +
        (bld.nationalMuseum || 0) * 1.2 + (bld.school || 0) * 0.9 + (bld.capitalPalace || 0) * 0.7) *
        assimEff + advBld.extraResearchDaily;
    barracksManpower += (bld.barracks || 0) * 115 * assimEff + advBld.extraManpowerDaily;
    granaryManpower += (bld.granary || 0) * 90 * assimEff;
    hospitalManpower += (bld.hospital || 0) * 75 * assimEff;
    manpowerInvestmentDailyBonus += (t.manpowerInvested || 0) * 18 * assimEff;
    // Gelir kısıtı (2026-12-17): ticaret/tersane/vergi inşaat çarpanları ~%7–10 azaltıldı.
    tradeHubBonus += ((bld.tradeHub || 0) * (isBlockadedByFleet ? 0.09 : TRADE_HUB_INCOME_WEIGHT) + (bld.roadNetwork || 0) * ROAD_NETWORK_TRADE_WEIGHT) * assimEff + advBld.extraTradeWeight;
    shipyardBonus += (bld.shipyard || 0) * (isBlockadedByFleet ? 0.07 : SHIPYARD_INCOME_WEIGHT) * assimEff;
    tradeHubLevels += bld.tradeHub || 0;
    mintLevels += bld.mint || 0;
    courthouseAdminDiscountSum += Math.min(0.6, (bld.courthouse || 0) * 0.12) + advBld.extraAdminDiscount;
    capitalPalaceLevels += bld.capitalPalace || 0;
    advancedInflationRelief += advBld.extraInflationRelief;
    // Not: taxEfficiencyInvested katsayısı 0,08'de tutuldu —0,07'ye düşürmek küçük
    // yatırım adımlarında tam sayı yuvarlamasıyla vergi gelirini hiç artırmıyordu (test).
    mintTaxBoost += effectiveProd * ((bld.mint || 0) * MINT_TAX_FRAC + (bld.capitalPalace || 0) * PALACE_TAX_FRAC + (t.taxEfficiencyInvested || 0) * 0.08 + advBld.extraTaxFraction);

    const resourceEffect = RESOURCE_ECONOMIC_EFFECTS[t.resource];
    if (resourceEffect && !claimedResourceBonuses.has(t.resource)) {
      claimedResourceBonuses.add(t.resource);
      resourceEffects.taxPct += resourceEffect.taxPct || 0;
      resourceEffects.productionPct += resourceEffect.productionPct || 0;
      resourceEffects.tradePct += resourceEffect.tradePct || 0;
      resourceEffects.researchFlat += resourceEffect.researchFlat || 0;
      resourceEffects.manpowerPct += resourceEffect.manpowerPct || 0;
      resourceEffects.militaryUpkeepReductionPct +=
        resourceEffect.militaryUpkeepReductionPct || 0;
    }
  });

  // Progressive empire scale: small states retain 100%, sprawling empires face realistic diminishing returns
  const effectiveEmpireProvs = Math.max(
    1,
    ownedTerritories.reduce((sum, t) => sum + (t.isDenseSubDistrict ? 0.12 : 1), 0)
  );
  const empireScale = computeEmpireEconomyScale(effectiveEmpireProvs);
  const mintTaxBase = mintTaxBoost * empireScale;
  baseProduction = baseProduction * empireScale;

  const movingTroops = activeMovements
    .filter((m) => m && m.ownerId === nation.id)
    .reduce((sum, m) => sum + (m.troops || 0), 0);

  let seaTroops = 0;
  for (const fleet of seaArmies) {
    if (!fleet || fleet.ownerId !== nation.id) continue;
    seaTroops += fleet.troops || 0;
    if (fleet.units) {
      totalUnits = addUnitCompositions(totalUnits, fleet.units);
    }
  }

  // stationedTroops & stationed units already collected in the single territory scan above.

  const battleAndSiegeTroops =
    wars.length === 0 && (!options?.battles || options.battles.length === 0)
      ? 0
      : computeBattleAndSiegeTroops(nation.id, territories, options?.battles);
  const totalTroops = totalGarrison + movingTroops + seaTroops + stationedTroops + battleAndSiegeTroops;
  const effectiveUpkeepTroops =
    effectiveUpkeepGarrison + movingTroops + seaTroops + stationedTroops + battleAndSiegeTroops;

  const unlockedTechs = nation.unlockedTechs || [];
  const enactedReforms = nation.enactedReforms || [];
  const economyTechModifiers = calculateEconomyTechnologyModifiers(unlockedTechs);
  const budget = nation.budget || {
    military: 35,
    economy: 30,
    research: 15,
    welfare: 20,
  };

  // Prolonged war exhaustion and multi-front war drain domestic tax & production output (Player ↔ AI parity)
  const warEconomyDrag = computeSharedWarEconomyDrag(warExhaustion, activeWarCount);

  const rulerMods = getRulerModifiers(nation);
  const advMods = computeTechAdvantageModifiers(nation);
  const legMods = computeCivilizationLegacyModifiers(nation);
  const focusMods = computeNationFocusModifiers(nation, gameMode);
  const legacyBreakdown = computeNationLegacyBreakdown(nation, allHeldTerritories);
  const diffProfile = getCampaignDifficultyProfile(options?.campaignDifficulty);
  const effectiveTick = options?.tick ?? 0;
  const isPlayerNation = options?.isPlayer ?? true;
  const difficultyIncomeMult = getEarlyGameDifficultyMultiplier(
    isPlayerNation
      ? diffProfile.playerEarlyIncomeMult
      : diffProfile.aiEarlyIncomeMult,
    effectiveTick
  );
  const taxRateFactor = (nation.taxRate || 25) / 25;
  const taxTechMult =
    1 +
    ideology.taxBonus / 100 +
    rulerMods.taxMultDelta +
    riseBonuses.taxPct / 100 +
    resourceEffects.taxPct / 100 +
    (economyTechModifiers.taxMultiplier - 1) +
    (enactedReforms.includes('ref_free_trade_zones') ? 0.2 : 0);

  const crimeProfile = computeNationCrimeProfile(nation, allHeldTerritories);

  const stackedTaxBonusMult = dampenStackedIncomeMultiplier(
    taxTechMult * legMods.taxMult * advMods.taxProductionMult * focusMods.taxMult,
    1.65,
    0.42,
    2.55
  );
  const rawTaxIncome = Math.round(
    (baseProduction + mintTaxBase) *
      TAX_INCOME_COEFF *
      taxRateFactor *
      stackedTaxBonusMult *
      difficultyIncomeMult *
      warEconomyDrag
  );
  const taxIncome = Math.round(rawTaxIncome * crimeProfile.economyMultiplier);

  const prodMult =
    1 +
    ((budget.economy || 25) - 25) * 0.008 +
    resourceEffects.productionPct / 100 +
    (economyTechModifiers.productionMultiplier - 1);

  const energyProfile = computeNationEnergyProfile(nation, ownedTerritories);
  const civilianIncomeMult = computeCivilianIncomeMult(nation.militaryFactoryShare);

  const stackedProdBonusMult = dampenStackedIncomeMultiplier(
    prodMult * legMods.productionMult * advMods.taxProductionMult * focusMods.productionMult,
    1.65,
    0.42,
    2.55
  );
  const rawProductionIncome = Math.round(
    baseProduction *
      PRODUCTION_INCOME_COEFF *
      stackedProdBonusMult *
      difficultyIncomeMult *
      warEconomyDrag *
      energyProfile.productionMultiplier *
      civilianIncomeMult
  );
  const productionIncome = Math.round(
    rawProductionIncome * crimeProfile.economyMultiplier
  );
  const crimeGoldLoss = Math.max(
    0,
    rawTaxIncome - taxIncome + (rawProductionIncome - productionIncome)
  );

  let tradeAgreementCount = 0;
  let embargoCount = 0;
  for (const rk in relations) {
    const rel = relations[rk];
    if (!rel) continue;
    if (rel.nationA === nation.id || rel.nationB === nation.id) {
      if (rel.hasTradeAgreement) tradeAgreementCount++;
      if (isNationEmbargoed(rel, nation.id)) embargoCount++;
    }
  }

  // Normalize tradeHubBonus & shipyardBonus per province + soft cap so spamming 10 ports doesn't give +480% trade in 1 year
  const provDivisor = Math.max(3, effectiveEmpireProvs);
  const normalizedTradeInfra = Math.min(
    0.65,
    (tradeHubBonus / provDivisor) * 2.1 + Math.min(0.24, tradeHubBonus * 0.05)
  );
  const normalizedShipyardInfra = Math.min(
    0.5,
    (shipyardBonus / provDivisor) * 1.9 + Math.min(0.2, shipyardBonus * 0.04)
  );

  let rawTradeMult =
    1 +
    normalizedTradeInfra +
    normalizedShipyardInfra +
    Math.min(0.6, tradeAgreementCount * 0.1) +
    resourceEffects.tradePct / 100 +
    rulerMods.tradeMultDelta;
  if (unlockedTechs.includes('eco_3')) rawTradeMult += 0.24;
  if (unlockedTechs.includes('eco_4b')) rawTradeMult += 0.15;
  if (unlockedTechs.includes('eco_6b')) rawTradeMult += 0.2;
  if (unlockedTechs.includes('eco_8b')) rawTradeMult += 0.2;
  if (unlockedTechs.includes('eco_9b')) rawTradeMult += 0.2;
  if (enactedReforms.includes('ref_free_trade_zones')) rawTradeMult += 0.18;
  rawTradeMult *= legMods.tradeMult * focusMods.tradeMult;
  const tradeMult = dampenStackedIncomeMultiplier(rawTradeMult, 1.6, 0.4, 2.45);

  const embargoResistance = unlockedTechs.includes('sci_2') ? 0.5 : 1.0;
  const embargoFactor = Math.max(
    0.35,
    1 - embargoCount * 0.18 * embargoResistance
  );

  const baseDomesticTrade = Math.round(
    baseProduction * DOMESTIC_TRADE_COEFF * tradeMult * embargoFactor
  );
  const tradeDetails = calculateNationTradeAndStraits({
    nationId: nation.id,
    gameMode,
    territories,
    nations,
    relations,
    wars,
  });
  let maritimeTradeTechMult = 1.0;
  if (unlockedTechs.includes('eco_5')) maritimeTradeTechMult += 0.2;
  if (unlockedTechs.includes('eco_6b')) maritimeTradeTechMult += 0.2;
  if (unlockedTechs.includes('mil_3b')) maritimeTradeTechMult += 0.1;
  if (unlockedTechs.includes('sci_3b')) maritimeTradeTechMult += 0.12;
  const straitScale =
    ownedTerritories.length > 6 ? STRAIT_TOLL_SCALE_LARGE : STRAIT_TOLL_SCALE_SMALL;
  const caravanScale =
    ownedTerritories.length > 6 ? CARAVAN_TRADE_SCALE_LARGE : CARAVAN_TRADE_SCALE_SMALL;
  const straitTollIncome = Math.round(
    tradeDetails.straitTollIncome * straitScale * maritimeTradeTechMult
  );
  const caravanTradeIncome = Math.round(
    tradeDetails.caravanTradeIncome * caravanScale * maritimeTradeTechMult
  );
  const seizedBlockadeIncome = tradeDetails.seizedBlockadeIncome;
  const blockadePenaltyLoss = tradeDetails.blockadePenaltyLoss;

  const tradeIncome =
    baseDomesticTrade +
    straitTollIncome +
    caravanTradeIncome +
    seizedBlockadeIncome;

  const vassalLedger = computeOverlordVassalLedger({
    overlordId: nation.id,
    nations,
    territories,
    relations,
    wars,
    currentTick: effectiveTick,
  });
  let vassalIncome = vassalLedger.totalDailyTributeGold;
  let vassalTechMult = 1.0;
  if (unlockedTechs.includes('adm_4')) vassalTechMult += 0.5;
  if (unlockedTechs.includes('adm_5b')) vassalTechMult += 0.3;
  if (unlockedTechs.includes('adm_6b')) vassalTechMult += 0.35;
  if (vassalTechMult > 1.0) {
    vassalIncome = Math.round(vassalIncome * vassalTechMult);
  }

  const vassalTributeRatio =
    typeof nation.vassalTributeRate === 'number' ? nation.vassalTributeRate / 100 : 0.25;
  const vassalTributeOut = nation.vassalOf ? Math.round(taxIncome * vassalTributeRatio) : 0;

  let upkeepPerThousand = BASE_ARMY_UPKEEP_PER_THOUSAND * (0.75 + (budget.military || 35) / 100);
  upkeepPerThousand *=
    1 - Math.min(0.3, resourceEffects.militaryUpkeepReductionPct / 100);
  if (unlockedTechs.includes('mil_5')) {
    upkeepPerThousand *= 0.88;
  }
  if (unlockedTechs.includes('mil_5b')) {
    upkeepPerThousand *= 0.9;
  }
  if (unlockedTechs.includes('mil_9b')) {
    upkeepPerThousand *= 0.88;
  }
  if (unlockedTechs.includes('mil_10b')) {
    upkeepPerThousand *= 0.85;
  }
  if (unlockedTechs.includes('mil_11b')) {
    upkeepPerThousand *= 0.88;
  }
  if (enactedReforms.includes('ref_professional_army')) {
    upkeepPerThousand *= 0.9;
  }
  if (nation.ideology === 'MILITARY_JUNTA') {
    upkeepPerThousand *= 0.82;
  }
  const extAdv = computeExtendedTechAdvantageBonuses(nation);
  upkeepPerThousand *= legMods.armyUpkeepMult * extAdv.armyUpkeepMult * focusMods.armyUpkeepMult;

  const nationalSupply = computeNationalSupplyCapacity({
    nation,
    territories,
    nations,
    relations,
    wars,
    seaArmies,
    movements: activeMovements,
    battles: options?.battles,
    totalActiveTroops: totalTroops,
    precomputedBlockadedIds: navalBlockadedSet,
    precomputedOwnedProvs: allHeldTerritories,
    gameMode,
  });

  // Multi-front war mobilization + war exhaustion + national supply capacity overage surcharge (Player ↔ AI parity)
  const warUpkeepMult = computeSharedWarUpkeepMult(
    warExhaustion,
    activeWarCount,
    nationalSupply.upkeepSurchargeMult
  );
  const adminCostMult = computeAdminCostMult({
    courthouseDiscountSum: courthouseAdminDiscountSum,
    capitalPalaceLevels,
    nation,
  });
  // v1.7.0 Gerçekçi Giderler: the opaque ">36 provinces" surcharge is replaced by an itemised,
  // transparent bill — every province pays governance and every building level pays maintenance.
  const rawInfra = calculateInfrastructureUpkeep(ownedTerritories, adminCostMult);
  const overextensionUpkeep = calculateOverextensionUpkeep(
    unassimilatedProvinceCount,
    rawInfra.effectiveProvinces,
    adminCostMult,
    recentConquestEffectiveCount
  );
  const infraMaint = Number((rawInfra.buildingMaintenanceGold * legMods.buildingMaintenanceMult * extAdv.buildingMaintenanceMult).toFixed(1));
  const infraGov = Number((rawInfra.governanceGold * extAdv.adminGovernanceMult).toFixed(1));
  const infrastructure = { ...rawInfra, buildingMaintenanceGold: infraMaint, governanceGold: infraGov, totalGold: Math.round(infraMaint + infraGov) };
  const navalUpkeepInfo = computeNationNavalUpkeep(
    nation.id,
    options?.navalFleets || []
  );
  const navalUpkeep = navalUpkeepInfo.dailyUpkeepGold;
  const militaryUpkeep =
    Math.round(
      (effectiveUpkeepTroops / 1000) * upkeepPerThousand * warUpkeepMult
    ) +
    overextensionUpkeep +
    navalUpkeep;
  const infrastructureUpkeep = infrastructure.totalGold;

  const { concessionIncome, concessionOutflow } = computeNationConcessionCashflow(
    nation.id,
    nations,
    wars,
    computeOwnedPortBlockadeRatio(ownedTerritories, navalBlockadedSet)
  );
  const grossIncome = taxIncome + productionIncome + tradeIncome + vassalIncome + concessionIncome;
  const incomeAfterTribute = grossIncome - vassalTributeOut;
  const inflationPenalty = computeInflationPenalty(incomeAfterTribute, nation.inflation || 0);
  const netDailyGold = incomeAfterTribute - militaryUpkeep - infrastructureUpkeep - inflationPenalty - concessionOutflow;

  const researchProfile = calculateNationResearchProfile({
    nation,
    territories,
    pregroupedOwnedTerritories: ownedTerritories,
    gameMode,
    tick: effectiveTick,
    campaignDifficulty: options?.campaignDifficulty,
    isPlayer: isPlayerNation,
  });
  const dailyResearch = Number(
    (researchProfile.dailyResearch * energyProfile.researchMultiplier * focusMods.researchMult).toFixed(2)
  );

  // totalPopulation is stored in thousands (e.g. 86,500 = 86.5M). Use `effectiveManpowerPop` (scaled by assimilation & empireScale!)
  const popDailyManpower = Math.round(
    Math.min(
      1850,
      Math.round(Math.pow(Math.max(0, effectiveManpowerPop), 0.72) * 0.13)
    ) * empireScale
  );
  const manpowerBase =
    75 +
    popDailyManpower +
    Math.round((barracksManpower + granaryManpower + hospitalManpower) * empireScale) +
    Math.round(manpowerInvestmentDailyBonus);
  let manpowerMult =
    1 +
    ideology.manpowerGrowthBonus / 100 +
    resourceEffects.manpowerPct / 100 +
    rulerMods.manpowerMultDelta;
  if (unlockedTechs.includes('eco_1b')) manpowerMult += 0.1;
  if (unlockedTechs.includes('sci_1b')) manpowerMult += 0.15;
  if (unlockedTechs.includes('sci_10b')) manpowerMult += 0.2;
  if (unlockedTechs.includes('adm_3')) manpowerMult += 0.35;
  if (unlockedTechs.includes('adm_6')) manpowerMult += 0.2;
  if (unlockedTechs.includes('adm_7')) manpowerMult += 0.25;
  const difficultyManpowerMult = isPlayerNation
    ? 1.0
    : getEarlyGameDifficultyMultiplier(
        diffProfile.aiEarlyManpowerMult,
        effectiveTick
      );
  const warManpowerDrag =
    warExhaustion > 0 || activeWarCount > 1
      ? Math.max(
          0.35,
          1 - (warExhaustion / 100) * 0.45 - Math.max(0, activeWarCount - 1) * 0.14
        )
      : 1.0;
  const dailyManpower =
    Math.round(
      manpowerBase *
        manpowerMult *
        advMods.manpowerGrowthMult *
        legMods.manpowerRecoveryMult *
        difficultyManpowerMult *
        warManpowerDrag
    ) + vassalLedger.totalDailyManpower;

  let techInflationRelief = 0;
  if (unlockedTechs.includes('eco_3b')) techInflationRelief += 0.02;
  if (unlockedTechs.includes('eco_5b')) techInflationRelief += 0.025;
  if (unlockedTechs.includes('eco_6b')) techInflationRelief += 0.025;
  if (unlockedTechs.includes('eco_8b')) techInflationRelief += 0.03;
  if (unlockedTechs.includes('eco_10b')) techInflationRelief += 0.04;
  if (unlockedTechs.includes('eco_12b')) techInflationRelief += 0.05;

  return {
    territoryCount: ownedTerritories.length,
    totalPopulation,
    totalGarrison: totalTroops,
    totalUnits,
    taxIncome,
    productionIncome,
    tradeIncome,
    straitTollIncome,
    caravanTradeIncome,
    seizedBlockadeIncome,
    blockadePenaltyLoss,
    tradeDetails,
    concessionIncome,
    concessionOutflow,
    vassalIncome,
    vassalTributeOut,
    militaryUpkeep,
    overextensionUpkeep,
    navalUpkeep,
    totalWarships: navalUpkeepInfo.totalWarships,
    inflationPenalty,
    inflationRelief: Number(
      (
        Math.min(0.1, tradeHubLevels * 0.015) +
        Math.min(0.09, mintLevels * 0.012) +
        Math.min(0.11, advancedInflationRelief) +
        techInflationRelief +
        legMods.inflationReliefBonus
      ).toFixed(3)
    ),
    netDailyGold,
    dailyResearch,
    monthlyResearchGain: researchProfile.monthlyResearchGain,
    maxMonthlyResearchCap: researchProfile.maxMonthlyResearchCap,
    effectiveMonthlyResearch: researchProfile.effectiveMonthlyResearch,
    researchProfile,
    dailyManpower,
    monthlyLegacyGain: legacyBreakdown.monthlyLegacyGain,
    dailyLegacyGain: legacyBreakdown.dailyLegacyGain,
    activeWarCount,
    warExhaustion,
    warUpkeepSurchargePct: Math.round((warUpkeepMult - 1) * 100),
    crimeRatePct: crimeProfile.crimeRatePct,
    crimeEconomyPenaltyPct: crimeProfile.crimeEconomyPenaltyPct,
    crimeGoldLoss,
    buildingMaintenanceUpkeep: infrastructure.buildingMaintenanceGold,
    governanceUpkeep: infrastructure.governanceGold,
    infrastructureUpkeep,
    nationalSupply,
    energyProfile,
  };
}

export function computeNationManpowerCap(
  nation: Nation,
  territories: Record<string, Territory>,
  gameMode: GameModeId = 'STANDARD_2026'
): number {
  let ownedCount = 0;
  let totalBarracks = 0;
  let totalHearths = 0;
  let totalGranaries = 0;
  let totalManpowerInvested = 0;
  let totalPop = 0;
  const ownedForCap: Territory[] = [];
  for (const tid in territories) {
    const t = territories[tid];
    if (t && t.ownerId === nation.id && !t.isOccupied && !t.rebelHeld) {
      ownedForCap.push(t);
      const assimEff = getTerritoryAssimilationEfficiency(t, nation.id);
      ownedCount += assimEff * (t.isDenseSubDistrict ? 0.15 : 1);
      totalBarracks += (t.buildings?.barracks || 0) * assimEff;
      totalHearths += (t.buildings?.armyHearth || 0) * assimEff;
      totalGranaries += (t.buildings?.granary || 0) * assimEff;
      totalManpowerInvested += (t.manpowerInvested || 0) * assimEff;
      totalPop += (t.population || 0) * assimEff;
    }
  }
  let techBonus = 1.0;
  if (nation.unlockedTechs?.includes('adm_3')) techBonus += 0.25;
  if (nation.unlockedTechs?.includes('adm_4b')) techBonus += 0.2;
  if (nation.unlockedTechs?.includes('adm_7')) techBonus += 0.25;
  if (nation.unlockedTechs?.includes('mil_12b')) techBonus += 0.2;
  const popCapBonus = Math.min(200_000, Math.round(totalPop * 0.65));
  const advAcadCap = computeAdvancedBuildingsManpowerCap(ownedForCap, (t) => getTerritoryAssimilationEfficiency(t, nation.id));
  const rawCap =
    ownedCount * 6_500 + totalBarracks * 9_000 + totalHearths * 4_500 +
    totalGranaries * 6_000 + totalManpowerInvested * 3_000 + popCapBonus + advAcadCap;
  const advMods = computeTechAdvantageModifiers(nation);
  const legMods = computeCivilizationLegacyModifiers(nation);
  const focusMods = computeNationFocusModifiers(nation, gameMode);
  return Math.max(50_000, Math.round(rawCap * techBonus * advMods.manpowerCapMult * legMods.manpowerCapMult * focusMods.manpowerCapMult));
}

export interface NationRegimentStats {
  currentRegiments: number;
  regimentLimit: number;
  limitTroops: number;
  ownedTerritoryCount: number;
  totalPopulation: number;
  activeManpower: number;
  manpowerCap: number;
  territoryRegiments: number;
  populationRegiments: number;
  manpowerRegiments: number;
  infrastructureRegiments: number;
}

/**
 * Computes AoH3-style National Regiment Count & Regiment Limit (1 Alay = 1,000 soldiers)
 * dynamically scaled by:
 * 1. Owned Territory Count (`ownedTerritoryCount` — non-occupied, non-rebel owned provinces),
 * 2. Total Owned Population (`totalPopulation` — population across owned provinces),
 * 3. Manpower (`activeManpower` & `manpowerCap` — national manpower reserve and recruitment capacity),
 * 4. Military & Logistics Infrastructure (Barracks, Army Hearths, Supply Depots, Academy & Logistics Tiers).
 */
export function computeNationRegimentStats(
  nation: Nation,
  territories: Record<string, Territory> | Territory[],
  totalActiveTroops: number,
  gameMode: GameModeId = 'STANDARD_2026'
): NationRegimentStats {
  const terrList = Array.isArray(territories)
    ? territories
    : Object.values(territories);
  let ownedTerritoryCount = 0;
  let effectiveOwnedCount = 0;
  let totalPopulation = 0;
  let effectivePopulation = 0;
  let totalBarracks = 0;
  let totalHearths = 0;
  let totalGranaries = 0;
  let totalSupplyDepots = 0;
  let totalManpowerInvested = 0;

  for (const t of terrList) {
    if (t && t.ownerId === nation.id && !t.isOccupied && !t.rebelHeld) {
      const assimEff = getTerritoryAssimilationEfficiency(t, nation.id);
      const districtWeight = t.isDenseSubDistrict ? 0.25 : 1.0;
      ownedTerritoryCount += 1;
      effectiveOwnedCount += assimEff * districtWeight;

      const rawPop = Math.max(0, t.population || 0);
      const normPop = rawPop > 50_000 ? rawPop / 1000 : rawPop;
      totalPopulation += Math.round(normPop);
      effectivePopulation += normPop * assimEff;

      totalBarracks += (t.buildings?.barracks || 0) * assimEff;
      totalHearths += (t.buildings?.armyHearth || 0) * assimEff;
      totalGranaries += (t.buildings?.granary || 0) * assimEff;
      totalSupplyDepots += (t.buildings?.supplyDepot || 0) * assimEff;
      totalManpowerInvested += (t.manpowerInvested || 0) * assimEff;
    }
  }

  let techBonus = 1.0;
  if (nation.unlockedTechs?.includes('adm_3')) techBonus += 0.25;
  if (nation.unlockedTechs?.includes('adm_4b')) techBonus += 0.2;
  if (nation.unlockedTechs?.includes('adm_7')) techBonus += 0.25;
  if (nation.unlockedTechs?.includes('mil_12b')) techBonus += 0.2;
  const popCapBonus = Math.min(200_000, Math.round(effectivePopulation * 0.65));
  const rawMpCap =
    effectiveOwnedCount * 6_500 +
    totalBarracks * 9_000 +
    totalHearths * 4_500 +
    totalGranaries * 6_000 +
    totalManpowerInvested * 3_000 +
    popCapBonus;
  const advMods = computeTechAdvantageModifiers(nation);
  const legMods = computeCivilizationLegacyModifiers(nation);
  const focusMods = computeNationFocusModifiers(nation, gameMode);
  const scaledMpCap = rawMpCap * techBonus * advMods.manpowerCapMult * legMods.manpowerCapMult * focusMods.manpowerCapMult;
  const manpowerCap = Math.max(50_000, Math.round(scaledMpCap));
  const activeManpower = Math.max(0, Math.round(nation.manpower || 0));
  const territoryTroops = Math.round(effectiveOwnedCount * 2_200);
  const populationTroops = Math.min(85_000, Math.round(effectivePopulation * 0.45 + Math.sqrt(Math.max(0, effectivePopulation)) * 75));
  const effectiveMpBase = Math.max(12_000, Math.min(manpowerCap, scaledMpCap));
  const manpowerTroops = Math.round(effectiveMpBase * 0.35 + Math.min(manpowerCap, activeManpower) * 0.22);

  // 4. National Command HQ & Military/Logistics Infrastructure contribution
  const baseHqTroops = ownedTerritoryCount > 0 ? 6_000 : 3_000;
  const infrastructureTroops = Math.round(
    baseHqTroops +
      Math.max(0, Math.floor(nation.logisticsInvestmentTier ?? 0)) * 4_000 +
      Math.max(0, Math.floor(nation.militaryAcademyTier ?? 0)) * 3_500 +
      totalBarracks * 2_200 +
      totalHearths * 1_400 +
      totalSupplyDepots * 1_200
  );

  const limitTroops = Math.max(
    12_000,
    territoryTroops + populationTroops + manpowerTroops + infrastructureTroops
  );
  const regimentLimit = Math.max(12, Math.round(limitTroops / 1000));
  const currentRegiments = Math.max(0, Math.round(totalActiveTroops / 1000));

  const territoryRegiments = Math.max(0, Math.round(territoryTroops / 1000));
  const populationRegiments = Math.max(0, Math.round(populationTroops / 1000));
  const manpowerRegiments = Math.max(0, Math.round(manpowerTroops / 1000));
  const infrastructureRegiments = Math.max(
    0,
    regimentLimit - (territoryRegiments + populationRegiments + manpowerRegiments)
  );

  return {
    currentRegiments, regimentLimit, limitTroops, ownedTerritoryCount, totalPopulation,
    activeManpower, manpowerCap, territoryRegiments, populationRegiments, manpowerRegiments, infrastructureRegiments,
  };
}
