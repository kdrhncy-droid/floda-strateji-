import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMABLE_CIVILIZATIONS, FORMABLE_EMPIRES } from '../data/world2026Data';
import { initializeWorld2026 } from './worldBuilder';
import {
  evaluateAiCivilizationFormation,
  evaluateCivilizationFormation,
  formCivilizationDomain,
  listFormableCivilizationsFor,
  resolveFormableHighlightTerritoryIds,
} from './empireAndArmyActions';
import {
  pickBudgetFittingPeaceProvinces,
  suggestBorderNearestPeaceProvinces,
} from './diplomacyAndWarActions';
import { ActiveWar, Nation, Territory } from '../types/game';

test('FORMABLE_CIVILIZATIONS catalog integrity: strictly historical, unique IDs, valid territories & 3-char flags', () => {
  const world2026 = initializeWorld2026('STANDARD_2026');
  const world1440 = initializeWorld2026('EMPIRES_1440');

  assert.ok(FORMABLE_CIVILIZATIONS.length >= 25, 'Should contain at least 25 historical civilizations');

  // Ürün kararı: "Büyük Turan Kağanlığı" oyuncu kitlesi için kültürel bir hedef
  // olarak katalogda bilinçli şekilde tutulur. Tarihî bir devlet değildir, bu yüzden
  // istisna AÇIKÇA listelenir: listeye yeni bir kurgusal devlet sessizce eklenemez.
  const ALLOWED_ROMANTIC_FORMABLE_IDS = new Set(['civ_turan_khaganate']);
  const riseIds = new Set(FORMABLE_EMPIRES.map((e) => e.id));
  const seenIds = new Set<string>();

  for (const civ of FORMABLE_CIVILIZATIONS) {
    assert.ok(!seenIds.has(civ.id), `Duplicate formable civ id: ${civ.id}`);
    seenIds.add(civ.id);
    assert.ok(!riseIds.has(civ.id), `Formable civ id collides with FORMABLE_EMPIRES: ${civ.id}`);

    // Tarihîlik: kurgusal birlikler yalnızca açık istisna listesiyle girebilir.
    if (/turan/i.test(civ.id) || /turan/i.test(civ.name)) {
      assert.ok(
        ALLOWED_ROMANTIC_FORMABLE_IDS.has(civ.id),
        `Ahistorical civilization should not be present: ${civ.name}`
      );
    }

    assert.equal(
      civ.newFlagCode.length,
      3,
      `Flag code for ${civ.id} must be 3 chars so map plates never truncate: ${civ.newFlagCode}`
    );
    assert.match(civ.newColor, /^#[0-9A-Fa-f]{6}$/, `Invalid hex color for ${civ.id}`);
    assert.ok(
      civ.requiredTerritoryIds && civ.requiredTerritoryIds.length >= 3,
      `${civ.id} should require at least 3 historical cities`
    );

    for (const tid of civ.requiredTerritoryIds || []) {
      assert.ok(
        world2026.territories[tid],
        `Missing required territory ${tid} for ${civ.id} in STANDARD_2026`
      );
      assert.ok(
        world1440.territories[tid],
        `Missing required territory ${tid} for ${civ.id} in EMPIRES_1440`
      );
    }

    if (civ.capitalTerritoryId) {
      assert.ok(
        world2026.territories[civ.capitalTerritoryId],
        `Missing capitalTerritoryId ${civ.capitalTerritoryId} for ${civ.id}`
      );
    }
  }
});

test('evaluateCivilizationFormation enforces required cities, unoccupied status, peace, independence, and treasury', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nations: Record<string, Nation> = { ...world.nations };
  const territories: Record<string, Territory> = { ...world.territories };

  // Italy (380) forming Roman Empire (civ_roman_empire)
  const roman = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_roman_empire')!;
  assert.ok(roman, 'Roman Empire must exist');
  assert.ok(
    listFormableCivilizationsFor('380').some((c) => c.id === 'civ_roman_empire'),
    'Italy should be eligible for Roman Empire'
  );

  // Initially missing key cities
  const initialEval = evaluateCivilizationFormation({
    civ: roman,
    nation: nations['380'],
    nations,
    territories,
    wars: [],
    gameMode: 'STANDARD_2026',
  });
  assert.equal(initialEval.ok, false);
  assert.ok(initialEval.progress.citiesOwned < initialEval.progress.citiesRequired);

  // Verify strict own-civilization scoping (Turkey/Ottoman cannot form Roman Empire, only Ottoman & Seljuk)
  const ottoEligibleIds = listFormableCivilizationsFor('792').map((c) => c.id);
  assert.ok(ottoEligibleIds.includes('civ_ottoman_empire'));
  assert.ok(ottoEligibleIds.includes('civ_turan_khaganate'));
  assert.ok(ottoEligibleIds.includes('civ_ottoman_1512'));
  assert.ok(ottoEligibleIds.includes('civ_ottoman_1920'));
  assert.ok(!ottoEligibleIds.includes('civ_roman_empire'), 'Ottoman/Turkey must not be eligible for Roman Empire');
  assert.ok(!ottoEligibleIds.includes('civ_seljuk_empire'), 'Türkiye sees Ottoman-era options plus the Turan exception only');
  const azerbaijanEligibleIds = listFormableCivilizationsFor('031').map((c) => c.id);
  assert.ok(!azerbaijanEligibleIds.includes('civ_roman_empire'), 'Azerbaijan must not see Rome as a formable target');
  const ottoman1512 = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_ottoman_1512')!;
  const ottoman1520 = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_ottoman_1520')!;
  const ottoman1700 = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_ottoman_1700')!;
  assert.ok(ottoman1512.requiredProvinces < ottoman1700.requiredProvinces);
  assert.ok((ottoman1512.requiredTerritoryIds?.length ?? 0) < (ottoman1700.requiredTerritoryIds?.length ?? 0));
  assert.equal(ottoman1512.capitalTerritoryId, '792_IST');
  assert.equal(ottoman1512.newFlagCode, 'OS3');
  assert.equal(ottoman1520.newFlagCode, 'OS3');
  assert.equal(ottoman1700.newFlagCode, 'OT3');
  const ottoEraCounts = FORMABLE_CIVILIZATIONS
    .filter((c) => c.id.startsWith('civ_ottoman'))
    .map((c) => resolveFormableHighlightTerritoryIds(c, territories).length);
  assert.equal(
    new Set(ottoEraCounts).size,
    ottoEraCounts.length,
    `Each Ottoman era formable must require a distinct historical province count (got ${ottoEraCounts.join(', ')})`
  );

  const sparseEraTerritories = Object.fromEntries(
    Object.entries(territories).map(([id, territory]) => [
      id,
      { ...territory, ownerId: 'OTHER', isOccupied: false },
    ])
  ) as Record<string, Territory>;
  for (const id of (ottoman1512.requiredTerritoryIds || []).slice(0, 3)) {
    sparseEraTerritories[id] = { ...sparseEraTerritories[id], ownerId: '792' };
  }
  for (const id of (ottoman1520.requiredTerritoryIds || []).slice(0, 3)) {
    sparseEraTerritories[id] = { ...sparseEraTerritories[id], ownerId: '792' };
  }
  const selimEval = evaluateCivilizationFormation({
    civ: ottoman1512, nation: nations['792'], nations, territories: sparseEraTerritories, wars: [],
  });
  const kanuniEval = evaluateCivilizationFormation({
    civ: ottoman1520, nation: nations['792'], nations, territories: sparseEraTerritories, wars: [],
  });
  assert.ok(selimEval.missing.some((line) => line.includes(`En az ${ottoman1512.requiredProvinces} kalıcı eyalet`)));
  assert.ok(kanuniEval.missing.some((line) => line.includes(`En az ${ottoman1520.requiredProvinces} kalıcı eyalet`)));
  assert.notEqual(
    ottoman1512.requiredProvinces,
    ottoman1520.requiredProvinces,
    '1512 and 1520 must keep their own era-specific province thresholds instead of inheriting every prefix territory as a requirement'
  );

  const ottoCiv = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_ottoman_empire')!;
  const ottoFullIds = resolveFormableHighlightTerritoryIds(ottoCiv, territories);
  assert.ok(
    ottoFullIds.length >= 200,
    `Ottoman Empire must require all full historical territories across Anatolia/Balkans/Levant/Egypt/North Africa (got ${ottoFullIds.length})`
  );

  // Grant ALL required historical territories + gold + stability
  const romanFullIds = resolveFormableHighlightTerritoryIds(roman, territories);
  for (const reqId of romanFullIds) {
    territories[reqId] = { ...territories[reqId], ownerId: '380', isOccupied: false };
  }
  nations['380'] = {
    ...nations['380'],
    treasury: 20_000,
    stability: 85,
    vassalOf: undefined,
  };

  // Occupied core city blocks formation
  const occupiedCopy = {
    ...territories,
    [roman.requiredTerritoryIds![0]]: {
      ...territories[roman.requiredTerritoryIds![0]],
      isOccupied: true,
    },
  };
  const occEval = evaluateCivilizationFormation({
    civ: roman,
    nation: nations['380'],
    nations,
    territories: occupiedCopy,
    wars: [],
  });
  assert.equal(occEval.ok, false);

  // Active war blocks formation when requiresPeace is true
  const dummyWar: ActiveWar = {
    id: 'war_test',
    name: 'Test War',
    attackerId: '380',
    defenderId: '250',
    attackers: ['380'],
    defenders: ['250'],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const warEval = evaluateCivilizationFormation({
    civ: roman,
    nation: nations['380'],
    nations,
    territories,
    wars: [dummyWar],
  });
  assert.equal(warEval.ok, false);
  assert.equal(warEval.progress.isAtPeace, false);

  // Vassal blocks formation
  const vassalEval = evaluateCivilizationFormation({
    civ: roman,
    nation: { ...nations['380'], vassalOf: '276' },
    nations,
    territories,
    wars: [],
  });
  assert.equal(vassalEval.ok, false);
  assert.equal(vassalEval.progress.isIndependent, false);

  // Clean state passes
  const readyEval = evaluateCivilizationFormation({
    civ: roman,
    nation: nations['380'],
    nations,
    territories,
    wars: [],
  });
  assert.equal(readyEval.ok, true);
  assert.equal(readyEval.missing.length, 0);
});

test('formCivilizationDomain transforms name, flagCode, color, historical capital, rewards, and news', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nations: Record<string, Nation> = { ...world.nations };
  const territories: Record<string, Territory> = { ...world.territories };

  const byz = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_byzantine_empire')!;
  assert.ok(byz);

  for (const reqId of resolveFormableHighlightTerritoryIds(byz, territories)) {
    territories[reqId] = { ...territories[reqId], ownerId: '300', isOccupied: false };
  }
  nations['300'] = {
    ...nations['300'],
    treasury: 10_000,
    manpower: 20_000,
    stability: 75,
    prestige: 10,
  };

  const patch = formCivilizationDomain({
    civId: byz.id,
    nations,
    territories,
    wars: [],
    playerNationId: '300',
    tick: 42,
    gameMode: 'STANDARD_2026',
    newsEvents: [],
  });

  assert.ok(patch.nations);
  const formed = patch.nations!['300'];
  assert.equal(formed.name, byz.name);
  assert.equal(formed.flagCode, byz.newFlagCode);
  assert.equal(formed.color, byz.newColor);
  assert.equal(formed.formedCivilizationId, byz.id);
  assert.ok(formed.completedCivilizationIds?.includes(byz.id));
  assert.equal(formed.capitalTerritoryId, byz.capitalTerritoryId);
  assert.equal(
    formed.treasury,
    10_000 - (byz.goldCost || 0) + byz.treasuryReward
  );
  assert.equal(formed.manpower, 20_000 + byz.manpowerReward);
  assert.equal(formed.prestige, 85);

  assert.ok(patch.territories, 'Capital move should update territories');
  assert.equal(patch.territories![byz.capitalTerritoryId!].isCapital, true);

  assert.ok(patch.newsEvents && patch.newsEvents.length === 1);
  assert.match(patch.newsEvents![0].title, new RegExp(byz.name));
});

