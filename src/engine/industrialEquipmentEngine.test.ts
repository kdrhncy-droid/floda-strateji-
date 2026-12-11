import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_MILITARY_FACTORY_SHARE,
  advanceNationDailyEquipment,
  clampMilitaryFactoryShare,
  computeAiDesiredMilitaryFactoryShare,
  computeNationEquipmentCombatMultiplier,
  computeNationIndustrialEquipmentProfile,
  computeRecruitEquipmentCost,
  getEquipmentLabelsForMode,
} from './industrialEquipmentEngine';
import { hydrateNationStrategyFields } from './hydrateStrategyFields';
import { calculateNationEconomy } from './simulationEngine';
import { recruitUnitDomain } from './actions/recruitment/unitRecruitmentActions';
import type { ActiveWar, Nation, Territory } from '../types/game';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'TR',
    name: 'Türkiye',
    color: '#c0392b',
    capitalTerritoryId: 'tr_ankara',
    treasury: 15000,
    manpower: 120000,
    stability: 75,
    inflation: 2.0,
    warExhaustion: 0,
    taxRate: 30,
    ideology: 'REPUBLIC',
    unlockedTechs: [],
    enactedReforms: [],
    budget: { military: 50, infrastructure: 50, research: 50 },
    isEliminated: false,
    ...overrides,
  } as Nation;
}

function makeTerritory(overrides: Partial<Territory> = {}): Territory {
  return {
    id: 'tr_ankara',
    name: 'Ankara',
    ownerId: 'TR',
    coreOwnerId: 'TR',
    isCapital: true,
    isOccupied: false,
    population: 1200000,
    baseGdp: 180,
    garrison: 20000,
    units: { infantry: 15000, armor: 3000, airDrone: 2000 },
    unrest: 0,
    assimilation: 100,
    terrain: 'OVA',
    resource: 'DEMIR',
    neighbors: [],
    buildings: {
      factory: 2,
      industrialComplex: 1,
      artilleryFoundry: 1,
      barracks: 1,
      armyHearth: 0,
      fortress: 1,
      university: 1,
      tradeHub: 1,
      supplyDepot: 1,
      shipyard: 0,
      mint: 0,
      granary: 0,
    },
    ...overrides,
  } as Territory;
}

test('clampMilitaryFactoryShare enforces 0..100 integer range and default', () => {
  assert.equal(clampMilitaryFactoryShare(undefined), DEFAULT_MILITARY_FACTORY_SHARE);
  assert.equal(clampMilitaryFactoryShare(Number.NaN), DEFAULT_MILITARY_FACTORY_SHARE);
  assert.equal(clampMilitaryFactoryShare(-25), 0);
  assert.equal(clampMilitaryFactoryShare(145), 100);
  assert.equal(clampMilitaryFactoryShare(62.6), 63);
});

test('Civilian vs Military share creates clear construction, income, and equipment tradeoffs', () => {
  const terr = makeTerritory();
  const civNation = makeNation({ militaryFactoryShare: 20 });
  const milNation = makeNation({ militaryFactoryShare: 80 });

  const civProfile = computeNationIndustrialEquipmentProfile({
    nation: civNation,
    territories: [terr],
    wars: [],
  });
  const milProfile = computeNationIndustrialEquipmentProfile({
    nation: milNation,
    territories: [terr],
    wars: [],
  });

  assert.ok(
    civProfile.constructionSpeedMult > milProfile.constructionSpeedMult,
    'Higher civilian share must speed up construction'
  );
  assert.ok(
    civProfile.civilianIncomeMult > milProfile.civilianIncomeMult,
    'Higher civilian share must boost civilian income multiplier'
  );
  assert.ok(
    milProfile.dailyLightProduction > civProfile.dailyLightProduction,
    'Higher military share must produce more Light equipment'
  );
  assert.ok(
    milProfile.dailyHeavyProduction > civProfile.dailyHeavyProduction,
    'Higher military share must produce more Heavy equipment'
  );

  // Also verify live calculateNationEconomy reflects Civilian income multiplier
  const territories = { [terr.id]: terr };
  const civEco = calculateNationEconomy(civNation, territories, { TR: civNation }, {}, []);
  const milEco = calculateNationEconomy(milNation, territories, { TR: milNation }, {}, []);
  assert.ok(
    civEco.productionIncome > milEco.productionIncome,
    `Civilian focus productionIncome (${civEco.productionIncome}) should exceed Military focus (${milEco.productionIncome})`
  );
});

