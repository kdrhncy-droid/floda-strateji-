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
    await expect(infoButton).toContainText('v1.10.6');
    await infoButton.click();

    const info = page.getByTestId('version-roadmap-modal');
    await expect(info).toBeVisible();
    const box = await info.boundingBox();
    const vp = page.viewportSize()!;
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(-1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 2);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 2);

    await expect(info.getByText('Yenilenen Teknoloji Ağacı ve Mobil Kontroller')).toBeVisible();
    await expect(info.getByText(/ön koşul bağlantıları yön okları ve araştırma durumuna göre renklerle/i)).toBeVisible();
    await expect(info.getByText('Floda ReignOf Kimliği, Mobil Okunabilirlik ve Profesyonel Paketleme')).toBeVisible();
    await expect(info.getByText(/Değişen Kaynakları Güncelle/)).toBeVisible();
    await expect(info.getByText(/drawer code-splitting/i)).toBeVisible();
    await info.getByRole('button', { name: /Yol Haritası/i }).click();
    await expect(info.getByText('Denge ve Okunabilirlik İncelemeleri')).toBeVisible();
  });

  test('Teknoloji ağacı iPhone ve Android yatay ekranda sınırlar içinde kalır ve içeride kaydırılır', async ({ page }) => {
    test.setTimeout(120000);
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    await enter1440Campaign(page);
    await page.getByTestId('hud-player-flag-btn').click();
    const openTechTree = page.getByRole('button', { name: /Teknoloji Ağacı/ }).first();
    await expect(openTechTree).toBeVisible({ timeout: 15000 });
    await openTechTree.click();

    const modal = page.getByTestId('fullscreen-tech-tree-modal');
    const tree = page.getByTestId('fullscreen-tech-tree-canvas');
    await expect(modal).toBeVisible();
    await expect(tree).toBeVisible();
    const viewport = page.viewportSize()!;
    const modalBox = await modal.boundingBox();
    const treeBox = await tree.boundingBox();
    expect(modalBox).not.toBeNull();
    expect(treeBox).not.toBeNull();
    expect(modalBox!.x).toBeGreaterThanOrEqual(-1);
    expect(modalBox!.y).toBeGreaterThanOrEqual(-1);
    expect(modalBox!.x + modalBox!.width).toBeLessThanOrEqual(viewport.width + 2);
    expect(modalBox!.y + modalBox!.height).toBeLessThanOrEqual(viewport.height + 2);
    expect(treeBox!.height).toBeGreaterThan(120);

    const scrollMetrics = await tree.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
    expect(scrollMetrics.scrollWidth).toBeGreaterThan(scrollMetrics.clientWidth + 20);
    expect(scrollMetrics.scrollHeight).toBeGreaterThan(scrollMetrics.clientHeight + 20);

    await tree.evaluate((el) => {
      el.scrollLeft = Math.min(420, el.scrollWidth - el.clientWidth);
      el.scrollTop = Math.min(280, el.scrollHeight - el.clientHeight);
    });
    await page.waitForTimeout(100);

    const eraHeader = await page.getByTestId('fullscreen-era-col-1').boundingBox();
    expect(eraHeader).not.toBeNull();
    expect(eraHeader!.y).toBeGreaterThanOrEqual(treeBox!.y - 1);
    expect(eraHeader!.y).toBeLessThanOrEqual(treeBox!.y + 16);

    const branchLabel = await tree.getByTestId('tech-tree-branch-rail-label').first().boundingBox();
    expect(branchLabel).not.toBeNull();
    expect(branchLabel!.x).toBeGreaterThanOrEqual(treeBox!.x - 1);
    expect(branchLabel!.x).toBeLessThan(treeBox!.x + 180);

    for (const testId of [
      'fullscreen-auto-research-btn',
      'fullscreen-open-advantages-btn',
      'fullscreen-tech-tree-close',
    ]) {
      const control = page.getByTestId(testId);
      await expect(control).toBeVisible();
      const controlBox = await control.boundingBox();
      expect(controlBox).not.toBeNull();
      expect(controlBox!.height).toBeGreaterThanOrEqual(40);
    }

    const inspector = page.getByTestId('fullscreen-tech-popover');
    const inspectorBox = await inspector.boundingBox();
    expect(inspectorBox).not.toBeNull();
    expect(inspectorBox!.x).toBeGreaterThanOrEqual(-1);
    expect(inspectorBox!.y).toBeGreaterThanOrEqual(-1);
    expect(inspectorBox!.x + inspectorBox!.width).toBeLessThanOrEqual(viewport.width + 2);
    expect(inspectorBox!.y + inspectorBox!.height).toBeLessThanOrEqual(viewport.height + 2);
    await expect(page.getByTestId('fullscreen-tech-cta-btn')).toBeVisible();

    const documentOverflow = await page.evaluate(() => ({
      x: document.documentElement.scrollWidth - window.innerWidth,
      y: document.documentElement.scrollHeight - window.innerHeight,
    }));
    expect(documentOverflow.x).toBeLessThanOrEqual(2);
    expect(documentOverflow.y).toBeLessThanOrEqual(2);
    expect(runtimeErrors).toEqual([]);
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
