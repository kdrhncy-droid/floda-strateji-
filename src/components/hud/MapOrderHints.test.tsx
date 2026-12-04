import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import type { NavalFleet, SeaArmy } from '../../types/game';
import { MapOrderHints } from './MapOrderHints';

const base = {
  territories: { A: mkFaz3Territory('A', { name: 'Liman', isCoastal: true }) },
  seaArmies: [{ id: 'sea', name: 'Deniz Ordusu' }] as SeaArmy[],
  navalFleets: [{ id: 'fleet', name: 'Donanma' }] as NavalFleet[],
  armyOrderSourceId: null, seaArmyOrderSourceId: null, navalFleetOrderSourceId: null,
  selectedTerritoryId: null, selectedSeaArmyId: null, selectedNavalFleetId: null,
  onCancelArmyOrder: () => {},
};

test('map order hints appear only for unselected valid land and sea sources', () => {
  assert.equal(renderToStaticMarkup(<MapOrderHints {...base} />), '');
  const land = renderToStaticMarkup(<MapOrderHints {...base} armyOrderSourceId="A" />);
  assert.match(land, /Liman/); assert.match(land, /açık deniz/); assert.match(land, /İptal/);
  assert.equal(renderToStaticMarkup(<MapOrderHints {...base} armyOrderSourceId="A" selectedTerritoryId="A" />), '');
  assert.equal(renderToStaticMarkup(<MapOrderHints {...base} armyOrderSourceId="missing" />), '');
  assert.match(renderToStaticMarkup(<MapOrderHints {...base} seaArmyOrderSourceId="sea" />), /Deniz Ordusu/);
  assert.equal(renderToStaticMarkup(<MapOrderHints {...base} seaArmyOrderSourceId="sea" selectedSeaArmyId="sea" />), '');
  assert.match(renderToStaticMarkup(<MapOrderHints {...base} navalFleetOrderSourceId="fleet" />), /Donanma/);
  assert.equal(renderToStaticMarkup(<MapOrderHints {...base} navalFleetOrderSourceId="fleet" selectedNavalFleetId="fleet" />), '');
});
