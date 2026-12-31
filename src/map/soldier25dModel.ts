import type { GameModeId, SpeedLevel, UnitComposition } from '../types/game';

export type Soldier25dSpriteKey =
  | 'medieval_1440'
  | 'musket_1683'
  | 'line_1876'
  | 'ww2_1934'
  | 'modern_2026'
  | 'tank_armor';

export type Soldier25dAnimMode = 'IDLE' | 'MARCH' | 'COMBAT' | 'SIEGE';

export type Capital25dStyle =
  | 'OTTOMAN_DOME'
  | 'EUROPEAN_CITADEL'
  | 'EAST_ASIAN_PAGODA'
  | 'MODERN_CAPITOL';

export interface Soldier25dAnimPose {
  /** Vertical bob offset in local sprite units (negative = upward lift). */
  bobY: number;
  /** Subtle tilt in radians (positive = leans in facing direction). */
  leanRad: number;
  /** Horizontal squash/stretch multiplier (always positive; flip handled separately). */
  scaleX: number;
  /** Vertical squash/stretch multiplier. */
  scaleY: number;
  /** Horizontal kickback/lunge offset along facing direction. */
  recoilX: number;
  /** Elliptical ground shadow scale factor. */
  shadowScale: number;
  /** 0..1 intensity for firearm muzzle flash or melee clash spark. */
  muzzleFlashAlpha: number;
  /** 0..1 intensity for footstep/track dust puff behind unit. */
  dustPuffAlpha: number;
}

/**
 * Selects the era-accurate 2.5D miniature sprite for an army stack.
 * Switches to the 2.5D armored tank whenever armored units form a substantial spearhead
 * in mechanized eras (WW2 / Modern or high-tech late campaigns).
 */
export function resolveSoldier25dSpriteKey(params: {
  gameMode: GameModeId;
  tier?: number;
  units?: UnitComposition;
}): Soldier25dSpriteKey {
  const { gameMode, tier = 0, units } = params;
  const safeTier = Math.max(0, Math.min(7, Math.floor(tier || 0)));

  const isMechanizedEra =
    gameMode === 'STANDARD_2026' ||
    gameMode === 'POST_SOVIET_1991' ||
    gameMode === 'COLD_WAR_1950' ||
    gameMode === 'WW2_1939' ||
    gameMode === 'WW2_1934' ||
    (gameMode === 'GREAT_WAR_1914' && safeTier >= 4) ||
    (gameMode === 'SICK_MAN_1876' && safeTier >= 5) ||
    safeTier >= 6;

  if (isMechanizedEra && units) {
    const armor = Math.max(0, units.armor || 0);
    const total =
      Math.max(0, units.infantry || 0) +
      Math.max(0, units.pikeGuard || 0) +
      Math.max(0, units.skirmisher || 0) +
      Math.max(0, units.lightCavalry || 0) +
      Math.max(0, units.heavyCavalry || 0) +
      armor +
      Math.max(0, units.siegeEngine || 0) +
      Math.max(0, units.airDrone || 0) +
      Math.max(0, units.fieldMedic || 0) +
      Math.max(0, units.commando || 0) +
      Math.max(0, units.airDefenseUnit || 0);
    if (armor >= 150 && total > 0 && armor / total >= 0.28) {
      return 'tank_armor';
    }
  }

  if (gameMode === 'STANDARD_2026' || gameMode === 'POST_SOVIET_1991' || safeTier >= 7) {
    return 'modern_2026';
  }
  if (gameMode === 'WW2_1934' || gameMode === 'WW2_1939' || gameMode === 'COLD_WAR_1950' || safeTier >= 6) {
    return 'ww2_1934';
  }
  if (gameMode === 'VICTORIA_1836' || gameMode === 'SICK_MAN_1876' || gameMode === 'GREAT_WAR_1914' || safeTier >= 4) {
    return 'line_1876';
  }
  if (gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683' || safeTier >= 2) {
    return 'musket_1683';
  }
  return 'medieval_1440';
}

