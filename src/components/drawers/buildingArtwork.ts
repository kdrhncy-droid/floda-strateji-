import {
  BuildingType,
  CoreUnitType,
  ResourceType,
  UnitType,
} from '../../types/game';
import { getCoreUnitArchetype } from '../../engine/core/unitHelpers';
import { SpecialtyProductionId } from '../../engine/empireAndArmyActions';
import { TECH_ARTWORK_MAP, TechArtworkAsset } from './techArtwork';

import bldBarracksGarrison from '../../assets/images/bld_barracks_garrison_1795623057346.jpg';
import bldMadrasaAcademy from '../../assets/images/bld_madrasa_academy_1795623061411.jpg';
import bldShipyardHarbor from '../../assets/images/bld_shipyard_harbor_1795623065246.jpg';
import bldFoundryWorkshop from '../../assets/images/bld_foundry_workshop_1795623059165.jpg';
import bldGranarySupply from '../../assets/images/bld_granary_supply_1795623059617.jpg';

import investCapitalCity from '../../assets/images/invest_capital_city_1796003926998.jpg';
import investLogisticsSupply from '../../assets/images/invest_logistics_supply_1796003930316.jpg';
import investMilitaryAcademy from '../../assets/images/invest_military_academy_1796003929750.jpg';
import investScienceAcademy from '../../assets/images/invest_science_academy_1796003929251.jpg';
import investJusticePalace from '../../assets/images/investment_justice_palace_1796085532361.jpg';
import legacyHeroHall from '../../assets/images/legacy_hero_hall_1796002571916.jpg';
import legacyBranchEconomy from '../../assets/images/legacy_branch_economy_1796002573846.jpg';
import legacyBranchDiplomacy from '../../assets/images/legacy_branch_diplomacy_1796002574540.jpg';
import flodaNavalArmada from '../../assets/images/floda_loading_naval_armada_1795459893134.jpg';
import techModernFusionGrid from '../../assets/images/tech_modern_fusion_grid_1796569996267.jpg';
import techModernAirDefense from '../../assets/images/tech_modern_air_defense_1796569993764.jpg';
import techModernMegaIndustry from '../../assets/images/tech_modern_mega_industry_1796569996891.jpg';
import techModernQuantumLab from '../../assets/images/tech_modern_quantum_lab_1796569994817.jpg';
import bldHospitalClinic from '../../assets/images/bld_hospital_clinic_1796578109465.jpg';
import bldPoliceWatch from '../../assets/images/bld_police_watch_1796578109364.jpg';
import ecoImperialBank from '../../assets/images/eco_imperial_bank_1796578108605.jpg';
import ecoPowerGrid from '../../assets/images/eco_power_grid_1796578109181.jpg';
import militaryAcademyOil from '../../assets/images/bld_military_academy_oil.jpg';

import unitEra1MedievalInfantry from '../../assets/images/unit_era1_medieval_infantry_1795830738797.jpg';
import unitEra1MedievalCavalry from '../../assets/images/floda_loading_cavalry_charge_1795459893299.jpg';
import unitEra1MedievalSiege from '../../assets/images/floda_loading_siege_bastion_1795459892243.jpg';
import unitEra2GunpowderSipahi from '../../assets/images/unit_era2_gunpowder_sipahi_1795830740837.jpg';
import unitEra3IndustrialInfantry from '../../assets/images/unit_era3_industrial_infantry_1795830743151.jpg';
import unitEra3MechanizedTank from '../../assets/images/unit_era3_mechanized_tank_1795830742883.jpg';
import unitEra3FieldArtillery from '../../assets/images/unit_era3_field_artillery_1795830744154.jpg';
import unitEra4ModernCommando from '../../assets/images/unit_era4_modern_commando_clean_1795830770768.jpg';
import unitEra4ModernMbt from '../../assets/images/unit_era4_modern_mbt_1795830746627.jpg';
import unitEra4ModernUcav from '../../assets/images/unit_era4_modern_ucav_1795830747226.jpg';

