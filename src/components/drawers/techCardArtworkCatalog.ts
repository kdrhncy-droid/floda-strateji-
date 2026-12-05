import { TechArtKey, TechBranch } from '../../types/game';
import { getTechArtwork, TechArtworkAsset } from './techArtwork';

// Core technology paintings (16)
import techInfantryRanks from '../../assets/images/tech_infantry_ranks_1795539777334.jpg';
import techSiegeArtillery from '../../assets/images/tech_siege_artillery_1795539777331.jpg';
import techNavalArmada from '../../assets/images/tech_naval_armada_1795539777741.jpg';
import techCitadelFortress from '../../assets/images/tech_citadel_fortress_1795539778067.jpg';
import techTreasuryMint from '../../assets/images/tech_treasury_mint_1795539777459.jpg';
import techSilkTrade from '../../assets/images/tech_silk_trade_1795539777531.jpg';
import techAgricultureHarvest from '../../assets/images/tech_agriculture_harvest_1795539778585.jpg';
import techImperialCourt from '../../assets/images/tech_imperial_court_1795539777929.jpg';
import techObservatoryScience from '../../assets/images/tech_observatory_science_1795539778908.jpg';
import techEngineeringPress from '../../assets/images/tech_engineering_press_1795539778099.jpg';
import techCartographyAtlas from '../../assets/images/tech_cartography_atlas_1796498829660.jpg';
import techRoyalArchives from '../../assets/images/tech_royal_archives_1796498828836.jpg';
import techCaravanseraiRoads from '../../assets/images/tech_caravanserai_roads_1796498829633.jpg';
import techAlchemyChemistry from '../../assets/images/tech_alchemy_chemistry_1796498829558.jpg';
import techSteamRailway from '../../assets/images/tech_steam_railway_1796498830103.jpg';
import techOrbitalComms from '../../assets/images/tech_orbital_communications_1796498831227.jpg';

// Historical buildings & academy paintings (5)
import bldBarracks from '../../assets/images/bld_barracks_garrison_1795623057346.jpg';
import bldFoundry from '../../assets/images/bld_foundry_workshop_1795623059165.jpg';
import bldGranary from '../../assets/images/bld_granary_supply_1795623059617.jpg';
import bldMadrasa from '../../assets/images/bld_madrasa_academy_1795623061411.jpg';
import bldShipyard from '../../assets/images/bld_shipyard_harbor_1795623065246.jpg';

// State investments & palace halls (6)
import investCapitalCity from '../../assets/images/invest_capital_city_1796003926998.jpg';
import investLogistics from '../../assets/images/invest_logistics_supply_1796003930316.jpg';
import investMilitaryAcademy from '../../assets/images/invest_military_academy_1796003929750.jpg';
import investScienceAcademy from '../../assets/images/invest_science_academy_1796003929251.jpg';
import investTaxTreasury from '../../assets/images/invest_tax_treasury_1796003928649.jpg';
import investJusticePalace from '../../assets/images/investment_justice_palace_1796085532361.jpg';

// Imperial legacy & statecraft scenes (5)
import legacyAdmin from '../../assets/images/legacy_branch_admin_1796002573228.jpg';
import legacyDiplomacy from '../../assets/images/legacy_branch_diplomacy_1796002574540.jpg';
import legacyEconomy from '../../assets/images/legacy_branch_economy_1796002573846.jpg';
import legacyMilitary from '../../assets/images/legacy_branch_military_1796002574598.jpg';
import legacyHeroHall from '../../assets/images/legacy_hero_hall_1796002571916.jpg';

// Grand historical panoramas (5)
import flodaCavalryCharge from '../../assets/images/floda_loading_cavalry_charge_1795459893299.jpg';
import flodaNavalArmada from '../../assets/images/floda_loading_naval_armada_1795459893134.jpg';
import flodaSiegeBastion from '../../assets/images/floda_loading_siege_bastion_1795459892243.jpg';
import flodaWarRoom from '../../assets/images/floda_main_menu_war_room_1795459892773.jpg';
import flodaMenuLandscape from '../../assets/images/floda_menu_landscape_1795461163428.jpg';

// Era warships & naval craft (6)
import shipEra1Fast from '../../assets/images/ship_era1_fast_1796091543555.jpg';
import shipEra1Heavy from '../../assets/images/ship_era1_heavy_1796091539756.jpg';
import shipEra1Ranged from '../../assets/images/ship_era1_ranged_1796091541203.jpg';
import shipEra3Heavy from '../../assets/images/ship_era3_heavy_1796091544283.jpg';
import shipEra3Ranged from '../../assets/images/ship_era3_ranged_1796091545486.jpg';
import shipEra4Heavy from '../../assets/images/ship_era4_heavy_1796091545072.jpg';

