import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SOLDIER_25D_BASE_HEIGHT_PX,
  SOLDIER_25D_MAX_HEIGHT_PX,
  SOLDIER_25D_MIN_HEIGHT_PX,
  chromaKeyMagentaRgba,
  computeSoldier25dAnimPose,
  computeSoldier25dZoomMetrics,
  computeUnitPhaseOffset,
  resolveCapital25dStyle,
  resolveSoldier25dCombatStyle,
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

test('computeSoldier25dZoomMetrics stays balanced, monotonic, clamped, and NaN-safe across all zoom levels', () => {
  const zooms = [1.5, 3.0, 4.5, 6.0, 8.5, 11.5, 16.0, 24.0, 40.0];
  let prevH = -Infinity;
  for (const k of zooms) {
    const m = computeSoldier25dZoomMetrics(k);
    assert.ok(m.soldierHeightPx >= SOLDIER_25D_MIN_HEIGHT_PX, `height at zoom ${k} must respect min floor`);
    assert.ok(m.soldierHeightPx <= SOLDIER_25D_MAX_HEIGHT_PX, `height at zoom ${k} must respect max cap`);
    assert.ok(m.soldierHeightPx >= prevH, `soldier height must never shrink on zoom-in (k=${k})`);
    assert.ok(
      Math.abs(m.figureScale * SOLDIER_25D_BASE_HEIGHT_PX - m.soldierHeightPx) < 0.01,
      'figureScale must match soldierHeightPx relative to canonical 42px base'
    );
    assert.ok(Math.abs(m.figureWorldScale * k - m.figureScale) < 0.0001);
    prevH = m.soldierHeightPx;
  }

  // Exact endpoints
  assert.equal(computeSoldier25dZoomMetrics(3.0).soldierHeightPx, SOLDIER_25D_MIN_HEIGHT_PX);
  assert.equal(computeSoldier25dZoomMetrics(24.0).soldierHeightPx, SOLDIER_25D_MAX_HEIGHT_PX);
  // NaN / zero safety
  const fallback = computeSoldier25dZoomMetrics(Number.NaN);
  assert.ok(Number.isFinite(fallback.soldierHeightPx));
  assert.ok(fallback.soldierHeightPx > SOLDIER_25D_MIN_HEIGHT_PX);
  assert.ok(fallback.soldierHeightPx < SOLDIER_25D_MAX_HEIGHT_PX);
  // Zero extreme jump: zooming 4x (from 3 to 12) grows soldier < 1.8x (balanced, never giant)
  const ratio =
    computeSoldier25dZoomMetrics(12.0).soldierHeightPx /
    computeSoldier25dZoomMetrics(3.0).soldierHeightPx;
  assert.ok(ratio > 1.3 && ratio < 1.8, `expected balanced zoom growth ratio, got ${ratio}`);
});

test('resolveSoldier25dCombatStyle maps each era archetype to its distinct combat style', () => {
  assert.equal(resolveSoldier25dCombatStyle('medieval_1440'), 'MELEE');
  assert.equal(resolveSoldier25dCombatStyle('musket_1683'), 'MUSKET');
  assert.equal(resolveSoldier25dCombatStyle('line_1876'), 'MUSKET');
  assert.equal(resolveSoldier25dCombatStyle('ww2_1934'), 'RIFLE');
  assert.equal(resolveSoldier25dCombatStyle('modern_2026'), 'RIFLE');
  assert.equal(resolveSoldier25dCombatStyle('tank_armor'), 'TANK');
});

test('computeSoldier25dAnimPose renders distinct MELEE, MUSKET, RIFLE, and TANK combat choreography with alternating side timing', () => {
  // MELEE: lunges forward (+recoilX), swings blade slash arc, emits central clash burst, no gunsmoke/tracer
  let meleeLunge = false;
  let meleeSlash = false;
  let meleeClash = false;
  for (let ms = 0; ms < 1000; ms += 25) {
    const p = computeSoldier25dAnimPose({
      mode: 'COMBAT',
      nowMs: ms,
      phaseOffset: 0,
      speed: 1,
      isTank: false,
      combatStyle: 'MELEE',
      sideOffset: 0,
    });
    assert.equal(p.smokePuffAlpha, 0);
    assert.equal(p.tracerProgress, null);
    if (p.recoilX > 2.5) meleeLunge = true;
    if (p.slashArcAlpha > 0.5) meleeSlash = true;
    if (p.clashBurstAlpha > 0.4) meleeClash = true;
  }
  assert.equal(meleeLunge, true, 'MELEE must lunge forward toward opponent');
  assert.equal(meleeSlash, true, 'MELEE must draw sweeping blade slash arc');
  assert.equal(meleeClash, true, 'MELEE must emit central blade clash spark');

  // MUSKET: emits rising smoke + single volley tracer + backward recoil
  let musketSmoke = false;
  let musketTracer = false;
  for (let ms = 0; ms < 1200; ms += 25) {
    const p = computeSoldier25dAnimPose({
      mode: 'COMBAT',
      nowMs: ms,
      phaseOffset: 0,
      speed: 1,
      isTank: false,
      combatStyle: 'MUSKET',
    });
    if (p.smokePuffAlpha > 0.6) musketSmoke = true;
    if (p.tracerProgress !== null && p.tracerProgress > 0.2) musketTracer = true;
  }
  assert.equal(musketSmoke, true, 'MUSKET must emit black-powder smoke plume');
  assert.equal(musketTracer, true, 'MUSKET must launch fast volley tracer');

  // TANK: heavy recoil + smoke + shell tracer + impact burst
  let tankImpact = false;
  let tankRecoil = false;
  for (let ms = 0; ms < 1400; ms += 25) {
    const p = computeSoldier25dAnimPose({
      mode: 'COMBAT',
      nowMs: ms,
      phaseOffset: 0,
      speed: 1,
      isTank: true,
      combatStyle: 'TANK',
    });
    if (p.recoilX < -2.2) tankRecoil = true;
    if (p.clashBurstAlpha > 0.4) tankImpact = true;
  }
  assert.equal(tankRecoil, true, 'TANK must apply heavy turret/hull recoil');
  assert.equal(tankImpact, true, 'TANK must emit armor impact burst on shell hit');

  // Alternating duel timing: attacker (0) and defender (0.5) trade blows instead of firing identically
  const atk = computeSoldier25dAnimPose({
    mode: 'COMBAT',
    nowMs: 80,
    phaseOffset: 0,
    speed: 1,
    isTank: false,
    combatStyle: 'RIFLE',
    sideOffset: 0,
  });
  const def = computeSoldier25dAnimPose({
    mode: 'COMBAT',
    nowMs: 80,
    phaseOffset: 0,
    speed: 1,
    isTank: false,
    combatStyle: 'RIFLE',
    sideOffset: 0.5,
  });
  assert.ok(atk.muzzleFlashAlpha > 0.5, 'attacker fires in opening burst window');
  assert.equal(def.muzzleFlashAlpha, 0, 'defender waits half a cycle for alternating exchange');
});
