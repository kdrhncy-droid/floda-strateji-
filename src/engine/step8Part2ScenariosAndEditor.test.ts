import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import { GAME_MODES } from '../data/world2026Data';
import {
  SCENARIO_CONFIGS,
  getScenarioStartYear,
  isHistoricalScenarioMode,
} from '../data/scenarioRegistry';
import {
  SCENARIO_ERA_FILTERS,
  filterScenarioModes,
  getScenarioPreviewMeta,
} from './scenarioCatalogFilter';
import {
  applyCommunityScenarioToBundle,
  createDefaultCommunityScenario,
  parseCommunityScenarioJson,
  serializeCommunityScenario,
} from './customScenarioEditorEngine';
import { relationKey } from './core/diplomacyHelpers';
import { formatGameDate } from './core/combatAndNavalCalc';
import { getGameYearForTick } from './timelapseEngine';
import { getScenarioYearForTick } from './canalEventsEngine';
import { getGameCalendarParts } from './annualNewspaperEngine';
import { getGameSeason } from './seasonSupplyAndAiProfile';
import { getCalendarMonthForTick } from './seasonalWeatherEngine';
import { calculateAheadOfTimePenalty } from './researchAndAdvantagesEngine';
import type { GameModeId } from '../types/game';

const NEW_SCENARIO_IDS: GameModeId[] = [
  'VICTORIA_1836',
  'GREAT_WAR_1914',
  'WW2_1939',
  'COLD_WAR_1950',
  'POST_SOVIET_1991',
];

test('Catalog contains all 11 chronological scenarios with complete metadata and era buckets', () => {
  assert.equal(GAME_MODES.length, 11);
  const years = GAME_MODES.map((m) => getScenarioStartYear(m.id));
  for (let i = 1; i < years.length; i++) {
    assert.ok(years[i] > years[i - 1], `Scenarios must be chronologically sorted: ${years}`);
  }

  for (const id of NEW_SCENARIO_IDS) {
    assert.ok(SCENARIO_CONFIGS[id], `Missing SCENARIO_CONFIGS entry for ${id}`);
    assert.equal(isHistoricalScenarioMode(id), true);
    const meta = getScenarioPreviewMeta(id);
    assert.ok(meta.featuredPowers.length >= 3);
  }

  assert.equal(SCENARIO_ERA_FILTERS.length, 5);
  assert.deepEqual(
    filterScenarioModes(GAME_MODES, '', 'INDUSTRIAL_WAR').map((m) => m.id),
    ['VICTORIA_1836', 'SICK_MAN_1876', 'GREAT_WAR_1914']
  );
  assert.deepEqual(
    filterScenarioModes(GAME_MODES, '', 'WORLD_WARS').map((m) => m.id),
    ['WW2_1934', 'WW2_1939', 'COLD_WAR_1950']
  );
  assert.deepEqual(
    filterScenarioModes(GAME_MODES, '', 'MODERN').map((m) => m.id),
    ['POST_SOVIET_1991', 'STANDARD_2026']
  );
});

