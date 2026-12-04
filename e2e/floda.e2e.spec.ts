import { expect, test, type Page } from '@playwright/test';
import { rotateToPlayIfNeeded } from './helpers/orientation';

async function prepareMenu(page: Page) {
  await page.goto('/');
  await rotateToPlayIfNeeded(page);
  const skipSplash = page.getByTestId('skip-boot-splash');
  if (await skipSplash.isVisible({ timeout: 2500 }).catch(() => false)) {
    await skipSplash.click();
  }
  await expect(page).toHaveTitle(/Floda: Çağların Hükümdarı/);
  const menu = page.getByRole('dialog', { name: 'FLODA' });
  await expect(menu.getByText('Çağların Hükümdarı', { exact: true }).locator('visible=true')).toBeVisible();
}

async function enter1440Campaign(page: Page) {
  await prepareMenu(page);
  await page.getByTestId('menu-new-game-btn').click();
  await page.locator('button[data-start="true"]').first().click();
  await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('world-map-container').locator(':scope > canvas')).toBeVisible();
}

test.describe('Floda: Çağların Hükümdarı — Tarayıcı & iPhone E2E Paketi', () => {
  test('1. Ana menü açılışı, marka başlığı ve yatay/dikey taşma kontrolü', async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    await prepareMenu(page);
    await expect(page).toHaveTitle('Floda: Çağların Hükümdarı');

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowX).toBeLessThanOrEqual(2);
    expect(runtimeErrors).toEqual([]);
  });

  test('Bilgi düğmesi güncel sürüm notlarını ve yol haritasını gösterir', async ({ page }) => {
    await prepareMenu(page);
    await expect(page.getByTestId('open-version-info-btn')).toContainText('v1.7.2');
    await page.getByTestId('open-version-info-btn').click();
    const info = page.getByTestId('version-roadmap-modal');
    await expect(info).toBeVisible();
    await expect(info.getByText('Ordu Rotaları, YZ ve Çevrimdışı İyileştirmeleri')).toBeVisible();
    await expect(info.getByText(/Deniz Sevki: Limana giden/)).toBeVisible();
    await expect(info.getByText(/Çevrimdışı Oynanış: Oyun görselleri/)).toBeVisible();
    await info.getByRole('button', { name: /Yol Haritası/i }).click();
    await expect(info.getByText('Denge ve Arayüz İncelemeleri')).toBeVisible();
  });

  test('2. 1440 seferi başlatma, harita canvas çizimi ve üst HUD günlük gelir görünürlüğü', async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    await enter1440Campaign(page);

    const mapCanvas = page.getByTestId('world-map-container').locator(':scope > canvas');
    await expect(mapCanvas).toBeVisible();

    // Daily net gold sub-row (.aoh3-stat-sub) must remain visible even in iPhone Landscape (852x393)
    const subStatVisible = await page.evaluate(() => {
      const el = document.querySelector('.aoh3-stat-sub');
      if (!el) return false;
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
    expect(subStatVisible).toBe(true);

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
      const btn = page
        .locator('nav[aria-label="Ana aksiyon şeridi"] button')
        .filter({ hasText: label })
        .first();
      await btn.click();
      await expect(btn).toHaveAttribute('aria-pressed', 'true');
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
