import { expect, test } from '@playwright/test';

test('war preparation UI blocks -30 and allows -31', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  const skip = page.getByTestId('skip-boot-splash');
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) await skip.click({ timeout: 2000 }).catch(() => {});
  const enemy = await page.evaluate(async () => {
    const storePath = '/src/store/useGameStore.ts';
    const simPath = '/src/engine/simulationEngine.ts';
    const { useGameStore } = await import(/* @vite-ignore */ storePath);
    const { getOrCreateRelation, relationKey } = await import(/* @vite-ignore */ simPath);
    useGameStore.getState().startNewGame();
    useGameStore.getState().setSpeed(0);
    const s = useGameStore.getState();
    const id = Object.keys(s.nations).find(id => id !== s.playerNationId && !s.nations[id].isEliminated)!;
    const key = relationKey(s.playerNationId, id);
    useGameStore.setState({ relations: { ...s.relations, [key]: { ...getOrCreateRelation(s.relations, s.playerNationId, id), score: -30, isAllied: false, allianceType: null, hasNonAggression: false, truceUntilTick: 0 } } });
    useGameStore.getState().openWarDeclarationModal(id);
    return id;
  });
  const confirm = page.getByTestId('confirm-war-declaration-btn');
  await expect(confirm).toBeDisabled();
  await expect(page.getByText(/ilişkiler -30'un altında olmalı/)).toBeVisible();
  await page.evaluate(async id => {
    const storePath = '/src/store/useGameStore.ts';
    const simPath = '/src/engine/simulationEngine.ts';
    const { useGameStore } = await import(/* @vite-ignore */ storePath);
    const { relationKey } = await import(/* @vite-ignore */ simPath);
    const s = useGameStore.getState();
    const key = relationKey(s.playerNationId, id);
    useGameStore.setState({ relations: { ...s.relations, [key]: { ...s.relations[key], score: -31 } } });
  }, enemy);
  await expect(confirm).toBeEnabled();
});
