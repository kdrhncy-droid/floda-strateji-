import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupplyOverflowAlert,
  detectPlayerSupplyOverflowTransition,
} from './supplyOverflowAlert';
import { computeGameTick } from './tickEngine';
import { evaluateWeeklySupplyAndSeasonAttrition, getGameSeason } from './seasonSupplyAndAiProfile';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { Nation, Territory } from '../types/game';

function mkNation(id: string, capitalTerritoryId: string): Nation {
  return {
    id,
    name: id === '792' ? 'Osmanlı İmparatorluğu' : 'Komşu',
    color: '#c89d54',
    flagCode: 'TR',
    capitalTerritoryId,
    treasury: 10000,
    manpower: 100000,
    stability: 80,
    warExhaustion: 0,
    aggressiveExpansion: 0,
    ideology: 'MONARCHY',
    taxRate: 'NORMAL',
    budgetMilitary: 50,
    budgetResearch: 50,
    budgetAdmin: 50,
    techPoints: 0,
    unlockedTechs: [],
    techResearchProgress: {},
    enactedReforms: [],
    isEliminated: false,
    diplomacyPoints: 5,
    maxDiplomacyPoints: 8,
  } as unknown as Nation;
}

function mkTerritory(
  id: string,
  overrides: Partial<Territory> = {}
): Territory {
  return {
    id,
    name: id === 'ANK' ? 'Ankara' : id === 'IST' ? 'İstanbul' : id,
    ownerId: '792',
    coreOwnerId: '792',
    isCapital: false,
    isCoastal: false,
    terrain: 'OVA',
    population: 500,
    baseGdp: 100,
    garrison: 5000,
    units: { infantry: 5000, armor: 0, airDrone: 0 },
    fortLevel: 0,
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      shipyard: 0,
      mint: 0,
      granary: 0,
    },
    centroid: [32.8, 39.9],
    neighbors: [],
    unrest: 0,
    assimilation: 100,
    ...overrides,
  } as Territory;
}

