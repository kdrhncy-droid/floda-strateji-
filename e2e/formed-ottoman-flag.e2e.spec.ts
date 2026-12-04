import { expect, test } from '@playwright/test';

test('formed Ottoman preview and land army shield show the three crescents', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const flagPath = '/src/map/nationFlagRenderer.ts';
    const armyPath = '/src/map/labels/armyFlagShield.ts';
    const dataPath = '/src/data/formableCivilizationsData.ts';
    const { drawNationFlagOnCanvas } = await import(/* @vite-ignore */ flagPath);
    const { drawArmyFlagShield } = await import(/* @vite-ignore */ armyPath);
    const { FORMABLE_CIVILIZATIONS } = await import(/* @vite-ignore */ dataPath);
    const civ = FORMABLE_CIVILIZATIONS.find((entry: { id: string }) => entry.id === 'civ_ottoman_empire');
    const canvas = document.createElement('canvas'); canvas.width = 380; canvas.height = 100;
    const ctx = canvas.getContext('2d')!;
    drawNationFlagOnCanvas(ctx, 0, 0, 180, 100, civ.id, civ.newFlagCode, civ.newColor);
    drawArmyFlagShield(ctx, 200, 0, 180, 100, '792', civ.newFlagCode, civ.newColor);
    const pixel = (x: number, y: number) => Array.from(ctx.getImageData(x, y, 1, 1).data).slice(0, 3);
    return { code: civ.newFlagCode, color: civ.newColor, red: pixel(5, 5), green: pixel(90, 50), moons: [pixel(68, 32), pixel(68, 67), pixel(96, 50)], armyMoon: pixel(268, 32), armyGreen: pixel(290, 50) };
  });
  expect(result.code).toBe('OS3');
  expect(result.color).toBe('#A5000D');
  expect(result.red).toEqual([165, 0, 13]);
  expect(result.green).toEqual([0, 128, 0]);
  expect(result.moons).toEqual([[255, 216, 0], [255, 216, 0], [255, 216, 0]]);
  expect(result.armyMoon).toEqual([255, 216, 0]);
  expect(result.armyGreen).toEqual([0, 128, 0]);
});