// Bespoke oil paintings for each specialized land unit class (zero overlap / zero tank-on-cavalry confusion)
import unitPikeGuardHalberd from '../../assets/images/units/unit_pikeguard_halberd.jpg';
import unitPikeGuardAntitank from '../../assets/images/units/unit_pikeguard_antitank.jpg';
import unitSkirmisherArchers from '../../assets/images/units/unit_skirmisher_archers.jpg';
import unitLightCavalryAkinci from '../../assets/images/units/unit_light_cavalry_akinci.jpg';
import unitLightArmorRecon from '../../assets/images/units/unit_light_armor_recon.jpg';
import unitHeavyCavalryCuirassier from '../../assets/images/units/unit_heavy_cavalry_cuirassier.jpg';
import unitHeavyArmorBreakthrough from '../../assets/images/units/unit_heavy_armor_breakthrough.jpg';
import unitSiegeCannonSahi from '../../assets/images/units/unit_siege_cannon_sahi.jpg';
import unitSiegeRocketMlrs from '../../assets/images/units/unit_siege_rocket_mlrs.jpg';
import unitFieldMedicLogistics from '../../assets/images/units/unit_field_medic_logistics.jpg';

// Bespoke oil paintings for strategic resources & specialty production
import resTimberForest from '../../assets/images/resources/res_timber_forest.jpg';
import resCattlePasture from '../../assets/images/resources/res_cattle_pasture.jpg';
import resCottonHarvest from '../../assets/images/resources/res_cotton_harvest.jpg';
import resOilDerrick from '../../assets/images/resources/res_oil_derrick.jpg';
import resCoalMine from '../../assets/images/resources/res_coal_mine.jpg';
import resCopperSmelter from '../../assets/images/resources/res_copper_smelter.jpg';
import resSilkSpice from '../../assets/images/resources/res_silk_spice.jpg';
import resOliveOrchard from '../../assets/images/resources/res_olive_orchard.jpg';
import resFishingHarbor from '../../assets/images/resources/res_fishing_harbor.jpg';
import resMarbleQuarry from '../../assets/images/resources/res_marble_quarry.jpg';

const BESPOKE_RESOURCE_ART = {
  TIMBER: {
    src: resTimberForest,
    fallbackGradient: 'linear-gradient(135deg, #1b2e1b 0%, #35582e 55%, #10170f 100%)',
    objectPosition: 'center 50%',
  },
  CATTLE: {
    src: resCattlePasture,
    fallbackGradient: 'linear-gradient(135deg, #2d3417 0%, #5e6627 55%, #16180d 100%)',
    objectPosition: 'center 55%',
  },
  COTTON: {
    src: resCottonHarvest,
    fallbackGradient: 'linear-gradient(135deg, #35301f 0%, #6d6241 55%, #18150f 100%)',
    objectPosition: 'center 52%',
  },
  OIL: {
    src: resOilDerrick,
    fallbackGradient: 'linear-gradient(135deg, #2f2012 0%, #63421e 55%, #14100b 100%)',
    objectPosition: 'center 48%',
  },
  COAL: {
    src: resCoalMine,
    fallbackGradient: 'linear-gradient(135deg, #1f1f24 0%, #3e3a38 55%, #101012 100%)',
    objectPosition: 'center 50%',
  },
  COPPER: {
    src: resCopperSmelter,
    fallbackGradient: 'linear-gradient(135deg, #3c1e12 0%, #864522 55%, #1a100b 100%)',
    objectPosition: 'center 50%',
  },
  SILK_SPICE: {
    src: resSilkSpice,
    fallbackGradient: 'linear-gradient(135deg, #3c1828 0%, #7d2f43 55%, #1a0f14 100%)',
    objectPosition: 'center 52%',
  },
  OLIVE: {
    src: resOliveOrchard,
    fallbackGradient: 'linear-gradient(135deg, #2a3518 0%, #5f702d 55%, #14190d 100%)',
    objectPosition: 'center 52%',
  },
  FISHING: {
    src: resFishingHarbor,
    fallbackGradient: 'linear-gradient(135deg, #162a3a 0%, #2d5570 55%, #0f161d 100%)',
    objectPosition: 'center 54%',
  },
  MARBLE: {
    src: resMarbleQuarry,
    fallbackGradient: 'linear-gradient(135deg, #2f3136 0%, #6c6f75 55%, #17181b 100%)',
    objectPosition: 'center 50%',
  },
} satisfies Record<string, TechArtworkAsset>;