/** Deterministic per-unit phase offset (0..2π) so neighboring regiments never bob in lockstep. */
export function computeUnitPhaseOffset(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  }
  return ((hash >>> 0) % 6283) / 1000;
}

/**
 * Computes organic 60 FPS 2.5D tabletop miniature animation transforms:
 * - IDLE: subtle alert breathing + poise micro-sway (engine thrum for tanks).
 * - MARCH: rhythmic two-beat stride bounce, forward lean, squash-and-stretch & foot dust.
 * - COMBAT / SIEGE: snappy firing/clash recoil impulse + intermittent golden muzzle/blade spark.
 */
export function computeSoldier25dAnimPose(params: {
  mode: Soldier25dAnimMode;
  nowMs: number;
  phaseOffset: number;
  speed: SpeedLevel;
  isTank: boolean;
  /** Disable continuous animation when user turns off smooth army animations. */
  animated?: boolean;
}): Soldier25dAnimPose {
  const { mode, nowMs, phaseOffset, speed, isTank, animated = true } = params;
  if (!animated) {
    return {
      bobY: 0,
      leanRad: 0,
      scaleX: 1,
      scaleY: 1,
      recoilX: 0,
      shadowScale: 1,
      muzzleFlashAlpha: 0,
      dustPuffAlpha: 0,
    };
  }

  const speedMult =
    speed <= 0 ? 0.55 : speed === 1 ? 1.0 : speed === 2 ? 1.18 : speed === 3 ? 1.32 : 1.48;
  const tSec = nowMs * 0.001;

  if (mode === 'MARCH') {
    const freq = (isTank ? 5.2 : 7.8) * speedMult;
    const phase = tSec * freq + phaseOffset;
    const stride = Math.abs(Math.sin(phase));
    const sway = Math.sin(phase);
    const bobY = isTank ? -stride * 0.85 : -stride * 2.5;
    const leanRad = isTank ? 0.025 + sway * 0.015 : 0.068 + sway * 0.042;
    const scaleY = isTank ? 1 + stride * 0.014 : 1 + (stride - 0.35) * 0.045;
    const scaleX = isTank ? 1 - stride * 0.01 : 1 - (stride - 0.35) * 0.028;
    const dustPuffAlpha = Math.max(0, Math.pow(1 - stride, 2.2) * (isTank ? 0.65 : 0.52));
    return {
      bobY,
      leanRad,
      scaleX,
      scaleY,
      recoilX: 0,
      shadowScale: 1 - stride * (isTank ? 0.04 : 0.14),
      muzzleFlashAlpha: 0,
      dustPuffAlpha,
    };
  }

  if (mode === 'COMBAT' || mode === 'SIEGE') {
    const cycleSec = mode === 'SIEGE' ? 1.45 : 0.92;
    const localCycle = ((tSec * speedMult + phaseOffset * 0.27) % cycleSec) / cycleSec;
    const firingBurst = localCycle < 0.18 ? 1 - localCycle / 0.18 : 0;
    const recoilImpulse = firingBurst * firingBurst;
    const tension = Math.sin(tSec * 6.5 + phaseOffset);
    return {
      bobY: isTank ? -recoilImpulse * 0.6 : -Math.abs(tension) * 0.9 - recoilImpulse * 0.8,
      leanRad: isTank ? -recoilImpulse * 0.045 : 0.045 - recoilImpulse * 0.095,
      scaleX: 1 + recoilImpulse * 0.03,
      scaleY: 1 - recoilImpulse * 0.025,
      recoilX: -recoilImpulse * (isTank ? 2.4 : 1.9),
      shadowScale: 1 + recoilImpulse * 0.05,
      muzzleFlashAlpha: localCycle < 0.14 ? Math.sin((localCycle / 0.14) * Math.PI) : 0,
      dustPuffAlpha: recoilImpulse * 0.45,
    };
  }

  // IDLE: poised breathing cycle
  const breath = Math.sin(tSec * (isTank ? 3.8 : 2.15) + phaseOffset);
  return {
    bobY: isTank ? -Math.abs(breath) * 0.22 : -Math.max(0, breath) * 0.55,
    leanRad: isTank ? 0 : breath * 0.014,
    scaleX: 1 - breath * (isTank ? 0.005 : 0.012),
    scaleY: 1 + breath * (isTank ? 0.007 : 0.02),
    recoilX: 0,
    shadowScale: 1 - Math.max(0, breath) * 0.03,
    muzzleFlashAlpha: 0,
    dustPuffAlpha: 0,
  };
}

