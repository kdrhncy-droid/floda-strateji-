import { expect, test, type Page } from '@playwright/test';

async function startPausedCampaign(page: Page) {
  await page.goto('/');
  const skip = page.getByTestId('skip-boot-splash');
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) await skip.click();
  await page.getByTestId('menu-new-game-btn').click();
  await page.getByTestId('scenario-card-empires_1440').click();
  await page.locator('button[data-start="true"]').first().click();
  await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible({ timeout: 30000 });
  const skipTutorial = page.getByTestId('guided-tutorial-skip-btn');
  if (await skipTutorial.isVisible({ timeout: 1200 }).catch(() => false)) {
    await skipTutorial.click();
  } else {
    const tutorialDone = page.getByRole('button', { name: 'Tamam', exact: true });
    if (await tutorialDone.isVisible({ timeout: 1200 }).catch(() => false)) {
      await tutorialDone.click();
    }
  }
  await page.evaluate(async () => {
    const { useGameStore } = await import(/* @vite-ignore */ '/src/store/useGameStore.ts');
    useGameStore.getState().setSpeed(0);
  });
}

test('short landscape Yönetim & Divan drawer remains within the viewport without HUD overlap', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 667, height: 375 });
  await startPausedCampaign(page);

  for (const viewport of [{ width: 667, height: 375 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await page.getByTestId('hud-player-flag-btn').click();
    const drawerCard = page.getByTestId('command-drawer-government');
    const closeBtn = page.getByTestId('drawer-close-btn');
    await expect(drawerCard).toBeVisible();
    await expect(closeBtn).toBeVisible();
    const box = await drawerCard.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 2);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 2);
    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowX).toBeLessThanOrEqual(2);
    await closeBtn.click();
    await expect(drawerCard).toBeHidden();
  }
  expect(errors).toEqual([]);
});