const BESPOKE_BUILDING_ART = {
  BARRACKS: {
    src: bldBarracksGarrison,
    fallbackGradient: 'linear-gradient(135deg, #3b1719 0%, #6b2628 55%, #1d120f 100%)',
    objectPosition: 'center 42%',
  },
  MADRASA: {
    src: bldMadrasaAcademy,
    fallbackGradient: 'linear-gradient(135deg, #162e3c 0%, #2a5a6e 55%, #10171d 100%)',
    objectPosition: 'center 38%',
  },
  SHIPYARD: {
    src: bldShipyardHarbor,
    fallbackGradient: 'linear-gradient(135deg, #13283c 0%, #234966 55%, #101720 100%)',
    objectPosition: 'center 52%',
  },
  FOUNDRY: {
    src: bldFoundryWorkshop,
    fallbackGradient: 'linear-gradient(135deg, #3f2112 0%, #7d401b 55%, #1b120d 100%)',
    objectPosition: 'center 46%',
  },
  GRANARY: {
    src: bldGranarySupply,
    fallbackGradient: 'linear-gradient(135deg, #2d3417 0%, #636b28 55%, #17180d 100%)',
    objectPosition: 'center 45%',
  },
  ARMY_HEARTH: {
    src: investMilitaryAcademy,
    fallbackGradient: 'linear-gradient(135deg, #3d1d17 0%, #743222 55%, #1a110e 100%)',
    objectPosition: 'center 50%',
  },
  MILITARY_ACADEMY: {
    src: militaryAcademyOil,
    fallbackGradient: 'linear-gradient(135deg, #28351f 0%, #78613b 55%, #1a120e 100%)',
    objectPosition: 'center 45%',
  },
  COURTHOUSE: {
    src: investJusticePalace,
    fallbackGradient: 'linear-gradient(135deg, #332718 0%, #6a502d 55%, #16120c 100%)',
    objectPosition: 'center 44%',
  },
  ROAD_NETWORK: {
    src: investLogisticsSupply,
    fallbackGradient: 'linear-gradient(135deg, #2b291a 0%, #5b5431 55%, #15140d 100%)',
    objectPosition: 'center 55%',
  },
  UNIVERSITY: {
    src: investScienceAcademy,
    fallbackGradient: 'linear-gradient(135deg, #1a2a3a 0%, #314e6b 55%, #10161e 100%)',
    objectPosition: 'center 46%',
  },
  MONUMENT: {
    src: investCapitalCity,
    fallbackGradient: 'linear-gradient(135deg, #3b2a16 0%, #7a5728 55%, #18120c 100%)',
    objectPosition: '24% 52%',
  },
  NATIONAL_MUSEUM: {
    src: legacyHeroHall,
    fallbackGradient: 'linear-gradient(135deg, #2b2117 0%, #5e472c 55%, #14100b 100%)',
    objectPosition: 'center 48%',
  },
  MARITIME_FISHERY: {
    src: legacyBranchEconomy,
    fallbackGradient: 'linear-gradient(135deg, #122a3a 0%, #245370 55%, #0e161d 100%)',
    objectPosition: 'center 55%',
  },
  NAVAL_CORRIDOR: {
    src: flodaNavalArmada,
    fallbackGradient: 'linear-gradient(135deg, #102536 0%, #1f4868 55%, #0b141c 100%)',
    objectPosition: 'center 50%',
  },
  FUSION_REACTOR: {
    src: techModernFusionGrid,
    fallbackGradient: 'linear-gradient(135deg, #0d2b35 0%, #1f6478 55%, #091419 100%)',
    objectPosition: 'center 48%',
  },
  AIR_DEFENSE: {
    src: techModernAirDefense,
    fallbackGradient: 'linear-gradient(135deg, #1b2232 0%, #3a4c6e 55%, #0d111a 100%)',
    objectPosition: 'center 46%',
  },
  INDUSTRIAL_COMPLEX: {
    src: techModernMegaIndustry,
    fallbackGradient: 'linear-gradient(135deg, #332012 0%, #6d4320 55%, #16100b 100%)',
    objectPosition: 'center 48%',
  },
  RESEARCH_CENTER: {
    src: techModernQuantumLab,
    fallbackGradient: 'linear-gradient(135deg, #14263b 0%, #2b5480 55%, #0c131e 100%)',
    objectPosition: 'center 46%',
  },
  DIPLOMATIC_EMBASSY: {
    src: legacyBranchDiplomacy,
    fallbackGradient: 'linear-gradient(135deg, #1c2233 0%, #3d4868 55%, #0e1119 100%)',
    objectPosition: 'center 46%',
  },
  HOSPITAL_CLINIC: {
    src: bldHospitalClinic,
    fallbackGradient: 'linear-gradient(135deg, #252028 0%, #52454c 55%, #121015 100%)',
    objectPosition: 'center 46%',
  },
  POLICE_WATCH: {
    src: bldPoliceWatch,
    fallbackGradient: 'linear-gradient(135deg, #1a212e 0%, #3b465c 55%, #0e1218 100%)',
    objectPosition: 'center 45%',
  },
  POWER_GRID: {
    src: ecoPowerGrid,
    fallbackGradient: 'linear-gradient(135deg, #1a2420 0%, #3a5244 55%, #0e1311 100%)',
    objectPosition: 'center 48%',
  },
  IMPERIAL_BANK: {
    src: ecoImperialBank,
    fallbackGradient: 'linear-gradient(135deg, #2f2012 0%, #63421e 55%, #14100b 100%)',
    objectPosition: 'center 48%',
  },
} as const satisfies Record<string, TechArtworkAsset>;

