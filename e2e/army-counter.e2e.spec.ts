import { expect, test } from '@playwright/test';

test('1934 German land counter draws its flag, national background and status in a real canvas', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const worldPath = '/src/engine/worldBuilder.ts';
    const rendererPath = '/src/map/labels/provinceUnitPlatesRenderer.ts';
    const { initializeWorld2026 } = await import(/* @vite-ignore */ worldPath);
    const { drawProvinceArmyPlates } = await import(/* @vite-ignore */ rendererPath);
    const world = initializeWorld2026('WW2_1934');
    const canvas = document.createElement('canvas');
    canvas.width = 300; canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    const territory = world.territories[world.nations['276'].capitalTerritoryId];
    drawProvinceArmyPlates({ ctx, territory, nations: world.nations, relations: {}, playerNationId: '276',
      mapMode: 'POLITICAL', sx: 150, sy: 70, zoomK: 12.6, namePlaced: false, isSelected: false,
      isPlayerTerritory: true, isEnemy: false, isAlliedOrVassal: false, hasIntel: true,
      armyThresholds: { playerArmyMinZoom: 1, enemyBorderArmyMinZoom: 1, foreignArmyMinZoom: 1 },
      isAlliedNation: () => false, placedBoxes: [] });
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const count = (r: number, g: number, b: number) => {
      let found = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] > 0) found++;
      }
      return found;
    };
    return { black: count(0, 0, 0), white: count(255, 255, 255), red: count(221, 0, 0),
      background: count(37, 42, 46), status: count(213, 186, 66) };
  });
  for (const [label, pixels] of Object.entries(result)) expect(pixels, `${label} pixels`).toBeGreaterThan(0);
});