const OTTOMAN_MENA_IDS = new Set([
  '792', '818', '364', '682', '368', '760', '504', '012', '788', '434',
  '887', '512', '398', '860', '031', '586', '004', '356', '360', '458',
]);
const EAST_ASIAN_IDS = new Set(['156', '392', '410', '408', '704', '764', '496', '104']);

/** Resolves the regional/era 2.5D architectural silhouette style for a capital. */
export function resolveCapital25dStyle(
  gameMode: GameModeId,
  nationId: string
): Capital25dStyle {
  if (gameMode === 'STANDARD_2026') return 'MODERN_CAPITOL';
  if (OTTOMAN_MENA_IDS.has(nationId)) return 'OTTOMAN_DOME';
  if (EAST_ASIAN_IDS.has(nationId)) return 'EAST_ASIAN_PAGODA';
  return 'EUROPEAN_CITADEL';
}

export interface SpriteOpaqueBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Pure flood-fill + anti-aliased despill chroma-key matte for `#FF00FF` studio backdrops.
 * Flood-fills strictly from the outer border so interior crimson/red accents stay 100% intact,
 * then feathers & despills 1–2px boundary pixels to eliminate pink halo on every map color.
 */
export function chromaKeyMagentaRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number
): SpriteOpaqueBounds | null {
  const total = width * height;
  if (total <= 0) return null;

  const isBg = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const magentaScore = (idx: number): number => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    // Pure magenta has high R & B and low G; crimson red has low B so it stays untouched
    return Math.min(r, b) - g;
  };

  const trySeed = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (magentaScore(idx) >= 58) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % width;
    const cy = (cur - cx) / width;

    const visitNeighbor = (nx: number, ny: number) => {
      const nIdx = ny * width + nx;
      if (visited[nIdx]) return;
      visited[nIdx] = 1;
      if (magentaScore(nIdx) >= 48) {
        isBg[nIdx] = 1;
        queue[qTail++] = nIdx;
      }
    };

    if (cx > 0) visitNeighbor(cx - 1, cy);
    if (cx < width - 1) visitNeighbor(cx + 1, cy);
    if (cy > 0) visitNeighbor(cx, cy - 1);
    if (cy < height - 1) visitNeighbor(cx, cy + 1);
  }

  // Zero out flood-filled background pixels
  for (let i = 0; i < total; i++) {
    if (isBg[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // Anti-aliased edge feathering + magenta despill on pixels touching background
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (isBg[idx]) continue;

      const touchesBg =
        (x > 0 && isBg[idx - 1] === 1) ||
        (x < width - 1 && isBg[idx + 1] === 1) ||
        (y > 0 && isBg[idx - width] === 1) ||
        (y < height - 1 && isBg[idx + width] === 1);

      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const mScore = Math.min(r, b) - g;

      if (touchesBg && mScore > 8) {
        // Despill magenta fringe into dark crisp outline and feather alpha smoothly
        const spillRatio = Math.min(1, (mScore - 8) / 44);
        const nextAlpha = Math.round(255 * Math.max(0, 1 - spillRatio * 0.92));
        data[p + 3] = nextAlpha;
        // Neutralize pink cast toward dark ink contour
        const neutral = Math.min(g + 12, Math.round((r + b) * 0.28));
        data[p] = Math.min(r, neutral);
        data[p + 2] = Math.min(b, neutral);
      } else if (mScore > 32) {
        // Subtle interior anti-aliased fringe near dark outlines (e.g. between arm and rifle)
        const neutral = Math.round(g + 10);
        data[p] = Math.min(r, neutral + 18);
        data[p + 2] = Math.min(b, neutral + 12);
      }

      if (data[p + 3] > 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return { minX, minY, maxX, maxY };
}
