import type { InitialWorldBundle } from './core/worldTypes';
import {
  absorbCountriesIntoNation,
  applyNationAdjustments,
  cloneScenarioBundle,
  ensureValidCapitalsAndOwners,
  seedEraDiplomacy,
} from './scenarioModernErasBuilder';

/**
 * 1950: Soğuk Savaş & Demir Perde
 * USSR superstate vs. US-led NATO bloc, PRC under Mao Zedong, Non-Aligned Yugoslavia & India.
 */
export function transformBundleTo1950Scenario(
  baseBundle: InitialWorldBundle
): InitialWorldBundle {
  const bundle = cloneScenarioBundle(baseBundle);

  // USSR 1950 republics
  absorbCountriesIntoNation(
    bundle,
    '643',
    ['804', '112', '398', '860', '795', '417', '762', '268', '051', '031', '233', '428', '440', '498'],
    true
  );
  // SFR Yugoslavia
  absorbCountriesIntoNation(bundle, '688', ['191', '070', '705', '807', '499', '383'], true);
  // Czechoslovakia
  absorbCountriesIntoNation(bundle, '203', ['703'], true);

  applyNationAdjustments(bundle, {
    '643': {
      name: 'Sovyetler Birliği (SSCB)',
      color: '#b91c1c',
      ideology: 'SOCIALIST',
      treasuryMult: 1.35,
      armyMult: 1.55,
      manpowerMult: 1.45,
      stability: 84,
      unlockedTechs: ['eco_1', 'eco_2', 'eco_3', 'mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_5', 'adm_1', 'sci_1', 'sci_2', 'sci_3'],
      modernizedArmyTier: 5,
    },
    '840': {
      name: 'Amerika Birleşik Devletleri',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.45,
      armyMult: 1.45,
      stability: 92,
      unlockedTechs: ['eco_1', 'eco_2', 'eco_3', 'mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_5', 'adm_1', 'sci_1', 'sci_2', 'sci_3'],
      modernizedArmyTier: 5,
    },
    '156': {
      name: 'Çin Halk Cumhuriyeti',
      color: '#dc2626',
      ideology: 'SOCIALIST',
      treasuryMult: 0.85,
      armyMult: 1.35,
      manpowerMult: 1.45,
      stability: 76,
    },
    '792': {
      name: 'Türkiye Cumhuriyeti',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.08,
      armyMult: 1.18,
      stability: 84,
    },
    '276': {
      name: 'Batı Almanya (Federal Almanya)',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.05,
      armyMult: 0.85,
      stability: 82,
    },
    '688': {
      name: 'Yugoslavya (SFRY)',
      ideology: 'SOCIALIST',
      stability: 82,
    },
    '203': { name: 'Çekoslovakya', ideology: 'SOCIALIST' },
    '616': { name: 'Polonya Halk Cumhuriyeti', ideology: 'SOCIALIST' },
    '642': { name: 'Romanya Halk Cumhuriyeti', ideology: 'SOCIALIST' },
    '348': { name: 'Macaristan Halk Cumhuriyeti', ideology: 'SOCIALIST' },
    '100': { name: 'Bulgaristan Halk Cumhuriyeti', ideology: 'SOCIALIST' },
    '364': { name: 'İran Şahlığı', ideology: 'MONARCHY' },
    '818': { name: 'Mısır Krallığı', ideology: 'MONARCHY' },
  });

  seedEraDiplomacy(bundle, [
    { a: '840', b: '826', score: 95, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '250', score: 86, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '124', score: 84, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '380', score: 78, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '792', score: 82, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '276', score: 76, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '392', score: 74, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '410', score: 80, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '643', b: '616', score: 94, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '643', b: '156', score: 88, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '643', b: '203', score: 84, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '643', b: '642', score: 80, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '643', b: '348', score: 80, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '643', b: '100', score: 82, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '643', b: '408', score: 84, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '643', score: -86 },
    { a: '410', b: '408', score: -95 },
    { a: '792', b: '643', score: -55 },
  ]);

  ensureValidCapitalsAndOwners(bundle);
  return bundle;
}

/**
 * 1991: Yeni Dünya Düzeni
 * Immediately post-Soviet dissolution & German reunification, independent Turkic & Eastern European republics.
 */
export function transformBundleTo1991Scenario(
  baseBundle: InitialWorldBundle
): InitialWorldBundle {
  const bundle = cloneScenarioBundle(baseBundle);

  // Czechoslovakia still united until Jan 1993
  absorbCountriesIntoNation(bundle, '203', ['703'], true);

  applyNationAdjustments(bundle, {
    '840': {
      name: 'Amerika Birleşik Devletleri',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.24,
      armyMult: 1.18,
      stability: 90,
    },
    '643': {
      name: 'Rusya Federasyonu',
      ideology: 'DEMOCRACY',
      treasuryMult: 0.88,
      armyMult: 1.08,
      stability: 64,
    },
    '792': {
      name: 'Türkiye Cumhuriyeti',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.12,
      armyMult: 1.15,
      stability: 84,
    },
    '276': {
      name: 'Almanya (Birleşik)',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.2,
      stability: 88,
    },
    '156': {
      name: 'Çin Halk Cumhuriyeti',
      ideology: 'SOCIALIST',
      treasuryMult: 0.92,
      stability: 82,
    },
    '203': { name: 'Çekoslovakya', ideology: 'DEMOCRACY', stability: 80 },
    '688': { name: 'Yugoslavya Federasyonu', ideology: 'AUTHORITARIAN', stability: 54 },
    '368': { name: 'Irak Cumhuriyeti', ideology: 'AUTHORITARIAN', stability: 58 },
  });

  seedEraDiplomacy(bundle, [
    { a: '840', b: '792', score: 95, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '826', score: 92, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '276', score: 86, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '250', score: 82, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '124', score: 84, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '792', b: '031', score: 90, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '792', b: '398', score: 76, hasTradeAgreement: true },
    { a: '792', b: '860', score: 72, hasTradeAgreement: true },
    { a: '792', b: '795', score: 72, hasTradeAgreement: true },
    { a: '643', b: '112', score: 84, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '840', b: '368', score: -85 },
  ]);

  ensureValidCapitalsAndOwners(bundle);
  return bundle;
}
