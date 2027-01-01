import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Nation, Territory } from '../types/game';
import {
  computeHistoricalMonthlyOilProduction,
  computeHistoricalStartingOilStockpile,
  getHistoricalStartingRefineryTargets,
  getOilEraTier,
  isOilProvinceActiveInEra,
} from './historicalOilEconomy';
import { assignStartingMilitaryFactories, computeNationFactoryProduction } from './militaryFactoryEconomy';
import { computeNationStrategicStockpileProfile } from './strategicEquipmentEconomy';

function makeNation(id: string, name: string): Nation {
  return {
    id,
    name,
    color: '#993322',
    treasury: 5000,
    manpower: 50000,
    unlockedTechs: [],
    equipmentLight: 100,
    tankPartsStockpile: 100,
    navalPartsStockpile: 100,
  } as unknown as Nation;
}

function makeProv(id: string, ownerId: string, overrides: Partial<Territory> = {}): Territory {
  return {
    id,
    name: id,
    ownerId,
    garrison: 1000,
    population: 100000,
    baseGdp: 20,
    stability: 0.85,
    isCapital: false,
    isCoastal: false,
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      weaponsFactory: 0,
      tankFactory: 0,
      shipyard: 0,
      oilRefinery: 0,
    },
    ...overrides,
  } as Territory;
}

test('getOilEraTier maps all scenarios accurately', () => {
  assert.equal(getOilEraTier('EMPIRES_1440'), 'PRE_OIL');
  assert.equal(getOilEraTier('EMPIRES_1512'), 'PRE_OIL');
  assert.equal(getOilEraTier('EMPIRES_1683'), 'PRE_OIL');
  assert.equal(getOilEraTier('VICTORIA_1836'), 'PRE_OIL');
  assert.equal(getOilEraTier('SICK_MAN_1876'), 'PIONEER_1876');
  assert.equal(getOilEraTier('GREAT_WAR_1914'), 'WW1_1914');
  assert.equal(getOilEraTier('WW2_1934'), 'INTERWAR_1934');
  assert.equal(getOilEraTier('WW2_1939'), 'WW2_1939');
  assert.equal(getOilEraTier('COLD_WAR_1950'), 'COLD_WAR_1950');
  assert.equal(getOilEraTier('POST_SOVIET_1991'), 'MODERN_2026');
  assert.equal(getOilEraTier('STANDARD_2026'), 'MODERN_2026');
});