const SPECIALIZED_UNIT_ARTWORK = {
  pikeGuardHistorical: {
    src: unitPikeGuardHalberd,
    fallbackGradient: 'linear-gradient(135deg, #382417 0%, #6b4528 55%, #17110d 100%)',
    objectPosition: 'center 42%',
  },
  pikeGuardModern: {
    src: unitPikeGuardAntitank,
    fallbackGradient: 'linear-gradient(135deg, #262b1f 0%, #4b5439 55%, #131510 100%)',
    objectPosition: 'center 45%',
  },
  skirmisherHistorical: {
    src: unitSkirmisherArchers,
    fallbackGradient: 'linear-gradient(135deg, #22301d 0%, #455e39 55%, #11160f 100%)',
    objectPosition: 'center 44%',
  },
  lightCavalryHistorical: {
    src: unitLightCavalryAkinci,
    fallbackGradient: 'linear-gradient(135deg, #422915 0%, #7d4f25 55%, #1a120b 100%)',
    objectPosition: 'center 45%',
  },
  lightArmorModern: {
    src: unitLightArmorRecon,
    fallbackGradient: 'linear-gradient(135deg, #33291b 0%, #685233 55%, #16120d 100%)',
    objectPosition: 'center 48%',
  },
  heavyCavalryHistorical: {
    src: unitHeavyCavalryCuirassier,
    fallbackGradient: 'linear-gradient(135deg, #2c2832 0%, #574e63 55%, #141218 100%)',
    objectPosition: 'center 42%',
  },
  heavyArmorModern: {
    src: unitHeavyArmorBreakthrough,
    fallbackGradient: 'linear-gradient(135deg, #2b241d 0%, #574838 55%, #15120f 100%)',
    objectPosition: 'center 46%',
  },
  siegeCannonHistorical: {
    src: unitSiegeCannonSahi,
    fallbackGradient: 'linear-gradient(135deg, #3d2115 0%, #783e24 55%, #19100c 100%)',
    objectPosition: 'center 46%',
  },
  siegeRocketModern: {
    src: unitSiegeRocketMlrs,
    fallbackGradient: 'linear-gradient(135deg, #1f2433 0%, #3d4766 55%, #10131b 100%)',
    objectPosition: 'center 46%',
  },
  fieldMedicSupport: {
    src: unitFieldMedicLogistics,
    fallbackGradient: 'linear-gradient(135deg, #2b2319 0%, #594731 55%, #14110c 100%)',
    objectPosition: 'center 46%',
  },
} as const satisfies Record<string, TechArtworkAsset>;

export type UnitVisualEraIndex = 0 | 1 | 2 | 3;

export const UNIT_ERA_ARTWORK: Record<
  UnitVisualEraIndex,
  Record<CoreUnitType | 'MIXED', TechArtworkAsset>
