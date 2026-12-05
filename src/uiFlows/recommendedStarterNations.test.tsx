import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { Window } from 'happy-dom';
import { createRoot } from 'react-dom/client';
import { GAME_MODES } from '../data/world2026Data';
import {
  RECOMMENDED_STARTER_NATIONS_BY_MODE,
  getRecommendedStarterNations,
} from '../data/recommendedStarterNations';
import {
  NationQuickStats,
  RecommendedStarterNationsRow,
} from '../components/modals/RecommendedStarterNationsRow';
import { initializeWorld2026 } from '../engine/worldBuilder';

function ensureDom() {
  if (typeof globalThis.window === 'undefined') {
    const win = new Window({ url: 'https://floda.local/' });
    Object.assign(globalThis, {
      window: win,
      document: win.document,
      HTMLElement: win.HTMLElement,
    });
  }
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
}

test('every scenario mode provides 3 valid starter nations (EASY, MEDIUM, HARD) that exist with provinces on the map', () => {
  for (const mode of GAME_MODES) {
    const picks = getRecommendedStarterNations(mode.id);
    assert.equal(picks.length, 3, `Expected 3 starter nations for ${mode.id}`);
    assert.deepEqual(
      picks.map((p) => p.tier),
      ['EASY', 'MEDIUM', 'HARD'],
      `Starter tiers must be EASY/MEDIUM/HARD for ${mode.id}`
    );

    const world = initializeWorld2026(mode.id);
    const provCount: Record<string, number> = {};
    for (const terr of Object.values(world.territories)) {
      provCount[terr.ownerId] = (provCount[terr.ownerId] || 0) + 1;
    }

    for (const pick of picks) {
      assert.ok(
        world.nations[pick.nationId],
        `Missing nation ${pick.nationId} in ${mode.id}`
      );
      assert.ok(
        (provCount[pick.nationId] || 0) > 0,
        `Starter nation ${pick.nationId} has 0 provinces in ${mode.id}`
      );
      assert.ok(pick.pitchTr.trim().length > 10);
      assert.ok(pick.pitchEn.trim().length > 10);
    }
  }
});

test('RecommendedStarterNationsRow renders all 3 cards, highlights selection, and updates nation on click', () => {
  ensureDom();
  const world = initializeWorld2026('EMPIRES_1440');
  const nationStatsMap: Record<string, NationQuickStats> = {};
  for (const terr of Object.values(world.territories)) {
    const cur = nationStatsMap[terr.ownerId] || {
      provinces: 0,
      totalGarrison: 0,
      totalGdp: 0,
    };
    cur.provinces += 1;
    cur.totalGarrison += terr.garrison;
    cur.totalGdp += terr.baseGdp;
    nationStatsMap[terr.ownerId] = cur;
  }

  let selectedNationId = '792';
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  const renderRow = () => {
    act(() => {
      root.render(
        <RecommendedStarterNationsRow
          selectedMode="EMPIRES_1440"
          selectedNationId={selectedNationId}
          nations={world.nations}
          nationStatsMap={nationStatsMap}
          language="tr"
          onSelectNation={(nextId) => {
            selectedNationId = nextId;
          }}
        />
      );
    });
  };

  renderRow();

  const easyCard = container.querySelector('[data-testid="starter-nation-card-easy"]') as HTMLButtonElement | null;
  const mediumCard = container.querySelector('[data-testid="starter-nation-card-medium"]') as HTMLButtonElement | null;
  const hardCard = container.querySelector('[data-testid="starter-nation-card-hard"]') as HTMLButtonElement | null;

  assert.ok(easyCard && mediumCard && hardCard);
  assert.equal(easyCard.getAttribute('aria-pressed'), 'true');
  assert.equal(mediumCard.getAttribute('aria-pressed'), 'false');

  act(() => {
    hardCard.click();
  });

  const expectedHardId = RECOMMENDED_STARTER_NATIONS_BY_MODE.EMPIRES_1440[2].nationId;
  assert.equal(selectedNationId, expectedHardId);

  renderRow();
  assert.equal(hardCard.getAttribute('aria-pressed'), 'true');
  assert.equal(easyCard.getAttribute('aria-pressed'), 'false');

  act(() => {
    root.unmount();
  });
  container.remove();
});
