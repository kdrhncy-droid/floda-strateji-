import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';

function ensureTestEnv() {
  const g = globalThis as Record<string, unknown>;
  if (g.__flodaWinterHudTestReady) return;
  const regHooks = (
    nodeModule as unknown as {
      registerHooks?: (hooks: {
        load: (
          url: string,
          context: unknown,
          nextLoad: (u: string, c: unknown) => unknown
        ) => unknown;
      }) => void;
    }
  ).registerHooks;
  if (regHooks) {
    regHooks({
      load(url, context, nextLoad) {
        if (
          /\.(?:jpg|jpeg|png|webp|gif|svg|mp3|ogg|wav|css)(?:\?.*)?$/i.test(
            url
          )
        ) {
          return {
            format: 'module',
            shortCircuit: true,
            source: `export default ${JSON.stringify(url)};`,
          };
        }
        return nextLoad(url, context);
      },
    });
  }

  if (!g.window) {
    const win = new Window({
      url: 'http://localhost:3000/',
      width: 852,
      height: 393,
    });
    g.window = win;
    g.document = win.document;
    g.HTMLElement = win.HTMLElement;
    Object.defineProperty(g, 'navigator', {
      value: win.navigator,
      configurable: true,
    });
    g.IS_REACT_ACT_ENVIRONMENT = true;
  } else {
    g.IS_REACT_ACT_ENVIRONMENT = true;
  }
  g.__flodaWinterHudTestReady = true;
}

ensureTestEnv();

test('28-portrait oil-painted advisor gallery provides unique faces and excludes active ruler portrait', async () => {
  const { ADVISOR_PORTRAIT_GALLERY, resolveAdvisorPortraitAsset } =
    await import('../components/common/advisorPortraitArtwork');
  const { generateAdvisorCandidates } = await import('./courtAdvisorsEngine');
  const { useGameStore } = await import('../store/useGameStore');

  assert.equal(ADVISOR_PORTRAIT_GALLERY.length, 28);
  const uniqueIds = new Set(ADVISOR_PORTRAIT_GALLERY.map((p) => p.id));
  assert.equal(uniqueIds.size, 28);

  const state = useGameStore.getState();
  const playerId = state.playerNationId || Object.keys(state.nations)[0];
  const playerNat = state.nations[playerId];
  const cands = generateAdvisorCandidates({
    nation: playerNat,
    slot: 'ADMINISTRATIVE',
    tick: 30,
    gameMode: 'EMPIRES_1440',
    refreshIndex: 0,
  });
  assert.equal(cands.length, 3);
  const variants = new Set(cands.map((c) => c.portraitVariant));
  assert.equal(variants.size, 3);

  const excludedSrc = ADVISOR_PORTRAIT_GALLERY[0].src;
  for (const c of cands) {
    const art = resolveAdvisorPortraitAsset({
      advisorId: c.id,
      slot: 'ADMINISTRATIVE',
      portraitVariant: c.portraitVariant,
      culture: playerNat.primaryCulture,
      religion: playerNat.stateReligion,
      gameMode: 'EMPIRES_1440',
      excludeSrc: excludedSrc,
    });
    assert.ok(art.src);
    assert.notEqual(art.src, excludedSrc);
  }
});

test('Topographic AoH3 mountain-chain & winter snow intensity covers Anatolia, Caucasus & Alps while sparing Sahara', async () => {
  const { getSnowfallIntensityAtCoords } = await import(
    '../map/snowEffectRenderer'
  );
  const { computeProvinceSnowOverlayOpacity } = await import(
    './seasonalWeatherEngine'
  );
  const { useGameStore } = await import('../store/useGameStore');

  const erzurumJan = getSnowfallIntensityAtCoords(
    41.27,
    39.9,
    10,
    'EMPIRES_1440'
  );
  const caucasusJan = getSnowfallIntensityAtCoords(
    44.5,
    42.6,
    10,
    'EMPIRES_1440'
  );
  const alpsJan = getSnowfallIntensityAtCoords(
    10.5,
    46.7,
    10,
    'EMPIRES_1440'
  );
  const saharaJan = getSnowfallIntensityAtCoords(
    10.0,
    23.0,
    10,
    'EMPIRES_1440'
  );

  assert.ok(erzurumJan > 0.5);
  assert.ok(caucasusJan > 0.65);
  assert.ok(alpsJan > 0.55);
  assert.equal(saharaJan, 0);

  const state = useGameStore.getState();
  const sampleTerr = Object.values(state.territories)[0];
  const mountainAlpha = computeProvinceSnowOverlayOpacity({
    territory: {
      ...sampleTerr,
      centroid: [41.27, 39.9],
      terrain: 'DAGLIK',
    },
    tick: 10,
    gameMode: 'EMPIRES_1440',
    zoomK: 1.2,
  });
  assert.ok(mountainAlpha.fillAlpha > 0.1);
});

