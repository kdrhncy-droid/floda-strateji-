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
  const menu = page.getByTestId('aoh3-home-menu');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('heading', { name: /FLODA REIGNOF/i })).toBeVisible();
}

async function dismissOnboardingIfPresent(page: Page) {
  const closeTutorial = page.getByTestId('guided-tutorial-close-btn');
  if (await closeTutorial.isVisible({ timeout: 1500 }).catch(() => false)) {
    await closeTutorial.click();
    await expect(closeTutorial).toBeHidden();
    return;
  }
  const tutorialDone = page.getByRole('button', { name: 'Tamam', exact: true });
  if (await tutorialDone.isVisible({ timeout: 600 }).catch(() => false)) {
    await tutorialDone.click();
  }
}

async function enter1440Campaign(page: Page) {
  await prepareMenu(page);
  await page.getByTestId('menu-new-game-btn').click();
  await page.getByTestId('scenario-card-empires_1440').click();
  await page.locator('button[data-start="true"]').first().click();
  await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('world-map-container').locator(':scope > canvas')).toBeVisible();
  await dismissOnboardingIfPresent(page);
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
    const landscapeInfo = page.getByTestId('open-version-info-btn');
    const portraitInfo = page.getByTestId('open-version-info-portrait-btn');
    const infoButton = (await landscapeInfo.isVisible().catch(() => false))
      ? landscapeInfo
      : portraitInfo;
    await expect(infoButton).toBeVisible();
    await expect(infoButton).toContainText('v1.10.0');
    await infoButton.click();

    const info = page.getByTestId('version-roadmap-modal');
    await expect(info).toBeVisible();
    const box = await info.boundingBox();
    const vp = page.viewportSize()!;
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(-1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 2);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 2);

    await expect(info.getByText('Floda ReignOf Kimliği, Mobil Okunabilirlik ve Profesyonel Paketleme')).toBeVisible();
    await expect(info.getByText(/Değişen Kaynakları Güncelle/)).toBeVisible();
    await expect(info.getByText(/drawer code-splitting/i)).toBeVisible();
    await info.getByRole('button', { name: /Yol Haritası/i }).click();
    await expect(info.getByText('Denge ve Okunabilirlik İncelemeleri')).toBeVisible();
  });

  test('2. 1440 seferi başlatma, harita canvas çizimi, HUD metrikleri ve bildirim rozeti kontrolü', async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    await enter1440Campaign(page);

    const mapCanvas = page.getByTestId('world-map-container').locator(':scope > canvas');
    await expect(mapCanvas).toBeVisible();

    await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible();
    await expect(page.getByTestId('hud-manpower-btn')).toBeVisible();
    await expect(page.getByTestId('hud-manpower-value')).toBeVisible();
    await expect(page.getByTestId('hud-research-btn')).toBeVisible();
    await expect(page.getByTestId('hud-parchment-btn')).toBeVisible();

    // Notification badge must never show a bogus "+9"
    const badge = page.getByTestId('hud-notification-badge');
    if (await badge.isVisible().catch(() => false)) {
      const txt = (await badge.textContent())?.trim() || '';
      expect(txt).not.toBe('+9');
      expect(Number(txt)).toBeGreaterThan(0);
    }

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowX).toBeLessThanOrEqual(2);
    expect(runtimeErrors).toEqual([]);
  });

  test('3. Yönetim çekmecelerinin semantic testid ile açılıp kapanması ve ekran içi sınır kontrolü', async ({
    page,
  }) => {
    test.setTimeout(60000);
    await enter1440Campaign(page);
    const vp = page.viewportSize()!;

    const tabs = ['government', 'economy', 'construction', 'military', 'diplomacy'] as const;
    for (const tab of tabs) {
      const btn = page.getByTestId(`nav-tab-${tab}`);
      await expect(btn).toBeVisible();
      await btn.click();
      await expect(btn).toHaveAttribute('aria-expanded', 'true');

      const drawer = page.getByTestId(`command-drawer-${tab}`);
      await expect(drawer).toBeVisible();
      const closeBtn = page.getByTestId('drawer-close-btn');
      await expect(closeBtn).toBeVisible();

      const drawerBox = await drawer.boundingBox();
      expect(drawerBox).not.toBeNull();
      expect(drawerBox!.x + drawerBox!.width).toBeLessThanOrEqual(vp.width + 2);
      expect(drawerBox!.y + drawerBox!.height).toBeLessThanOrEqual(vp.height + 2);

      if (tab === 'government') {
        await expect(
          page.locator('button').filter({ hasText: /^Hızlandır$/i })
        ).toHaveCount(0);
      }

      if (tab === 'military') {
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
    const closeBtn = page.getByTestId('drawer-close-btn');
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
    await expect(closeBtn).toBeHidden();
  });
});
