import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import {
  STARTER_ARMY_TEMPLATES,
  computeArmyTemplateSummary,
  createArmyTemplate,
  sanitizeStoredArmyTemplates,
} from './armyTemplates';

test('army template creation validates name and non-empty regiment counts', () => {
  assert.equal(createArmyTemplate('   ', { infantry: 3 }), null);
  assert.equal(createArmyTemplate('Boş Şablon', { infantry: 0 }), null);

  const tpl = createArmyTemplate('Anadolu Taarruz Ordusu', {
    infantry: 5,
    airDrone: 2,
  });
  assert.ok(tpl);
  assert.equal(tpl.name, 'Anadolu Taarruz Ordusu');
  assert.equal(tpl.counts.infantry, 5);
  assert.equal(tpl.counts.airDrone, 2);
});

test('computeArmyTemplateSummary computes exact troop counts, gold cost, and duration for unlocked units', () => {
  const w = initializeWorld2026('STANDARD_2026');
  const turkey = w.nations['792'];
  const capital = w.territories[turkey.capitalTerritoryId];
  assert.ok(turkey && capital);

  const summary = computeArmyTemplateSummary({
    counts: STARTER_ARMY_TEMPLATES[0].counts,
    nation: turkey,
    territory: capital,
    gameMode: 'STANDARD_2026',
  });

  assert.ok(summary.totalRegiments >= 4, 'Must include unlocked starter regiments');
  assert.equal(summary.totalTroops, summary.totalRegiments * 1000);
  assert.ok(summary.totalGold > 0);
  assert.ok(summary.maxDays >= 1);
  assert.ok(summary.entries.length >= 1);
});

test('sanitizeStoredArmyTemplates strips corrupt entries and preserves valid user templates', () => {
  const cleaned = sanitizeStoredArmyTemplates([
    null,
    { id: 'bad', name: '', counts: { infantry: 2 } },
    { id: 'bad2', name: 'Zero', counts: { infantry: 0 } },
    { id: 'ok1', name: 'Kafkas Ordusu', counts: { infantry: 6, armor: 2 }, createdAt: 100 },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].id, 'ok1');
  assert.equal(cleaned[0].counts.infantry, 6);
  assert.equal(cleaned[0].counts.armor, 2);
});