> = {
  // Era 0: Medieval & Classical (1440 Tier 0-1: Kılıç/Okçu Piyade, Sipahi/Akıncı Süvari, Mancınık/Darbzen)
  0: {
    infantry: {
      src: unitEra1MedievalInfantry,
      fallbackGradient: 'linear-gradient(135deg, #3b2316 0%, #6c4128 55%, #19120e 100%)',
      objectPosition: 'center 38%',
    },
    armor: {
      src: unitEra1MedievalCavalry,
      fallbackGradient: 'linear-gradient(135deg, #432218 0%, #7c3b24 55%, #1a110e 100%)',
      objectPosition: 'center 42%',
    },
    airDrone: {
      src: unitEra1MedievalSiege,
      fallbackGradient: 'linear-gradient(135deg, #35271d 0%, #634833 55%, #17120e 100%)',
      objectPosition: 'center 45%',
    },
    MIXED: BESPOKE_BUILDING_ART.BARRACKS,
  },
  // Era 1: Gunpowder, Nizam-ı Cedid & 19th-Century Cavalry/Riflemen (NO TANKS!)
  1: {
    infantry: TECH_ARTWORK_MAP.INFANTRY,
    armor: {
      src: unitEra2GunpowderSipahi,
      fallbackGradient: 'linear-gradient(135deg, #471d18 0%, #863626 55%, #1b100e 100%)',
      objectPosition: 'center 38%',
    },
    airDrone: {
      src: unitEra3FieldArtillery,
      fallbackGradient: 'linear-gradient(135deg, #38251a 0%, #6f472d 55%, #18120e 100%)',
      objectPosition: 'center 44%',
    },
    MIXED: TECH_ARTWORK_MAP.INFANTRY,
  },
  // Era 2: WW1/WW2 Mechanized & Industrial Warfare (ONLY when armor is actually a Tank!)
  2: {
    infantry: {
      src: unitEra3IndustrialInfantry,
      fallbackGradient: 'linear-gradient(135deg, #1f2b27 0%, #3d5249 55%, #111614 100%)',
      objectPosition: 'center 36%',
    },
    armor: {
      src: unitEra3MechanizedTank,
      fallbackGradient: 'linear-gradient(135deg, #2b291f 0%, #565039 55%, #151410 100%)',
      objectPosition: 'center 46%',
    },
    airDrone: {
      src: unitEra3FieldArtillery,
      fallbackGradient: 'linear-gradient(135deg, #38251a 0%, #6f472d 55%, #18120e 100%)',
      objectPosition: 'center 44%',
    },
    MIXED: {
      src: unitEra3MechanizedTank,
      fallbackGradient: 'linear-gradient(135deg, #2b291f 0%, #565039 55%, #151410 100%)',
      objectPosition: 'center 46%',
    },
  },
  // Era 3: Modern Digital & Autonomous Warfare (Modern Komando, AMT Tank, SİHA & Füze)
  3: {
    infantry: {
      src: unitEra4ModernCommando,
      fallbackGradient: 'linear-gradient(135deg, #162936 0%, #2b5068 55%, #0e161c 100%)',
      objectPosition: 'center 38%',
    },
    armor: {
      src: unitEra4ModernMbt,
      fallbackGradient: 'linear-gradient(135deg, #2c2419 0%, #5d4a31 55%, #14110c 100%)',
      objectPosition: 'center 45%',
    },
    airDrone: {
      src: unitEra4ModernUcav,
      fallbackGradient: 'linear-gradient(135deg, #172338 0%, #2f4870 55%, #0e131d 100%)',
      objectPosition: 'center 42%',
    },
    MIXED: {
      src: unitEra4ModernMbt,
      fallbackGradient: 'linear-gradient(135deg, #2c2419 0%, #5d4a31 55%, #14110c 100%)',
      objectPosition: 'center 45%',
    },
  },
};

/**
 * Returns true ONLY when the active scenario + military tier genuinely represents
 * motorized/mechanized armor (tanks/AFVs) rather than horse cavalry:
 * - 1440 / 1512: Tiers 0..5 are Horse Cavalry; ONLY Tiers 6..7 (1940/2026) are Tanks!
 * - 1876: Tiers 0..4 (1876..1900) are Horse Cavalry/Dragoons; ONLY Tiers 5..7 (1914+) are Tanks!
 * - 1934 / 2026: All tiers use mechanized tanks / armored vehicles.
 */
export function isMechanizedArmorEra(
  gameMode: string = 'EMPIRES_1440',
  tier: number = 0
): boolean {
  const safeTier = Math.max(0, Math.min(7, Math.floor(tier || 0)));
  if (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683'
  ) {
    return safeTier >= 6;
  }
  if (gameMode === 'SICK_MAN_1876') {
    return safeTier >= 5;
  }
  return true;
}

