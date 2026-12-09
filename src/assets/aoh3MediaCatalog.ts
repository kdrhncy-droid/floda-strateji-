import investCapitalCity from './images/invest_capital_city_1796003926998.jpg';
import investTaxTreasury from './images/invest_tax_treasury_1796003928649.jpg';
import investScienceAcademy from './images/invest_science_academy_1796003929251.jpg';
import investMilitaryAcademy from './images/invest_military_academy_1796003929750.jpg';
import investLogisticsSupply from './images/invest_logistics_supply_1796003930316.jpg';
import investJusticePalace from './images/investment_justice_palace_1796085532361.jpg';
import investConstructionOffice from './images/menu_construction.jpg';

import legacyHeroHall from './images/legacy_hero_hall_1796002571916.jpg';
import legacyBranchAdmin from './images/legacy_branch_admin_1796002573228.jpg';
import legacyBranchEconomy from './images/legacy_branch_economy_1796002573846.jpg';
import legacyBranchDiplomacy from './images/legacy_branch_diplomacy_1796002574540.jpg';
import legacyBranchMilitary from './images/legacy_branch_military_1796002574598.jpg';

export const INVESTMENT_ARTWORK_ASSETS = {
  capitalCity: investCapitalCity,
  taxTreasury: investTaxTreasury,
  scienceAcademy: investScienceAcademy,
  militaryAcademy: investMilitaryAcademy,
  logisticsSupply: investLogisticsSupply,
  justicePalace: investJusticePalace,
  constructionOffice: investConstructionOffice,
} as const;

export const LEGACY_AND_INVESTMENT_PRELOAD_URLS: readonly string[] = [
  investCapitalCity,
  investTaxTreasury,
  investScienceAcademy,
  investMilitaryAcademy,
  investLogisticsSupply,
  investJusticePalace,
  investConstructionOffice,
  legacyHeroHall,
  legacyBranchAdmin,
  legacyBranchEconomy,
  legacyBranchDiplomacy,
  legacyBranchMilitary,
];
