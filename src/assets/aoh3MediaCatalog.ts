import legacyHeroHallImg from './images/legacy_hero_hall_1796002571916.jpg';
import legacyBranchAdminImg from './images/legacy_branch_admin_1796002573228.jpg';
import legacyBranchEconomyImg from './images/legacy_branch_economy_1796002573846.jpg';
import legacyBranchMilitaryImg from './images/legacy_branch_military_1796002574598.jpg';
import legacyBranchDiplomacyImg from './images/legacy_branch_diplomacy_1796002574540.jpg';

import investCapitalCityImg from './images/invest_capital_city_1796003926998.jpg';
import investTaxTreasuryImg from './images/invest_tax_treasury_1796003928649.jpg';
import investScienceAcademyImg from './images/invest_science_academy_1796003929251.jpg';
import investMilitaryAcademyImg from './images/invest_military_academy_1796003929750.jpg';
import investLogisticsSupplyImg from './images/invest_logistics_supply_1796003930316.jpg';

export const LEGACY_ARTWORK_ASSETS = {
  heroHall: legacyHeroHallImg,
  admin: legacyBranchAdminImg,
  economy: legacyBranchEconomyImg,
  military: legacyBranchMilitaryImg,
  diplomacy: legacyBranchDiplomacyImg,
} as const;

export const INVESTMENT_ARTWORK_ASSETS = {
  capitalCity: investCapitalCityImg,
  taxTreasury: investTaxTreasuryImg,
  scienceAcademy: investScienceAcademyImg,
  militaryAcademy: investMilitaryAcademyImg,
  logisticsSupply: investLogisticsSupplyImg,
} as const;

export const LEGACY_AND_INVESTMENT_PRELOAD_URLS: string[] = [
  ...Object.values(LEGACY_ARTWORK_ASSETS),
  ...Object.values(INVESTMENT_ARTWORK_ASSETS),
];