export function resolveUnitVisualEraIndex(
  gameMode: string = 'EMPIRES_1440',
  tier: number = 0
): UnitVisualEraIndex {
  const safeTier = Math.max(0, Math.min(7, Math.floor(tier || 0)));
  if (gameMode === 'WW2_1934') {
    return safeTier >= 7 ? 3 : 2;
  }
  if (gameMode === 'SICK_MAN_1876') {
    // Tiers 0..4 in 1876 are Imperial Riflemen & Horse Cavalry (NEVER tanks!)
    if (safeTier <= 4) return 1;
    if (safeTier <= 6) return 2;
    return 3;
  }
  if (
    gameMode !== 'EMPIRES_1440' &&
    gameMode !== 'EMPIRES_1512' &&
    gameMode !== 'EMPIRES_1683'
  ) {
    return safeTier <= 1 ? 2 : 3;
  }
  // 1440 & 1512: Tiers 0..1 = Klasik Çağ, Tiers 2..5 = Barut/Nizamiye Süvari Çağı, Tier 6 = Mekanize, Tier 7 = Modern
  if (safeTier <= 1) return 0;
  if (safeTier <= 5) return 1;
  if (safeTier === 6) return 2;
  return 3;
}

export function getUnitVisualEraLabel(
  gameMode: string = 'EMPIRES_1440',
  tier: number = 0
): string {
  const eraIdx = resolveUnitVisualEraIndex(gameMode, tier);
  if (eraIdx === 0) return 'Klasik Çağ';
  if (eraIdx === 1) {
    return gameMode === 'SICK_MAN_1876'
      ? 'Nizam-ı Cedid & Tanzimat'
      : tier >= 5
      ? 'Sanayi Süvari Çağı'
      : 'Barut Çağı';
  }
  if (eraIdx === 2) {
    return gameMode === 'WW2_1934' ? 'Cihan Harbi Çağı' : 'Mekanize Çağ';
  }
  return 'Modern Çağ';
}

/**
 * 19 Buildings -> 19 Completely Unique, Unmistakable Architectural Oil Paintings!
 */
export const BUILDING_ARTWORK_MAP: Record<BuildingType, TechArtworkAsset> = {
  factory: BESPOKE_BUILDING_ART.FOUNDRY,
  barracks: BESPOKE_BUILDING_ART.BARRACKS,
  armyHearth: BESPOKE_BUILDING_ART.ARMY_HEARTH,
  fortress: TECH_ARTWORK_MAP.FORTRESS,
  artilleryFoundry: TECH_ARTWORK_MAP.ARTILLERY,
  courthouse: BESPOKE_BUILDING_ART.COURTHOUSE,
  roadNetwork: BESPOKE_BUILDING_ART.ROAD_NETWORK,
  school: BESPOKE_BUILDING_ART.MADRASA,
  highSchool: TECH_ARTWORK_MAP.ENGINEERING,
  university: BESPOKE_BUILDING_ART.UNIVERSITY,
  observatory: TECH_ARTWORK_MAP.OBSERVATORY,
  capitalPalace: TECH_ARTWORK_MAP.COURT,
  monument: BESPOKE_BUILDING_ART.MONUMENT,
  nationalMuseum: BESPOKE_BUILDING_ART.NATIONAL_MUSEUM,
  tradeHub: TECH_ARTWORK_MAP.TRADE,
  supplyDepot: BESPOKE_BUILDING_ART.GRANARY,
  shipyard: BESPOKE_BUILDING_ART.SHIPYARD,
  mint: TECH_ARTWORK_MAP.TREASURY,
  granary: TECH_ARTWORK_MAP.AGRICULTURE,
  powerPlant: BESPOKE_BUILDING_ART.POWER_GRID,
  hospital: BESPOKE_BUILDING_ART.HOSPITAL_CLINIC,
  policeStation: BESPOKE_BUILDING_ART.POLICE_WATCH,
  fusionReactor: BESPOKE_BUILDING_ART.FUSION_REACTOR,
  airDefenseComplex: BESPOKE_BUILDING_ART.AIR_DEFENSE,
  militaryAcademy: BESPOKE_BUILDING_ART.MILITARY_ACADEMY,
  industrialComplex: BESPOKE_BUILDING_ART.INDUSTRIAL_COMPLEX,
  centralBankBranch: BESPOKE_BUILDING_ART.IMPERIAL_BANK,
  researchCenter: BESPOKE_BUILDING_ART.RESEARCH_CENTER,
  diplomaticEmbassy: BESPOKE_BUILDING_ART.DIPLOMATIC_EMBASSY,
  weaponsFactory: {
    src: unitEra3FieldArtillery,
    fallbackGradient: 'linear-gradient(135deg, #3b2013 0%, #7a3f1d 55%, #1a100c 100%)',
    objectPosition: 'center 46%',
  },
  tankFactory: {
    src: unitEra3MechanizedTank,
    fallbackGradient: 'linear-gradient(135deg, #2d291d 0%, #5a5036 55%, #15130f 100%)',
    objectPosition: 'center 46%',
  },
  oilRefinery: BESPOKE_RESOURCE_ART.OIL,
};

