import test from 'node:test';
import assert from 'node:assert/strict';
import { TECH_TREE, TECH_TREE_1440 } from '../data/world2026Data';
import {
  ALL_LAND_UNIT_TYPES,
  LAND_UNIT_CATALOG,
  getLandUnitStats,
  isLandUnitUnlocked,
} from '../data/landUnitCatalog';
import { Nation, Territory, UnitComposition } from '../types/game';
import { buildTechUnlockPreview } from './techUnlockPreview';
import { computeBackgroundAudioTransition } from '../services/musicEngine';
import { shouldRunSimulationLoop } from '../hooks/useSimulationLoop';
import {
  addUnitCompositions,
  getUnitCompositionTotal,
  scaleUnits,
  subtractUnitCompositions,
} from './core/unitHelpers';
import {
  calculateRecruitGoldCost,
  recruitUnitDomain,
} from './actions/recruitmentActions';
import {
  computeArmyCombatQualityProfile,
  computeCombatStrength,
} from './core/combatAndNavalCalc';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: '792',
    name: 'Osmanlı İmparatorluğu',
    flagCode: 'tr',
    color: '#c81e1e',
    ideology: 'MONARCHY',
    treasury: 10_000,
    manpower: 80_000,
    researchPoints: 500,
    stability: 75,
    inflation: 2,
    taxRate: 25,
    budget: { military: 40, economy: 30, research: 15, welfare: 15 },
    warExhaustion: 0,
    aggressiveExpansion: 0,
    unlockedTechs: [],
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    isEliminated: false,
    modernizedArmyTier: 0,
    modernizedNavalTier: 0,
    capitalTerritoryId: 'prov_a',
    diplomacyPoints: 40,
    ...overrides,
  } as unknown as Nation;
}

function makeTerritory(overrides: Partial<Territory> = {}): Territory {
  return {
    id: 'prov_a',
    name: 'Konstantiniyye',
    ownerId: '792',
    coreOwnerId: '792',
    isCapital: true,
    population: 900,
    baseGdp: 120,
    garrison: 12_000,
    units: { infantry: 10_000, armor: 2_000, airDrone: 0 },
    unrest: 2,
    assimilation: 100,
    terrain: 'OVA',
    resource: 'TAHIL',
    neighbors: ['prov_b'],
    centroid: [28.97, 41.01],
    buildings: {
      factory: 1,
      barracks: 1,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      shipyard: 0,
      mint: 0,
      granary: 0,
    },
    recruitmentQueue: [],
    ...overrides,
  } as unknown as Territory;
}

test('buildTechUnlockPreview reveals concrete land units & army tier deltas for mil_1 and mil_2', () => {
  const player = makeNation({ unlockedTechs: [], modernizedArmyTier: 0 });
  const mil1 = TECH_TREE_1440.find((t) => t.id === 'mil_1')!;
  const mil2 = TECH_TREE_1440.find((t) => t.id === 'mil_2')!;
  assert.ok(mil1 && mil2);

  const preview1 = buildTechUnlockPreview(mil1, player, 'EMPIRES_1440');
  assert.deepEqual(
    preview1.unlockedLandUnits.map((u) => u.id).sort(),
    ['fieldMedic', 'lightCavalry']
  );
  assert.ok(preview1.armyGenerationUpgrade);
  assert.equal(preview1.armyGenerationUpgrade.currentTier, 0);
  assert.equal(preview1.armyGenerationUpgrade.targetTier, 1);
  const infComp = preview1.armyGenerationUpgrade.unitComparisons.find(
    (c) => c.unitType === 'infantry'
  )!;
  assert.equal(infComp.atkDelta, 5);
  assert.equal(infComp.defDelta, 5);
  assert.ok(infComp.goldCostPer1k > 0);
  assert.ok(infComp.dailyUpkeepPer1k > 0);

  const preview2 = buildTechUnlockPreview(mil2, player, 'EMPIRES_1440');
  assert.equal(preview2.unlockedBuildings.length, 1);
  assert.equal(preview2.unlockedBuildings[0].id, 'artilleryFoundry');
  assert.equal(
    preview2.unlockedBuildings[0].name,
    'Tophane & Barut Dökümhanesi'
  );
  assert.deepEqual(
    preview2.unlockedLandUnits.map((u) => u.id).sort(),
    ['heavyCavalry', 'siegeEngine']
  );
  const siegeCard = preview2.unlockedLandUnits.find(
    (u) => u.id === 'siegeEngine'
  )!;
  assert.equal(siegeCard.siegeBonusPct, 55);
  assert.ok(siegeCard.comparison.atkDelta > 0);
});

