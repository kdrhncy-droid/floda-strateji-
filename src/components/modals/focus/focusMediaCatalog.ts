import type { NationalFocusBranch } from '../../../data/nationalFocusCatalog';

import emblemIndustry from '../../../assets/images/focus_emblem_industry_1796989260686.jpg';
import emblemDoctrine from '../../../assets/images/focus_emblem_doctrine_1796989251795.jpg';
import emblemNavalAir from '../../../assets/images/focus_emblem_naval_air_1796989254036.jpg';
import emblemStatecraft from '../../../assets/images/focus_emblem_statecraft_1796989252302.jpg';
import emblemOttomanImperial from '../../../assets/images/focus_emblem_ottoman_imperial_1796989252344.jpg';
import emblemGrandHegemony from '../../../assets/images/focus_emblem_grand_hegemony_1796989252714.jpg';

import artFoundry from '../../../assets/images/bld_foundry_workshop_1795623059165.jpg';
import artImperialBank from '../../../assets/images/eco_imperial_bank_1796578108605.jpg';
import artPowerGrid from '../../../assets/images/eco_power_grid_1796578109181.jpg';
import artMegaIndustry from '../../../assets/images/tech_modern_mega_industry_1796569996891.jpg';
import artEngineering from '../../../assets/images/tech_engineering_press_1795539778099.jpg';
import artLegacyEco from '../../../assets/images/legacy_branch_economy_1796002573846.jpg';

import artArtillery from '../../../assets/images/tech_siege_artillery_1795539777331.jpg';
import artInfantry from '../../../assets/images/tech_infantry_ranks_1795539777334.jpg';
import artCitadel from '../../../assets/images/tech_citadel_fortress_1795539778067.jpg';
import artBarracks from '../../../assets/images/bld_barracks_garrison_1795623057346.jpg';
import artLogistics from '../../../assets/images/invest_logistics_supply_1796003930316.jpg';
import artMilAcademy from '../../../assets/images/invest_military_academy_1796003929750.jpg';

import artArmada from '../../../assets/images/tech_naval_armada_1795539777741.jpg';
import artAirDefense from '../../../assets/images/tech_modern_air_defense_1796569993764.jpg';
import artShipyard from '../../../assets/images/bld_shipyard_harbor_1795623065246.jpg';
import artHeavyFleet from '../../../assets/images/ship_era3_heavy_1796091544283.jpg';
import artModernFleet from '../../../assets/images/ship_era4_heavy_1796091545072.jpg';

import artImperialCourt from '../../../assets/images/tech_imperial_court_1795539777929.jpg';
import artSilkTrade from '../../../assets/images/tech_silk_trade_1795539777531.jpg';
import artObservatory from '../../../assets/images/tech_observatory_science_1795539778908.jpg';
import artMint from '../../../assets/images/tech_treasury_mint_1795539777459.jpg';
import artStraitCustoms from '../../../assets/images/eco_strait_customs_1796578108368.jpg';
import artScienceAcademy from '../../../assets/images/invest_science_academy_1796003929251.jpg';
import artJusticePalace from '../../../assets/images/investment_justice_palace_1796085532361.jpg';
import artRailway from '../../../assets/images/tech_steam_railway_1796498830103.jpg';
import artDiplomaticHall from '../../../assets/images/peace_treaty_hall_painting_1796839787076.jpg';

