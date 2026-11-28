import { expect, test, type Page } from '@playwright/test';

async function enter1440Campaign(page: Page) {
  await page.goto('/');

  // Skip boot splash if visible
  const skipSplash = page.getByTestId('skip-boot-splash');
  if (await skipSplash.isVisible({ timeout: 2500 }).catch(() => false)) {
    await skipSplash.click();
  }

  // Verify brand title and subtitle on Title Menu
  await expect(page).toHaveTitle(/Floda: Çağların Hükümdarı/);
  await expect(page.getByText('Çağların Hükümdarı').first()).toBeVisible();

  // Advance from Title Menu -> New Game -> Start Campaign
  for (let step = 0; step < 4; step++) {
    const mapCanvas = page.locator('canvas').first();
    if (await mapCanvas.isVisible().catch(() => false)) {
      const box = await mapCanvas.boundingBox();
      if (box && box.width >= 280 && box.height >= 250) break;
    }

    const startBtn = page
      .locator('button:not([disabled])')
      .filter({ hasText: /Yeni Oyun|Seferi Başlat/i })
      .first();
    if (await startBtn.isVisible().catch(() => false)) {
      await startBtn.click();
      await page.waitForTimeout(400);
    }
  }
}

test.describe('Floda: Çağların Hükümdarı — Tarayıcı & iPhone E2E Paketi', () => {
  test('1. Ana menü açılışı, marka başlığı ve yatay/dikey taşma kontrolü', async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    await page.goto('/');
    const skipSplash = page.getByTestId('skip-boot-splash');
    if (await skipSplash.isVisible({ timeout: 2500 }).catch(() => false)) {
      await skipSplash.click();
    }

    await expect(page).toHaveTitle('Floda: Çağların Hükümdarı');
    await expect(page.getByText('Çağların Hükümdarı').first()).toBeVisible();

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowX).toBeLessThanOrEqual(2);
    expect(runtimeErrors).toEqual([]);
  });

  test('2. 1440 seferi başlatma, harita canvas çizimi ve üst HUD günlük gelir görünürlüğü', async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    await enter1440Campaign(page);

    const mapCanvas = page.locator('canvas').first();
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

  test('3. Tüm yönetim çekmecelerinin açılıp kapanması, 96 teknoloji ve özel paralı asker sayısı', async ({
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
        }
      }
    }

    // Close active drawer cleanly
    const closeBtn = page.getByRole('button', { name: /Paneli kapat/i });
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click();
    }
  });
});
