import { GeoProjection } from 'd3-geo';
import { getCalendarMonthForTick } from '../engine/seasonalWeatherEngine';
import { GeoCountryFeature } from '../engine/worldBuilder';
import { GameModeId, MapMode } from '../types/game';
import { ClassifiedBorderMap } from './borderClassifier';
import { MapGeometryCache } from './spatialIndex';

export interface SeaLabelDef {
  id: string;
  name: string;
  coords: [number, number]; // [lon, lat]
  tier: 'OCEAN' | 'SEA';
  angleDeg?: number;
  letterSpacing?: number;
  sizeScale?: number;
}

export interface CompassRoseDef {
  id: string;
  coords: [number, number];
  radiusPx: number;
  withRhumbLines?: boolean;
}

export interface MaritimeLaneDef {
  id: string;
  name: string;
  waypoints: [number, number][];
}

/**
 * Curated open-water labels positioned strictly in water basins so they never
 * clash with dense land cities. Tier 'OCEAN' appears at world view; 'SEA' reveals on zoom.
 */
export const OCEAN_AND_SEA_LABELS: SeaLabelDef[] = [
  // Major Oceans (Tier 1)
  {
    id: 'ocean_atlantic_n',
    name: 'KUZEY ATLAS OKYANUSU',
    coords: [-40, 31],
    tier: 'OCEAN',
    angleDeg: -10,
    letterSpacing: 3.2,
  },
  {
    id: 'ocean_atlantic_s',
    name: 'GÜNEY ATLAS OKYANUSU',
    coords: [-11, -27],
    tier: 'OCEAN',
    angleDeg: 8,
    letterSpacing: 2.6,
    sizeScale: 0.88,
  },
  {
    id: 'ocean_indian',
    name: 'HİNT OKYANUSU',
    coords: [76, -15],
    tier: 'OCEAN',
    angleDeg: -4,
    letterSpacing: 3.4,
  },
  {
    id: 'ocean_pacific_w',
    name: 'PASİFİK OKYANUSU',
    coords: [158, 16],
    tier: 'OCEAN',
    angleDeg: -6,
    letterSpacing: 3.4,
  },
  {
    id: 'ocean_pacific_e',
    name: 'BÜYÜK OKYANUS',
    coords: [-136, -12],
    tier: 'OCEAN',
    angleDeg: 5,
    letterSpacing: 3.2,
  },
  {
    id: 'ocean_arctic',
    name: 'KUZEY BUZ DENİZİ',
    coords: [72, 80.5],
    tier: 'OCEAN',
    angleDeg: 0,
    letterSpacing: 2.4,
    sizeScale: 0.86,
  },

  // Regional Historic & Strategic Seas (Tier 2)
  {
    id: 'sea_mediterranean',
    name: 'AKDENİZ',
    coords: [17.8, 34.3],
    tier: 'SEA',
    angleDeg: -5,
    letterSpacing: 2.2,
    sizeScale: 1.0,
  },
  {
    id: 'sea_black',
    name: 'KARADENİZ',
    coords: [34.1, 43.2],
    tier: 'SEA',
    angleDeg: -2,
    letterSpacing: 1.4,
    sizeScale: 0.86,
  },
  {
    id: 'sea_aegean',
    name: 'EGE',
    coords: [25.1, 38.0],
    tier: 'SEA',
    angleDeg: -10,
    letterSpacing: 0.9,
    sizeScale: 0.64,
  },
  {
    id: 'sea_adriatic',
    name: 'ADRİYATİK',
    coords: [15.8, 42.5],
    tier: 'SEA',
    angleDeg: 35,
    letterSpacing: 0.7,
    sizeScale: 0.62,
  },
  {
    id: 'sea_red',
    name: 'KIZILDENİZ',
    coords: [38.3, 20.6],
    tier: 'SEA',
    angleDeg: 58,
    letterSpacing: 0.8,
    sizeScale: 0.64,
  },
  {
    id: 'sea_persian',
    name: 'BASRA',
    coords: [51.3, 26.8],
    tier: 'SEA',
    angleDeg: 28,
    letterSpacing: 0.8,
    sizeScale: 0.62,
  },
  {
    id: 'sea_caspian',
    name: 'HAZAR',
    coords: [51.0, 41.5],
    tier: 'SEA',
    angleDeg: -74,
    letterSpacing: 0.9,
    sizeScale: 0.68,
  },
  {
    id: 'sea_baltic',
    name: 'BALTIK',
    coords: [19.5, 57.3],
    tier: 'SEA',
    angleDeg: -24,
    letterSpacing: 1.0,
    sizeScale: 0.68,
  },
  {
    id: 'sea_north',
    name: 'KUZEY DENİZİ',
    coords: [3.2, 56.6],
    tier: 'SEA',
    angleDeg: -8,
    letterSpacing: 1.1,
    sizeScale: 0.76,
  },
  {
    id: 'sea_biscay',
    name: 'BİSKAY',
    coords: [-5.4, 45.4],
    tier: 'SEA',
    angleDeg: -8,
    letterSpacing: 0.9,
    sizeScale: 0.7,
  },
  {
    id: 'sea_arabian',
    name: 'ARAP DENİZİ',
    coords: [64.0, 14.5],
    tier: 'SEA',
    angleDeg: -6,
    letterSpacing: 1.9,
    sizeScale: 0.95,
  },
  {
    id: 'sea_bengal',
    name: 'BENGAL KÖRFEZİ',
    coords: [88.5, 13.5],
    tier: 'SEA',
    angleDeg: 0,
    letterSpacing: 1.6,
    sizeScale: 0.9,
  },
  {
    id: 'sea_south_china',
    name: 'GÜNEY ÇİN DENİZİ',
    coords: [114.2, 12.6],
    tier: 'SEA',
    angleDeg: -22,
    letterSpacing: 1.6,
    sizeScale: 0.88,
  },
  {
    id: 'sea_japan',
    name: 'DOĞU DENİZİ',
    coords: [134.8, 39.2],
    tier: 'SEA',
    angleDeg: -34,
    letterSpacing: 1.2,
    sizeScale: 0.78,
  },
  {
    id: 'sea_caribbean',
    name: 'KARAYİP DENİZİ',
    coords: [-75.5, 15.2],
    tier: 'SEA',
    angleDeg: -6,
    letterSpacing: 1.6,
    sizeScale: 0.88,
  },
  {
    id: 'sea_mexico',
    name: 'MEKSİKA KÖRFEZİ',
    coords: [-90.2, 25.1],
    tier: 'SEA',
    angleDeg: 0,
    letterSpacing: 1.3,
    sizeScale: 0.82,
  },
];