const FOCUS_ARTWORK_BY_ID: Record<string, string> = {
  // Industrial branch
  focus_ind_workshops: emblemIndustry,
  focus_ind_arsenals: artFoundry,
  focus_ind_civil_boom: artLegacyEco,
  focus_ind_arsenal_supply: artLogistics,
  focus_ind_civil_export: artImperialBank,
  focus_ind_total_industry: artMegaIndustry,

  // Doctrine branch
  focus_mil_conscription: artInfantry,
  focus_mil_logistics: artRailway,
  focus_mil_officer_corps: artMilAcademy,
  focus_mil_fortified_front: artCitadel,
  focus_mil_elite_guard: artBarracks,
  focus_mil_grand_offensive: emblemDoctrine,

  // Naval & Air branch
  focus_nav_dockyards: artShipyard,
  focus_nav_high_seas: artHeavyFleet,
  focus_nav_convoy_shield: artAirDefense,
  focus_nav_naval_artillery: artArmada,
  focus_nav_merchant_marine: artStraitCustoms,
  focus_nav_supremacy: emblemNavalAir,

  // Statecraft branch
  focus_dip_reform: emblemStatecraft,
  focus_dip_trade: artSilkTrade,
  focus_dip_geopolitics: artDiplomaticHall,
  focus_dip_central_mint: artMint,
  focus_dip_embassy_web: artJusticePalace,
  focus_dip_hegemony: emblemGrandHegemony,

  // Cross-branch Nexus & Grand Apex
  focus_nexus_war_economy: artArtillery,
  focus_nexus_maritime_empire: artStraitCustoms,
  focus_nexus_combined_arms: artArmada,
  focus_grand_hegemony_apex: emblemGrandHegemony,

  // Historical — Türkiye / Osmanlı
  focus_hist_tur_1: emblemOttomanImperial,
  focus_hist_tur_2: artArtillery,
  focus_hist_tur_3a: artShipyard,
  focus_hist_tur_3b: artCitadel,
  focus_hist_tur_3: artStraitCustoms,
  focus_hist_tur_mod1: emblemIndustry,
  focus_hist_tur_mod2: artFoundry,
  focus_hist_tur_mod3a: artModernFleet,
  focus_hist_tur_mod3b: artRailway,
  focus_hist_tur_mod3: emblemGrandHegemony,

  // Historical — Almanya / Prusya
  focus_hist_ger_1: artMilAcademy,
  focus_hist_ger_2: artFoundry,
  focus_hist_ger_3a: artImperialBank,
  focus_hist_ger_3b: artArtillery,
  focus_hist_ger_3: emblemGrandHegemony,
  focus_hist_ger_mod1: artMegaIndustry,
  focus_hist_ger_mod2: emblemDoctrine,
  focus_hist_ger_mod3a: artAirDefense,
  focus_hist_ger_mod3b: artScienceAcademy,
  focus_hist_ger_mod3: emblemGrandHegemony,

  // Historical — Rusya / SSCB
  focus_hist_rus_1: artFoundry,
  focus_hist_rus_2: artRailway,
  focus_hist_rus_3a: artShipyard,
  focus_hist_rus_3b: artBarracks,
  focus_hist_rus_3: artArtillery,
  focus_hist_rus_mod1: emblemIndustry,
  focus_hist_rus_mod2: emblemDoctrine,
  focus_hist_rus_mod3a: artObservatory,
  focus_hist_rus_mod3b: artCitadel,
  focus_hist_rus_mod3: emblemGrandHegemony,

  // Historical — İngiltere / Fransa / ABD / Doğu / Bölge Güçleri
  focus_hist_uk_1: artShipyard,
  focus_hist_uk_2: artStraitCustoms,
  focus_hist_uk_3a: artHeavyFleet,
  focus_hist_uk_3b: artEngineering,
  focus_hist_uk_4: emblemNavalAir,
  focus_hist_uk_mod1: emblemNavalAir,
  focus_hist_uk_mod2: artPowerGrid,
  focus_hist_uk_mod3: artScienceAcademy,

  focus_hist_fra_1: artImperialCourt,
  focus_hist_fra_2: artCitadel,
  focus_hist_fra_3: emblemGrandHegemony,
  focus_hist_fra_mod1: artJusticePalace,
  focus_hist_fra_mod2: artAirDefense,
  focus_hist_fra_mod3: emblemStatecraft,

  focus_hist_usa_1: artImperialBank,
  focus_hist_usa_2: artRailway,
  focus_hist_usa_3: emblemNavalAir,
  focus_hist_usa_mod1: artMegaIndustry,
  focus_hist_usa_mod2: emblemIndustry,
  focus_hist_usa_mod3: emblemNavalAir,

  focus_hist_east_1: artImperialCourt,
  focus_hist_east_2: artArmada,
  focus_hist_east_3: artObservatory,
  focus_hist_east_mod1: artPowerGrid,
  focus_hist_east_mod2: artModernFleet,
  focus_hist_east_mod3: emblemGrandHegemony,

  focus_hist_reg_1: artImperialCourt,
  focus_hist_reg_2: artInfantry,
  focus_hist_reg_3: emblemGrandHegemony,
  focus_hist_reg_mod1: artMegaIndustry,
  focus_hist_reg_mod2: artFoundry,
  focus_hist_reg_mod3: emblemStatecraft,

  // 1934 WW2 Scenario Historical Trees
  focus_34_tur_inkilap: emblemIndustry,
  focus_34_tur_montro: artStraitCustoms,
  focus_34_tur_balkan: artDiplomaticHall,
  focus_34_tur_hatay: artJusticePalace,
  focus_34_tur_axis: emblemDoctrine,
  focus_34_tur_neutral: emblemStatecraft,
  focus_34_tur_allies: emblemNavalAir,
  focus_34_tur_soviet: artMegaIndustry,
  focus_34_tur_axis_war: artArtillery,
  focus_34_tur_neutral_apex: emblemGrandHegemony,
  focus_34_tur_allies_war: artArmada,
  focus_34_tur_soviet_war: artBarracks,

  focus_34_ger_rhineland: artBarracks,
  focus_34_ger_anschluss: artDiplomaticHall,
  focus_34_ger_sudeten: artCitadel,
  focus_34_ger_molotov: artImperialCourt,
  focus_34_ger_anticomintern: emblemDoctrine,
  focus_34_ger_danzig: artArtillery,
  focus_34_ger_westfront: artAirDefense,
  focus_34_ger_barbarossa: emblemGrandHegemony,

  focus_34_sov_five_year: artMegaIndustry,
  focus_34_sov_red_army: artBarracks,
  focus_34_sov_baltics: artShipyard,
  focus_34_sov_winter_war: artInfantry,
  focus_34_sov_comintern: emblemGrandHegemony,

  focus_34_ita_autarky: artFoundry,
  focus_34_ita_ethiopia: artInfantry,
  focus_34_ita_albania: artShipyard,
  focus_34_ita_steel_pact: emblemDoctrine,
  focus_34_ita_mare_nostrum: emblemNavalAir,

  focus_34_jap_zaibatsu: artMegaIndustry,
  focus_34_jap_marco_polo: artArtillery,
  focus_34_jap_kantai: artHeavyFleet,
  focus_34_jap_south: emblemNavalAir,

  focus_34_uk_rearm: artAirDefense,
  focus_34_uk_polish_guarantee: artDiplomaticHall,
  focus_34_uk_appease: artImperialBank,
  focus_34_uk_radar: artScienceAcademy,

  focus_34_fra_maginot: artCitadel,
  focus_34_fra_little_entente: artDiplomaticHall,
  focus_34_fra_popular_front: artEngineering,
  focus_34_fra_degaulle: emblemDoctrine,

  focus_34_usa_new_deal: artPowerGrid,
  focus_34_usa_arsenal: artMegaIndustry,
  focus_34_usa_allies: artModernFleet,

  focus_34_pol_cop: artFoundry,
  focus_34_pol_intermarium: artDiplomaticHall,
  focus_34_pol_danzig_fort: artCitadel,
  focus_34_pol_home_army: artInfantry,
};

export function getFocusArtworkUrl(
  focusId: string,
  branch: NationalFocusBranch
): string {
  const mapped = FOCUS_ARTWORK_BY_ID[focusId];
  if (mapped) return mapped;

  switch (branch) {
    case 'INDUSTRIAL':
      return emblemIndustry;
    case 'DOCTRINE':
      return emblemDoctrine;
    case 'NAVAL_AIR':
      return emblemNavalAir;
    case 'STATECRAFT':
      return emblemStatecraft;
    case 'HISTORICAL':
    default:
      return emblemOttomanImperial;
  }
}