export const RESOURCE_ARTWORK_MAP: Record<ResourceType, TechArtworkAsset> = {
  KERESTE: BESPOKE_RESOURCE_ART.TIMBER,
  SIGIR: BESPOKE_RESOURCE_ART.CATTLE,
  PAMUK: BESPOKE_RESOURCE_ART.COTTON,
  TAHIL: TECH_ARTWORK_MAP.AGRICULTURE,
  DEMIR_CELIK: BESPOKE_BUILDING_ART.FOUNDRY,
  ALTIN: TECH_ARTWORK_MAP.TREASURY,
  PETROL: BESPOKE_RESOURCE_ART.OIL,
  DOGALGAZ: TECH_ARTWORK_MAP.ENGINEERING,
  TICARET_BOGAZI: BESPOKE_BUILDING_ART.NAVAL_CORRIDOR,
  FINANS_MERKEZI: TECH_ARTWORK_MAP.COURT,
  YARI_ILETKEN: TECH_ARTWORK_MAP.OBSERVATORY,
  NADIR_TOPRAK: BESPOKE_BUILDING_ART.NATIONAL_MUSEUM,
  KOMUR: BESPOKE_RESOURCE_ART.COAL,
  BAKIR: BESPOKE_RESOURCE_ART.COPPER,
  IPEK_BAHARAT: BESPOKE_RESOURCE_ART.SILK_SPICE,
  ZEYTIN_MEYVE: BESPOKE_RESOURCE_ART.OLIVE,
  BALIK_DENIZ: BESPOKE_RESOURCE_ART.FISHING,
  MERMER_TAS: BESPOKE_RESOURCE_ART.MARBLE,
};

export const SPECIALTY_ARTWORK_MAP: Record<
  Exclude<SpecialtyProductionId, 'AUTO_NATURAL'>,
  TechArtworkAsset
> = {
  SIGIR_FARM: BESPOKE_RESOURCE_ART.CATTLE,
  PAMUK_FIELD: BESPOKE_RESOURCE_ART.COTTON,
  KERESTE_MILL: BESPOKE_RESOURCE_ART.TIMBER,
  TAHIL_GRANARY: TECH_ARTWORK_MAP.AGRICULTURE,
  DEMIR_FOUNDRY: BESPOKE_BUILDING_ART.FOUNDRY,
  ALTIN_MINT: TECH_ARTWORK_MAP.TREASURY,
  PETROL_REFINERY: BESPOKE_RESOURCE_ART.OIL,
  DOGALGAZ_PLANT: TECH_ARTWORK_MAP.ENGINEERING,
  TICARET_PORT: BESPOKE_BUILDING_ART.NAVAL_CORRIDOR,
  FINANS_EXCHANGE: TECH_ARTWORK_MAP.COURT,
  YARI_ILETKEN_FAB: TECH_ARTWORK_MAP.OBSERVATORY,
  NADIR_TOPRAK_MINE: BESPOKE_BUILDING_ART.NATIONAL_MUSEUM,
  KOMUR_MINE: BESPOKE_RESOURCE_ART.COAL,
  BAKIR_SMELTER: BESPOKE_RESOURCE_ART.COPPER,
  IPEK_CARAVANSERAI: BESPOKE_RESOURCE_ART.SILK_SPICE,
  ZEYTIN_ORCHARD: BESPOKE_RESOURCE_ART.OLIVE,
  BALIK_FISHERY: BESPOKE_RESOURCE_ART.FISHING,
  MERMER_QUARRY: BESPOKE_RESOURCE_ART.MARBLE,
};

export const RECRUIT_UNIT_ARTWORK_MAP: Record<
  CoreUnitType | 'MIXED',
  TechArtworkAsset
> = UNIT_ERA_ARTWORK[0];

