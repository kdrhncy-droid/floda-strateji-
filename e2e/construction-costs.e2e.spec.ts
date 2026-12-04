import { expect, test } from '@playwright/test';

test('construction explains one-time cost and upkeep on a short landscape screen', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  const skip = page.getByTestId('skip-boot-splash');
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) {
    await skip.click({ timeout: 2000 }).catch(() => {});
  }
  await page.evaluate(async () => {
    const storePath = '/src/store/useGameStore.ts';
    const { useGameStore } = await import(/* @vite-ignore */ storePath);
    useGameStore.getState().startNewGame();
    useGameStore.getState().setSpeed(0);
  });
  await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible({ timeout: 30000 });
  await page.locator('nav[aria-label="Ana aksiyon şeridi"] button').filter({ hasText: 'İnşaat' }).click();
  const factory = page.getByTestId('construction-item-bld:factory');
  await expect(factory).toContainText('Sv.1:');
  await factory.click();
  const explanation = page.getByTestId('construction-cost-explanation');
  await expect(explanation).toContainText('0,7 A/gün');
  await expect(explanation).toContainText('indirim öncesidir');
  await expect(page.getByTestId('construction-city-list')).toBeVisible();
  const dimensions = await page.getByTestId('construction-city-list').evaluate(el => {
    const box = el.getBoundingClientRect();
    return { height: box.height, bottom: box.bottom };
  });
  expect(dimensions.height).toBeGreaterThan(35);
  expect(dimensions.bottom).toBeLessThanOrEqual(390);
  const firstBuild = page.locator('[data-testid^="construct-city-btn-"]').first();
  await firstBuild.scrollIntoViewIfNeeded();
  await expect(firstBuild).toBeVisible();
  const buttonBox = await firstBuild.boundingBox();
  expect(buttonBox!.y + buttonBox!.height).toBeLessThanOrEqual(390);
});

test('discounted duration shown in city picker matches the queued build', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  const skip = page.getByTestId('skip-boot-splash');
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) await skip.click({ timeout: 2000 }).catch(() => {});
  await page.evaluate(async () => {
    const path = '/src/store/useGameStore.ts';
    const { useGameStore } = await import(/* @vite-ignore */ path);
    useGameStore.getState().startNewGame();
    useGameStore.getState().setSpeed(0);
    const state = useGameStore.getState();
    const id = state.playerNationId;
    const player = state.nations[id];
    const territories = Object.fromEntries(Object.entries(state.territories).map(([tid, value]) => {
      const t = value as typeof state.territories[string];
      return [tid, t.ownerId === id ? { ...t, buildings: { ...t.buildings, school: 0 }, constructionQueue: [] } : t];
    }));
    useGameStore.setState({ nations: { ...state.nations, [id]: { ...player, treasury: 100000, legacyPoints: 10000, unlockedTechs: ['sci_1', 'adm_3b', 'eco_11b'], techAdvantages: { CONSTRUCTION_EFFICIENCY: 5 }, civilizationLegacies: {}, economyInvestmentTier: 0, researchInvestmentTier: 0 } }, territories });
  });
  await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible({ timeout: 30000 });
  await page.locator('nav[aria-label="Ana aksiyon şeridi"] button').filter({ hasText: 'İnşaat' }).click();
  await page.getByTestId('construction-filter-SCIENCE').click();
  const school = page.getByTestId('construction-item-bld:school');
  await expect(school).toContainText('66g');
  await school.click();
  const build = page.locator('[data-testid^="construct-city-btn-"]:not([disabled])').first();
  await build.scrollIntoViewIfNeeded();
  await expect(build.locator('..')).toContainText('66g');
  const id = (await build.getAttribute('data-testid'))!.replace('construct-city-btn-', '');
  await build.click();
  const days = await page.evaluate(async territoryId => {
    const path = '/src/store/useGameStore.ts';
    const { useGameStore } = await import(/* @vite-ignore */ path);
    return useGameStore.getState().territories[territoryId].constructionQueue?.[0]?.totalDays;
  }, id);
  expect(days).toBe(66);
});