test('buildTechUnlockPreview reveals buildings, warships with fleet deltas, and systemic bonuses', () => {
  const player = makeNation({ unlockedTechs: [], modernizedNavalTier: 0 });
  const mil3b = TECH_TREE_1440.find((t) => t.id === 'mil_3b')!;
  const sci1 = TECH_TREE_1440.find((t) => t.id === 'sci_1')!;
  const eco1 = TECH_TREE.find((t) => t.id === 'eco_1')!;

  const navalPreview = buildTechUnlockPreview(mil3b, player, 'EMPIRES_1440');
  assert.equal(navalPreview.unlockedWarships.length, 3);
  for (const ship of navalPreview.unlockedWarships) {
    assert.ok(ship.comparison, 'Era 1 ship should compare against Era 0 fleet');
    assert.ok(ship.comparison.atkDelta > 0);
    assert.ok(ship.comparison.hullDelta > 0);
  }

  const sciPreview = buildTechUnlockPreview(sci1, player, 'EMPIRES_1440');
  assert.deepEqual(
    sciPreview.unlockedBuildings.map((b) => b.id).sort(),
    ['nationalMuseum', 'school']
  );

  const ecoPreview = buildTechUnlockPreview(eco1, player, 'STANDARD_2026');
  assert.ok(ecoPreview.systemicBonuses.length > 0);
});

test('computeBackgroundAudioTransition suspends active music on HIDE and respects manual stop', () => {
  const pausedByBg = computeBackgroundAudioTransition(
    { isPlaying: true, suspendedByBackground: false },
    'HIDE'
  );
  assert.equal(pausedByBg.action, 'PAUSE');
  assert.deepEqual(pausedByBg.next, {
    isPlaying: false,
    suspendedByBackground: true,
  });

  const resumed = computeBackgroundAudioTransition(pausedByBg.next, 'SHOW');
  assert.equal(resumed.action, 'PLAY');
  assert.deepEqual(resumed.next, {
    isPlaying: true,
    suspendedByBackground: false,
  });

  // Already stopped manually -> HIDE + SHOW must NOT start music
  const stayOffHide = computeBackgroundAudioTransition(
    { isPlaying: false, suspendedByBackground: false },
    'HIDE'
  );
  assert.equal(stayOffHide.action, 'NONE');
  const stayOffShow = computeBackgroundAudioTransition(stayOffHide.next, 'SHOW');
  assert.equal(stayOffShow.action, 'NONE');
  assert.equal(stayOffShow.next.isPlaying, false);

  // Manual stop while suspended clears background resume flag
  const manualStop = computeBackgroundAudioTransition(
    pausedByBg.next,
    'MANUAL_STOP'
  );
  assert.equal(manualStop.next.suspendedByBackground, false);
  const afterManualStopShow = computeBackgroundAudioTransition(
    manualStop.next,
    'SHOW'
  );
  assert.equal(afterManualStopShow.action, 'NONE');
});

test('shouldRunSimulationLoop freezes single-player ticks when hidden or in online match', () => {
  assert.equal(
    shouldRunSimulationLoop({
      isInOnlineMatch: false,
      screenState: 'PLAYING',
      speed: 2,
      isPausedByModal: false,
      isDocumentHidden: false,
    }),
    true
  );
  assert.equal(
    shouldRunSimulationLoop({
      isInOnlineMatch: false,
      screenState: 'PLAYING',
      speed: 2,
      isPausedByModal: false,
      isDocumentHidden: true,
    }),
    false
  );
  assert.equal(
    shouldRunSimulationLoop({
      isInOnlineMatch: true,
      screenState: 'PLAYING',
      speed: 2,
      isPausedByModal: false,
      isDocumentHidden: false,
    }),
    false
  );
});

