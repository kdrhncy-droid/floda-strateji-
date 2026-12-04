import { expect, test } from '@playwright/test';

test('formed civilization preview and land army use the distinct historical flag', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const flagPath = '/src/map/nationFlagRenderer.ts';
    const armyPath = '/src/map/labels/armyFlagShield.ts';
    const dataPath = '/src/data/formableCivilizationsData.ts';
    const { drawNationFlagOnCanvas } = await import(/* @vite-ignore */ flagPath);
    const { drawArmyFlagShield } = await import(/* @vite-ignore */ armyPath);
    const { FORMABLE_CIVILIZATIONS } = await import(/* @vite-ignore */ dataPath);
    const civ = FORMABLE_CIVILIZATIONS.find((entry: { id: string }) => entry.id === 'civ_german_empire');
    const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 60;
    const ctx = canvas.getContext('2d')!;
    drawNationFlagOnCanvas(ctx, 0, 0, 60, 40, civ.id, civ.newFlagCode, civ.newColor);
    drawArmyFlagShield(ctx, 80, 0, 60, 40, '276', civ.newFlagCode, civ.newColor);
    const pixel = (x: number, y: number) => Array.from(ctx.getImageData(x, y, 1, 1).data);
    return { flagCode: civ.newFlagCode, background: pixel(3, 3), center: pixel(30, 20), disc: pixel(30, 9), armyCenter: pixel(110, 20) };
  });
  expect(result.flagCode).toBe('NZI');
  expect(result.background.slice(0, 3)).toEqual([215, 25, 32]);
  expect(result.center.slice(0, 3)).toEqual([0, 0, 0]);
  expect(result.disc.slice(0, 3)).toEqual([255, 255, 255]);
  expect(result.armyCenter.slice(0, 3)).toEqual([0, 0, 0]);
});
