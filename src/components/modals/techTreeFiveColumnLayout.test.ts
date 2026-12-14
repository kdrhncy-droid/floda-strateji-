import test from 'node:test';
import assert from 'node:assert/strict';
import type { TechBranch, TechDefinition } from '../../types/game';
import { COMPACT_ZOOM_METRICS, MODAL_ZOOM_METRICS } from './techTreeResponsiveLayout';
import { buildFiveColumnTechTreeLayout, VISUAL_TECH_COLUMN_COUNT } from './techTreeFiveColumnLayout';

const branches: TechBranch[] = ['MILITARY', 'ECONOMY', 'ADMINISTRATION', 'SCIENCE'];
const techs = branches.flatMap((branch) =>
  Array.from({ length: 12 }, (_, index) => [0, 1].map((subRow) => ({
    id: `${branch}_${index + 1}_${subRow}`,
    name: `${branch} ${index + 1} ${subRow}`,
    branch,
    tier: index + 1,
    subRow,
    cost: 100,
    description: '',
    effectLabel: '',
  } as TechDefinition))).flat()
);

for (const viewport of [
  { width: 1536, height: 864, compact: false },
  { width: 844, height: 390, compact: true },
]) {
  test(`five-stage layout keeps 96 techs in bounds at ${viewport.width}×${viewport.height}`, () => {
    const layout = buildFiveColumnTechTreeLayout({
      techs,
      branchOrder: branches,
      totalTierCount: 12,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      isCompact: viewport.compact,
      metrics: viewport.compact ? COMPACT_ZOOM_METRICS[100] : MODAL_ZOOM_METRICS[100],
    });

    assert.equal(VISUAL_TECH_COLUMN_COUNT, 5);
    assert.equal(layout.stages.length, 5);
    assert.equal(layout.nodeMap.size, 96);
    assert.ok(layout.stages[0].top === layout.stages[1].top, 'first pair shares the upper alignment');
    assert.ok(layout.stages[2].top > layout.stages[0].top, 'second pair is staggered lower');
    assert.ok(layout.stages[3].top === layout.stages[2].top, 'second pair shares the lower alignment');
    assert.ok(layout.stages[4].top > layout.stages[0].top && layout.stages[4].top < layout.stages[2].top,
      'fifth step sits in the gap and is independently offset');

    for (const node of layout.nodeMap.values()) {
      assert.ok(node.x >= 0 && node.x + node.w <= layout.totalCanvasW + 1, `${node.tech.id} fits horizontally`);
      assert.ok(node.y >= 0 && node.y + node.h <= layout.totalCanvasH + 1, `${node.tech.id} fits vertically`);
    }
  });
}

test('125% zoom expands stage spacing and keeps all tech cards reachable by horizontal pan', () => {
  const layout = buildFiveColumnTechTreeLayout({
    techs,
    branchOrder: branches,
    totalTierCount: 12,
    viewportWidth: 844,
    viewportHeight: 390,
    isCompact: true,
    metrics: COMPACT_ZOOM_METRICS[125],
  });

  assert.ok(layout.totalCanvasW > 844 - 16, 'zoomed tree extends beyond viewport for pan access');
  for (const node of layout.nodeMap.values()) {
    assert.ok(node.x + node.w <= layout.totalCanvasW + 1);
  }
});
