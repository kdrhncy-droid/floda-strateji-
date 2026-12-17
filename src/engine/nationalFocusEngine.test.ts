import test from 'node:test';
import assert from 'node:assert/strict';
import type { Nation, Territory } from '../types/game';
import { hydrateNationStrategyFields } from './hydrateStrategyFields';
import {
  advanceNationDailyNationalFocus,
  canStartNationalFocus,
  computeNationFocusModifiers,
  formatFocusRewardDetails,
  getNationalFocusCatalogForNation,
  pickAiDesiredNationalFocus,
  startNationalFocusDomain,
} from './nationalFocusEngine';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: '792',
    name: 'Türkiye',
    color: '#D91C24',
    flagCode: 'TUR',
    treasury: 1000,
    taxRate: 25,
    inflation: 4,
    manpower: 10_000,
    stability: 70,
    warExhaustion: 0,
    aggressiveExpansion: 12,
    diplomacyPoints: 20,
    researchPoints: 0,
    unlockedTechs: [],
    ideology: 'DEMOCRACY',
    budget: { military: 35, economy: 25, research: 20, welfare: 20 },
    capitalTerritoryId: 'tr_ankara',
    modernizedArmyTier: 1,
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    isEliminated: false,
    ...overrides,
  };
}

function makeTerritory(overrides: Partial<Territory> = {}): Territory {
  return {
    id: 'tr_ankara',
    name: 'Ankara',
    ownerId: '792',
    coreOwnerId: '792',
    centroid: [39.9, 32.8],
    neighbors: [],
    baseGdp: 30,
    population: 4500,
    garrison: 8000,
    units: { infantry: 8000, armor: 0, airDrone: 0 },
    isCapital: true,
    isOccupied: false,
    assimilation: 100,
    terrain: 'OVA',
    resource: 'DEMIR_CELIK',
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
    manpowerInvested: 0,
    unrest: 0,
    ...overrides,
  };
}

test('Expanded universal tree has 4 branches (28 focuses) and major powers get historical trees with forks', () => {
  const cat2026 = getNationalFocusCatalogForNation('792', 'STANDARD_2026');
  const cat1440 = getNationalFocusCatalogForNation('792', 'EMPIRES_1440');
  const ukCat = getNationalFocusCatalogForNation('826', 'EMPIRES_1683');
  const fraCat = getNationalFocusCatalogForNation('250', 'STANDARD_2026');
  const minorCat = getNationalFocusCatalogForNation('999_MINOR', 'STANDARD_2026');

  assert.ok(cat2026.some((f) => f.id === 'focus_hist_tur_mod1'));
  assert.ok(cat2026.some((f) => f.id === 'focus_hist_tur_mod3a'));
  assert.ok(cat1440.some((f) => f.id === 'focus_hist_tur_1'));
  assert.ok(ukCat.some((f) => f.id === 'focus_hist_uk_1'));
  assert.ok(fraCat.some((f) => f.id === 'focus_hist_fra_mod1'));
  assert.ok(minorCat.some((f) => f.branch === 'NAVAL_AIR' && f.id === 'focus_nav_dockyards'));
  assert.ok(minorCat.some((f) => f.id === 'focus_grand_peace_accord'));
  assert.equal(
    minorCat.filter((f) => f.branch === 'HISTORICAL').length,
    0,
    'Minor nations rely on expanded 4-branch interconnected tree'
  );
  assert.equal(minorCat.length, 32);
});

test('Mutually exclusive tier-2 branch locks sibling, unlocks tier-3 specialist, and unlocks tier-4 capstone via anyPrerequisite', () => {
  let nation = makeNation({ completedFocusIds: ['focus_ind_workshops'] });

  assert.equal(
    canStartNationalFocus(nation, 'focus_ind_arsenals', 'STANDARD_2026').ok,
    true
  );
  assert.equal(
    canStartNationalFocus(nation, 'focus_ind_total_industry', 'STANDARD_2026').ok,
    false,
    'Tier-4 capstone remains locked until tier-3 specialization completes'
  );

  nation = makeNation({
    completedFocusIds: ['focus_ind_workshops', 'focus_ind_arsenals'],
  });
  assert.equal(
    canStartNationalFocus(nation, 'focus_ind_civil_boom', 'STANDARD_2026').ok,
    false,
    'Mutually exclusive tier-2 sibling must remain locked'
  );
  assert.equal(
    canStartNationalFocus(nation, 'focus_ind_arsenal_supply', 'STANDARD_2026').ok,
    true,
    'Completing tier-2 military-industry unlocks tier-3 arsenal supply'
  );
  assert.equal(
    canStartNationalFocus(nation, 'focus_ind_civil_export', 'STANDARD_2026').ok,
    false,
    'Sibling tier-3 civil export stays locked when civil_boom was not chosen'
  );

  nation = makeNation({
    completedFocusIds: [
      'focus_ind_workshops',
      'focus_ind_arsenals',
      'focus_ind_arsenal_supply',
    ],
  });
  assert.equal(
    canStartNationalFocus(nation, 'focus_ind_total_industry', 'STANDARD_2026').ok,
    true,
    'Completing either tier-3 specialist path unlocks tier-4 capstone via OR rule'
  );
});