/**
 * Three open-ocean cartographic compass roses tucked well away from land masses.
 */
export const COMPASS_ROSES: CompassRoseDef[] = [
  { id: 'rose_atlantic', coords: [-37, 23], radiusPx: 26, withRhumbLines: true },
  { id: 'rose_indian', coords: [75, -24], radiusPx: 22, withRhumbLines: true },
  { id: 'rose_pacific', coords: [-140, 10], radiusPx: 23, withRhumbLines: false },
];

/**
 * Pure open-water maritime lanes connecting major historic & modern straits.
 * Drawn beneath land polygons so they naturally hug coasts without crossing inland.
 */
export const MARITIME_SEA_LANES: MaritimeLaneDef[] = [
  {
    id: 'lane_med_black',
    name: 'Akdeniz – Boğazlar Hattı',
    waypoints: [
      [-6.5, 36.0],
      [2.0, 37.8],
      [12.0, 37.2],
      [21.0, 35.6],
      [25.6, 38.6],
      [29.1, 41.2],
      [33.8, 43.8],
    ],
  },
  {
    id: 'lane_levant_suez',
    name: 'Doğu Akdeniz – İskenderiye Hattı',
    waypoints: [
      [21.0, 35.6],
      [29.8, 33.2],
      [33.4, 34.4],
    ],
  },
  {
    id: 'lane_spice_indian',
    name: 'Kızıldeniz – Hint – Malakka Baharat Yolu',
    waypoints: [
      [34.5, 26.8],
      [42.8, 13.0],
      [54.5, 13.8],
      [68.0, 14.2],
      [77.5, 6.2],
      [92.0, 6.0],
      [101.0, 2.5],
      [109.5, 8.5],
      [118.0, 20.5],
      [128.0, 32.5],
    ],
  },
  {
    id: 'lane_hormuz_arabian',
    name: 'Hürmüz – Arap Denizi Hattı',
    waypoints: [
      [51.2, 26.8],
      [56.4, 26.4],
      [62.0, 21.5],
      [68.0, 14.2],
    ],
  },
  {
    id: 'lane_north_baltic',
    name: 'Manş – Kuzey Denizi – Baltık Hansa Hattı',
    waypoints: [
      [-5.5, 49.0],
      [1.4, 51.0],
      [5.5, 55.2],
      [11.2, 57.6],
      [13.4, 55.3],
      [19.6, 57.4],
      [23.5, 59.8],
    ],
  },
  {
    id: 'lane_atlantic_cape',
    name: 'Atlantik – Ümit Burnu Rotası',
    waypoints: [
      [-9.8, 38.5],
      [-17.2, 27.5],
      [-20.5, 12.0],
      [-8.0, -5.0],
      [8.0, -24.0],
      [19.5, -36.5],
      [44.0, -28.0],
      [62.0, -10.0],
      [77.5, 6.2],
    ],
  },
  {
    id: 'lane_transatlantic',
    name: 'Transatlantik Hat',
    waypoints: [
      [-9.8, 38.5],
      [-28.0, 37.5],
      [-52.0, 28.0],
      [-71.0, 21.0],
      [-83.0, 23.8],
    ],
  },
];

