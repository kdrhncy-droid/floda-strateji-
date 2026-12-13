import type { Nation, Territory } from '../types/game';
import { computeProvinceMaxEconomyInvestment } from '../engine/civilizationLegacyEngine';

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Multi-stop emerald/teal ramp for player-owned provinces in Economy Investment mode.
 * Stop 0 (0 investments): warm sage-emerald (#4E966C).
 * Each investment monotonically darkens and enriches the province down to deep jade (#05261F).
 */
const PLAYER_INVEST_RAMP: ReadonlyArray<{ t: number; rgb: RgbColor }> = [
  { t: 0.0, rgb: { r: 78, g: 150, b: 108 } },  // #4E966C — Yatırımsız / başlangıç
  { t: 0.14, rgb: { r: 47, g: 130, b: 92 } },  // #2F825C — İlk yatırımlar belirgin koyulaşır
  { t: 0.35, rgb: { r: 26, g: 108, b: 79 } },  // #1A6C4F — Gelişen ekonomi
  { t: 0.62, rgb: { r: 15, g: 82, b: 63 } },   // #0F523F — Zengin eyalet
  { t: 0.85, rgb: { r: 9, g: 58, b: 46 } },    // #093A2E — Yüksek yatırım
  { t: 1.0, rgb: { r: 5, g: 38, b: 31 } },     // #05261F — Azami ekonomi (maksimum koyuluk)
];

function sampleRamp(t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 0; i < PLAYER_INVEST_RAMP.length - 1; i++) {
    const cur = PLAYER_INVEST_RAMP[i];
    const next = PLAYER_INVEST_RAMP[i + 1];
    if (clamped >= cur.t && clamped <= next.t) {
      const span = Math.max(0.0001, next.t - cur.t);
      const localT = (clamped - cur.t) / span;
      return rgbToHex({
        r: lerpChannel(cur.rgb.r, next.rgb.r, localT),
        g: lerpChannel(cur.rgb.g, next.rgb.g, localT),
        b: lerpChannel(cur.rgb.b, next.rgb.b, localT),
      });
    }
  }
  return rgbToHex(PLAYER_INVEST_RAMP[PLAYER_INVEST_RAMP.length - 1].rgb);
}

/**
 * Computes the fill hex color for a province in `ECONOMIC` / Economy Investment map mode.
 * - Player-owned provinces use a vivid emerald-teal scale that visibly darkens on EVERY investment.
 * - Foreign provinces use a calm olive-earth tone so all countries' resource icons pop cleanly
 *   while our own territories stand out immediately.
 */
export function getEconomyInvestmentFillColor(
  territory: Pick<Territory, 'population' | 'isCapital' | 'baseGdp' | 'economyInvested'>,
  _owner: Pick<Nation, 'id'> | undefined,
  isPlayerOwned: boolean
): string {
  if (!isPlayerOwned) {
    const gdpFactor = Math.max(0, Math.min(1, ((territory.baseGdp || 25) - 18) / 140));
    return rgbToHex({
      r: lerpChannel(112, 82, gdpFactor),
      g: lerpChannel(118, 92, gdpFactor),
      b: lerpChannel(76, 62, gdpFactor),
    });
  }

  const maxCap = Math.max(1, computeProvinceMaxEconomyInvestment(territory));
  const invested = Math.max(0, territory.economyInvested ?? 0);
  // Blend ratio toward maxCap with a small early-step boost so the very first click
  // produces an unmistakable darkening step even on high-population capitals.
  const capRatio = Math.min(1, invested / maxCap);
  const earlyBoost = invested > 0 ? Math.min(0.14, invested * 0.032) : 0;
  const effectiveRatio = Math.min(1, capRatio * 0.86 + earlyBoost);
  return sampleRamp(effectiveRatio);
}

/** Computes WCAG relative luminance (0..1) of a #RRGGBB color (used for monotonic darkening tests). */
export function getHexRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
