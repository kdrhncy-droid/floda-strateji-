import { expect, test } from '@playwright/test';

test('AI reinforces a besieged city before attacking in Chromium', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const mocks = '/src/testHelpers/mockWorldFactories.ts';
    const engine = '/src/engine/ai/aiWartimeOperations.ts';
    const tickEngine = '/src/engine/tickEngine.ts';
    const settingsPath = '/src/engine/gameSettings.ts';
    const { mkFaz3Nation, mkFaz3Territory } = await import(/* @vite-ignore */ mocks);
    const { evaluateWartimeAiOperations } = await import(/* @vite-ignore */ engine);
    const { computeGameTick } = await import(/* @vite-ignore */ tickEngine);
    const { DEFAULT_GAME_SETTINGS } = await import(/* @vite-ignore */ settingsPath);
    const nations = { AI: mkFaz3Nation('AI', { treasury: 0, manpower: 0, capitalTerritoryId: 'CAP' }), P: mkFaz3Nation('P', { treasury: 0, manpower: 0, capitalTerritoryId: 'ENM' }) };
    const city = (id: string, ownerId: string, garrison: number, neighbors: string[], extra: object = {}) => mkFaz3Territory(id, { ownerId, coreOwnerId: ownerId, garrison, neighbors, ...extra });
    const siege = { territoryId: 'HOME', attackerId: 'P', defenderId: 'AI', attackerTroops: 3000, attackerUnits: { infantry: 3000, armor: 0, airDrone: 0 }, progress: 55, wallIntegrity: 80, startedTick: 1 };
    const territories = { CAP: city('CAP', 'AI', 0, ['HOME'], { isCapital: true }), HOME: city('HOME', 'AI', 300, ['CAP', 'NEAR', 'ENM'], { siege }), NEAR: city('NEAR', 'AI', 4200, ['HOME', 'ENM']), FAR: city('FAR', 'AI', 12000, []), ENM: city('ENM', 'P', 0, ['HOME', 'NEAR'], { isCapital: true }) };
    const war = { id: 'W', name: 'Defense', attackerId: 'P', defenderId: 'AI', attackers: ['P'], defenders: ['AI'], attackerWarScore: 0, startedTick: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };
    const res = evaluateWartimeAiOperations({ nextTick: 10, playerNationId: 'P', nations, territories, relations: {}, wars: [war], movements: [], aiAggressiveness: 'AGGRESSIVE' });
    const mv = res.newMovements.find((m: { ownerId: string }) => m.ownerId === 'AI');
    const arrival = computeGameTick({ tick: 10, hour: 1, hoursStep: 4, speed: 1, gameMode: 'STANDARD_2026', playerNationId: 'P', nations: res.updatedNations, territories: res.updatedTerritories, relations: {}, wars: [war], battles: [], movements: [{ ...mv, progress: 99 }], seaArmies: [], newsEvents: [], diplomaticEnvoys: [], settings: DEFAULT_GAME_SETTINGS });
    return { from: mv.fromTerritoryId, to: mv.finalDestinationId, attack: mv.isAttack, conserved: res.updatedTerritories.NEAR.garrison + mv.troops, battle: arrival.battles.some((b: { territoryId: string }) => b.territoryId === 'HOME') };
  });
  expect(result).toEqual({ from: 'NEAR', to: 'HOME', attack: false, conserved: 4200, battle: true });
});

test('-100 defeat opens a no-land treaty and signing it ends the war', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  const skip = page.getByTestId('skip-boot-splash');
  if (await skip.isVisible({ timeout: 4000 }).catch(() => false)) await skip.click().catch(() => {});
  const initial = await page.evaluate(async () => {
    const storePath = '/src/store/useGameStore.ts';
    const tickPath = '/src/engine/tickEngine.ts';
    const { useGameStore } = await import(/* @vite-ignore */ storePath);
    const { computeGameTick } = await import(/* @vite-ignore */ tickPath);
    useGameStore.getState().startNewGame();
    useGameStore.getState().setSpeed(0);
    const s = useGameStore.getState();
    const player = s.playerNationId;
    const enemy = Object.keys(s.nations).find(id => id !== player && !s.nations[id].isEliminated)!;
    const war = { id: 'W_BROWSER', name: 'Test Savaşı', attackerId: enemy, defenderId: player, attackers: [enemy], defenders: [player], startedTick: 1, attackerWarScore: 100, casualtiesAttacker: 0, casualtiesDefender: 0 };
    const tick = computeGameTick({ tick: 19, hour: 22, hoursStep: 4, speed: 1, gameMode: s.gameMode, playerNationId: player, nations: s.nations, territories: s.territories, relations: s.relations, wars: [war], battles: [], movements: [], seaArmies: [], newsEvents: [], diplomaticEnvoys: [], settings: s.settings });
    useGameStore.setState({ wars: [war], pendingEnemyPeaceDictate: tick.triggeredEnemyPeaceDictate, tick: 20 });
    return { player, cities: Object.values(s.territories as Record<string, { ownerId: string }>).filter(t => t.ownerId === player).length, annexed: tick.triggeredEnemyPeaceDictate?.annexedTerritoryIds };
  });
  expect(initial.annexed).toEqual([]);
  const dialog = page.getByTestId('enemy-peace-dictate-modal');
  await expect(dialog).toBeVisible({ timeout: 30000 });
  await expect(dialog).toContainText('Toprak kaybı yok');
  await page.getByTestId('accept-enemy-peace-dictate-btn').click();
  await expect(dialog).not.toBeVisible();
  const after = await page.evaluate(async player => {
    const storePath = '/src/store/useGameStore.ts';
    const { useGameStore } = await import(/* @vite-ignore */ storePath);
    const s = useGameStore.getState();
    return { wars: s.wars.length, cities: Object.values(s.territories as Record<string, { ownerId: string }>).filter(t => t.ownerId === player).length, eliminated: Boolean(s.nations[player].isEliminated) };
  }, initial.player);
  expect(after).toEqual({ wars: 0, cities: initial.cities, eliminated: false });
});