test('AoH3StatEmblemStrip renders visual emblems + numbers only and reveals stat name on tap/click', async () => {
  const { AoH3StatEmblemStrip } = await import(
    '../components/common/AoH3StatEmblemStrip'
  );
  const { computeNationRegimentStats } = await import('./simulationEngine');
  const { useGameStore } = await import('../store/useGameStore');

  const state = useGameStore.getState();
  const playerId = state.playerNationId || Object.keys(state.nations)[0];
  const reg = computeNationRegimentStats(
    state.nations[playerId],
    state.territories,
    42_000
  );
  assert.equal(reg.currentRegiments, 42);
  assert.ok(reg.regimentLimit >= 50);

  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);

  await act(async () => {
    root.render(
      React.createElement(AoH3StatEmblemStrip, {
        compact: true,
        items: [
          {
            key: 'provinces',
            emblemId: 'nav_province',
            shortValue: '56',
            label: 'Eyalet Sayısı',
            detail: '56 Toprak · Başkent: Konstantiniyye',
          },
          {
            key: 'regiments',
            emblemId: 'army',
            shortValue: `${reg.currentRegiments}/${reg.regimentLimit}`,
            label: 'Alay Sınırı',
            detail: `${reg.currentRegiments} / ${reg.regimentLimit} Alay`,
          },
        ],
      })
    );
  });

  // Before clicking, the label name plaque is hidden (only visual icons + numbers underneath!)
  assert.equal(
    host.querySelector('[data-testid="aoh3-stat-emblem-tooltip"]'),
    null
  );
  const provBtn = host.querySelector(
    '[data-testid="emblem-stat-provinces"]'
  ) as HTMLButtonElement | null;
  assert.ok(provBtn);
  assert.equal(provBtn.textContent?.trim(), '56');

  // Clicking the visual emblem reveals its Turkish name & breakdown
  await act(async () => {
    provBtn.click();
  });
  const tooltip = host.querySelector(
    '[data-testid="aoh3-stat-emblem-tooltip"]'
  );
  assert.ok(tooltip);
  assert.ok(tooltip.textContent?.includes('Eyalet Sayısı'));
  assert.ok(tooltip.textContent?.includes('56 Toprak'));

  await act(async () => {
    root.unmount();
  });
  host.remove();
});

test('Foreign AI internal rebellions do not pollute player newsEvents', async () => {
  const { computeGameTick } = await import('./tickEngine');
  const { DEFAULT_GAME_SETTINGS } = await import('./gameSettings');
  const { useGameStore } = await import('../store/useGameStore');

  const state = useGameStore.getState();
  const playerId = state.playerNationId || Object.keys(state.nations)[0];
  const nations = structuredClone(state.nations);
  const territories = structuredClone(state.territories);

  const foreignTerr = Object.values(territories).find(
    (t) => t.ownerId !== playerId && Boolean(nations[t.ownerId])
  );
  assert.ok(foreignTerr);

  territories[foreignTerr.id] = {
    ...foreignTerr,
    assimilation: 0,
    unrest: 99,
    garrison: 100,
  };

  const res = computeGameTick({
    tick: 6,
    hoursStep: 24,
    speed: 1,
    gameMode: state.gameMode,
    playerNationId: playerId,
    nations,
    territories,
    relations: structuredClone(state.relations),
    wars: structuredClone(state.wars),
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
    worldSeed: 1440,
  });

  const foreignRebelNews = res.newsEvents.filter(
    (n) =>
      n.title.includes(foreignTerr.name) &&
      (n.title.includes('İSYAN') || n.title.includes('İsyanı'))
  );
  assert.equal(foreignRebelNews.length, 0);
});

test('computeNationRegimentStats scales directly with owned territory count, population, and manpower', async () => {
  const { computeNationRegimentStats } = await import('./simulationEngine');
  const { useGameStore } = await import('../store/useGameStore');

  const state = useGameStore.getState();
  const playerId = state.playerNationId || Object.keys(state.nations)[0];
  const baseNation = state.nations[playerId];
  const playerTerrs = Object.values(state.territories).filter(
    (t) => t.ownerId === playerId && !t.isOccupied && !t.rebelHeld
  );
  assert.ok(playerTerrs.length >= 3);

  const oneProvinceStats = computeNationRegimentStats(
    { ...baseNation, manpower: 8_000 },
    [playerTerrs[0]],
    10_000
  );
  const moreTerritoriesStats = computeNationRegimentStats(
    { ...baseNation, manpower: 8_000 },
    playerTerrs.slice(0, 3),
    10_000
  );
  const higherPopStats = computeNationRegimentStats(
    { ...baseNation, manpower: 8_000 },
    playerTerrs.slice(0, 3).map((t) => ({
      ...t,
      population: (t.population || 300) + 1_500,
    })),
    10_000
  );
  const higherManpowerStats = computeNationRegimentStats(
    { ...baseNation, manpower: 65_000 },
    playerTerrs.slice(0, 3).map((t) => ({
      ...t,
      population: (t.population || 300) + 1_500,
    })),
    10_000
  );

  assert.equal(oneProvinceStats.ownedTerritoryCount, 1);
  assert.equal(moreTerritoriesStats.ownedTerritoryCount, 3);
  assert.ok(
    moreTerritoriesStats.regimentLimit > oneProvinceStats.regimentLimit,
    'Adding owned territories must raise regimentLimit'
  );
  assert.ok(
    higherPopStats.regimentLimit > moreTerritoriesStats.regimentLimit,
    'Increasing province population must raise regimentLimit'
  );
  assert.ok(
    higherManpowerStats.regimentLimit > higherPopStats.regimentLimit,
    'Increasing national manpower must raise regimentLimit'
  );
});

