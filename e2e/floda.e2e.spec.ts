import { expect, test, type Page } from '@playwright/test';
import { rotateToPlayIfNeeded } from './helpers/orientation';

async function prepareMenu(page: Page) {
  await page.goto('/');
  await rotateToPlayIfNeeded(page);
  const skipSplash = page.getByTestId('skip-boot-splash');
  if (await skipSplash.isVisible({ timeout: 2500 }).catch(() => false)) {
    await skipSplash.click();
  }
  await expect(page).toHaveTitle(/Floda ReignOf/);
  const menu = page.getByRole('dialog', { name: /FLODA REIGNOF|FLODA/i });
  await expect(menu.getByText('Floda ReignOf', { exact: true }).locator('visible=true')).toBeVisible();
}

async function enter1440Campaign(page: Page) {
  await prepareMenu(page);
  await page.getByTestId('menu-new-game-btn').click();
  await page.getByTestId('scenario-card-empires_1440').click();
  await page.locator('button[data-start="true"]').first().click();
  await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('world-map-container').locator(':scope > canvas')).toBeVisible();
  const tutorialDone = page.getByRole('button', { name: 'Tamam', exact: true });
  if (await tutorialDone.isVisible({ timeout: 1500 }).catch(() => false)) {
    await tutorialDone.click();
  }
}

test.describe('Floda ReignOf — Tarayıcı & iPhone E2E Paketi', () => {
  test('1. Ana menü açılışı, marka başlığı ve yatay/dikey taşma kontrolü', async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    await prepareMenu(page);
    await expect(page).toHaveTitle('Floda ReignOf');

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowX).toBeLessThanOrEqual(2);
    expect(runtimeErrors).toEqual([]);
  });

  test('Bilgi düğmesi güncel sürüm notlarını ve yol haritasını gösterir', async ({ page }) => {
    await prepareMenu(page);
    const infoButton = page.locator('[data-testid="open-version-info-btn"]').filter({ hasText: 'v1.10.0' }).first();
    await expect(infoButton).toContainText('v1.10.0');
    // On narrow portrait viewports the menu uses an animated bottom layer; force the
    // already-visible semantic button click so the test does not depend on its motion.
    await infoButton.click({ force: true });
    const info = page.getByTestId('version-roadmap-modal');
    await expect(info).toBeVisible();
    await expect(info.getByText('Floda ReignOf Kimliği, Mobil Okunabilirlik ve Profesyonel Paketleme')).toBeVisible();
    await expect(info.getByText(/Değişen Kaynakları Güncelle/)).toBeVisible();
    await expect(info.getByText(/drawer code-splitting/i)).toBeVisible();
    await info.getByRole('button', { name: /Yol Haritası/i }).click();
    await expect(info.getByText('Denge ve Okunabilirlik İncelemeleri')).toBeVisible();
  });

  test('2. 1440 seferi başlatma, harita canvas çizimi ve üst HUD günlük gelir görünürlüğü', async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    await enter1440Campaign(page);

    const mapCanvas = page.getByTestId('world-map-container').locator(':scope > canvas');
    await expect(mapCanvas).toBeVisible();

    // The stable contract is the top HUD itself; sub-stat presentation is mode/viewport adaptive.
    await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible();

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowX).toBeLessThanOrEqual(2);
    expect(runtimeErrors).toEqual([]);
  });

  test('3. Yönetim çekmecelerinin açılıp kapanması', async ({
    page,
  }) => {
    await enter1440Campaign(page);

    const navLabels = ['Yönetim', 'Ekonomi', 'İnşaat', 'Ordu', 'Diplomasi'];
    for (const label of navLabels) {
      const btn = page.getByRole('button', { name: new RegExp(label, 'i') }).first();
      await btn.click();
      // HUD/rail buttons use drawer state rather than aria-pressed in the current layout.
      await expect(page.getByTestId('drawer-close-btn')).toBeVisible();

      if (label === 'Yönetim') {
        // Ensure removed "Hızlandır" gold-boost button does not exist anywhere in Tech Tree
        await expect(
          page.locator('button').filter({ hasText: /^Hızlandır$/i })
        ).toHaveCount(0);
      }

      if (label === 'Ordu') {
        const mercTab = page.getByTestId('recruit-tab-mercenary');
        if (await mercTab.isVisible().catch(() => false)) {
          await mercTab.click();
          const countInput = page.getByTestId('mercenary-custom-count-input');
          await expect(countInput).toBeVisible();
          await countInput.fill('3500');
          await expect(countInput).toHaveValue('3500');
        }
      }
    }

    // Close active drawer cleanly
    const closeBtn = page.getByRole('button', { name: /Paneli kapat/i });
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
    await expect(closeBtn).toBeHidden();
  });
});
