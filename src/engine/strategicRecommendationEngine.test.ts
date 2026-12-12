import assert from 'node:assert/strict';
import test from 'node:test';
import type { TechDefinition } from '../types/game';
import type { NationEconomyBreakdown } from './simulationEngine';
import type { NationConstructionCapacity, NationEnergyProfile } from './energyAndConstructionEngine';
import {
  chooseRecommendedBuilding,
  chooseRecommendedTech,
} from './strategicRecommendationEngine';

const tech = (
  id: string,
  name: string,
  description: string,
  effectLabel: string,
  prerequisite?: string,
): TechDefinition => ({
  id,
  name,
  shortTitle: name,
  branch: id.includes('logistics') ? 'MILITARY' : 'ECONOMY',
  tier: 1,
  cost: 100,
  prerequisite,
  description,
  effectLabel,
});

const economy = (overrides: Partial<NationEconomyBreakdown> = {}): NationEconomyBreakdown => ({
  nationalSupply: { status: 'HEALTHY' } as NationEconomyBreakdown['nationalSupply'],
  energyProfile: { productionMultiplier: 1 } as NationEconomyBreakdown['energyProfile'],
  activeWarCount: 0,
  ...overrides,
} as NationEconomyBreakdown);

const energy = (overrides: Partial<NationEnergyProfile> = {}): NationEnergyProfile => ({
  balance: 12,
  hasDeficit: false,
  productionMultiplier: 1,
  utilizationRatio: 0.5,
  totalProduction: 100,
  totalConsumption: 88,
  ...overrides,
} as NationEnergyProfile);

const capacity = (overrides: Partial<NationConstructionCapacity> = {}): NationConstructionCapacity => ({
  activeCount: 1,
  maxConcurrent: 3,
  isFull: false,
  ...overrides,
} as NationConstructionCapacity);

const buildings = [
  { id: 'bld:powerPlant', title: 'Elektrik Santrali' },
  { id: 'bld:constructionOffice', title: 'İnşaat Ofisi' },
  { id: 'bld:granary', title: 'Tahıl Ambarı' },
];

test('barış ve dengeli ekonomi genel ekonomik teknoloji önerir', () => {
  const result = chooseRecommendedTech(
    [
      tech('tech:trade', 'Ticaret Reformu', 'Ekonomi ve ticaret kapasitesi', 'Ticaret +%10'),
      tech('tech:logistics', 'Lojistik Ağı', 'İkmal yolları', 'İkmal +%10'),
    ],
    [],
    economy(),
  );

  assert.equal(result?.id, 'tech:trade');
});

test('savaş ve ikmal uyarısı lojistik teknolojisini öne alır', () => {
  const result = chooseRecommendedTech(
    [
      tech('tech:trade', 'Ticaret Reformu', 'Ekonomi ve ticaret kapasitesi', 'Ticaret +%10'),
      tech('tech:logistics', 'Lojistik Ağı', 'Cephe ikmalini güçlendirir', 'İkmal +%10'),
    ],
    [],
    economy({
      activeWarCount: 1,
      nationalSupply: { status: 'WARNING' } as NationEconomyBreakdown['nationalSupply'],
    }),
  );

  assert.equal(result?.id, 'tech:logistics');
});

test('enerji krizi enerji teknolojisini öne alır', () => {
  const result = chooseRecommendedTech(
    [
      tech('tech:trade', 'Ticaret Reformu', 'Ekonomi ve ticaret kapasitesi', 'Ticaret +%10'),
      tech('tech:energy', 'Enerji Şebekesi', 'Elektrik santrali ve enerji üretimi', 'Enerji +%15'),
    ],
    [],
    economy({
      energyProfile: { productionMultiplier: 0.72 } as NationEconomyBreakdown['energyProfile'],
    }),
  );

  assert.equal(result?.id, 'tech:energy');
});

test('kilitli ön koşulu olan teknoloji savaş önerisini geçersiz kılmaz', () => {
  const result = chooseRecommendedTech(
    [
      tech('tech:logistics', 'Lojistik Ağı', 'İkmal yolları', 'İkmal +%10', 'tech:missing'),
      tech('tech:trade', 'Ticaret Reformu', 'Ekonomi ve ticaret kapasitesi', 'Ticaret +%10'),
    ],
    [],
    economy({
      activeWarCount: 1,
      nationalSupply: { status: 'CRITICAL' } as NationEconomyBreakdown['nationalSupply'],
    }),
  );

  assert.equal(result?.id, 'tech:trade');
});

test('inşaat krizi sırasıyla enerji, kapasite ve ekonomik temeli önerir', () => {
  const energyCrisis = chooseRecommendedBuilding(buildings, energy({ hasDeficit: true, balance: -18 }), capacity());
  assert.equal(energyCrisis?.item.id, 'bld:powerPlant');
  assert.match(energyCrisis?.reason ?? '', /Enerji açığı/);

  const fullConstruction = chooseRecommendedBuilding(buildings, energy(), capacity({ activeCount: 3, maxConcurrent: 3, isFull: true }));
  assert.equal(fullConstruction?.item.id, 'bld:constructionOffice');
  assert.match(fullConstruction?.reason ?? '', /Şantiye limiti dolu/);

  const peacefulGrowth = chooseRecommendedBuilding(buildings, energy(), capacity());
  assert.equal(peacefulGrowth?.item.id, 'bld:granary');
});
