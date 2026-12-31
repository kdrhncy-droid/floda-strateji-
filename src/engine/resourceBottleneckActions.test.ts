import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, DiplomaticRelation, GameModeId, Nation, Territory } from '../types/game';
import {
  findBestOilSupplierNation,
  resolveResourceQuickFixOptions,
} from './resourceBottleneckActions';
import { recruitBatchTemplatesDomain } from './actions/recruitment/batchTemplateRecruitmentActions';
import { ensureNationUnitTemplates } from './unitTemplates';

const MODE: GameModeId = 'WW2_1939';

function makeNation(id: string, name: string, overrides: Partial<Nation> = {}): Nation {
  return {
    id,
    name,
    color: '#c85a32',
    flag: '🏳️',
    ideology: 'REPUBLIC',
    treasury: 30000,
    taxRate: 25,
    manpower: 90000,
    manpowerMax: 180000,
    researchPoints: 300,
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4'],
    activeResearch: null,
    stability: 80,
    warExhaustion: 0,
    aggressiveExpansion: 0,
    capitalTerritoryId: `${id}_cap`,
    budget: { military: 35, research: 25, administration: 20, investment: 20 },
    equipmentLight: 800,
    equipmentHeavy: 200,
    oilStockpile: 150,
    tankPartsStockpile: 200,
    navalPartsStockpile: 150,
    ...overrides,
  } as Nation;
}

function makeTerritory(id: string, ownerId: string, overrides: Partial<Territory> = {}): Territory {
  return {
    id,
    name: `Eyalet_${id}`,
    ownerId,
    coreOwnerId: ownerId,
    isCapital: id.endsWith('_cap'),
    isCoastal: true,
    population: 1_000_000,
    baseGdp: 200,
    garrison: 4000,
    units: { infantry: 4000, armor: 0, airDrone: 0 },
    unrest: 0,
    terrain: 'OVA',
    resource: 'DEMIR',
    neighbors: [],
    centroid: [30, 40],
    buildings: {
      farm: 1,
      factory: 1,
      barracks: 0,
      armyHearth: 0,
      fortress: 0,
      university: 0,
      market: 0,
      harbor: 0,
    },
    constructionQueue: [],
    recruitmentQueue: [],
    navalBuildQueue: [],
    ...overrides,
  } as Territory;
}

test('resolveResourceQuickFixOptions returns exact Turkish 1-tap factory/trade actions per bottleneck', () => {
  const oilOpts = resolveResourceQuickFixOptions('oil');
  assert.equal(oilOpts.length, 2);
  assert.equal(oilOpts[0].kind, 'OPEN_OIL_TRADE');
  assert.equal(oilOpts[0].label, 'Petrol Satın Al');
  assert.equal(oilOpts[1].kind, 'OPEN_CONSTRUCTION');
  if (oilOpts[1].kind === 'OPEN_CONSTRUCTION') {
    assert.equal(oilOpts[1].building, 'oilRefinery');
  }

  const wpnOpts = resolveResourceQuickFixOptions('weapons');
  assert.equal(wpnOpts[0].kind, 'OPEN_CONSTRUCTION');
  assert.ok(wpnOpts[0].label.includes('Silah Fabrikası'));

  const tankOpts = resolveResourceQuickFixOptions('tankParts');
  assert.equal(tankOpts[0].kind, 'OPEN_CONSTRUCTION');
  assert.ok(tankOpts[0].label.includes('Tank Fabrikası'));

  const navalOpts = resolveResourceQuickFixOptions('navalParts');
  assert.equal(navalOpts[0].kind, 'OPEN_CONSTRUCTION');
  assert.ok(navalOpts[0].label.includes('Tersane'));

  const goldOpts = resolveResourceQuickFixOptions('gold');
  assert.equal(goldOpts[0].kind, 'OPEN_ECONOMY');
});

