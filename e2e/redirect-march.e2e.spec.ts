import { expect, test } from '@playwright/test';
import type { Territory } from '../src/types/game';
import { rotateToPlayIfNeeded } from './helpers/orientation';

test('march redirect through the real store and simulation preserves soldiers in Chromium', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const mocks = '/src/testHelpers/mockWorldFactories.ts';
    const storePath = '/src/store/useGameStore.ts';
    const tickPath = '/src/engine/tickEngine.ts';
    const { mkFaz3Nation, mkFaz3Territory } = await import(/* @vite-ignore */ mocks);
    const { useGameStore } = await import(/* @vite-ignore */ storePath);
    const { computeGameTick } = await import(/* @vite-ignore */ tickPath);
    const city = (id: string, neighbors: string[]) => mkFaz3Territory(id, { ownerId: 'A', coreOwnerId: 'A', garrison: 0, neighbors });
    const territories = { X: city('X', ['Y']), Y: city('Y', ['X', 'Z']), Z: city('Z', ['Y']) };
    const nations = { A: mkFaz3Nation('A', { capitalTerritoryId: 'X' }) };
    const movement = { id: 'm', ownerId: 'A', fromTerritoryId: 'X', toTerritoryId: 'Y', troops: 4000, units: { infantry: 3000, armor: 1000, airDrone: 0 }, progress: 99, isAttack: false };
    useGameStore.setState({ playerNationId: 'A', nations, territories, movements: [movement], wars: [], relations: {}, navalFleets: [] });
    useGameStore.getState().redirectMarchingArmy('m', 'Z');
    const state = useGameStore.getState();
    const tick = computeGameTick({ tick: 10, hour: 1, hoursStep: 4, speed: 1, gameMode: 'STANDARD_2026', playerNationId: 'A', nations, territories, relations: {}, wars: [], battles: [], movements: state.movements, seaArmies: [], newsEvents: [], diplomaticEnvoys: [], settings: state.settings });
    const next = tick.movements.find((m: {id: string}) => m.id === 'm');
    return { route: state.movements[0].routeQueue, progress: state.movements[0].progress, nextTo: next?.toTerritoryId, troops: next?.troops, infantry: next?.units.infantry, armor: next?.units.armor };
  });
  expect(result).toEqual({ route: ['Z'], progress: 99, nextTo: 'Z', troops: 4000, infantry: 3000, armor: 1000 });
});

