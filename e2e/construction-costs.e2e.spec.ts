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