test('All 5 new historical scenarios build full 3498-province worlds with authentic rulers, borders, and alliances', () => {
  const b1836 = initializeWorld2026('VICTORIA_1836');
  assert.equal(Object.keys(b1836.territories).length, 3498);
  assert.equal(b1836.nations['792']?.ruler?.name, 'II. Mahmud');
  assert.equal(b1836.nations['826']?.ruler?.name, 'IV. William');
  assert.equal(b1836.nations['643']?.ruler?.name, 'I. Nikolay');

  const b1914 = initializeWorld2026('GREAT_WAR_1914');
  assert.equal(Object.keys(b1914.territories).length, 3498);
  assert.equal(b1914.nations['792']?.ruler?.name, 'V. Mehmed Reşad');
  assert.equal(b1914.nations['276']?.ruler?.name, 'II. Wilhelm');
  assert.equal(b1914.relations[relationKey('276', '040')]?.isAllied, true, 'Germany & Austria-Hungary allied in 1914');
  assert.equal(b1914.relations[relationKey('250', '826')]?.isAllied, true, 'Entente allied in 1914');

  const b1939 = initializeWorld2026('WW2_1939');
  assert.equal(Object.keys(b1939.territories).length, 3498);
  assert.equal(b1939.nations['792']?.ruler?.name, 'İsmet İnönü');
  assert.equal(b1939.nations['276']?.ruler?.name, 'Adolf Hitler');
  assert.equal(b1939.nations['826']?.ruler?.name, 'Neville Chamberlain');
  assert.equal(b1939.nations['040'], undefined, 'Austria merged into Germany (Anschluss) by 1939');
  assert.equal(b1939.relations[relationKey('276', '380')]?.isAllied, true, 'Pact of Steel active in 1939');
  assert.equal(b1939.relations[relationKey('826', '250')]?.isAllied, true, 'Allies active in 1939');

  const b1950 = initializeWorld2026('COLD_WAR_1950');
  assert.equal(Object.keys(b1950.territories).length, 3498);
  assert.equal(b1950.nations['792']?.ruler?.name, 'Celal Bayar');
  assert.equal(b1950.nations['840']?.ruler?.name, 'Harry S. Truman');
  assert.equal(b1950.nations['643']?.ruler?.name, 'Josef Stalin');
  assert.equal(b1950.nations['804'], undefined, 'Ukraine is part of USSR in 1950');
  assert.equal(b1950.relations[relationKey('840', '826')]?.isAllied, true, 'NATO alliance active in 1950');
  assert.equal(b1950.relations[relationKey('643', '616')]?.isAllied, true, 'Eastern Bloc active in 1950');

  const b1991 = initializeWorld2026('POST_SOVIET_1991');
  assert.equal(Object.keys(b1991.territories).length, 3498);
  assert.equal(b1991.nations['792']?.ruler?.name, 'Turgut Özal');
  assert.equal(b1991.nations['643']?.ruler?.name, 'Boris Yeltsin');
  assert.equal(b1991.nations['840']?.ruler?.name, 'George H. W. Bush');
  assert.ok(b1991.nations['804'], 'Independent Ukraine exists in 1991');
  assert.equal(b1991.relations[relationKey('840', '792')]?.isAllied, true, 'NATO alliance active in 1991');
});

