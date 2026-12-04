import { expect, type Page } from '@playwright/test';

/** Touch portrait is intentionally blocked: assert the prompt, then rotate to play. */
export async function rotateToPlayIfNeeded(page: Page) {
  const rotateScreen = page.getByTestId('rotate-device-screen');
  if (await rotateScreen.isVisible().catch(() => false)) {
    await expect(rotateScreen).toContainText('Telefonunuzu yatay çevirin');
    const viewport = page.viewportSize();
    if (!viewport) throw new Error('Viewport is required for rotation');
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
    await expect(rotateScreen).toBeHidden();
  }
}
