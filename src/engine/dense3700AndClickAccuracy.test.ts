import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import RBush from 'rbush';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { initializeWorld2026 } from './worldBuilder';
import {
  hitTestTerritoryAtPoint,
  type MapGeometryCache,
  type SpatialFeatureItem,
} from '../map/spatialIndex';
import type { GameModeId } from '../types/game';

const ALL_SCENARIOS: GameModeId[] = [
  'STANDARD_2026',
  'EMPIRES_1440',
  'EMPIRES_1512',
  'EMPIRES_1683',
  'SICK_MAN_1876',
  'WW2_1934',
];

describe('3700-band provinces, 2026 leaders, portraits & click hit-testing', () => {
  const state2026 = initializeWorld2026('STANDARD_2026');

  it('reaches the rebalanced 3,498-province geometry across all 6 scenarios with zero empty names', () => {
    const counts: Record<string, number> = {};
    for (const mode of ALL_SCENARIOS) {
      const state = mode === 'STANDARD_2026' ? state2026 : initializeWorld2026(mode);
      const provs = Object.values(state.territories);
      counts[mode] = provs.length;
      assert.ok(
        provs.length >= 3490 && provs.length <= 3505,
        `${mode} province count ${provs.length} outside [3490, 3505]`
      );
      const unnamed = provs.filter((t) => !t.name || t.name.trim().length < 2);
      assert.equal(unnamed.length, 0, `${mode} has unnamed provinces`);
    }
    assert.equal(
      new Set(Object.values(counts)).size,
      1,
      `All 6 scenarios should share identical province geometry count, got ${JSON.stringify(counts)}`
    );
  });

  it('expands Iran, Germany, France, Italy, Spain & all 11 Balkans with zero duplicate city names inside any country', () => {
    const byOwner = new Map<string, string[]>();
    for (const t of Object.values(state2026.territories)) {
      const list = byOwner.get(t.ownerId) || [];
      list.push(t.name.trim());
      byOwner.set(t.ownerId, list);
    }

    const expectedMin: Record<string, number> = {
      '364': 60,  // İran (rebalanced from 106 -> 65)
      '276': 60,  // Almanya (130 -> 64)
      '250': 64,  // Fransa (136 -> 68)
      '380': 58,  // İtalya (124 -> 62)
      '724': 56,  // İspanya (125 -> 60)
      '300': 30,  // Yunanistan (76 -> 35)
      '642': 28,  // Romanya (70 -> 32)
      '100': 16,  // Bulgaristan (48 -> 20)
      '688': 14,  // Sırbistan (42 -> 17)
      '191': 12,  // Hırvatistan (38 -> 16)
      '070': 10,  // Bosna-Hersek (32 -> 14)
      '008': 8,   // Arnavutluk (22 -> 10)
      '807': 6,   // Kuzey Makedonya (18 -> 8)
      '499': 5,   // Karadağ (14 -> 6)
      '90174': 3, // Kosova (10 -> 4)
      '705': 5,   // Slovenya (16 -> 7)
    };

    for (const [countryId, minCount] of Object.entries(expectedMin)) {
      const names = byOwner.get(countryId) || [];
      assert.ok(
        names.length >= minCount,
        `Country ${countryId} expected >= ${minCount} provinces, got ${names.length}`
      );
    }

    const duplicates: string[] = [];
    for (const [countryId, names] of byOwner.entries()) {
      const seen = new Set<string>();
      for (const n of names) {
        const key = n.toLocaleLowerCase('tr');
        if (seen.has(key)) {
          duplicates.push(`${countryId}:${n}`);
        }
        seen.add(key);
      }
    }
    assert.deepEqual(
      duplicates,
      [],
      `Duplicate city names within the same country: ${duplicates.join(', ')}`
    );
  });

  it('assigns accurate 2026 world leader names and titles without title overrides', () => {
    const checks: Array<[string, string, string]> = [
      ['792', 'Recep Tayyip Erdoğan', 'Cumhurbaşkanı'],
      ['840', 'Donald Trump', 'Başkan'],
      ['643', 'Vladimir Putin', 'Devlet Başkanı'],
      ['156', 'Şi Cinping', 'Devlet Başkanı'],
      ['276', 'Friedrich Merz', 'Şansölye'],
      ['250', 'Emmanuel Macron', 'Cumhurbaşkanı'],
      ['380', 'Giorgia Meloni', 'Başbakan'],
      ['724', 'Pedro Sánchez', 'Başbakan'],
      ['826', 'Keir Starmer', 'Başbakan'],
      ['364', 'Mesud Pezeşkiyan', 'Cumhurbaşkanı'],
      ['300', 'Kiryakos Miçotakis', 'Başbakan'],
      ['688', 'Aleksandar Vučić', 'Cumhurbaşkanı'],
      ['191', 'Zoran Milanović', 'Cumhurbaşkanı'],
      ['008', 'Edi Rama', 'Başbakan'],
      ['705', 'Nataša Pirc Musar', 'Cumhurbaşkanı'],
      ['031', 'İlham Aliyev', 'Cumhurbaşkanı'],
    ];

    for (const [nationId, expectedName, expectedTitle] of checks) {
      const nation = state2026.nations[nationId];
      assert.ok(nation && nation.ruler, `Missing nation/ruler for ${nationId}`);
      assert.equal(nation.ruler.name, expectedName, `${nationId} ruler name mismatch`);
      assert.equal(nation.ruler.title, expectedTitle, `${nationId} ruler title mismatch`);
    }
  });

  it('resolves non-null regional ruler portraits for 2026 & Pre-Columbian Americas, plus scenario banners', async () => {
    const nodeModule = await import('node:module');
    const regHooks = (
      nodeModule as unknown as {
        registerHooks?: (hooks: {
          load: (url: string, ctx: unknown, next: (u: string, c: unknown) => unknown) => unknown;
        }) => void;
      }
    ).registerHooks;
    regHooks?.({
      load(url, ctx, next) {
        if (/\.(?:jpg|jpeg|png|webp|svg|css)(?:\?.*)?$/i.test(url)) {
          return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(url)};` };
        }
        return next(url, ctx);
      },
    });

    const { getRulerPortraitAsset } = await import('../components/common/rulerPortraitArtwork');
    const { EXTRA_PORTRAIT_ASSETS } = await import('../components/common/modern2026PortraitResolver');

    const sampleTags = ['792', '276', '250', '643', '156', '840', '364', '300'];
    const srcs = new Set<string>();
    for (const id of sampleTags) {
      const nation = state2026.nations[id];
      const portrait = getRulerPortraitAsset({
        nationId: nation.id,
        dynastyName: nation.ruler?.dynastyName,
        rulerName: nation.ruler?.name,
        rulerTitle: nation.ruler?.title,
        isElected: nation.ruler?.isElected,
        primaryCulture: nation.primaryCulture,
        stateReligion: nation.stateReligion,
        ideology: nation.ideology,
        gameMode: 'STANDARD_2026',
      });
      assert.ok(portrait && portrait.src, `2026 portrait missing for ${id}`);
      srcs.add(portrait.src);
    }
    assert.ok(srcs.size >= 4, `Expected >= 4 distinct regional 2026 portraits, got ${srcs.size}`);

    const state1440 = initializeWorld2026('EMPIRES_1440');
    const indigenous = Object.values(state1440.nations).find(
      (n) => n.stateReligion === 'INDIGENOUS_AMERICAN'
    );
    assert.ok(indigenous, 'Expected at least one indigenous American nation in 1440');
    const indigenousPortrait = getRulerPortraitAsset({
      nationId: indigenous.id,
      dynastyName: indigenous.ruler?.dynastyName,
      rulerName: indigenous.ruler?.name,
      rulerTitle: indigenous.ruler?.title,
      isElected: indigenous.ruler?.isElected,
      primaryCulture: indigenous.primaryCulture,
      stateReligion: indigenous.stateReligion,
      ideology: indigenous.ideology,
      gameMode: 'EMPIRES_1440',
    });
    assert.ok(indigenousPortrait && indigenousPortrait.src, 'Missing indigenous ruler portrait');
    assert.ok(Object.keys(EXTRA_PORTRAIT_ASSETS).length >= 5, 'Expected >= 5 modern/Americas portrait assets');
  });

  it('hit-tests dense subdivided provinces accurately at their projected interior points', () => {
    const width = 1280;
    const height = 720;
    const projection = geoNaturalEarth1().fitExtent(
      [
        [18, 28],
        [width - 18, height - 22],
      ],
      { type: 'Sphere' }
    );
    const pathGen = geoPath(projection);
    const spatialTree = new RBush<SpatialFeatureItem>();
    const items: SpatialFeatureItem[] = [];
    const featureWorldBounds: Record<string, { width: number; height: number; area?: number }> = {};

    for (const feat of state2026.features) {
      const bounds = pathGen.bounds(feat);
      if (!bounds || !Number.isFinite(bounds[0][0]) || !Number.isFinite(bounds[1][0])) continue;
      const w = Math.abs(bounds[1][0] - bounds[0][0]);
      const h = Math.abs(bounds[1][1] - bounds[0][1]);
      const area = pathGen.area(feat);
      const safeArea = Number.isFinite(area) && area > 0 ? area : w * h * 0.6;
      featureWorldBounds[feat.id] = { width: w, height: h, area: safeArea };
      items.push({
        minX: bounds[0][0],
        minY: bounds[0][1],
        maxX: bounds[1][0],
        maxY: bounds[1][1],
        id: feat.id,
        feature: feat,
        area: safeArea,
      });
    }
    spatialTree.load(items);

    const cache: MapGeometryCache = {
      dimsKey: `${width}x${height}`,
      paths: {},
      landUnionPath: null,
      spherePath: null,
      graticulePath: null,
      spatialTree,
      featureWorldBounds,
    };

    const targetCountries = new Set(['364', '276', '250', '380', '724', '300', '642', '100', '688', '792']);
    let tested = 0;
    let exactHits = 0;

    for (const feat of state2026.features) {
      const terr = state2026.territories[feat.id];
      if (!terr || !targetCountries.has(terr.ownerId)) continue;
      const projected = projection(terr.centroid);
      if (!projected) continue;
      const coords = projection.invert?.(projected);
      if (!coords) continue;

      tested++;
      const hitId = hitTestTerritoryAtPoint({
        cache,
        features: state2026.features,
        territories: state2026.territories,
        projection,
        mapX: projected[0],
        mapY: projected[1],
        coords,
        zoomK: 4,
        allowProximityFallback: false,
      });
      if (hitId === terr.id) {
        exactHits++;
      } else {
        // Check projected polygon centroid via d3 geoPath.centroid for concave coastal shapes
        const pc = pathGen.centroid(feat);
        const pcCoords = Number.isFinite(pc[0]) ? projection.invert?.(pc) : null;
        if (pcCoords) {
          const hit2 = hitTestTerritoryAtPoint({
            cache,
            features: state2026.features,
            territories: state2026.territories,
            projection,
            mapX: pc[0],
            mapY: pc[1],
            coords: pcCoords,
            zoomK: 4,
            allowProximityFallback: false,
          });
          if (hit2 === terr.id) exactHits++;
        }
      }
    }

    assert.ok(tested >= 500, `Expected >= 500 dense provinces tested, got ${tested}`);
    const accuracy = exactHits / tested;
    assert.ok(
      accuracy >= 0.99,
      `Hit-test accuracy ${(accuracy * 100).toFixed(2)}% (${exactHits}/${tested}) must be >= 99%`
    );
  });
});