test('Community Scenario Editor serializes, validates, and applies custom overrides without mutating source bundle', () => {
  const draft = createDefaultCommunityScenario('GREAT_WAR_1914');
  draft.name = 'Balkan Fırtınası 1914';
  draft.author = 'Tarihçi';
  draft.goldMultiplier = 1.5;
  draft.featuredPlayerNationId = '792';
  draft.nationOverrides.push({
    nationId: '792',
    customName: 'Yenilenmiş Osmanlı Federasyonu',
    rulerName: 'Enver Paşa',
    rulerTitle: 'Başkomutan',
    treasury: 99999,
    armyMultiplier: 1.5,
  });
  draft.diplomacyOverrides.push(
    { nationA: '792', nationB: '276', relationType: 'ALLIANCE' },
    { nationA: '792', nationB: '643', relationType: 'WAR' }
  );

  const json = serializeCommunityScenario(draft);
  const parsed = parseCommunityScenarioJson(json);
  assert.equal(parsed.ok, true);
  assert.ok(parsed.scenario);
  assert.equal(parsed.scenario?.name, 'Balkan Fırtınası 1914');
  assert.equal(parsed.scenario?.nationOverrides.length, 1);
  assert.equal(parsed.scenario?.diplomacyOverrides.length, 2);

  // Invalid JSON & missing required fields must return clean Turkish error
  const badJson = parseCommunityScenarioJson('{invalid');
  assert.equal(badJson.ok, false);
  assert.ok(badJson.error && badJson.error.length > 5);

  const badMode = parseCommunityScenarioJson(
    JSON.stringify({ name: 'Test', baseModeId: 'UNKNOWN_MODE', startYear: 1900 })
  );
  assert.equal(badMode.ok, false);
  assert.ok(badMode.error?.includes('temel dönem'));

  // Non-mutating application onto base bundle
  const baseBundle = initializeWorld2026('GREAT_WAR_1914');
  const firstRussianTerritory = Object.values(baseBundle.territories).find((t) => t.ownerId === '643');
  assert.ok(firstRussianTerritory, 'Expected at least one Russian territory in 1914');

  const scenarioWithTransfer = {
    ...parsed.scenario!,
    territoryTransfers: [{ territoryId: firstRussianTerritory.id, newOwnerId: '792' }],
  };

  const origOttomanName = baseBundle.nations['792'].name;
  const origOttomanRuler = baseBundle.nations['792'].ruler?.name;
  const origTerrOwner = baseBundle.territories[firstRussianTerritory.id].ownerId;

  const applied = applyCommunityScenarioToBundle(baseBundle, scenarioWithTransfer);

  // Source must remain untouched
  assert.equal(baseBundle.nations['792'].name, origOttomanName);
  assert.equal(baseBundle.nations['792'].ruler?.name, origOttomanRuler);
  assert.equal(baseBundle.territories[firstRussianTerritory.id].ownerId, origTerrOwner);

  // Applied bundle must reflect custom overrides, territory transfer, alliance, and starting war
  assert.equal(applied.bundle.nations['792'].name, 'Yenilenmiş Osmanlı Federasyonu');
  assert.equal(applied.bundle.nations['792'].ruler?.name, 'Enver Paşa');
  assert.equal(applied.bundle.nations['792'].treasury, 99999);
  assert.equal(applied.bundle.territories[firstRussianTerritory.id].ownerId, '792');
  assert.equal(applied.bundle.relations[relationKey('792', '276')]?.isAllied, true);
  assert.equal(applied.startingWars.length, 1);
  assert.deepEqual(applied.startingWars[0].attackers, ['792']);
  assert.deepEqual(applied.startingWars[0].defenders, ['643']);
  assert.equal(applied.recommendedPlayerNationId, '792');
});

test('All 5 new scenarios report accurate HUD dates, calendar years, seasons, canal years, and research pacing', () => {
  const expected: Array<[GameModeId, number]> = [
    ['VICTORIA_1836', 1836],
    ['GREAT_WAR_1914', 1914],
    ['WW2_1939', 1939],
    ['COLD_WAR_1950', 1950],
    ['POST_SOVIET_1991', 1991],
  ];

  for (const [id, year] of expected) {
    assert.equal(formatGameDate(0, id), `1 Oca ${year}`, `HUD date mismatch for ${id}`);
    assert.equal(getGameYearForTick(0, id), year, `Timelapse year mismatch for ${id}`);
    assert.equal(getScenarioYearForTick(0, id), year, `Canal year mismatch for ${id}`);
    assert.equal(getGameCalendarParts(0, id).year, year, `Newspaper year mismatch for ${id}`);
    assert.equal(getGameSeason(0, id).id, 'WINTER', `Season mismatch for ${id}`);
    assert.equal(getCalendarMonthForTick(0, id), 0, `Weather month mismatch for ${id}`);
    const ahead = calculateAheadOfTimePenalty({
      tech: { tier: 1, cost: 100 },
      tick: 0,
      gameMode: id,
    });
    assert.equal(ahead.yearsAhead, 0, `Tier 1 tech should not be ahead-of-time in ${id}`);
  }

  // Legacy / undefined fallback must remain 2026
  assert.equal(formatGameDate(0, undefined), '1 Oca 2026');
  assert.equal(formatGameDate(0, 'WORLD_2026'), '1 Oca 2026');
  assert.equal(getGameYearForTick(0, undefined), 2026);
});