// Historical & modern land combat paintings (18)
import unitEra1Infantry from '../../assets/images/unit_era1_medieval_infantry_1795830738797.jpg';
import unitEra2Sipahi from '../../assets/images/unit_era2_gunpowder_sipahi_1795830740837.jpg';
import unitEra3Artillery from '../../assets/images/unit_era3_field_artillery_1795830744154.jpg';
import unitEra3Infantry from '../../assets/images/unit_era3_industrial_infantry_1795830743151.jpg';
import unitEra3Tank from '../../assets/images/unit_era3_mechanized_tank_1795830742883.jpg';
import unitEra4Commando from '../../assets/images/unit_era4_modern_commando_clean_1795830770768.jpg';
import unitEra4Mbt from '../../assets/images/unit_era4_modern_mbt_1795830746627.jpg';
import unitEra4Ucav from '../../assets/images/unit_era4_modern_ucav_1795830747226.jpg';
import unitMedicLogistics from '../../assets/images/units/unit_field_medic_logistics.jpg';
import unitHeavyArmor from '../../assets/images/units/unit_heavy_armor_breakthrough.jpg';
import unitCuirassier from '../../assets/images/units/unit_heavy_cavalry_cuirassier.jpg';
import unitLightArmorRecon from '../../assets/images/units/unit_light_armor_recon.jpg';
import unitAkinci from '../../assets/images/units/unit_light_cavalry_akinci.jpg';
import unitAntitank from '../../assets/images/units/unit_pikeguard_antitank.jpg';
import unitHalberd from '../../assets/images/units/unit_pikeguard_halberd.jpg';
import unitSahiCannon from '../../assets/images/units/unit_siege_cannon_sahi.jpg';
import unitRocketMlrs from '../../assets/images/units/unit_siege_rocket_mlrs.jpg';
import unitArchers from '../../assets/images/units/unit_skirmisher_archers.jpg';

// Economic resource & craft paintings (10)
import resCattle from '../../assets/images/resources/res_cattle_pasture.jpg';
import resCoal from '../../assets/images/resources/res_coal_mine.jpg';
import resCopper from '../../assets/images/resources/res_copper_smelter.jpg';
import resCotton from '../../assets/images/resources/res_cotton_harvest.jpg';
import resFishing from '../../assets/images/resources/res_fishing_harbor.jpg';
import resMarble from '../../assets/images/resources/res_marble_quarry.jpg';
import resOil from '../../assets/images/resources/res_oil_derrick.jpg';
import resOlive from '../../assets/images/resources/res_olive_orchard.jpg';
import resSilkSpice from '../../assets/images/resources/res_silk_spice.jpg';
import resTimber from '../../assets/images/resources/res_timber_forest.jpg';

const MIL_BG = 'linear-gradient(135deg, #3b1719 0%, #6b2628 55%, #1d120f 100%)';
const ECO_BG = 'linear-gradient(135deg, #3a2716 0%, #6f4a24 55%, #1b140d 100%)';
const ADM_BG = 'linear-gradient(135deg, #153129 0%, #245a49 55%, #101916 100%)';
const SCI_BG = 'linear-gradient(135deg, #12293a 0%, #21516c 55%, #0e161d 100%)';

const asset = (
  src: string,
  fallbackGradient: string,
  objectPosition = 'center 40%'
): TechArtworkAsset => ({
  src,
  fallbackGradient,
  objectPosition,
});

/**
 * Curated per-technology artwork catalog across all 96 tech nodes (4 branches x 12 eras x 2 lanes)
 * built from 71 distinct museum-grade paintings with zero cross-branch sharing:
 * - MILITARY (24/24 unique across all 12 eras)
 * - ECONOMY (21 unique; minimum 10-era spacing before any reuse)
 * - ADMINISTRATION (13 unique; minimum 6-era spacing before any reuse)
 * - SCIENCE (13 unique; minimum 6-era spacing before any reuse)
 * Guarantees ZERO duplicate images inside any era column and ZERO duplicates across any
 * 6 consecutive era columns (48 simultaneously visible cards).
 */