/**
 * Returns 0..1 seasonal Arctic sea-ice opacity for the given calendar month (1..12).
 * Peak winter (Dec-Feb) yields distinct translucent Arctic pack-ice shelves; summer melts completely.
 */
export function getArcticSeaIceIntensity(month: number): number {
  if (month === 12 || month === 1 || month === 2) return 0.24;
  if (month === 11 || month === 3) return 0.13;
  if (month === 4 || month === 10) return 0.05;
  return 0;
}

/**
 * Renders wide-tracked uppercase/italic cartographic text cleanly across all browsers
 * without relying on non-standard canvas letterSpacing support.
 */
function drawSpacedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  spacingWorld: number
): void {
  if (spacingWorld <= 0.05 || text.length <= 1) {
    ctx.fillText(text, 0, 0);
    return;
  }
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + spacingWorld * (chars.length - 1);
  let cursor = -totalWidth / 2;
  for (let i = 0; i < chars.length; i++) {
    const chW = widths[i];
    ctx.fillText(chars[i], cursor + chW / 2, 0);
    cursor += chW + spacingWorld;
  }
}

/**
 * Renders the clean Conquerors-inspired flat deep-sea backdrop, subtle coastal shallow-water shelf,
 * optional polar winter pack-ice, and low-contrast sea/ocean labels BEFORE land polygons are painted.
 *
 * Compass roses, graticule grids, tropics parallels, and dashed trade lanes are intentionally omitted
 * from the active render pass to keep the sea crisp, flat, and zero-clutter at every zoom level.
 * Called inside `baseCanvas` redraws only — zero per-frame animation overhead (60 FPS locked).
 */