test('findBestOilSupplierNation skips enemies/embargoes and selects the best friendly oil exporter', () => {
  const tr = makeNation('TR', 'Türkiye', { oilStockpile: 20 });
  const enemy = makeNation('EN', 'Düşman Petrolcü', { oilStockpile: 500 });
  const ally = makeNation('AL', 'Müttefik Petrolcü', { oilStockpile: 360 });
  const poor = makeNation('PO', 'Petrole Muhtaç', { oilStockpile: 10 });

  const nations: Record<string, Nation> = { TR: tr, EN: enemy, AL: ally, PO: poor };
  const territories: Record<string, Territory> = {
    TR_cap: makeTerritory('TR_cap', 'TR'),
    EN_cap: makeTerritory('EN_cap', 'EN', { resource: 'PETROL', buildings: { oilRefinery: 4 } as Territory['buildings'] }),
    AL_cap: makeTerritory('AL_cap', 'AL', { resource: 'PETROL', buildings: { oilRefinery: 3 } as Territory['buildings'] }),
    PO_cap: makeTerritory('PO_cap', 'PO'),
  };
  const relations: Record<string, DiplomaticRelation> = {
    AL__TR: {
      nationA: 'AL',
      nationB: 'TR',
      score: 65,
      isAllied: true,
      hasTradeAgreement: true,
      hasNonAggression: true,
      hasMilitaryAccess: false,
      hasEmbargo: false,
      truceUntilTick: 0,
    },
  };
  const wars: ActiveWar[] = [
    {
      id: 'w1',
      name: 'Test Savaşı',
      attackerId: 'EN',
      defenderId: 'TR',
      attackers: ['EN'],
      defenders: ['TR'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const supplier = findBestOilSupplierNation({
    playerNationId: 'TR',
    nations,
    territories,
    relations,
    wars,
  });

  assert.ok(supplier, 'Uygun petrol tedarikçisi bulunmalı');
  assert.equal(supplier!.nationId, 'AL', 'Savaşta olunan EN atlanıp müttefik AL seçilmeli');
  assert.equal(supplier!.isAllied, true);

  // Day-1 unseeded regression: AI nations start with oilStockpile === undefined before Tick 1
  const unseededSupplier = findBestOilSupplierNation({
    playerNationId: 'TR',
    nations: {
      TR: makeNation('TR', 'Türkiye', { oilStockpile: 10 }),
      US: makeNation('US', 'ABD', { oilStockpile: undefined }),
    },
    territories: {
      TR_cap: makeTerritory('TR_cap', 'TR'),
      US_cap: makeTerritory('US_cap', 'US', { resource: 'PETROL', buildings: { oilRefinery: 4 } as Territory['buildings'] }),
    },
    relations: {},
    wars: [],
  });
  assert.ok(unseededSupplier, '1. günde henüz tick atmamış (undefined stoklu) petrol zengini ülke bulunmalı');
  assert.equal(unseededSupplier!.nationId, 'US');
  assert.ok(unseededSupplier!.oilStockpile > 100);
});

test('recruitBatchTemplatesDomain with BARRACKS scope routes queues strictly to capital and barracks provinces', () => {
  const baseNation = makeNation('TR', 'Türkiye');
  const templates = ensureNationUnitTemplates(baseNation, MODE);
  const infTpl = templates.find((t) => t.category === 'infantry')!;
  const tr: Nation = { ...baseNation, unitTemplates: templates };

  const territories: Record<string, Territory> = {
    TR_cap: makeTerritory('TR_cap', 'TR', { isCapital: true, buildings: { barracks: 2 } as Territory['buildings'] }),
    TR_bar: makeTerritory('TR_bar', 'TR', { isCapital: false, buildings: { barracks: 3 } as Territory['buildings'] }),
    TR_farm: makeTerritory('TR_farm', 'TR', { isCapital: false, buildings: { barracks: 0, armyHearth: 0 } as Territory['buildings'] }),
  };

  const res = recruitBatchTemplatesDomain({
    templateCounts: { [infTpl.id]: 4 },
    scope: 'BARRACKS',
    territories,
    nations: { TR: tr },
    relations: {},
    wars: [],
    playerNationId: 'TR',
    gameMode: MODE,
    tick: 10,
  });

  assert.ok(res.territories, 'BARRACKS toplu basımı başarılı olmalı');
  const capQ = res.territories!.TR_cap.recruitmentQueue || [];
  const barQ = res.territories!.TR_bar.recruitmentQueue || [];
  const farmQ = res.territories!.TR_farm.recruitmentQueue || [];

  assert.ok(capQ.length > 0 && barQ.length > 0, 'Başkent ve kışlalı eyalet eğitim almalı');
  assert.equal(farmQ.length, 0, 'Kışlasız sıradan eyalet BARRACKS kapsamında kuyruk almamalı');
});