for (const isNaval of [false, true]) {
test(`player redirects a ${isNaval ? 'naval landing' : 'land march'} on the map`, async ({ page, isMobile }) => {
  await page.goto('/');
  await rotateToPlayIfNeeded(page);
  const skip = page.getByTestId('skip-boot-splash');
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) await skip.click();
  const info = await page.evaluate(async () => {
    const storePath = '/src/store/useGameStore.ts';
    const { useGameStore } = await import(/* @vite-ignore */ storePath);
    useGameStore.getState().startNewGame();
    useGameStore.getState().setSpeed(0);
    return { player: useGameStore.getState().playerNationId };
  });
  const guide = page.getByRole('button', { name: 'Rehberi kapat' });
  if (await guide.isVisible().catch(() => false)) await guide.click();
  const canvas = page.getByTestId('world-map-container').locator('canvas').first();
  await expect(canvas).toBeVisible({ timeout: 30000 });
  const zoom = page.getByTestId('aoh3-minimap-hud').getByRole('button', { name: 'Haritayı yakınlaştır' });
  await expect(zoom).toBeVisible();
  for (let i = 0; i < 3; i++) await zoom.click();
  const coords = await page.evaluate(async ({ player, isNaval }) => {
    const storePath = '/src/store/useGameStore.ts';
    const geoPath = '/node_modules/.vite/deps/d3-geo.js';
    const spatialPath = '/src/map/spatialIndex.ts';
    const pathPath = '/src/engine/pathfindingEngine.ts';
    const { useGameStore } = await import(/* @vite-ignore */ storePath);
    const { geoNaturalEarth1 } = await import(/* @vite-ignore */ geoPath);
    const { getBaseProjectionScale } = await import(/* @vite-ignore */ spatialPath);
    const { findArmyRouteAStar } = await import(/* @vite-ignore */ pathPath);
    const s = useGameStore.getState();
    const cap = s.territories[s.nations[player].capitalTerritoryId];
    const el = document.querySelector('[data-testid="world-map-container"]')!;
    const rect = el.getBoundingClientRect();
    const projection = geoNaturalEarth1().scale(getBaseProjectionScale(rect.width, rect.height)).translate([rect.width / 2, rect.height / 2]);
    const point = projection(cap.centroid);
    const k = 2.45 * 1.25 ** 3;
    const transform = { k, x: rect.width / 2 - point[0] * k, y: rect.height / 2 - point[1] * k };
    const toScreen = (coords: [number, number]) => { const p = projection(coords); return { x: rect.left + p[0] * transform.k + transform.x, y: rect.top + p[1] * transform.k + transform.y }; };
    const start = toScreen(cap.centroid);
    const candidates = Object.values(s.territories as Record<string, Territory>).filter((t) => {
      const pt = toScreen(t.centroid);
      return t.ownerId === player && t.id !== cap.id && Math.hypot(pt.x - start.x, pt.y - start.y) > 85 && pt.x > 100 && pt.x < rect.right - 100 && pt.y > 120 && pt.y < rect.bottom - 160 && findArmyRouteAStar({ fromId: cap.id, toId: t.id, moverNationId: player, territories: s.territories, nations: s.nations, relations: s.relations, wars: s.wars, navalFleets: s.navalFleets, allowTargetWarDeclaration: false }).reachable;
    });
    if (!candidates.length) throw new Error('No visible reachable destination');
    const target = candidates[0];
    useGameStore.setState({ movements: [{ id: 'browser-march', ownerId: player, fromTerritoryId: cap.id, toTerritoryId: cap.id, fromCoords: cap.centroid, toCoords: cap.centroid, troops: 4000, units: { infantry: 3000, armor: 1000, airDrone: 0 }, progress: 35, isAttack: false, ...(isNaval ? { isNaval: true, expeditionWaypoints: [] } : {}) }] });
    return { start, end: toScreen(target.centroid), targetId: target.id, currentStopId: cap.id };
  }, { player: info.player, isNaval });
  if (isMobile) await page.touchscreen.tap(coords.start.x, coords.start.y);
  else await page.mouse.click(coords.start.x, coords.start.y);
  await expect(page.getByTestId('army-hud-redirect-btn')).toBeVisible();
  await page.getByTestId('army-hud-redirect-btn').click();
  if (isMobile) await page.touchscreen.tap(coords.end.x, coords.end.y);
  else await page.mouse.click(coords.end.x, coords.end.y);
  const result = await page.evaluate(async () => {
    const path = '/src/store/useGameStore.ts';
    const { useGameStore } = await import(/* @vite-ignore */ path);
    return useGameStore.getState().movements.find((m: { id: string }) => m.id === 'browser-march');
  });
  expect(result.finalDestinationId).toBe(coords.targetId);
  expect(result.progress).toBe(35);
  expect(result.troops).toBe(4000);

  // Right-click is desktop-only; mobile uses the explicit target-selection button.
  if (isMobile) return;
  await page.mouse.click(coords.start.x, coords.start.y, { button: 'right' });
  const afterRightClick = await page.evaluate(async () => {
    const path = '/src/store/useGameStore.ts';
    const { useGameStore } = await import(/* @vite-ignore */ path);
    return useGameStore.getState().movements.find((m: { id: string }) => m.id === 'browser-march');
  });
  expect(afterRightClick.finalDestinationId).toBe(coords.currentStopId);
  expect(afterRightClick.routeQueue).toEqual([]);
  expect(afterRightClick.progress).toBe(35);
});

}
