import assert from 'node:assert/strict';
import test from 'node:test';
import type { Nation, Territory } from '../types/game';
import { assignHistoricalReligionsAndIdeologies, RELIGIONS } from './religionAndCultureData';

function nation(id: string, stateReligion?: Nation['stateReligion']): Nation {
  return { id, name: id, flagCode: '', color: '#000', capitalTerritoryId: '', ideology: 'MONARCHY',
    treasury: 0, manpower: 0, stability: 50, inflation: 0, researchPoints: 0, taxRate: 30,
    budget: {} as Nation['budget'], aggressiveExpansion: 0, unlockedTechs: [], stateReligion } as unknown as Nation;
}

function territory(id: string, ownerId: string, religion?: Territory['religion']): Territory {
  return { id, ownerId, religion, centroid: [0, 0], neighbors: [] } as unknown as Territory;
}

test('early scenarios do not assign Sunni by default to uncurated nations or their provinces', () => {
  const nations = { '191': nation('191'), '348': nation('348') };
  const territories = {
    provinceOfUnknown: territory('provinceOfUnknown', '191'),
    provinceOfKnown: territory('provinceOfKnown', '348'),
  };

  assignHistoricalReligionsAndIdeologies('EMPIRES_1440', nations, territories);

  assert.equal(nations['191'].stateReligion, undefined);
  assert.equal(territories.provinceOfUnknown.religion, undefined);
  assert.equal(nations['348'].stateReligion, 'CHRISTIAN_CATHOLIC');
  assert.equal(territories.provinceOfKnown.religion, 'CHRISTIAN_CATHOLIC');
});

test('modern scenarios do not assign Catholic by default and preserve authored religion data', () => {
  const nations = { '999': nation('999'), '792': nation('792') };
  const territories = {
    unknown: territory('province_unknown', '999'),
    authored: territory('province_authored', '999', 'BUDDHISM_EAST'),
    knownOwner: territory('province_known', '792'),
  };

  assignHistoricalReligionsAndIdeologies('STANDARD_2026', nations, territories);

  assert.equal(nations['999'].stateReligion, undefined);
  assert.equal(territories.unknown.religion, undefined);
  assert.equal(territories.authored.religion, 'BUDDHISM_EAST');
  assert.equal(nations['792'].stateReligion, 'ISLAM_SUNNI');
  assert.equal(territories.knownOwner.religion, 'ISLAM_SUNNI');
});

test('Indigenous American religion description names Inti correctly', () => {
  assert.match(RELIGIONS.INDIGENOUS_AMERICAN.description, /İnti \(Güneş Tanrısı\)/);
  assert.doesNotMatch(RELIGIONS.INDIGENOUS_AMERICAN.description, /İntihrist/);
});