test('Cross-branch nexus nodes require completion across multiple branches and Row-5 Grand Apex merges tree', () => {
  const onlyInd = makeNation({
    completedFocusIds: ['focus_ind_workshops', 'focus_ind_arsenals'],
  });
  assert.equal(
    canStartNationalFocus(onlyInd, 'focus_nexus_war_economy', 'STANDARD_2026').ok,
    false,
    'War Economy nexus must stay locked when only Industrial branch is progressed'
  );

  const bothIndAndMil = makeNation({
    completedFocusIds: [
      'focus_ind_workshops',
      'focus_ind_civil_boom',
      'focus_mil_conscription',
      'focus_mil_officer_corps',
    ],
  });
  assert.equal(
    canStartNationalFocus(bothIndAndMil, 'focus_nexus_war_economy', 'STANDARD_2026').ok,
    true,
    'War Economy nexus unlocks once at least one Tier-2 focus from Industrial and Doctrine is done'
  );

  const histAndNav = makeNation({
    id: '792',
    completedFocusIds: [
      'focus_hist_tur_1',
      'focus_hist_tur_2',
      'focus_hist_tur_3a',
      'focus_hist_tur_3',
      'focus_nav_supremacy',
    ],
  });
  assert.equal(
    canStartNationalFocus(histAndNav, 'focus_grand_hegemony_apex', 'EMPIRES_1440').ok,
    true,
    'Completing Historical capstone + Maritime capstone unlocks Grand Hegemony Apex'
  );
});

test('Historical Tier-3 fork works cleanly for Türkiye 1440 & 2026 and unlocks Tier-4 capstone', () => {
  const nation = makeNation({
    id: '792',
    completedFocusIds: ['focus_hist_tur_1', 'focus_hist_tur_2', 'focus_hist_tur_3a'],
  });
  assert.equal(
    canStartNationalFocus(nation, 'focus_hist_tur_3b', 'EMPIRES_1440').ok,
    false,
    'Exclusive historical Tier-3 sibling must lock'
  );
  assert.equal(
    canStartNationalFocus(nation, 'focus_hist_tur_3', 'EMPIRES_1440').ok,
    true,
    'Historical Tier-4 capstone unlocks after completing either Tier-3 path'
  );
});

test('Shipyard focus prioritizes coastal territory when granting shipyard reward', () => {
  let nation = makeNation();
  const ankara = makeTerritory({ id: 'tr_ankara', isCapital: true, isCoastal: false });
  const izmir = makeTerritory({
    id: 'tr_izmir',
    name: 'İzmir',
    isCapital: false,
    isCoastal: true,
    buildings: { ...ankara.buildings, shipyard: 0 },
  });

  const started = startNationalFocusDomain({
    nation,
    focusId: 'focus_nav_dockyards',
    gameMode: 'STANDARD_2026',
    tick: 1,
  });
  assert.equal(started.ok, true);
  nation = started.nation;

  let updated: Territory | undefined;
  for (let i = 0; i < 56; i++) {
    const step = advanceNationDailyNationalFocus({
      nation,
      ownedTerritories: [ankara, izmir],
      isHuman: true,
      gameMode: 'STANDARD_2026',
      tick: 2 + i,
    });
    nation = step.nation;
    if (step.updatedTerritory) updated = step.updatedTerritory;
  }

  assert.equal(updated?.id, 'tr_izmir');
  assert.equal(updated?.buildings.shipyard, 1);
});

test('Daily focus progression finishes after durationDays and applies rewards + passive modifiers', () => {
  let nation = makeNation({
    equipmentLight: 300,
    equipmentHeavy: 100,
    legacyPoints: 50,
  });
  const ankara = makeTerritory();

  const started = startNationalFocusDomain({
    nation,
    focusId: 'focus_ind_workshops',
    gameMode: 'STANDARD_2026',
    tick: 10,
  });
  assert.equal(started.ok, true);
  nation = started.nation;
  assert.equal(nation.activeNationalFocus?.durationDays, 56);

  let updatedProvince: Territory | undefined;
  let completedTitle: string | undefined;
  for (let i = 0; i < 56; i++) {
    const step = advanceNationDailyNationalFocus({
      nation,
      ownedTerritories: [updatedProvince ?? ankara],
      isHuman: true,
      gameMode: 'STANDARD_2026',
      tick: 11 + i,
    });
    nation = step.nation;
    if (step.updatedTerritory) updatedProvince = step.updatedTerritory;
    if (step.completedFocus) completedTitle = step.completedFocus.title;
  }

  assert.equal(completedTitle, 'Sanayi Altyapı Programı');
  assert.equal(nation.activeNationalFocus, null);
  assert.ok(nation.completedFocusIds?.includes('focus_ind_workshops'));
  assert.equal(nation.treasury, 1180);
  assert.equal(nation.equipmentLight, 460);
  assert.equal(nation.equipmentHeavy, 170);
  assert.equal(updatedProvince?.buildings.factory, 2);

  const mods = computeNationFocusModifiers(nation, 'STANDARD_2026');
  assert.ok(mods.productionMult > 1);
});