export function getBuildingArtwork(building: BuildingType): TechArtworkAsset {
  return BUILDING_ARTWORK_MAP[building] || BESPOKE_BUILDING_ART.FOUNDRY;
}

export function getResourceArtwork(resource: ResourceType): TechArtworkAsset {
  return RESOURCE_ARTWORK_MAP[resource] || TECH_ARTWORK_MAP.AGRICULTURE;
}

export function getSpecialtyArtwork(
  specialtyId: Exclude<SpecialtyProductionId, 'AUTO_NATURAL'>
): TechArtworkAsset {
  return SPECIALTY_ARTWORK_MAP[specialtyId] || BESPOKE_BUILDING_ART.FOUNDRY;
}

/**
 * Resolves era-accurate, unit-class-specific oil painting artwork for ALL 9 land unit types:
 * - Every specialized unit (`pikeGuard`, `skirmisher`, `lightCavalry`, `heavyCavalry`, `siegeEngine`, `fieldMedic`)
 *   has its own dedicated artwork distinct from `infantry`, `armor`, and `airDrone`.
 * - Cavalry units (`armor`, `lightCavalry`, `heavyCavalry`) NEVER display a tank in horse-cavalry eras!
 */
export function getRecruitUnitArtwork(
  unitMode: UnitType | 'MIXED',
  gameMode: string = 'EMPIRES_1440',
  tier: number = 0
): TechArtworkAsset {
  const eraIdx = resolveUnitVisualEraIndex(gameMode, tier);
  const eraMap = UNIT_ERA_ARTWORK[eraIdx] || UNIT_ERA_ARTWORK[0];
  if (unitMode === 'MIXED') return eraMap.MIXED;

  const mechanized = isMechanizedArmorEra(gameMode, tier);

  switch (unitMode) {
    case 'pikeGuard':
      return mechanized
        ? SPECIALIZED_UNIT_ARTWORK.pikeGuardModern
        : SPECIALIZED_UNIT_ARTWORK.pikeGuardHistorical;
    case 'skirmisher':
      return eraIdx >= 2
        ? UNIT_ERA_ARTWORK[3].infantry
        : SPECIALIZED_UNIT_ARTWORK.skirmisherHistorical;
    case 'lightCavalry':
      return mechanized
        ? SPECIALIZED_UNIT_ARTWORK.lightArmorModern
        : SPECIALIZED_UNIT_ARTWORK.lightCavalryHistorical;
    case 'heavyCavalry':
      return mechanized
        ? SPECIALIZED_UNIT_ARTWORK.heavyArmorModern
        : SPECIALIZED_UNIT_ARTWORK.heavyCavalryHistorical;
    case 'siegeEngine':
      return mechanized
        ? SPECIALIZED_UNIT_ARTWORK.siegeRocketModern
        : SPECIALIZED_UNIT_ARTWORK.siegeCannonHistorical;
    case 'fieldMedic':
      return SPECIALIZED_UNIT_ARTWORK.fieldMedicSupport;
    case 'commando':
      return UNIT_ERA_ARTWORK[3].infantry;
    case 'airDefenseUnit':
      return BESPOKE_BUILDING_ART.AIR_DEFENSE;
    case 'armor':
      if (!mechanized) {
        return eraIdx === 0
          ? UNIT_ERA_ARTWORK[0].armor
          : UNIT_ERA_ARTWORK[1].armor;
      }
      return eraMap.armor;
    default: {
      const archetype = getCoreUnitArchetype(unitMode);
      return eraMap[archetype] || eraMap.infantry;
    }
  }
}

// Eagerly preload bespoke architectural & unit era paintings so iOS Safari paints immediately inside scroll containers.
const preloadedBuildingArtwork: HTMLImageElement[] = [];
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  const allAssets: TechArtworkAsset[] = [
    ...Object.values(BESPOKE_BUILDING_ART),
    ...Object.values(SPECIALIZED_UNIT_ARTWORK),
    ...Object.values(UNIT_ERA_ARTWORK).flatMap((m) => Object.values(m)),
  ];
  const seenSrc = new Set<string>();
  allAssets.forEach((asset) => {
    if (!asset?.src || seenSrc.has(asset.src)) return;
    seenSrc.add(asset.src);
    const img = new Image();
    img.decoding = 'sync';
    img.src = asset.src;
    preloadedBuildingArtwork.push(img);
    img.decode?.().catch(() => undefined);
  });
}