test('evaluateAiCivilizationFormation forms civilization when treasury >= 1.2x cost and emits news', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nations: Record<string, Nation> = { ...world.nations };
  const territories: Record<string, Territory> = { ...world.territories };

  const kalmar = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_kalmar_union')!;
  assert.ok(kalmar);

  for (const reqId of resolveFormableHighlightTerritoryIds(kalmar, territories)) {
    territories[reqId] = { ...territories[reqId], ownerId: '752', isOccupied: false };
  }

  // Below 1.2x treasury buffer -> AI waits
  const exactCostNation: Nation = {
    ...nations['752'],
    treasury: kalmar.goldCost || 2200,
    stability: 80,
  };
  const waitRes = evaluateAiCivilizationFormation({
    actorId: '752',
    actorNation: exactCostNation,
    nations: { ...nations, '752': exactCostNation },
    territories,
    wars: [],
    tick: 120,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(waitRes.formed, false);

  // Above 1.2x buffer -> AI forms Kalmar Union
  const richNation: Nation = {
    ...nations['752'],
    treasury: Math.round((kalmar.goldCost || 2200) * 1.5),
    stability: 80,
  };
  const formRes = evaluateAiCivilizationFormation({
    actorId: '752',
    actorNation: richNation,
    nations: { ...nations, '752': richNation },
    territories,
    wars: [],
    tick: 120,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(formRes.formed, true);
  assert.equal(formRes.actorNation.name, kalmar.name);
  assert.equal(formRes.actorNation.flagCode, kalmar.newFlagCode);
  assert.ok(formRes.newsEvent);
});

test('Peace budget helpers prioritize formable civilization core cities without exceeding budget', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const { nations, territories } = world;
  const otto = nations['792'];
  const mamluk = nations['818'];

  const ottoCiv = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_ottoman_empire')!;
  const highlightIds = resolveFormableHighlightTerritoryIds(ottoCiv, territories);
  assert.ok(highlightIds.includes('818'), 'Cairo (818) should be in Ottoman formable highlight IDs');

  const claimable = Object.values(territories).filter(
    (t) => t.ownerId === '818'
  );
  assert.ok(claimable.length >= 4);

  // Tight budget that can fit Cairo + maybe 1 more city, NOT all of Mamluks
  const tightBudget = 25;
  const suggested = suggestBorderNearestPeaceProvinces({
    claimableEnemyProvinces: claimable,
    allTerritories: territories,
    playerNationId: '792',
    playerSideIds: ['792'],
    victorNation: otto,
    enemyNation: mamluk,
    availableBudget: tightBudget,
    victorProvinceCount: 20,
    onlyOccupied: false,
    priorityTerritoryIds: ['818'],
  });
  assert.ok(suggested.includes('818'), 'Suggest should prioritize formable core city 818 (Cairo)');

  const picked = pickBudgetFittingPeaceProvinces({
    claimableEnemyProvinces: claimable,
    playerSideIds: ['792'],
    victorNation: otto,
    enemyNation: mamluk,
    availableBudget: tightBudget,
    victorProvinceCount: 20,
    onlyOccupied: false,
    priorityTerritoryIds: ['818'],
  });
  assert.ok(picked.includes('818'), 'Budget picker should prioritize formable core city 818 (Cairo)');
});

test('forming German civilization adopts its distinct flag and dark country color', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const civ = FORMABLE_CIVILIZATIONS.find((item) => item.id === 'civ_german_empire')!;
  assert.equal(civ.name, 'Nazi İmparatorluğu');
  assert.equal(civ.newFlagCode, 'NZI');
  assert.equal(civ.newColor, '#252A2E');
  const territories = { ...world.territories };
  for (const id of resolveFormableHighlightTerritoryIds(civ, territories)) {
    territories[id] = { ...territories[id], ownerId: '276', isOccupied: false, rebelHeld: false };
  }
  const nations = { ...world.nations, '276': { ...world.nations['276'], treasury: 100000, stability: 100, vassalOf: undefined } };
  const patch = formCivilizationDomain({ civId: civ.id, nations, territories, wars: [], playerNationId: '276', tick: 1, gameMode: 'STANDARD_2026', newsEvents: [] });
  assert.equal(patch.nations?.['276'].name, 'Nazi İmparatorluğu');
  assert.equal(patch.nations?.['276'].flagCode, 'NZI');
  assert.equal(patch.nations?.['276'].color, '#252A2E');
});


test('1934 Germany starts as Nazi Almanyası and adopts Nazi İmparatorluğu only upon formation', () => {
  const world = initializeWorld2026('WW2_1934');
  const civ = FORMABLE_CIVILIZATIONS.find((item) => item.id === 'civ_german_empire')!;
  assert.equal(world.nations['276'].name, 'Nazi Almanyası');
  assert.equal(world.nations['276'].flagCode, 'DE34');
  const territories = { ...world.territories };
  for (const id of resolveFormableHighlightTerritoryIds(civ, territories)) {
    territories[id] = { ...territories[id], ownerId: '276', isOccupied: false, rebelHeld: false };
  }
  const nations = { ...world.nations, '276': { ...world.nations['276'], treasury: 100000, stability: 100, vassalOf: undefined } };
  const result = formCivilizationDomain({ civId: civ.id, nations, territories, wars: [], playerNationId: '276', tick: 1, gameMode: 'WW2_1934', newsEvents: [] });
  assert.equal(result.nations?.['276'].name, 'Nazi İmparatorluğu');
  assert.equal(result.nations?.['276'].flagCode, 'NZI');
});

test('German formation reports a temporarily occupied Eisenstadt and insufficient treasury separately', () => {
  const world = initializeWorld2026('WW2_1934');
  const civ = FORMABLE_CIVILIZATIONS.find((item) => item.id === 'civ_german_empire')!;
  const territories = { ...world.territories };
  for (const id of resolveFormableHighlightTerritoryIds(civ, territories)) {
    territories[id] = { ...territories[id], ownerId: '276', isOccupied: false };
  }
  territories['040_EIS'] = { ...territories['040_EIS'], ownerId: '276', isOccupied: true, occupiedFromId: '040', occupiedById: '276' };
  const nation = { ...world.nations['276'], treasury: 0, stability: 100, vassalOf: undefined };
  const evaluation = evaluateCivilizationFormation({ civ, nation, nations: { ...world.nations, '276': nation }, territories, wars: [] });
  const eisenstadt = evaluation.cityStatuses.find((city) => city.id === '040_EIS');
  assert.equal(eisenstadt?.temporarilyOccupied, true);
  assert.equal(eisenstadt?.occupiedByEnemy, false);
  assert.ok(evaluation.missing.some((reason) => reason.includes('Eisenstadt')));
  assert.ok(evaluation.missing.some((reason) => reason.includes('1.100') && reason.includes('Hazine')));
  territories['040_EIS'] = { ...territories['040_EIS'], isOccupied: false, occupiedFromId: undefined, occupiedById: undefined };
  const annexed = evaluateCivilizationFormation({ civ, nation, nations: { ...world.nations, '276': nation }, territories, wars: [] });
  assert.equal(annexed.cityStatuses.find((city) => city.id === '040_EIS')?.owned, true);
  assert.equal(annexed.ok, false, 'treasury remains independently required');
  const wealthy = { ...nation, treasury: 1100 };
  assert.equal(evaluateCivilizationFormation({ civ, nation: wealthy, nations: { ...world.nations, '276': wealthy }, territories, wars: [] }).ok, true);
});

test('forming the Ottoman Empire changes its flag and country color without changing scenario starting identities', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const civ = FORMABLE_CIVILIZATIONS.find((item) => item.id === 'civ_ottoman_empire')!;
  assert.equal(civ.newFlagCode, 'OS3');
  assert.equal(civ.newColor, '#A5000D');
  assert.equal(civ.ideologyOnFormation, 'MONARCHY');
  assert.equal(civ.capitalTerritoryId, '792_IST');
  assert.notEqual(world.nations['792'].flagCode, civ.newFlagCode);
  const territories = { ...world.territories };
  for (const id of resolveFormableHighlightTerritoryIds(civ, territories)) {
    territories[id] = { ...territories[id], ownerId: '792', isOccupied: false, rebelHeld: false };
  }
  const nations = { ...world.nations, '792': { ...world.nations['792'], treasury: 100000, stability: 100, vassalOf: undefined } };
  const result = formCivilizationDomain({ civId: civ.id, nations, territories, wars: [], playerNationId: '792', tick: 1, gameMode: 'STANDARD_2026', newsEvents: [] });
  assert.equal(result.nations?.['792'].flagCode, 'OS3', result.toastMessage);
  assert.equal(result.nations?.['792'].color, '#A5000D');
  assert.equal(result.nations?.['792'].formedCivilizationId, civ.id);
  assert.equal(result.nations?.['792'].capitalTerritoryId, '792_IST');
  assert.equal(result.nations?.['792'].ideology, 'MONARCHY');
  const constitutionalEra = FORMABLE_CIVILIZATIONS.find((item) => item.id === 'civ_ottoman_1908')!;
  assert.equal(constitutionalEra.ideologyOnFormation, 'CONSTITUTIONAL_MONARCHY');
});

