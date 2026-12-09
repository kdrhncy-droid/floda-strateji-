import test from 'node:test';
import assert from 'node:assert/strict';
import { geoNaturalEarth1 } from 'd3-geo';
import { initializeWorld2026 } from '../engine/worldBuilder';
import { buildClassifiedBorderPaths } from './borderClassifier';

class MockPath2D {
  segs = 0;
  moveTo() {}
  lineTo() {
    this.segs += 1;
  }
}

test('2026 Russia landlocked provinces have zero internal edges misclassified as coastline', () => {
  const prevPath2D = (globalThis as { Path2D?: unknown }).Path2D;
  (globalThis as { Path2D?: unknown }).Path2D = MockPath2D;
  try {
    const world = initializeWorld2026('STANDARD_2026');
    const projection = geoNaturalEarth1().fitExtent(
      [
        [0, 0],
        [2400, 1200],
      ],
      { type: 'FeatureCollection', features: world.features } as never
    );

    const classified = buildClassifiedBorderPaths({
      features: world.features,
      territories: world.territories,
      projection,
      playerNationId: '792',
    });

    // Strictly inland Russian provinces (not on Caspian/Black/Arctic seas)
    // must never emit coastline strokes that stay visible when zoomed out.
    const inlandCheckIds = ['643_TMB', '643_PNZ', '643_CHT', '643_NER', '643_GRZ'];
    for (const id of inlandCheckIds) {
      const terr = world.territories[id];
      assert.ok(terr, `Expected territory ${id} to exist`);
      const entry = classified.get(id) as
        | { internal?: MockPath2D; coastline?: MockPath2D }
        | undefined;
      assert.ok(entry, `Expected classified borders for ${id}`);
      assert.equal(
        entry.coastline?.segs ?? 0,
        0,
        `Inland province ${id} (${terr.name}) should have 0 coastline segments`
      );
      assert.ok(
        (entry.internal?.segs ?? 0) > 0,
        `Inland province ${id} (${terr.name}) should classify shared edges as internal`
      );
    }
  } finally {
    (globalThis as { Path2D?: unknown }).Path2D = prevPath2D;
  }
});
