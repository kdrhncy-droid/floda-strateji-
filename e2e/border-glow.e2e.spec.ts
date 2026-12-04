import { expect, test } from '@playwright/test';
import { rotateToPlayIfNeeded } from './helpers/orientation';

test('border glow can be switched off and persists after reload', async ({ page }) => {
  await page.goto('/');
  await rotateToPlayIfNeeded(page);
  const skip = page.getByTestId('skip-boot-splash');
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) {
    await skip.click({ timeout: 2000 }).catch(() => {});
  }
  await page.getByTestId('menu-settings-btn').click();
  await page.getByTestId('settings-tab-graphics').click();
  const glow = page.getByTestId('toggle-border-glow-btn');
  await expect(glow).toHaveAttribute('aria-pressed', 'true');
  await glow.click();
  await expect(glow).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) {
    await skip.click({ timeout: 2000 }).catch(() => {});
  }
  await page.getByTestId('menu-settings-btn').click();
  await page.getByTestId('settings-tab-graphics').click();
  await expect(glow).toHaveAttribute('aria-pressed', 'false');
  await glow.click();
  await expect(glow).toHaveAttribute('aria-pressed', 'true');
});
