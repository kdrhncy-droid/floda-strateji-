import { expect, test, type Page } from '@playwright/test';

async function startPausedCampaign(page: Page) {
  await page.goto('/');
  const skip = page.getByTestId('skip-boot-splash');
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) await skip.click();
  await page.evaluate(async () => {
    const storePath = '/src/store/useGameStore.ts';
    const { useGameStore } = await import(/* @vite-ignore */ storePath);
    useGameStore.getState().startNewGame();
    useGameStore.getState().setSpeed(0);
  });
  await expect(page.getByTestId('hud-player-flag-btn')).toBeVisible({ timeout: 30000 });
}

test('short landscape council and peace controls remain within the viewport', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 667, height: 375 });
  await startPausedCampaign(page);

  for (const viewport of [{ width: 667, height: 375 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await page.getByTestId('hud-player-flag-btn').click();
    const council = page.getByTestId('council-modal-dialog');
    await expect(council).toBeVisible();
    const box = await council.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height - 4);
    await expect(page.getByTestId('council-stat-emblem-strip')).toBeVisible();
    await page.getByTestId('council-tile-religion').click();
    const picker = page.getByTestId('council-religion-picker').locator('visible=true');
    await expect(picker).toBeVisible();
    const scrollArea = picker.locator('.overflow-y-auto');
    const scrollState = await scrollArea.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return { top: el.scrollTop, height: el.scrollHeight, client: el.clientHeight, bottom: el.getBoundingClientRect().bottom };
    });
    expect(scrollState.height).toBeGreaterThan(scrollState.client);
    expect(scrollState.top).toBeGreaterThan(0);
    expect(scrollState.bottom).toBeLessThanOrEqual(viewport.height - 4);
    await picker.getByRole('button', { name: 'Geri' }).click();
    await page.getByTestId('council-slot-economic').click();
    const advisor = page.getByTestId('council-advisor-picker').locator('visible=true');
    await expect(advisor).toBeVisible();
    await expect(advisor.getByTestId('council-candidate-0')).toBeVisible();
    const candidate = await advisor.getByTestId('council-candidate-0').evaluate((el) => ({ width: el.clientWidth, contentWidth: el.scrollWidth }));
    expect(candidate.contentWidth).toBeLessThanOrEqual(candidate.width + 1);
    await page.getByTestId('council-close-btn').click();

    await page.evaluate(async () => {
      const storePath = '/src/store/useGameStore.ts';
      const { useGameStore } = await import(/* @vite-ignore */ storePath);
      const state = useGameStore.getState();
      const enemy = Object.keys(state.nations).find((id) => id !== state.playerNationId)!;
      state.openWarDeclarationModal(enemy);
    });
    const declaration = page.getByTestId('war-declaration-modal');
    await expect(declaration).toBeVisible();
    await page.getByTestId('confirm-war-declaration-btn').scrollIntoViewIfNeeded();
    const declareButton = await page.getByTestId('confirm-war-declaration-btn').boundingBox();
    expect(declareButton!.y + declareButton!.height).toBeLessThanOrEqual(viewport.height);
    await page.getByRole('button', { name: 'Savaş ilanı menüsünü kapat' }).click();

    await page.evaluate(async () => {
      const storePath = '/src/store/useGameStore.ts';
      const { useGameStore } = await import(/* @vite-ignore */ storePath);
      const state = useGameStore.getState();
      const enemy = Object.keys(state.nations).find((id) => id !== state.playerNationId)!;
      const war = {
        id: 'layout-war', name: 'Çok Uzun Birinci Dünya Savaşı ve İmparatorluklar Savaşı',
        attackerId: state.playerNationId, defenderId: enemy, attackers: [state.playerNationId], defenders: [enemy],
        startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0,
      };
      useGameStore.setState({ wars: [war, { ...war, id: 'layout-war-2', name: 'Çok Uzun Diğer Savaşın Adı' }], activeWarModalId: war.id });
    });
    const actions = page.getByTestId('peace-action-scroll');
    await expect(actions).toBeVisible();
    await expect(page.getByTestId('peace-territory-score-requirement')).toBeVisible();
    const close = await page.getByRole('button', { name: 'Savaş masasını kapat' }).boundingBox();
    expect(close).not.toBeNull();
    expect(close!.x + close!.width).toBeLessThanOrEqual(viewport.width);
    // A particularly long country name must not push the other actions out of reach.
    await page.getByTestId('peace-sign-demands-btn').evaluate((el) => {
      const span = el.querySelector('span');
      if (span) span.textContent = 'Çok uzun bir ülke adıyla hazırlanmış barış antlaşmasının imzalanması ve şartları';
    });
    const scroll = await actions.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
      return { top: el.scrollLeft, width: el.scrollWidth, client: el.clientWidth };
    });
    expect(scroll.width).toBeGreaterThan(scroll.client);
    expect(scroll.top).toBeGreaterThan(0);
    const surrender = page.getByRole('button', { name: 'Teslim Ol' });
    const lastBox = await surrender.boundingBox();
    const actionBox = await actions.boundingBox();
    expect(lastBox!.x + lastBox!.width).toBeLessThanOrEqual(actionBox!.x + actionBox!.width + 1);
    await page.getByRole('button', { name: 'Savaş masasını kapat' }).click();
  }
  expect(errors).toEqual([]);
});