test('11-unit land catalog, tech gates, recruitment, and unit arithmetic preserve specialized units', () => {
  assert.equal(ALL_LAND_UNIT_TYPES.length, 11);
  assert.equal(LAND_UNIT_CATALOG.length, 11);

  const nationTier0 = makeNation({ unlockedTechs: [] });
  assert.equal(isLandUnitUnlocked('pikeGuard', nationTier0), true);
  assert.equal(isLandUnitUnlocked('skirmisher', nationTier0), true);
  assert.equal(isLandUnitUnlocked('lightCavalry', nationTier0), false);
  assert.equal(isLandUnitUnlocked('heavyCavalry', nationTier0), false);
  assert.equal(isLandUnitUnlocked('siegeEngine', nationTier0), false);
  assert.equal(isLandUnitUnlocked('fieldMedic', nationTier0), false);

  const era1440Pike = getLandUnitStats('pikeGuard', 0, 'EMPIRES_1440');
  const era2026Pike = getLandUnitStats('pikeGuard', 0, 'STANDARD_2026');
  assert.notEqual(era1440Pike.name, era2026Pike.name);

  // Recruitment blocks locked heavyCavalry before mil_2
  const terr = makeTerritory();
  const blocked = recruitUnitDomain({
    territoryId: terr.id,
    unitType: 'heavyCavalry',
    amount: 1000,
    baseGoldCost: calculateRecruitGoldCost('heavyCavalry', 1000, nationTier0),
    territories: { [terr.id]: terr },
    nations: { [nationTier0.id]: nationTier0 },
    playerNationId: nationTier0.id,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(blocked.territories, undefined);
  assert.ok(blocked.toastMessage?.includes('teknolojisini araştırmalısınız'));

  // Recruitment allows pikeGuard immediately and heavyCavalry once mil_2 unlocked
  const okPike = recruitUnitDomain({
    territoryId: terr.id,
    unitType: 'pikeGuard',
    amount: 1000,
    baseGoldCost: calculateRecruitGoldCost('pikeGuard', 1000, nationTier0),
    territories: { [terr.id]: terr },
    nations: { [nationTier0.id]: nationTier0 },
    playerNationId: nationTier0.id,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(
    okPike.territories?.[terr.id].recruitmentQueue?.[0].unitMode,
    'pikeGuard'
  );
  assert.equal(
    okPike.territories?.[terr.id].recruitmentQueue?.[0].units.pikeGuard,
    1000
  );

  const nationMil2 = makeNation({ unlockedTechs: ['mil_1', 'mil_2'] });
  const okHeavy = recruitUnitDomain({
    territoryId: terr.id,
    unitType: 'heavyCavalry',
    amount: 1000,
    baseGoldCost: calculateRecruitGoldCost('heavyCavalry', 1000, nationMil2),
    territories: { [terr.id]: terr },
    nations: { [nationMil2.id]: nationMil2 },
    playerNationId: nationMil2.id,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(
    okHeavy.territories?.[terr.id].recruitmentQueue?.[0].unitMode,
    'heavyCavalry'
  );
  assert.equal(
    okHeavy.territories?.[terr.id].recruitmentQueue?.[0].units.heavyCavalry,
    1000
  );

  // Unit arithmetic preserves specialized fields
  const a: UnitComposition = {
    infantry: 2000,
    armor: 1000,
    airDrone: 0,
    pikeGuard: 1500,
    siegeEngine: 500,
    fieldMedic: 500,
  };
  const b: UnitComposition = {
    infantry: 1000,
    armor: 0,
    airDrone: 500,
    pikeGuard: 500,
  };
  const sum = addUnitCompositions(a, b);
  assert.equal(sum.pikeGuard, 2000);
  assert.equal(sum.siegeEngine, 500);
  assert.equal(sum.fieldMedic, 500);
  assert.equal(getUnitCompositionTotal(sum), 7500);

  const half = scaleUnits(sum, 0.5);
  assert.equal(half.pikeGuard, 1000);
  assert.equal(half.siegeEngine, 250);
  const rem = subtractUnitCompositions(sum, half);
  assert.equal(rem.pikeGuard, 1000);
  assert.equal(rem.siegeEngine, 250);
});

test('Specialized land units apply fortress siege, rough-terrain, and fieldMedic casualty modifiers', () => {
  const nation = makeNation({ unlockedTechs: ['mil_1', 'mil_2'] });
  const mountainFort = makeTerritory({
    terrain: 'DAGLIK',
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 3,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      shipyard: 0,
      mint: 0,
      granary: 0,
    },
  });

  const plainInf = computeCombatStrength(
    nation,
    mountainFort,
    false,
    { infantry: 10_000, armor: 0, airDrone: 0 }
  );
  const siegeArmy = computeCombatStrength(
    nation,
    mountainFort,
    false,
    { infantry: 7_000, armor: 0, airDrone: 0, siegeEngine: 3_000 }
  );
  const skirmisherArmy = computeCombatStrength(
    nation,
    mountainFort,
    false,
    { infantry: 5_000, armor: 0, airDrone: 0, skirmisher: 5_000 }
  );
  assert.ok(
    siegeArmy > plainInf,
    'Siege engines must boost fortress assault combat power'
  );
  assert.ok(
    skirmisherArmy > plainInf,
    'Skirmishers must outperform standard infantry in mountains'
  );

  const baseProfile = computeArmyCombatQualityProfile({
    nation,
    units: { infantry: 10_000, armor: 0, airDrone: 0 },
    territory: mountainFort,
    isDefender: true,
  });
  const medicProfile = computeArmyCombatQualityProfile({
    nation,
    units: { infantry: 8_000, armor: 0, airDrone: 0, fieldMedic: 2_000 },
    territory: mountainFort,
    isDefender: true,
  });
  assert.ok(
    medicProfile.casualtyReduction > baseProfile.casualtyReduction,
    'Field medics must increase army casualty reduction'
  );
});

test('technology army preview uses the post-unlock and post-modernization recruitment cost', () => {
  const nation = makeNation({ unlockedTechs: ['mil_4b'], modernizedArmyTier: 0, warExhaustion: 20 });
  const tech = TECH_TREE_1440.find((t) => t.id === 'mil_1')!;
  const result = buildTechUnlockPreview(tech, nation, 'EMPIRES_1440');
  const projected = { ...nation, unlockedTechs: [...nation.unlockedTechs, 'mil_1'], modernizedArmyTier: 1 };
  for (const row of result.armyGenerationUpgrade!.unitComparisons) {
    assert.equal(row.goldCostPer1k, calculateRecruitGoldCost(row.unitType, 1000, projected));
  }
  for (const unit of result.unlockedLandUnits) {
    assert.equal(unit.goldCostPer1k, calculateRecruitGoldCost(unit.id, 1000, projected));
    const baseType = LAND_UNIT_CATALOG.find((def) => def.id === unit.id)!.archetype;
    assert.equal(unit.comparison.goldDelta, unit.goldCostPer1k - calculateRecruitGoldCost(baseType, 1000, nation));
  }
  assert.equal(nation.modernizedArmyTier, 0);
  assert.ok(!nation.unlockedTechs.includes('mil_1'));
});

test('already modernized higher tier is not previewed as a downgrade', () => {
  const nation = makeNation({ unlockedTechs: ['mil_4'], modernizedArmyTier: 4 });
  const tech = TECH_TREE_1440.find((t) => t.id === 'mil_1')!;
  const result = buildTechUnlockPreview(tech, nation, 'EMPIRES_1440');
  assert.equal(result.armyGenerationUpgrade!.targetTier, 4);
  assert.equal(result.armyGenerationUpgrade!.unitComparisons[0].goldCostPer1k, calculateRecruitGoldCost('infantry', 1000, nation));
});

test('research multiplier labels match the research engine in every scenario', async () => {
  const { calculateNationResearchProfile } = await import('./researchAndAdvantagesEngine');
  const { getTechTreeForMode } = await import('../data/world2026Data');
  const expected: Record<string, number> = { sci_1: .18, sci_2b: .18, sci_3: .22, sci_5: .26, sci_5b: .32, sci_6: .28,
    sci_6b: .22, sci_7: .28, sci_8: .30, sci_9: .32, sci_9b: 0, sci_10: .36, sci_10b: .18, sci_11: .25, sci_12: .30, sci_12b: .18 };
  const nation = makeNation();
  const research = (id?: string) => calculateNationResearchProfile({ nation: { ...nation, unlockedTechs: id ? [id] : [] }, territories: {} }).monthlyResearchGain;
  const baseline = research();
  const scale = (research('sci_1') - baseline) / .18;
  assert.ok(scale > 0);
  for (const mode of ['EMPIRES_1440', 'EMPIRES_1512', 'EMPIRES_1683', 'SICK_MAN_1876', 'WW2_1934', 'STANDARD_2026'] as const) {
    for (const [id, amount] of Object.entries(expected)) {
      const tech = getTechTreeForMode(mode).find((t) => t.id === id)!;
      assert.ok(tech, `${mode} ${id}`);
      assert.ok(tech.effectLabel.includes(amount ? `Araştırma çarpanı +0,${String(Math.round(amount * 100)).padStart(2, '0')}` : 'Araştırma çarpanına katkı yok'), `${mode} ${id}: ${tech.effectLabel}`);
      assert.ok(Math.abs((research(id) - baseline) - scale * amount) < 0.2, `${id}: display disagrees with engine`);
    }
  }
});