test('buildSupplyOverflowAlert includes exact capacity and building upgrade bonuses (coastal vs inland)', () => {
  const owner = mkNation('792', 'IST');
  const inland = mkTerritory('ANK', {
    isCapital: false,
    isCoastal: false,
    garrison: 52_000,
  });
  const coastalCap = mkTerritory('IST', {
    isCapital: true,
    isCoastal: true,
    garrison: 70_000,
  });

  const inlandAlert = buildSupplyOverflowAlert({
    territory: inland,
    ownerNation: owner,
    tick: 120,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(inlandAlert.territoryId, 'ANK');
  assert.equal(inlandAlert.currentTroops, 52_000);
  assert.equal(inlandAlert.excessTroops, 52_000 - inlandAlert.supplyLimit);
  assert.equal(
    inlandAlert.upgradeOptions.some((o) => o.buildingId === 'shipyard'),
    false,
    'Inland province must not list coastal Tersane'
  );
  assert.equal(
    inlandAlert.upgradeOptions.find((o) => o.buildingId === 'supplyDepot')
      ?.supplyBonusPerLevel,
    14_000
  );
  assert.equal(
    inlandAlert.upgradeOptions.find((o) => o.buildingId === 'granary')
      ?.supplyBonusPerLevel,
    9_000
  );

  const coastalAlert = buildSupplyOverflowAlert({
    territory: coastalCap,
    ownerNation: owner,
    tick: 120,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(
    coastalAlert.upgradeOptions.some((o) => o.buildingId === 'shipyard'),
    true,
    'Coastal province must list Tersane (+4.500/sv)'
  );
  assert.ok(
    coastalAlert.upgradeOptions
      .find((o) => o.buildingId === 'supplyDepot')
      ?.capitalBonusNote?.includes('18.000'),
    'Capital without supplyDepot should explain first-level +18.000 capital bonus'
  );
});

test('detectPlayerSupplyOverflowTransition triggers only when player garrison rises above supplyLimit and pauses computeGameTick without silent troop loss', async () => {
  const owner = mkNation('792', 'IST');
  const ist = mkTerritory('IST', {
    isCapital: true,
    isCoastal: true,
    garrison: 10_000,
    neighbors: ['ANK'],
  });
  const ankBefore = mkTerritory('ANK', {
    garrison: 12_000,
    units: { infantry: 12_000, armor: 0, airDrone: 0 },
    neighbors: ['IST'],
  });
  const ankOverflowed = mkTerritory('ANK', {
    garrison: 55_000,
    units: { infantry: 55_000, armor: 0, airDrone: 0 },
    neighbors: ['IST'],
  });

  // No increase -> no alert
  assert.equal(
    detectPlayerSupplyOverflowTransition({
      prevTerritories: { IST: ist, ANK: ankOverflowed },
      nextTerritories: { IST: ist, ANK: ankOverflowed },
      playerNationId: '792',
      nations: { '792': owner },
      tick: 120,
      gameMode: 'EMPIRES_1440',
    }),
    null
  );

  // Army march arrival pushes garrison over supplyLimit in computeGameTick -> pauses & attaches alert
  const out = computeGameTick({
    tick: 120,
    hour: 18,
    hoursStep: 6,
    speed: 2,
    gameMode: 'EMPIRES_1440',
    playerNationId: '792',
    nations: { '792': owner },
    territories: { IST: ist, ANK: ankBefore },
    relations: {},
    wars: [],
    battles: [],
    movements: [
      {
        id: 'mv_big',
        ownerId: '792',
        fromTerritoryId: 'IST',
        toTerritoryId: 'ANK',
        troops: 43_000,
        units: { infantry: 43_000, armor: 0, airDrone: 0 },
        progress: 99,
        isAttack: false,
      },
    ],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  assert.equal(out.territories.ANK.garrison, 55_000);
  assert.equal(out.shouldPause, true, 'Game must auto-pause when stack exceeds supply limit');
  assert.ok(out.supplyOverflowAlert, 'SupplyOverflowAlert must be emitted');
  assert.equal(out.supplyOverflowAlert.territoryId, 'ANK');
  assert.equal(out.supplyOverflowAlert.currentTroops, 55_000);
  assert.ok(out.supplyOverflowAlert.excessTroops > 0);

  // Weekly supply tick on supplied homeland stack must NOT silently melt soldiers
  const weekly = evaluateWeeklySupplyAndSeasonAttrition({
    territories: out.territories,
    nations: out.nations,
    season: getGameSeason(126, 'EMPIRES_1440'),
    playerNationId: '792',
    wars: [],
    tick: 126,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(weekly.playerTotalLoss, 0);
  assert.equal(weekly.updatedTerritories.ANK.garrison, 55_000);

  // Verify SupplyOverflowBanner renders exact troop count, supply limit, pause badge, and upgradeable buildings
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SupplyOverflowBanner } = await import('../components/hud/SupplyOverflowBanner');
  const html = renderToStaticMarkup(
    React.createElement(SupplyOverflowBanner, {
      alert: out.supplyOverflowAlert,
      onDismiss: () => {},
      onFocusProvince: () => {},
      onOpenConstruction: () => {},
    })
  );
  assert.ok(html.includes('data-testid="supply-overflow-alert"'));
  assert.ok(html.includes('Oyun Duraklatıldı'));
  assert.ok(html.includes('55.000'));
  assert.ok(html.includes(out.supplyOverflowAlert.supplyLimit.toLocaleString('tr-TR')));
  assert.ok(html.includes('İkmal Deposu'));
  assert.ok(html.includes('+14.000 / sv'));
  assert.ok(html.includes('Tahıl Ambarı'));
  assert.ok(html.includes('+9.000 / sv'));
  assert.ok(html.includes('Kışla'));
  assert.ok(html.includes('Kale'));
});
