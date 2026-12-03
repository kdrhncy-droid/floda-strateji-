import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActiveBattleList } from './ActiveBattleList';
import type { ActiveBattle, Territory } from '../../types/game';

test('lists player battles and sieges without exposing unrelated fights or duplicating a siege', () => {
  const battles = [
    { id: 'a', territoryId: 'one', attackerId: 'p', defenderId: 'e', attackerTroops: 1200, defenderTroops: 700 },
    { id: 'b', territoryId: 'other', attackerId: 'x', defenderId: 'e', attackerTroops: 5000, defenderTroops: 4000 },
  ] as ActiveBattle[];
  const territories = {
    one: { id: 'one', name: 'Bir', garrison: 700, siege: { attackerId: 'p', defenderId: 'e', attackerTroops: 1200 } },
    two: { id: 'two', name: 'İki', garrison: 200, siege: { attackerId: 'e', defenderId: 'p', attackerTroops: 900 } },
    other: { id: 'other', name: 'Gizli', garrison: 4000 },
  } as Record<string, Territory>;
  const html = renderToStaticMarkup(<ActiveBattleList battles={battles} territories={territories} nations={{}} playerNationId="p" onOpen={() => {}} />);
  assert.match(html, /ÇATIŞMALAR · 2/);
  assert.match(html, /Bir/);
  assert.match(html, /İki/);
  assert.doesNotMatch(html, /Gizli| vs /i);
  assert.match(html, /1\.200/);
  assert.match(html, /700/);
});