test('STANDARD_2026 and WW2_1934 never expose or AI-auto-form 1920 Son Osmanlı Dönemi for Türkiye', () => {
  for (const mode of ['STANDARD_2026', 'WW2_1934'] as const) {
    const world = initializeWorld2026(mode);
    const eligibleIds = listFormableCivilizationsFor('792', mode).map((c) => c.id);
    assert.ok(
      !eligibleIds.includes('civ_ottoman_1920'),
      `${mode} must not list civ_ottoman_1920 for Türkiye`
    );
    assert.ok(
      eligibleIds.includes('civ_ottoman_empire'),
      `${mode} should still allow full Ottoman Empire restoration`
    );

    // Even with huge treasury and stability on Turn 1, AI Türkiye must remain Türkiye
    const richTurkey: Nation = {
      ...world.nations['792'],
      treasury: 500_000,
      stability: 100,
    };
    const aiRes = evaluateAiCivilizationFormation({
      actorId: '792',
      actorNation: richTurkey,
      nations: { ...world.nations, '792': richTurkey },
      territories: world.territories,
      wars: [],
      tick: 1,
      gameMode: mode,
    });
    assert.equal(
      aiRes.formed,
      false,
      `${mode} AI Türkiye must not auto-form a historical Ottoman era with zero conquests`
    );
    assert.equal(aiRes.actorNation.name, world.nations['792'].name);
  }
});

