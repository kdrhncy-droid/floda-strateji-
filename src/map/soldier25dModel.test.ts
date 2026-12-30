import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chromaKeyMagentaRgba,
  computeSoldier25dAnimPose,
  computeUnitPhaseOffset,
  resolveCapital25dStyle,
  resolveSoldier25dSpriteKey,
} from './soldier25dModel';

test('resolveSoldier25dSpriteKey maps each historical era cleanly and switches to tank for armor-heavy modern formations', () => {
  assert.equal(resolveSoldier25dSpriteKey({ gameMode: 'EMPIRES_1440', tier: 1 }), 'medieval_1440');
  assert.equal(resolveSoldier25dSpriteKey({ gameMode: 'EMPIRES_1512', tier: 2 }), 'musket_1683');
  assert.equal(resolveSoldier25dSpriteKey({ gameMode: 'EMPIRES_1683', tier: 3 }), 'musket_1683');
  assert.equal(resolveSoldier25dSpriteKey({ gameMode: 'SICK_MAN_1876', tier: 4 }), 'line_1876');
  assert.equal(resolveSoldier25dSpriteKey({ gameMode: 'WW2_1934', tier: 4 }), 'ww2_1934');
  assert.equal(resolveSoldier25dSpriteKey({ gameMode: 'STANDARD_2026', tier: 5 }), 'modern_2026');

  // Armor-heavy 1934/2026 regiment (>= 28% armor & >= 150 tanks) switches to 2.5D main battle tank
  assert.equal(
    resolveSoldier25dSpriteKey({
      gameMode: 'STANDARD_2026',
      tier: 5,
      units: { infantry: 500, armor: 400, airDrone: 100 },
    }),
    'tank_armor'
  );
  // Medieval era never turns into a modern tank even if units object carries armor value
  assert.equal(
    resolveSoldier25dSpriteKey({
      gameMode: 'EMPIRES_1440',
      tier: 1,
      units: { infantry: 500, armor: 500, airDrone: 0 },
    }),
    'medieval_1440'
  );
});

test('computeSoldier25dAnimPose produces distinct idle, marching, combat, and disabled poses', () => {
  const staticPose = computeSoldier25dAnimPose({
    mode: 'MARCH',
    nowMs: 1200,
    phaseOffset: 0.4,
    speed: 2,
    isTank: false,
    animated: false,
  });
  assert.equal(staticPose.bobY, 0);
  assert.equal(staticPose.leanRad, 0);
  assert.equal(staticPose.muzzleFlashAlpha, 0);

  const idlePose = computeSoldier25dAnimPose({
    mode: 'IDLE',
    nowMs: 650,
    phaseOffset: 0,
    speed: 1,
    isTank: false,
    animated: true,
  });
  assert.ok(idlePose.scaleY !== 1 || idlePose.bobY !== 0);
  assert.equal(idlePose.muzzleFlashAlpha, 0);

  const marchPose = computeSoldier25dAnimPose({
    mode: 'MARCH',
    nowMs: 420,
    phaseOffset: 0,
    speed: 2,
    isTank: false,
    animated: true,
  });
  assert.ok(marchPose.bobY <= 0, 'marching stride lifts upward (negative bobY)');
  assert.ok(marchPose.leanRad > 0, 'marching infantry leans slightly forward');

  // Scan a short burst window for combat recoil and muzzle flash
  let sawFlash = false;
  let sawRecoil = false;
  for (let ms = 0; ms < 1200; ms += 35) {
    const p = computeSoldier25dAnimPose({
      mode: 'COMBAT',
      nowMs: ms,
      phaseOffset: 0,
      speed: 2,
      isTank: true,
      animated: true,
    });
    if (p.muzzleFlashAlpha > 0.2) sawFlash = true;
    if (p.recoilX < -0.5) sawRecoil = true;
  }
  assert.equal(sawFlash, true, 'combat mode emits periodic muzzle/clash flashes');
  assert.equal(sawRecoil, true, 'combat mode applies crisp backward firing recoil');
});

test('computeUnitPhaseOffset is deterministic and bounded in [0, 2π)', () => {
  const a = computeUnitPhaseOffset('792_EDIRNE_792');
  const b = computeUnitPhaseOffset('792_EDIRNE_792');
  const c = computeUnitPhaseOffset('300_ATH_300');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(a >= 0 && a < Math.PI * 2);
});

test('chromaKeyMagentaRgba strips perimeter #FF00FF chroma key cleanly while preserving interior crimson uniforms', () => {
  const w = 8;
  const h = 8;
  const data = new Uint8ClampedArray(w * h * 4);
  const setPx = (x: number, y: number, r: number, g: number, b: number) => {
    const off = (y * w + x) * 4;
    data[off] = r;
    data[off + 1] = g;
    data[off + 2] = b;
    data[off + 3] = 255;
  };

  // Fill entire 8x8 canvas with flat #FF00FF chroma background
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) setPx(x, y, 255, 0, 255);
  }
  // Draw a 4x4 soldier torso in the center: dark ink outline + crimson tabard (#B41E28)
  for (let y = 2; y <= 5; y++) {
    for (let x = 2; x <= 5; x++) {
      const isBorder = x === 2 || x === 5 || y === 2 || y === 5;
      if (isBorder) setPx(x, y, 28, 22, 18);
      else setPx(x, y, 180, 30, 40);
    }
  }

  const bounds = chromaKeyMagentaRgba(data, w, h);
  assert.ok(bounds !== null, 'opaque soldier silhouette must yield a tight bounding box');
  assert.equal(bounds.minX, 2);
  assert.equal(bounds.maxX, 5);
  assert.equal(bounds.minY, 2);
  assert.equal(bounds.maxY, 5);

  // Corner magenta pixels must be fully transparent
  assert.equal(data[3], 0);
  assert.equal(data[((h - 1) * w + (w - 1)) * 4 + 3], 0);

  // Interior crimson tabard must remain 100% opaque with zero channel corruption
  const interiorOff = (3 * w + 3) * 4;
  assert.equal(data[interiorOff + 3], 255);
  assert.equal(data[interiorOff], 180);
  assert.equal(data[interiorOff + 1], 30);
  assert.equal(data[interiorOff + 2], 40);
});

test('resolveCapital25dStyle selects era and civilization appropriate capital silhouettes', () => {
  assert.equal(resolveCapital25dStyle('EMPIRES_1440', '792'), 'OTTOMAN_DOME');
  assert.equal(resolveCapital25dStyle('EMPIRES_1440', '250'), 'EUROPEAN_CITADEL');
  assert.equal(resolveCapital25dStyle('EMPIRES_1440', '156'), 'EAST_ASIAN_PAGODA');
  assert.equal(resolveCapital25dStyle('STANDARD_2026', '792'), 'MODERN_CAPITOL');
  assert.equal(resolveCapital25dStyle('WW2_1934', '276'), 'EUROPEAN_CITADEL');
});