export function renderCartographicOceanLayer(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  cache: MapGeometryCache;
  visibleFeatures: GeoCountryFeature[];
  classifiedBorders?: ClassifiedBorderMap | null;
  projection: GeoProjection;
  mapMode: MapMode;
  tick: number;
  gameMode?: GameModeId;
  seasonalSnowEnabled?: boolean;
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    cache,
    visibleFeatures,
    classifiedBorders,
    projection,
    tick,
    gameMode,
    seasonalSnowEnabled = true,
  } = params;

  const invK = 1 / Math.max(0.5, transform.k);

  // 1. Crisp Flat Deep-Sea Backdrop (Screen Space — zero radial/gradient blur)
  ctx.fillStyle = '#0B1828';
  ctx.fillRect(0, 0, width, height);

  // Enter World Space for projected water basin & shallow coastal shelf
  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(transform.k, transform.k);

  // 2. Clean Flat Conquerors Deep-Water Basin
  if (cache.spherePath) {
    ctx.fillStyle = '#122842';
    ctx.fill(cache.spherePath);

    ctx.save();
    ctx.clip(cache.spherePath);

    // 2B. Subtle Polar Pack-Ice Shelf in Winter (only when seasonal snow is enabled)
    if (seasonalSnowEnabled) {
      const month = getCalendarMonthForTick(tick, gameMode);
      const iceAlpha = getArcticSeaIceIntensity(month) * 0.65;
      if (iceAlpha > 0.01) {
        const arcticPt = projection([0, 75]);
        const topPt = projection([0, 89]);
        if (arcticPt && topPt) {
          const zoomT = Math.max(0, Math.min(1, (transform.k - 1.6) / 2.6));
          const fadedIceAlpha = iceAlpha * (1 - zoomT * 0.8);
          const iceGrad = ctx.createLinearGradient(0, topPt[1], 0, arcticPt[1] + 18);
          iceGrad.addColorStop(0, `rgba(226, 240, 252, ${fadedIceAlpha})`);
          iceGrad.addColorStop(0.6, `rgba(191, 224, 246, ${fadedIceAlpha * 0.45})`);
          iceGrad.addColorStop(1, 'rgba(191, 224, 246, 0)');
          ctx.fillStyle = iceGrad;
          ctx.fillRect(-width, topPt[1] - 40, width * 3, arcticPt[1] - topPt[1] + 64);
        }
      }
    }

    // 3. Minimal Low-Contrast Sea & Ocean Watermark Labels
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const lbl of OCEAN_AND_SEA_LABELS) {
      const isOcean = lbl.tier === 'OCEAN';
      if (!isOcean && transform.k < 1.55) continue;
      if (isOcean && transform.k > 3.8) continue;

      const pt = projection(lbl.coords);
      if (!pt) continue;

      const scale = lbl.sizeScale ?? 1.0;
      const baseFontPx = isOcean
        ? Math.max(6.2, Math.min(12.2, 10.6 * invK * Math.sqrt(transform.k)))
        : Math.max(3.8, Math.min(8.2, 7.6 * invK * Math.pow(transform.k, 0.3)));
      const fontPx = baseFontPx * scale;

      const alpha = isOcean
        ? Math.max(0.11, Math.min(0.26, 0.31 - transform.k * 0.045))
        : Math.max(0.12, Math.min(0.28, (transform.k - 1.45) * 0.2));

      ctx.save();
      ctx.translate(pt[0], pt[1]);
      if (lbl.angleDeg) {
        ctx.rotate((lbl.angleDeg * Math.PI) / 180);
      }
      ctx.font = `italic 600 ${fontPx}px "Cinzel", Georgia, "Times New Roman", serif`;
      ctx.fillStyle = `rgba(176, 210, 238, ${alpha})`;
      drawSpacedCenteredText(
        ctx,
        lbl.name,
        (lbl.letterSpacing || 1.3) * invK * (isOcean ? 1.05 : 0.65)
      );
      ctx.restore();
    }
    ctx.restore();

    // 4. Clean Two-Step Shallow Coastal Water Shelf (strictly inside spherePath clip so
    // wide coastal halos near Chukotka/Fiji/polar edges never bleed outside the globe!)
    if (classifiedBorders && visibleFeatures.length > 0) {
      const outerShelfW = Math.min(
        9.2,
        Math.max(2.8, 6.8 / Math.pow(transform.k, 0.78))
      );
      const innerShelfW = Math.min(
        3.8,
        Math.max(1.2, 2.7 / Math.pow(transform.k, 0.78))
      );

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      ctx.strokeStyle = 'rgba(34, 86, 128, 0.42)';
      ctx.lineWidth = outerShelfW;
      for (const feat of visibleFeatures) {
        const coastPath = classifiedBorders.get(feat.id)?.coastline;
        if (coastPath) ctx.stroke(coastPath);
      }

      ctx.strokeStyle = 'rgba(58, 124, 172, 0.34)';
      ctx.lineWidth = innerShelfW;
      for (const feat of visibleFeatures) {
        const coastPath = classifiedBorders.get(feat.id)?.coastline;
        if (coastPath) ctx.stroke(coastPath);
      }

      ctx.restore();
    }

    ctx.restore(); // end spherePath clip

    // Crisp subtle dark-slate globe edge
    ctx.lineWidth = 1.1 * invK;
    ctx.strokeStyle = 'rgba(6, 14, 24, 0.85)';
    ctx.stroke(cache.spherePath);
  } else if (classifiedBorders && visibleFeatures.length > 0) {
    // Fallback coastal shelf when spherePath is unavailable (e.g. headless test stub)
    const outerShelfW = Math.min(
      9.2,
      Math.max(2.8, 6.8 / Math.pow(transform.k, 0.78))
    );
    const innerShelfW = Math.min(
      3.8,
      Math.max(1.2, 2.7 / Math.pow(transform.k, 0.78))
    );

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.strokeStyle = 'rgba(34, 86, 128, 0.42)';
    ctx.lineWidth = outerShelfW;
    for (const feat of visibleFeatures) {
      const coastPath = classifiedBorders.get(feat.id)?.coastline;
      if (coastPath) ctx.stroke(coastPath);
    }

    ctx.strokeStyle = 'rgba(58, 124, 172, 0.34)';
    ctx.lineWidth = innerShelfW;
    for (const feat of visibleFeatures) {
      const coastPath = classifiedBorders.get(feat.id)?.coastline;
      if (coastPath) ctx.stroke(coastPath);
    }

    ctx.restore();
  }

  ctx.restore();
}
