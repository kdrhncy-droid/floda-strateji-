import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import {
  buildNationConstructionDigest,
  buildSuperpowerConstructionStories,
} from './annualConstructionReporter';
import { generateAnnualNewspaperEdition } from './annualNewspaperEngine';

test('annual construction reporter produces detailed multi-building Turkish reports for superpowers', () => {
  const w = initializeWorld2026('STANDARD_2026');
  const russia = w.nations['643'];
  assert.ok(russia);

  const digest = buildNationConstructionDigest({
    nation: russia,
    territories: w.territories,
    gameMode: 'STANDARD_2026',
    year: 2027,
  });
  assert.ok(digest);
  assert.ok(digest.items.length >= 2, 'Should report multiple facility/building types');
  assert.ok(digest.totalProjects >= 4);
  assert.ok(
    digest.sentence.includes('inşasına başladı'),
    `Expected detailed Turkish construction sentence, got: ${digest.sentence}`
  );

  const stories = buildSuperpowerConstructionStories({
    topNationIds: ['840', '156', '643'],
    playerNationId: '792',
    nations: w.nations,
    territories: w.territories,
    gameMode: 'STANDARD_2026',
    year: 2027,
    limit: 2,
  });
  assert.equal(stories.length, 2);
});

test('generateAnnualNewspaperEdition embeds superpower and neighbor bulk construction stories', () => {
  const w = initializeWorld2026('STANDARD_2026');
  const edition = generateAnnualNewspaperEdition({
    tick: 365,
    gameMode: 'STANDARD_2026',
    playerNationId: '792',
    nations: w.nations,
    territories: w.territories,
    relations: w.relations,
    wars: [],
    movements: [],
    newsEvents: [],
  });

  const hasWorldBuild = edition.worldHeadlines.some((h) => h.id.startsWith('wp_build_'));
  const hasLocalBuild = edition.localHeadlines.some((h) => h.id.startsWith('lp_build_'));
  assert.equal(hasWorldBuild, true, 'Annual newspaper must include superpower construction report');
  assert.equal(hasLocalBuild, true, 'Annual newspaper must include neighbor construction report');
});
