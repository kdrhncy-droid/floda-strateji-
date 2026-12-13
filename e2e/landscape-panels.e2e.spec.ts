import { expect, test, type Page } from '@playwright/test';

async function startPausedCampaign(page: Page) {
  await page.goto('/');
  const skip = page.getByTestId('skip-boot-splash');
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) await skip.click();
  await page.getByTestId('menu-new-game-btn').click();
  await page.getByTestId('scenario-card-empires_1440').click();
  await page.locator('button[data-start="true"]').first().click();
  await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible({ timeout: 30000 });
  const tutorialDone = page.getByRole('button', { name: 'Tamam', exact: true });
  if (await tutorialDone.isVisible({ timeout: 1500 }).catch(() => false)) await tutorialDone.click();
  await page.evaluate(async () => {
    const { useGameStore } = await import(/* @vite-ignore */ '/src/store/useGameStore.ts');
    useGameStore.getState().setSpeed(0);
  });
}

test('short landscape Yönetim & Divan drawer remains within the viewport', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 667, height: 375 });
  await startPausedCampaign(page);

  for (const viewport of [{ width: 667, height: 375 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await page.getByTestId('hud-player-flag-btn').click();
    const drawer = page.getByTestId('drawer-close-btn');
    await expect(drawer).toBeVisible();
    const panel = drawer.locator('xpath=..');
    const box = await panel.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
    await drawer.click();
  }
  expect(errors).toEqual([]);
});