test('Bold focuses deduct upfront treasury cost, apply trade-offs, and evaluate probabilistic crisis risks', () => {
  const brokeNation = makeNation({
    treasury: 50,
    completedFocusIds: [
      'focus_ind_workshops',
      'focus_ind_arsenals',
      'focus_mil_conscription',
      'focus_mil_logistics',
    ],
  });
  const blocked = canStartNationalFocus(brokeNation, 'focus_nexus_war_economy', 'STANDARD_2026');
  assert.equal(blocked.ok, false, 'Upfront cost focus must reject insufficient treasury');

  let richNation = makeNation({
    treasury: 1000,
    stability: 70,
    inflation: 4,
    warExhaustion: 0,
    completedFocusIds: brokeNation.completedFocusIds,
  });
  const startRes = startNationalFocusDomain({
    nation: richNation,
    focusId: 'focus_nexus_war_economy',
    gameMode: 'STANDARD_2026',
    tick: 1,
  });
  assert.equal(startRes.ok, true);
  assert.equal(startRes.nation.treasury, 720, 'Upfront 280 gold cost is deducted on focus start');

  richNation = {
    ...startRes.nation,
    activeNationalFocus: {
      focusId: 'focus_nexus_war_economy',
      startedTick: 1,
      durationDays: 55,
      progressDays: 54,
    },
  };
  const crisisStep = advanceNationDailyNationalFocus({
    nation: richNation,
    ownedTerritories: [makeTerritory()],
    isHuman: true,
    gameMode: 'STANDARD_2026',
    tick: 56,
    riskRollOverride: 5, // <= 30% chancePct triggers crisis!
  });
  assert.ok(crisisStep.triggeredRisk);
  assert.equal(crisisStep.nation.stability, 59); // 70 - 5 (reward) - 6 (crisis)
  assert.equal(crisisStep.nation.warExhaustion, 6);
  const mods = computeNationFocusModifiers(crisisStep.nation, 'STANDARD_2026');
  assert.ok(mods.productionMult < 1, 'War economy passive trade-off reduces civilian production');
});

test('AI selects wartime doctrine/arsenal focus when at war and hydrates saved focus fields safely', () => {
  const aiNation = makeNation({
    id: '276',
    aiPersonality: 'CONQUEROR',
  });
  const pick = pickAiDesiredNationalFocus({
    nation: aiNation,
    isAtWar: true,
    readinessPct: 45,
    gameMode: 'WW2_1934',
  });
  assert.ok(pick !== null);
  assert.equal(pick?.id, 'focus_34_ger_rhineland');

  const hydrated = hydrateNationStrategyFields({
    activeNationalFocus: {
      focusId: 'focus_ind_workshops',
      startedTick: 5,
      durationDays: 35,
      progressDays: 99,
    },
    completedFocusIds: ['focus_dip_reform', 'focus_dip_reform'],
  });
  assert.equal(hydrated.activeNationalFocus?.progressDays, 35);
  assert.deepEqual(hydrated.completedFocusIds, ['focus_dip_reform']);
});

test('formatFocusRewardDetails structures positive gains and negative cost trade-offs cleanly', () => {
  const cat1440 = getNationalFocusCatalogForNation('792', 'EMPIRES_1440');
  const ws1440 = cat1440.find((f) => f.id === 'focus_ind_workshops');
  assert.ok(ws1440);
  const res1440 = formatFocusRewardDetails(ws1440, 'EMPIRES_1440');
  assert.ok(res1440.instantItems.some((i) => i.label === 'Tüfek' && i.value === '+160'));
  assert.ok(res1440.instantItems.some((i) => i.value.includes('İmalathane')));
  assert.ok(res1440.passiveItems.some((i) => i.label === 'Sivil Üretim' && i.value === '+%5'));

  const warEco = cat1440.find((f) => f.id === 'focus_nexus_war_economy');
  assert.ok(warEco);
  const warEcoFmt = formatFocusRewardDetails(warEco, 'EMPIRES_1440');
  assert.ok(warEcoFmt.costItems.some((c) => c.tone === 'danger' && c.label === 'Başlatma Maliyeti'));
  assert.ok(warEcoFmt.costItems.some((c) => c.tone === 'danger' && c.label === 'Sivil Üretim'));

  const nav2026 = getNationalFocusCatalogForNation('792', 'STANDARD_2026').find(
    (f) => f.id === 'focus_nav_dockyards'
  );
  assert.ok(nav2026);
  const navRes = formatFocusRewardDetails(nav2026, 'STANDARD_2026');
  assert.ok(navRes.instantItems.some((i) => i.value.includes('Tersane')));
  assert.ok(res1440.strategicNotes.length >= 1, 'Focus reward details must include clear Turkish strategicNotes');
  assert.ok(warEcoFmt.strategicNotes.some((note) => note.includes('peşin harcanır')));
});
