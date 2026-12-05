import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEmbarkToSeaDomain } from './seaArmyActions';
import { useGameStore } from '../../store/useGameStore';
import type { Nation, Territory } from '../../types/game';

function mkNation(id: string, name: string): Nation {
  return {
    id,
    name,
    flag: 'TR',
    color: '#b91c1c',
    isPlayer: id === 'PLR',
    isAI: id !== 'PLR',
    capitalTerritoryId: `${id}_1`,
    treasury: 5000,
    manpower: 10000,
    stability: 80,
    warExhaustion: 0,
    inflation: 0,
    aggressiveExpansion: 0,
    researchPoints: 0,
    unlockedTechs: [],
    taxRate: 0.2,
    ideology: 'MONARCHY',
    religion: 'SUNNI',
    enactedReforms: [],
    advisors: [],
    generals: [],
  } as unknown as Nation;
}

function mkTerritory(
  id: string,
  ownerId: string,
  centroid: [number, number],
  overrides: Partial<Territory> = {}
): Territory {
  return {
    id,
    name: id,
    ownerId,
    isCapital: id.endsWith('_1'),
    isCoastal: true,
    isOccupied: false,
    rebelHeld: false,
    garrison: 2500,
    units: { infantry: 2500, armor: 0, airDrone: 0 },
    population: 30000,
    baseGdp: 40,
    unrest: 0,
    assimilation: 100,
    coreOwnerId: ownerId,
    neighbors: [],
    centroid,
    ...overrides,
  } as unknown as Territory;
}

test('coastal land army embarks cleanly through narrow seas past a neutral island and with >=100 troops', () => {
  const nations = {
    PLR: mkNation('PLR', 'Osmanlı'),
    NEU: mkNation('NEU', 'Venedik'),
  };
  const territories: Record<string, Territory> = {
    PLR_1: mkTerritory('PLR_1', 'PLR', [27.0, 38.4], {
      garrison: 500,
      units: { infantry: 500, armor: 0, airDrone: 0 },
    }),
    // Nearby neutral Aegean island 0.45° off the sea leg — must NOT block embarking into open Aegean Sea
    isl_chios: mkTerritory('isl_chios', 'NEU', [26.0, 38.45], {
      isCoastal: true,
    }),
  };

  const patch = executeEmbarkToSeaDomain({
    sourceTerritoryId: 'PLR_1',
    targetCoords: [24.8, 37.8],
    territories,
    nations,
    relations: {},
    wars: [],
    movements: [],
    seaArmies: [],
    navalFleets: [],
    playerNationId: 'PLR',
    moveRatio: 1,
    speed: 1,
  });

  assert.equal(patch.movements?.length, 1, 'Expected embarked naval movement to be created');
  assert.equal(patch.movements?.[0].isNaval, true);
  assert.equal(patch.movements?.[0].troops, 500);
  assert.equal(patch.territories?.PLR_1.garrison, 0);
});

test('store executeEmbarkToSea falls back to selectedTerritoryId for direct right-click embarkation', () => {
  const prevState = useGameStore.getState();
  const nations = { PLR: mkNation('PLR', 'Osmanlı') };
  const territories = {
    PLR_1: mkTerritory('PLR_1', 'PLR', [27.0, 38.4], { garrison: 3000 }),
  };

  try {
    useGameStore.setState({
      playerNationId: 'PLR',
      nations,
      territories,
      relations: {},
      wars: [],
      movements: [],
      seaArmies: [],
      navalFleets: [],
      selectedTerritoryId: 'PLR_1',
      armyOrderSourceId: null,
      seaArmyOrderSourceId: null,
      selectedSeaArmyId: null,
      moveRatio: 1,
      speed: 1,
    });

    useGameStore.getState().executeEmbarkToSea([25.2, 37.9], null);
    const after = useGameStore.getState();
    assert.equal(after.movements.length, 1, 'Right-click embark with selectedTerritoryId must launch naval movement');
    assert.equal(after.movements[0].isNaval, true);
    assert.equal(after.movements[0].troops, 3000);
    assert.equal(after.territories.PLR_1.garrison, 0);
  } finally {
    useGameStore.setState(prevState);
  }
});