export const TECH_ID_ARTWORK_MAP: Record<string, TechArtworkAsset> = {
  // === MILITARY (24 unique) ===
  mil_1: asset(unitEra1Infantry, MIL_BG, 'center 32%'),
  mil_1b: asset(unitArchers, MIL_BG, 'center 35%'),
  mil_2: asset(unitHalberd, MIL_BG, 'center 32%'),
  mil_2b: asset(unitAkinci, MIL_BG, 'center 35%'),
  mil_3: asset(techInfantryRanks, MIL_BG, 'center 32%'),
  mil_3b: asset(shipEra1Fast, MIL_BG, 'center 45%'),
  mil_4: asset(unitSahiCannon, MIL_BG, 'center 40%'),
  mil_4b: asset(bldBarracks, MIL_BG, 'center 42%'),
  mil_5: asset(unitEra2Sipahi, MIL_BG, 'center 34%'),
  mil_5b: asset(shipEra1Ranged, MIL_BG, 'center 45%'),
  mil_6: asset(techSiegeArtillery, MIL_BG, 'center 42%'),
  mil_6b: asset(techCitadelFortress, MIL_BG, 'center 38%'),
  mil_7: asset(unitCuirassier, MIL_BG, 'center 34%'),
  mil_7b: asset(shipEra1Heavy, MIL_BG, 'center 45%'),
  mil_8: asset(flodaCavalryCharge, MIL_BG, 'center 38%'),
  mil_8b: asset(flodaSiegeBastion, MIL_BG, 'center 40%'),
  mil_9: asset(unitEra3Infantry, MIL_BG, 'center 34%'),
  mil_9b: asset(shipEra3Heavy, MIL_BG, 'center 46%'),
  mil_10: asset(unitEra3Artillery, MIL_BG, 'center 40%'),
  mil_10b: asset(unitEra3Tank, MIL_BG, 'center 42%'),
  mil_11: asset(unitHeavyArmor, MIL_BG, 'center 42%'),
  mil_11b: asset(unitRocketMlrs, MIL_BG, 'center 42%'),
  mil_12: asset(unitEra4Mbt, MIL_BG, 'center 42%'),
  mil_12b: asset(unitEra4Ucav, MIL_BG, 'center 40%'),

  // === ECONOMY (21 unique, 10+ era separation before any reuse) ===
  eco_1: asset(techAgricultureHarvest, ECO_BG, 'center 45%'),
  eco_1b: asset(resCattle, ECO_BG, 'center 45%'),
  eco_2: asset(bldGranary, ECO_BG, 'center 44%'),
  eco_2b: asset(resTimber, ECO_BG, 'center 45%'),
  eco_3: asset(resOlive, ECO_BG, 'center 45%'),
  eco_3b: asset(resFishing, ECO_BG, 'center 45%'),
  eco_4: asset(techSilkTrade, ECO_BG, 'center 42%'),
  eco_4b: asset(techCaravanseraiRoads, ECO_BG, 'center 44%'),
  eco_5: asset(resSilkSpice, ECO_BG, 'center 45%'),
  eco_5b: asset(resCopper, ECO_BG, 'center 44%'),
  eco_6: asset(techTreasuryMint, ECO_BG, 'center 46%'),
  eco_6b: asset(resMarble, ECO_BG, 'center 44%'),
  eco_7: asset(bldShipyard, ECO_BG, 'center 45%'),
  eco_7b: asset(resCotton, ECO_BG, 'center 45%'),
  eco_8: asset(investTaxTreasury, ECO_BG, 'center 42%'),
  eco_8b: asset(bldFoundry, ECO_BG, 'center 44%'),
  eco_9: asset(resCoal, ECO_BG, 'center 44%'),
  eco_9b: asset(techSteamRailway, ECO_BG, 'center 44%'),
  eco_10: asset(legacyEconomy, ECO_BG, 'center 42%'),
  eco_10b: asset(resOil, ECO_BG, 'center 44%'),
  eco_11: asset(investLogistics, ECO_BG, 'center 42%'),
  eco_11b: asset(techAgricultureHarvest, ECO_BG, 'center 45%'),
  eco_12: asset(resCattle, ECO_BG, 'center 45%'),
  eco_12b: asset(bldGranary, ECO_BG, 'center 44%'),

  // === ADMINISTRATION (13 unique, 6-era separation before any reuse) ===
  adm_1: asset(techImperialCourt, ADM_BG, 'center 34%'),
  adm_1b: asset(techRoyalArchives, ADM_BG, 'center 42%'),
  adm_2: asset(investCapitalCity, ADM_BG, 'center 40%'),
  adm_2b: asset(investJusticePalace, ADM_BG, 'center 38%'),
  adm_3: asset(legacyAdmin, ADM_BG, 'center 36%'),
  adm_3b: asset(legacyDiplomacy, ADM_BG, 'center 36%'),
  adm_4: asset(legacyHeroHall, ADM_BG, 'center 38%'),
  adm_4b: asset(flodaWarRoom, ADM_BG, 'center 38%'),
  adm_5: asset(flodaMenuLandscape, ADM_BG, 'center 42%'),
  adm_5b: asset(investMilitaryAcademy, ADM_BG, 'center 38%'),
  adm_6: asset(legacyMilitary, ADM_BG, 'center 36%'),
  adm_6b: asset(unitMedicLogistics, ADM_BG, 'center 40%'),
  adm_7: asset(techImperialCourt, ADM_BG, 'center 34%'),
  adm_7b: asset(techRoyalArchives, ADM_BG, 'center 42%'),
  adm_8: asset(investCapitalCity, ADM_BG, 'center 40%'),
  adm_8b: asset(investJusticePalace, ADM_BG, 'center 38%'),
  adm_9: asset(legacyAdmin, ADM_BG, 'center 36%'),
  adm_9b: asset(legacyDiplomacy, ADM_BG, 'center 36%'),
  adm_10: asset(legacyHeroHall, ADM_BG, 'center 38%'),
  adm_10b: asset(flodaWarRoom, ADM_BG, 'center 38%'),
  adm_11: asset(flodaMenuLandscape, ADM_BG, 'center 42%'),
  adm_11b: asset(investMilitaryAcademy, ADM_BG, 'center 38%'),
  adm_12: asset(legacyMilitary, ADM_BG, 'center 36%'),
  adm_12b: asset(flodaNavalArmada, ADM_BG, 'center 44%'),

  // === SCIENCE (13 unique, 6-era separation before any reuse) ===
  sci_1: asset(techObservatoryScience, SCI_BG, 'center 40%'),
  sci_1b: asset(bldMadrasa, SCI_BG, 'center 40%'),
  sci_2: asset(techCartographyAtlas, SCI_BG, 'center 42%'),
  sci_2b: asset(techAlchemyChemistry, SCI_BG, 'center 42%'),
  sci_3: asset(techEngineeringPress, SCI_BG, 'center 44%'),
  sci_3b: asset(investScienceAcademy, SCI_BG, 'center 40%'),
  sci_4: asset(techNavalArmada, SCI_BG, 'center 45%'),
  sci_4b: asset(shipEra3Ranged, SCI_BG, 'center 45%'),
  sci_5: asset(unitLightArmorRecon, SCI_BG, 'center 42%'),
  sci_5b: asset(unitAntitank, SCI_BG, 'center 38%'),
  sci_6: asset(shipEra4Heavy, SCI_BG, 'center 45%'),
  sci_6b: asset(unitEra4Commando, SCI_BG, 'center 34%'),
  sci_7: asset(techObservatoryScience, SCI_BG, 'center 40%'),
  sci_7b: asset(bldMadrasa, SCI_BG, 'center 40%'),
  sci_8: asset(techCartographyAtlas, SCI_BG, 'center 42%'),
  sci_8b: asset(techAlchemyChemistry, SCI_BG, 'center 42%'),
  sci_9: asset(techEngineeringPress, SCI_BG, 'center 44%'),
  sci_9b: asset(investScienceAcademy, SCI_BG, 'center 40%'),
  sci_10: asset(techNavalArmada, SCI_BG, 'center 45%'),
  sci_10b: asset(shipEra3Ranged, SCI_BG, 'center 45%'),
  sci_11: asset(unitLightArmorRecon, SCI_BG, 'center 42%'),
  sci_11b: asset(unitAntitank, SCI_BG, 'center 38%'),
  sci_12: asset(shipEra4Heavy, SCI_BG, 'center 45%'),
  sci_12b: asset(techOrbitalComms, SCI_BG, 'center 42%'),
};

export function getTechCardArtwork(tech: {
  id: string;
  artKey?: TechArtKey;
  branch?: TechBranch;
}): TechArtworkAsset {
  const mapped = TECH_ID_ARTWORK_MAP[tech.id];
  if (mapped) {
    return mapped;
  }
  return getTechArtwork(tech.artKey, tech.branch);
}