test('Turkey has ZERO oil production and ZERO starting refineries from 1440 through 1950, and modest refining in 2026', () => {
  for (const mode of ['EMPIRES_1440', 'SICK_MAN_1876', 'GREAT_WAR_1914', 'WW2_1934', 'WW2_1939', 'COLD_WAR_1950'] as const) {
    const nations = { '792': makeNation('792', 'Türkiye Cumhuriyeti') };
    const territories: Record<string, Territory> = {
      '792_ANK': makeProv('792_ANK', '792', { isCapital: true }),
      '792_IST': makeProv('792_IST', '792', { isCoastal: true }),
      '792_IZM': makeProv('792_IZM', '792', { isCoastal: true }),
    };

    assignStartingMilitaryFactories(nations, territories, mode);
    const factory = computeNationFactoryProduction('792', territories);
    assert.equal(factory.oilMonthly, 0, `Turkey must have 0 refinery output in ${mode}`);

    const profile = computeNationStrategicStockpileProfile({
      nation: nations['792'],
      territories,
      relations: {
        r1: {
          nationA: '792', nationB: '276', score: 30, isAllied: false,
          hasNonAggression: false, hasTradeAgreement: true, hasEmbargo: false,
          hasMilitaryAccess: false, truceUntilTick: 0,
        },
      },
      gameMode: mode,
    });
    assert.equal(profile.monthlyOilProduction, 0, `Turkey must have 0/ay domestic oil in ${mode} even with generic trade agreement`);
    assert.equal(profile.oilProvinceCount, 0);
  }

  // In STANDARD_2026, Turkey has Tüpraş-style modest Lv.1 refining (10/ay) and 0 crude provinces
  const modNations = { '792': makeNation('792', 'Türkiye Cumhuriyeti') };
  const modTerrs: Record<string, Territory> = {
    '792_ANK': makeProv('792_ANK', '792', { isCapital: true }),
    '792_IST': makeProv('792_IST', '792', { isCoastal: true }),
  };
  assignStartingMilitaryFactories(modNations, modTerrs, 'STANDARD_2026');
  const modProd = computeHistoricalMonthlyOilProduction({
    nationId: '792',
    territories: modTerrs,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(modProd.factoryOilMonthly, 10);
  assert.equal(modProd.activeOilProvinceCount, 0);
  assert.equal(modProd.oilMonthly, 10);
});

test('real-world oil deposits are strictly era-gated across 1876, 1934, 1939, 1950 and 2026', () => {
  const northSeaUk = { id: '826_EDI', resource: 'PETROL' as const };
  const libya = { id: '434_TIP', resource: 'PETROL' as const };
  const saudiDammam = { id: '682_DMM', resource: 'PETROL' as const };
  const baku = { id: '031_BAK', resource: 'PETROL' as const };
  const kirkuk = { id: '368_KIK', resource: 'PETROL' as const };

  // Pre-oil era: nothing produces
  assert.equal(isOilProvinceActiveInEra(baku, 'EMPIRES_1440'), false);
  assert.equal(isOilProvinceActiveInEra(baku, 'VICTORIA_1836'), false);

  // 1876: Baku active, Kirkuk/Saudi/North Sea/Libya inactive
  assert.equal(isOilProvinceActiveInEra(baku, 'SICK_MAN_1876'), true);
  assert.equal(isOilProvinceActiveInEra(kirkuk, 'SICK_MAN_1876'), false);
  assert.equal(isOilProvinceActiveInEra(saudiDammam, 'SICK_MAN_1876'), false);
  assert.equal(isOilProvinceActiveInEra(northSeaUk, 'SICK_MAN_1876'), false);

  // 1934 vs 1939: Dammam opens in 1939 (commercial oil 1938), North Sea & Libya remain 0
  assert.equal(isOilProvinceActiveInEra(saudiDammam, 'WW2_1934'), false);
  assert.equal(isOilProvinceActiveInEra(saudiDammam, 'WW2_1939'), true);
  assert.equal(isOilProvinceActiveInEra(northSeaUk, 'WW2_1939'), false);
  assert.equal(isOilProvinceActiveInEra(libya, 'WW2_1939'), false);

  // Pre-discovery dense sub-districts & bare IDs must NOT leak oil production
  assert.equal(isOilProvinceActiveInEra({ id: '376_TLV', resource: 'PETROL' }, 'WW2_1939'), false);
  assert.equal(isOilProvinceActiveInEra({ id: '434_SEB', resource: 'DOGALGAZ' }, 'WW2_1939'), false);
  assert.equal(isOilProvinceActiveInEra({ id: '729_ATB', resource: 'PETROL' }, 'WW2_1939'), false);
  assert.equal(isOilProvinceActiveInEra({ id: '682', resource: 'PETROL' }, 'WW2_1939'), false);
  assert.equal(isOilProvinceActiveInEra({ id: '682_TIF', resource: 'PETROL' }, 'WW2_1939'), false);
  assert.equal(isOilProvinceActiveInEra({ id: '642_CND', resource: 'PETROL' }, 'SICK_MAN_1876'), false);

  // Modern 2026: all active
  assert.equal(isOilProvinceActiveInEra(northSeaUk, 'STANDARD_2026'), true);
  assert.equal(isOilProvinceActiveInEra(libya, 'STANDARD_2026'), true);
});

test('historical WW2_1939 producers have strong domestic output while importers rely on reserves/trade', () => {
  const nations = {
    '792': makeNation('792', 'Türkiye'),
    '826': makeNation('826', 'Birleşik Krallık'),
    '368': makeNation('368', 'Irak'),
    '642': makeNation('642', 'Romanya'),
    '840': makeNation('840', 'ABD'),
  };
  const terrs: Record<string, Territory> = {
    '792_ANK': makeProv('792_ANK', '792', { isCapital: true }),
    '826_LON': makeProv('826_LON', '826', { isCapital: true }),
    '826_EDI': makeProv('826_EDI', '826', { resource: 'PETROL' }), // North Sea (1969+)
    '368_BGW': makeProv('368_BGW', '368', { isCapital: true, resource: 'PETROL' }),
    '368_KIK': makeProv('368_KIK', '368', { resource: 'PETROL' }),
    '642_BUH': makeProv('642_BUH', '642', { isCapital: true }),
    '642_CND': makeProv('642_CND', '642', { resource: 'PETROL' }),
    '840_HOU': makeProv('840_HOU', '840', { resource: 'PETROL' }),
    '840_DAL': makeProv('840_DAL', '840', { resource: 'DOGALGAZ' }),
    '840_WDC': makeProv('840_WDC', '840', { isCapital: true }),
  };

  assignStartingMilitaryFactories(nations, terrs, 'WW2_1939');

  const tr = computeHistoricalMonthlyOilProduction({ nationId: '792', territories: terrs, gameMode: 'WW2_1939' });
  const uk = computeHistoricalMonthlyOilProduction({ nationId: '826', territories: terrs, gameMode: 'WW2_1939' });
  const iq = computeHistoricalMonthlyOilProduction({ nationId: '368', territories: terrs, gameMode: 'WW2_1939' });
  const ro = computeHistoricalMonthlyOilProduction({ nationId: '642', territories: terrs, gameMode: 'WW2_1939' });
  const us = computeHistoricalMonthlyOilProduction({ nationId: '840', territories: terrs, gameMode: 'WW2_1939' });

  assert.equal(tr.oilMonthly, 0);
  assert.equal(uk.oilMonthly, 0);
  assert.equal(iq.oilMonthly, 28); // Lv.2 (20) + 2*4 (8)
  assert.equal(ro.oilMonthly, 24); // Lv.2 (20) + 1*4 (4)
  assert.ok(us.oilMonthly >= 50);

  // Importer reserves start modest (~30% cap), never 0-deadlocked or inflated like exporters
  const trStart = computeHistoricalStartingOilStockpile({
    nation: nations['792'],
    ownedProvinces: [terrs['792_ANK']],
    maxOilCapacity: 180,
    gameMode: 'WW2_1939',
  });
  const roStart = computeHistoricalStartingOilStockpile({
    nation: nations['642'],
    ownedProvinces: [terrs['642_BUH'], terrs['642_CND']],
    maxOilCapacity: 400,
    gameMode: 'WW2_1939',
  });
  assert.equal(trStart, 54);
  assert.equal(roStart, 260);

  // Pre-oil era starting refinery targets always empty
  assert.deepEqual(
    getHistoricalStartingRefineryTargets({
      nationId: '840',
      ownedProvinces: [terrs['840_HOU']],
      gameMode: 'EMPIRES_1440',
    }),
    []
  );
});
