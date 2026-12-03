import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boxesCollide,
  buildWarEnemySet,
  formatProvinceMapLabel,
  formatTroopBadgeNumber,
  getArmyVisibilityZoomThresholds,
  getMapLabelThresholds,
  sanitizeCityLabelName,
  shouldRenderConstructionBadgeOnMap,
  shouldRenderProductionQueueBadge,
  shouldRenderProvinceLabel,
} from './mapLabelPolicy';
import type { ActiveWar } from '../../types/game';

test('formatTroopBadgeNumber formats zero, small garrisons, and thousands accurately', () => {
  assert.equal(formatTroopBadgeNumber(0, 2.0), '0');
  assert.equal(formatTroopBadgeNumber(340, 2.0), '0.3');
  assert.equal(formatTroopBadgeNumber(360, 2.0), '0.4');
  assert.equal(formatTroopBadgeNumber(50, 2.0), '0.1');
  assert.equal(formatTroopBadgeNumber(4200, 1.8), '4.2');
  assert.equal(formatTroopBadgeNumber(14600, 1.8), '15');
  assert.equal(formatTroopBadgeNumber(14600, 2.6), '14.6');
});

test('getMapLabelThresholds orders COMPACT > BALANCED > DETAILED and mobile > desktop', () => {
  const compactDesk = getMapLabelThresholds('COMPACT', false);
  const balancedDesk = getMapLabelThresholds('BALANCED', false);
  const detailedDesk = getMapLabelThresholds('DETAILED', false);
  const balancedMob = getMapLabelThresholds('BALANCED', true);

  assert.ok(compactDesk.capitalNameMinZoom > balancedDesk.capitalNameMinZoom);
  assert.ok(balancedDesk.capitalNameMinZoom > detailedDesk.capitalNameMinZoom);
  assert.ok(balancedMob.capitalNameMinZoom > balancedDesk.capitalNameMinZoom);
  assert.ok(balancedDesk.districtNameMinZoom > balancedDesk.provinceNameMinZoom);
  assert.ok(balancedDesk.provinceNameMinZoom > balancedDesk.capitalNameMinZoom);
});

test('getArmyVisibilityZoomThresholds reveals armies earlier in MILITARY lens than POLITICAL lens', () => {
  const labelTh = getMapLabelThresholds('BALANCED', false);
  const pol = getArmyVisibilityZoomThresholds(labelTh, 'POLITICAL');
  const mil = getArmyVisibilityZoomThresholds(labelTh, 'MILITARY');

  assert.equal(pol.playerArmyMinZoom, labelTh.nationNameMaxZoom);
  assert.equal(pol.foreignArmyMinZoom, labelTh.provinceNameMinZoom);
  assert.ok(mil.playerArmyMinZoom < pol.playerArmyMinZoom);
  assert.equal(mil.foreignArmyMinZoom, labelTh.nationNameMaxZoom);
});

test('production & construction badge gates respect zoom and construction menu flag', () => {
  const labelTh = getMapLabelThresholds('BALANCED', false);
  const armyTh = getArmyVisibilityZoomThresholds(labelTh, 'POLITICAL');

  assert.equal(shouldRenderProductionQueueBadge(2.0, labelTh, armyTh), false);
  assert.equal(shouldRenderProductionQueueBadge(4.5, labelTh, armyTh), true);

  assert.equal(shouldRenderConstructionBadgeOnMap(3.0, false), false);
  assert.equal(shouldRenderConstructionBadgeOnMap(0.6, true), false);
  assert.equal(shouldRenderConstructionBadgeOnMap(1.2, true), true);
});

test('sanitizeCityLabelName and formatProvinceMapLabel strip dynasty suffixes and wrap cleanly', () => {
  assert.equal(sanitizeCityLabelName('Candaroğulları Sancağı'), 'Kastamonu');
  assert.equal(sanitizeCityLabelName('★ Erzurum Eyaleti (1440)'), 'Erzurum');

  const capHigh = formatProvinceMapLabel('Kostantiniyye', true, false, 4.0, false);
  assert.deepEqual(capHigh, { lines: ['★ Kostantiniyye'], isFull: true });

  const longSelected = formatProvinceMapLabel(
    'Kuzeydoğu Anadolu Serhat Kalesi Merkezi',
    false,
    true,
    3.5,
    false
  );
  assert.equal(longSelected.isFull, true);
  assert.equal(longSelected.lines.length, 2);

  const overviewTruncated = formatProvinceMapLabel(
    'Çok Uzun Bir Tarihi Vilayet Merkezi Adı',
    false,
    false,
    2.0,
    true
  );
  assert.equal(overviewTruncated.isFull, false);
  assert.ok(overviewTruncated.lines[0].endsWith('…'));
});

test('shouldRenderProvinceLabel always renders selected and gates tiers by zoom', () => {
  const th = getMapLabelThresholds('BALANCED', false);
  assert.equal(shouldRenderProvinceLabel('district', 1.0, th, true), true);
  assert.equal(shouldRenderProvinceLabel('capital', 4.3, th, false), true);
  assert.equal(shouldRenderProvinceLabel('city', 4.3, th, false), false);
  assert.equal(shouldRenderProvinceLabel('city', 4.7, th, false), true);
  assert.equal(shouldRenderProvinceLabel('district', 5.0, th, false), false);
  assert.equal(shouldRenderProvinceLabel('district', 5.4, th, false), true);
});

test('boxesCollide and buildWarEnemySet detect overlaps and enemy nations accurately', () => {
  const placed = [{ x1: 10, y1: 10, x2: 50, y2: 30 }];
  assert.equal(boxesCollide({ x1: 45, y1: 20, x2: 70, y2: 40 }, placed), true);
  assert.equal(boxesCollide({ x1: 60, y1: 10, x2: 90, y2: 30 }, placed), false);

  const wars = [
    { attackers: ['TUR', 'CRI'], defenders: ['HUN', 'VEN'] },
    { attackers: ['POL'], defenders: ['TUR'] },
  ] as unknown as ActiveWar[];
  const enemies = buildWarEnemySet(wars, 'TUR');
  assert.deepEqual([...enemies].sort(), ['HUN', 'POL', 'VEN']);
});