test('Wartime wear increases equipment upkeep and daily cycle updates stockpiles cleanly', () => {
  const terr = makeTerritory({ garrison: 60000, units: { infantry: 40000, armor: 12000, airDrone: 8000 } });
  const nation = makeNation({
    militaryFactoryShare: 50,
    equipmentLight: 500,
    equipmentHeavy: 200,
  });

  const peaceProfile = computeNationIndustrialEquipmentProfile({
    nation,
    territories: [terr],
    wars: [],
  });
  const activeWar: ActiveWar = {
    id: 'war_1',
    name: 'Test War',
    attackerId: 'TR',
    defenderId: 'GR',
    attackers: ['TR'],
    defenders: ['GR'],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const warProfile = computeNationIndustrialEquipmentProfile({
    nation,
    territories: [terr],
    wars: [activeWar],
  });

  assert.ok(warProfile.isAtWar);
  assert.ok(warProfile.dailyLightUpkeep > peaceProfile.dailyLightUpkeep);
  assert.ok(warProfile.dailyHeavyUpkeep > peaceProfile.dailyHeavyUpkeep);

  const nextDay = advanceNationDailyEquipment({
    nation,
    ownedTerritories: [terr],
    wars: [activeWar],
    isHuman: true,
  });
  assert.equal(nextDay.militaryFactoryShare, 50, 'Human share must never be overwritten by AI logic');
  assert.ok(nextDay.equipmentLight >= 0);
  assert.ok(nextDay.equipmentHeavy >= 0);
});

test('Combat multiplier gracefully falls back to 1.0x for uninitialized legacy nations and scales with readiness', () => {
  const legacyNation = makeNation({ equipmentLight: undefined, equipmentHeavy: undefined });
  const legacyResult = computeNationEquipmentCombatMultiplier(legacyNation, 25000);
  assert.equal(legacyResult.combatMultiplier, 1.0);
  assert.equal(legacyResult.status, 'ADEQUATE');

  const starvedNation = makeNation({ equipmentLight: 10, equipmentHeavy: 0 });
  const starvedResult = computeNationEquipmentCombatMultiplier(starvedNation, 50000);
  assert.equal(starvedResult.status, 'CRITICAL');
  assert.ok(starvedResult.combatMultiplier < 0.9, 'Critical shortage must penalize combat quality');

  const surplusNation = makeNation({ equipmentLight: 5000, equipmentHeavy: 2000 });
  const surplusResult = computeNationEquipmentCombatMultiplier(surplusNation, 20000);
  assert.equal(surplusResult.status, 'SURPLUS');
  assert.ok(surplusResult.combatMultiplier > 1.0, 'Surplus equipment must grant a modest combat bonus');
});

test('Recruiting consumes Light & Heavy equipment without hard-blocking on shortage', () => {
  const terr = makeTerritory();
  const nation = makeNation({
    equipmentLight: 100,
    equipmentHeavy: 10,
  });
  const cost = computeRecruitEquipmentCost('infantry', 5000);
  assert.ok(cost.light > 0);

  const patch = recruitUnitDomain({
    territoryId: terr.id,
    unitType: 'infantry',
    amount: 5000,
    baseGoldCost: 400,
    territories: { [terr.id]: terr },
    nations: { TR: nation },
    playerNationId: 'TR',
    gameMode: 'WW2_1934',
    tick: 5,
  });
  assert.ok(patch.nations?.TR, 'Recruitment should succeed');
  assert.equal(patch.nations!.TR.equipmentLight, Math.max(0, 100 - cost.light));

  // Shortage still allows recruitment (non-blocking) with warning note
  const lowNation = makeNation({ equipmentLight: 5, equipmentHeavy: 0 });
  const lowPatch = recruitUnitDomain({
    territoryId: terr.id,
    unitType: 'infantry',
    amount: 5000,
    baseGoldCost: 400,
    territories: { [terr.id]: terr },
    nations: { TR: lowNation },
    playerNationId: 'TR',
    gameMode: 'WW2_1934',
    tick: 6,
  });
  assert.ok(lowPatch.nations?.TR, 'Recruitment must never hard-block on equipment shortfall');
  assert.equal(lowPatch.nations!.TR.equipmentLight, 0);
  assert.ok(
    (lowPatch.toastMessage || '').includes('Teçhizat açığı'),
    'Shortfall should attach a soft warning to the toast message'
  );
});

test('AI dynamically raises military share during war and lowers it during peacetime surplus', () => {
  const warShift = computeAiDesiredMilitaryFactoryShare({
    isAtWar: true,
    readinessPct: 45,
    currentShare: 30,
  });
  assert.ok(warShift > 30, 'AI at war with low readiness must raise military share');

  const peaceShift = computeAiDesiredMilitaryFactoryShare({
    isAtWar: false,
    readinessPct: 115,
    currentShare: 70,
  });
  assert.ok(peaceShift < 70, 'AI at peace with surplus must shift factories back to civilian');
});

test('hydrateNationStrategyFields clamps saved industrial fields safely and era labels adapt', () => {
  const hydrated = hydrateNationStrategyFields({
    militaryFactoryShare: 180,
    equipmentLight: -40,
    equipmentHeavy: 125.6,
  });
  assert.equal(hydrated.militaryFactoryShare, 100);
  assert.equal(hydrated.equipmentLight, 0);
  assert.equal(hydrated.equipmentHeavy, 126);

  const labels1440 = getEquipmentLabelsForMode('EMPIRES_1440');
  const labels1934 = getEquipmentLabelsForMode('WW2_1934');
  assert.ok(labels1440.militaryLabel.includes('Cebehane'));
  assert.ok(labels1934.lightLabel.includes('Piyade'));
});

test('Multi-era equipment calibration balances 1440 Beylik, 1934 Minor, and 2026 Superpower without starvation or instant overflow', () => {
  const war: ActiveWar = {
    id: 'era_war',
    name: 'Calibration War',
    attackerId: 'TR',
    defenderId: 'GR',
    attackers: ['TR'],
    defenders: ['GR'],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  // 1. 1440 Beylik (2 provinces, 0 factories, 8K troops)
  const beylikProvs = [
    makeTerritory({ id: 'b1', garrison: 5000, units: { infantry: 4000, lightCavalry: 1000, armor: 0, airDrone: 0 }, buildings: { factory: 0, industrialComplex: 0, artilleryFoundry: 0 } as Territory['buildings'] }),
    makeTerritory({ id: 'b2', isCapital: false, garrison: 3000, units: { infantry: 3000, armor: 0, airDrone: 0 }, buildings: { factory: 0, industrialComplex: 0, artilleryFoundry: 0 } as Territory['buildings'] }),
  ];
  const beylikPeace = computeNationIndustrialEquipmentProfile({
    nation: makeNation({ militaryFactoryShare: 35 }),
    territories: beylikProvs,
    wars: [],
  });
  const beylikWarHighMil = computeNationIndustrialEquipmentProfile({
    nation: makeNation({ militaryFactoryShare: 70 }),
    territories: beylikProvs,
    wars: [war],
  });
  assert.ok(beylikPeace.netDailyLight > 0, '1440 Beylik must build peacetime stockpile');
  assert.ok(beylikPeace.netDailyHeavy > 0, '1440 Beylik must build peacetime heavy stockpile');
  assert.ok(beylikWarHighMil.netDailyLight > 0, '1440 Beylik mobilizing to 70% can sustain 8K war army');

  // 2. 1934 Mid-sized State (8 provinces, 2 factories, 1 foundry, 65K troops)
  const midProvs = Array.from({ length: 8 }, (_, idx) =>
    makeTerritory({
      id: `m_${idx}`,
      isCapital: idx === 0,
      garrison: idx === 0 ? 15000 : 7000,
      units: { infantry: idx === 0 ? 10000 : 5000, armor: 1500, airDrone: 500 },
      buildings: {
        factory: idx < 2 ? 1 : 0,
        industrialComplex: 0,
        artilleryFoundry: idx === 0 ? 1 : 0,
      } as Territory['buildings'],
    })
  );
  const midProfile = computeNationIndustrialEquipmentProfile({
    nation: makeNation({ militaryFactoryShare: 45, unlockedTechs: ['eco_2'] }),
    territories: midProvs,
    wars: [],
  });
  assert.ok(midProfile.netDailyLight > 10 && midProfile.netDailyHeavy > 4);

  // 3. 2026 Industrial Superpower (30 provinces, 12 factories, 4 complexes, 4 foundries, 220K troops) + focus bonus
  const superProvs = Array.from({ length: 30 }, (_, idx) =>
    makeTerritory({
      id: `s_${idx}`,
      isCapital: idx === 0,
      garrison: idx < 10 ? 12000 : 5000,
      units: { infantry: idx < 10 ? 8000 : 3500, armor: 1500, airDrone: 1000 },
      buildings: {
        factory: idx < 12 ? 1 : 0,
        industrialComplex: idx < 4 ? 1 : 0,
        artilleryFoundry: idx < 4 ? 1 : 0,
      } as Territory['buildings'],
    })
  );
  const superBase = computeNationIndustrialEquipmentProfile({
    nation: makeNation({
      militaryFactoryShare: 35,
      unlockedTechs: ['eco_2', 'eco_5', 'mil_4'],
      economyInvestmentTier: 3,
      militaryAcademyTier: 2,
    }),
    territories: superProvs,
    wars: [war],
  });
  const superWithFocus = computeNationIndustrialEquipmentProfile({
    nation: makeNation({
      militaryFactoryShare: 35,
      unlockedTechs: ['eco_2', 'eco_5', 'mil_4'],
      economyInvestmentTier: 3,
      militaryAcademyTier: 2,
      completedFocusIds: ['focus_ind_arsenals'],
    }),
    territories: superProvs,
    wars: [war],
  });
  assert.ok(superBase.netDailyLight > 0 && superBase.netDailyHeavy > 0, '2026 industrial superpower sustains 220K army in wartime');
  assert.ok(
    superWithFocus.dailyLightProduction > superBase.dailyLightProduction,
    'Completed Arsenal focus must boost military equipment output'
  );
});

