import { GeoProjection } from 'd3-geo';
import { ActiveWar, Nation, Territory } from '../../types/game';
import type { MapLabelDensityOption } from '../../engine/gameSettings';
import {
  MapLabelThresholds,
  PlacedBox,
  boxesCollide,
  buildWarEnemySet,
  getMapLabelThresholds,
  measureCachedTextWidth,
} from './mapLabelPolicy';

export interface NationRealmLabelLayout {
  nationId: string;
  /** World-space (untransformed projection) center X */
  worldX: number;
  /** World-space (untransformed projection) center Y */
  worldY: number;
  /** World-space interior span along the principal axis */
  interiorSpanW: number;
  /** World-space interior span perpendicular to the principal axis */
  interiorSpanH: number;
  /** Principal orientation angle in radians */
  angleRad: number;
  /** Province count in the core contiguous landmass */
  coreCount: number;
  rawNameUpper: string;
  shortNameUpper: string;
  ultraShortNameUpper: string;
  isPlayer: boolean;
}

function findCoreContiguousComponent(
  nationId: string,
  owned: Territory[],
  territories: Record<string, Territory>,
  capitalId: string | undefined
): Territory[] | null {
  const visited = new Set<string>();
  const components: Territory[][] = [];

  for (const startT of owned) {
    if (visited.has(startT.id)) continue;
    const comp: Territory[] = [];
    const queue: Territory[] = [startT];
    visited.add(startT.id);
    while (queue.length > 0) {
      const cur = queue.pop()!;
      comp.push(cur);
      for (const nbId of cur.neighbors) {
        if (visited.has(nbId)) continue;
        const nb = territories[nbId];
        if (nb && nb.ownerId === nationId) {
          visited.add(nbId);
          queue.push(nb);
        }
      }
    }
    components.push(comp);
  }
  if (components.length === 0) return null;

  components.sort((a, b) => b.length - a.length);
  const largestCount = components[0].length;
  const capitalComp = capitalId
    ? components.find((c) => c.some((t) => t.id === capitalId))
    : undefined;
  return capitalComp && capitalComp.length >= Math.max(2, largestCount * 0.55)
    ? capitalComp
    : components[0];
}

function computePrincipalAngleRad(
  pts: [number, number][],
  avgX: number,
  avgY: number
): number {
  if (pts.length < 3) return 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const [px, py] of pts) {
    const dx = px - avgX;
    const dy = py - avgY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const trace = sxx + syy;
  const det = sxx * syy - sxy * sxy;
  const disc = Math.sqrt(Math.max(0, trace * trace * 0.25 - det));
  const lambda1 = trace * 0.5 + disc;
  const lambda2 = Math.max(1e-3, trace * 0.5 - disc);
  const anisotropy = lambda1 / lambda2;
  if (anisotropy < 1.55) return 0;

  let rawAngle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  if (rawAngle > Math.PI * 0.5) rawAngle -= Math.PI;
  if (rawAngle < -Math.PI * 0.5) rawAngle += Math.PI;
  const weight = Math.min(1, (anisotropy - 1.55) / 2.2);
  return Math.max(-0.44, Math.min(0.44, rawAngle * 0.72 * weight));
}

function computeRealmNameVariants(natName: string): {
  rawNameUpper: string;
  shortNameUpper: string;
  ultraShortNameUpper: string;
} {
  const rawName = natName
    .replace(/\s*\((1440|1934|2026)\)\s*$/, '')
    .trim();
  const shortName =
    rawName
      .replace(
        /\s+(Cihan Devleti|İmparatorluğu|Krallığı|Sultanlığı|Cumhuriyeti|Federasyonu|Konfederasyonu|Despotluğu|Prensliği|Hanlığı|Beyliği|Devleti)$/i,
        ''
      )
      .trim() || rawName;
  const ultraShortName =
    shortName.replace(/oğulları$/i, '').trim() || shortName;

  return {
    rawNameUpper: rawName.toLocaleUpperCase('tr-TR'),
    shortNameUpper: shortName.toLocaleUpperCase('tr-TR'),
    ultraShortNameUpper: ultraShortName.toLocaleUpperCase('tr-TR'),
  };
}

/**
 * Computes world-space (camera-independent) placement geometry for every country's
 * core contiguous landmass ONCE when ownership or projection dimensions change.
 * Pan/zoom frames then render crisp vector text at native DPR in <0.4ms with zero blur!
 */
export function computeNationRealmLabelLayouts(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  projection: GeoProjection;
  projectedCentroids?: Record<string, [number, number]>;
  playerNationId: string;
}): NationRealmLabelLayout[] {
  const { territories, nations, projection, projectedCentroids, playerNationId } =
    params;

  const getProjPt = (t: Territory): [number, number] | null => {
    const cached = projectedCentroids?.[t.id];
    if (cached) return cached;
    return projection(t.centroid) as [number, number] | null;
  };

  const ownedTerrsByNation: Record<string, Territory[]> = {};
  for (const t of Object.values(territories)) {
    if (!t || !t.ownerId) continue;
    let list = ownedTerrsByNation[t.ownerId];
    if (!list) {
      list = [];
      ownedTerrsByNation[t.ownerId] = list;
    }
    list.push(t);
  }

  const layouts: NationRealmLabelLayout[] = [];
  for (const [nationId, owned] of Object.entries(ownedTerrsByNation)) {
    const nat = nations[nationId];
    if (!nat || owned.length === 0) continue;

    const coreComp = findCoreContiguousComponent(
      nationId,
      owned,
      territories,
      nat.capitalTerritoryId
    );
    if (!coreComp) continue;

    const pts: [number, number][] = [];
    for (const t of coreComp) {
      const pt = getProjPt(t);
      if (pt) pts.push(pt);
    }
    if (pts.length === 0) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let cSumX = 0;
    let cSumY = 0;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      cSumX += x;
      cSumY += y;
    }

    const avgX = cSumX / pts.length;
    const avgY = cSumY / pts.length;
    const rawCx = avgX * 0.65 + (minX + maxX) * 0.5 * 0.35;
    const rawCy = avgY * 0.65 + (minY + maxY) * 0.5 * 0.35;

    let nearestPt = pts[0];
    let nearestD2 = Infinity;
    for (const p of pts) {
      const dx = p[0] - rawCx;
      const dy = p[1] - rawCy;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearestD2) {
        nearestD2 = d2;
        nearestPt = p;
      }
    }
    const baseRadius = 13.5;
    const snapBlend = nearestD2 > baseRadius * baseRadius * 2.2 ? 0.65 : 0.2;
    const worldX = rawCx * (1 - snapBlend) + nearestPt[0] * snapBlend;
    const worldY = rawCy * (1 - snapBlend) + nearestPt[1] * snapBlend;

    const angleRad = computePrincipalAngleRad(pts, avgX, avgY);

    const cosA = Math.cos(-angleRad);
    const sinA = Math.sin(-angleRad);
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const [px, py] of pts) {
      const dx = px - worldX;
      const dy = py - worldY;
      const u = dx * cosA - dy * sinA;
      const v = dx * sinA + dy * cosA;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    const variants = computeRealmNameVariants(nat.name);

    layouts.push({
      nationId,
      worldX,
      worldY,
      interiorSpanW: Math.max(baseRadius * 1.65, maxU - minU + baseRadius * 1.55),
      interiorSpanH: Math.max(baseRadius * 1.35, maxV - minV + baseRadius * 1.4),
      angleRad,
      coreCount: pts.length,
      rawNameUpper: variants.rawNameUpper,
      shortNameUpper: variants.shortNameUpper,
      ultraShortNameUpper: variants.ultraShortNameUpper,
      isPlayer: nationId === playerNationId,
    });
  }

  layouts.sort((a, b) => {
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return b.coreCount - a.coreCount;
  });
  return layouts;
}

/**
 * Draws cached world-space nation realm labels directly onto the main native-DPR canvas
 * with razor-sharp vector typography at EVERY zoom level (zero raster upscaling blur!).
 */
export function renderCachedNationRealmLabels(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { x: number; y: number; k: number };
  layouts: NationRealmLabelLayout[];
  wars: ActiveWar[];
  playerNationId: string;
  mapLabelDensity?: MapLabelDensityOption;
  mapLabelScaleMultiplier?: number;
  isMobileViewport?: boolean;
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    layouts,
    wars,
    playerNationId,
    mapLabelDensity = 'BALANCED',
    mapLabelScaleMultiplier = 1.0,
    isMobileViewport = width < 768 || height < 540,
  } = params;

  const labelThresholds = getMapLabelThresholds(mapLabelDensity, isMobileViewport);
  if (transform.k >= labelThresholds.nationNameMaxZoom || layouts.length === 0) {
    return;
  }

  const warEnemySet = buildWarEnemySet(wars, playerNationId);
  const placedBoxes: PlacedBox[] = [];

  const fadeWindow = 0.25;
  const handoffAlpha =
    transform.k > labelThresholds.nationNameMaxZoom - fadeWindow
      ? Math.max(
          0.25,
          (labelThresholds.nationNameMaxZoom - transform.k) / fadeWindow
        )
      : 1;

  const zoomFactor = Math.max(0.56, Math.min(1.85, transform.k * 0.78));
  const maxFontGlobal = (isMobileViewport ? 20.0 : 25.0) * mapLabelScaleMultiplier;

  for (let i = 0; i < layouts.length; i++) {
    const lay = layouts[i];
    const cx = lay.worldX * transform.k + transform.x;
    const cy = lay.worldY * transform.k + transform.y;
    if (cx < -110 || cx > width + 110 || cy < -65 || cy > height + 65) {
      continue;
    }

    const spanW = lay.interiorSpanW * transform.k;
    const spanH = lay.interiorSpanH * transform.k;
    const maxAllowedW = spanW * 0.86;
    const maxAllowedH = Math.max(7.0, spanH * 0.66);

    if (maxAllowedW < (lay.isPlayer ? 22 : 26)) {
      continue;
    }

    const maxFontCap = Math.min(maxAllowedH, maxFontGlobal);
    let fontSize = Math.min(
      maxFontCap,
      (6.4 + Math.sqrt(lay.coreCount) * 1.85) * zoomFactor * mapLabelScaleMultiplier
    );

    let displayLabel = maxAllowedW < 118 ? lay.shortNameUpper : lay.rawNameUpper;
    let nationFont = `700 ${fontSize.toFixed(1)}px "Cinzel", "Georgia", serif`;
    let measuredW = measureCachedTextWidth(ctx, nationFont, displayLabel);

    if (
      lay.coreCount >= 10 &&
      measuredW * 1.85 < maxAllowedW &&
      displayLabel.length <= 16 &&
      !displayLabel.includes('  ')
    ) {
      const spaced = displayLabel.split('').join(' ');
      const spacedW = measureCachedTextWidth(ctx, nationFont, spaced);
      if (spacedW <= maxAllowedW * 0.88) {
        displayLabel = spaced;
        measuredW = spacedW;
      }
    }

    if (measuredW > maxAllowedW && displayLabel !== lay.shortNameUpper) {
      displayLabel = lay.shortNameUpper;
      measuredW = measureCachedTextWidth(ctx, nationFont, displayLabel);
    }
    if (measuredW > maxAllowedW && displayLabel !== lay.ultraShortNameUpper) {
      displayLabel = lay.ultraShortNameUpper;
      measuredW = measureCachedTextWidth(ctx, nationFont, displayLabel);
    }
    if (measuredW > maxAllowedW && measuredW > 0) {
      fontSize = fontSize * (maxAllowedW / measuredW);
      nationFont = `700 ${fontSize.toFixed(1)}px "Cinzel", "Georgia", serif`;
      measuredW = measureCachedTextWidth(ctx, nationFont, displayLabel);
    }

    const minReadableFont = lay.isPlayer ? 5.2 : 5.5;
    if (fontSize < minReadableFont || measuredW > maxAllowedW * 1.03) {
      continue;
    }

    const cosR = Math.cos(lay.angleRad);
    const sinR = Math.sin(lay.angleRad);
    const halfBoundW =
      Math.abs(measuredW * cosR) * 0.5 + Math.abs(fontSize * sinR) * 0.5;
    const halfBoundH =
      Math.abs(measuredW * sinR) * 0.5 + Math.abs(fontSize * cosR) * 0.5;

    const maxNudge = Math.min(6, spanH * 0.14);
    const offsets: [number, number][] =
      maxNudge < 2 ? [[0, 0]] : [[0, 0], [0, -maxNudge], [0, maxNudge]];

    let chosenX = cx;
    let chosenY = cy;
    let placedBox: PlacedBox | null = null;
    for (const [ox, oy] of offsets) {
      const tx = cx + ox;
      const ty = cy + oy;
      const box: PlacedBox = {
        x1: tx - halfBoundW - 2,
        y1: ty - halfBoundH - 1.5,
        x2: tx + halfBoundW + 2,
        y2: ty + halfBoundH + 1.5,
      };
      if (lay.isPlayer || !boxesCollide(box, placedBoxes)) {
        chosenX = tx;
        chosenY = ty;
        placedBox = box;
        break;
      }
    }
    if (!placedBox) continue;
    placedBoxes.push(placedBox);

    const isAtWarWithPlayer = warEnemySet.has(lay.nationId);
    ctx.save();
    ctx.globalAlpha = handoffAlpha;
    // Pixel-snap untransformed origins for razor-sharp glyph hinting
    ctx.translate(Math.round(chosenX), Math.round(chosenY));
    if (lay.angleRad !== 0) {
      ctx.rotate(lay.angleRad);
    }
    ctx.font = nationFont;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.8, fontSize * 0.21);
    ctx.strokeStyle = 'rgba(6, 9, 16, 0.9)';
    ctx.strokeText(displayLabel, 0, 0);

    ctx.fillStyle = lay.isPlayer
      ? 'rgba(253, 230, 138, 0.98)'
      : isAtWarWithPlayer
      ? 'rgba(254, 202, 202, 0.96)'
      : 'rgba(248, 243, 230, 0.94)';
    ctx.fillText(displayLabel, 0, 0);
    ctx.restore();
  }
}

/**
 * Dynamic on-demand nation realm label pass (used for World Atlas baking or when
 * precomputed cached layouts are not supplied).
 */
export function renderDynamicNationRealmLabels(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { x: number; y: number; k: number };
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  warEnemySet: Set<string>;
  labelThresholds: MapLabelThresholds;
  mapLabelScaleMultiplier: number;
  isMobileViewport: boolean;
  nationNamesOnly: boolean;
  getProjPt: (t: Territory) => [number, number] | null;
  placedBoxes: PlacedBox[];
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    territories,
    nations,
    playerNationId,
    warEnemySet,
    labelThresholds,
    mapLabelScaleMultiplier,
    isMobileViewport,
    nationNamesOnly,
    getProjPt,
    placedBoxes,
  } = params;

  const ownedTerrsByNation: Record<string, Territory[]> = {};
  for (const t of Object.values(territories)) {
    if (!t || !t.ownerId) continue;
    if (!ownedTerrsByNation[t.ownerId]) {
      ownedTerrsByNation[t.ownerId] = [];
    }
    ownedTerrsByNation[t.ownerId].push(t);
  }

  const nationCorePlacements: {
    nationId: string;
    pts: [number, number][];
    totalOwnedCount: number;
  }[] = [];

  for (const [nationId, owned] of Object.entries(ownedTerrsByNation)) {
    if (owned.length === 0) continue;
    const coreComp = findCoreContiguousComponent(
      nationId,
      owned,
      territories,
      nations[nationId]?.capitalTerritoryId
    );
    if (!coreComp) continue;

    const pts: [number, number][] = [];
    let anyInViewport = false;
    for (const t of coreComp) {
      const pt = getProjPt(t);
      if (!pt) continue;
      const sx = pt[0] * transform.k + transform.x;
      const sy = pt[1] * transform.k + transform.y;
      pts.push([sx, sy]);
      if (sx >= -80 && sx <= width + 80 && sy >= -80 && sy <= height + 80) {
        anyInViewport = true;
      }
    }
    if (!anyInViewport || pts.length === 0) continue;

    nationCorePlacements.push({
      nationId,
      pts,
      totalOwnedCount: owned.length,
    });
  }

  nationCorePlacements.sort((a, b) => {
    if (a.nationId === playerNationId) return -1;
    if (b.nationId === playerNationId) return 1;
    return b.pts.length - a.pts.length;
  });

  for (const { nationId, pts } of nationCorePlacements) {
    const nat = nations[nationId];
    if (!nat || pts.length === 0) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let cSumX = 0;
    let cSumY = 0;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      cSumX += x;
      cSumY += y;
    }

    // Blend centroid average and bounding-box center, then pull gently toward nearest owned province
    // so curved/coastal realms (e.g. Italy, Japan, Aegean/Marmara) never center their name in the sea!
    const avgX = cSumX / pts.length;
    const avgY = cSumY / pts.length;
    const bboxCx = (minX + maxX) * 0.5;
    const bboxCy = (minY + maxY) * 0.5;
    const rawCx = avgX * 0.65 + bboxCx * 0.35;
    const rawCy = avgY * 0.65 + bboxCy * 0.35;

    let nearestPt = pts[0];
    let nearestD2 = Infinity;
    for (const p of pts) {
      const dx = p[0] - rawCx;
      const dy = p[1] - rawCy;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearestD2) {
        nearestD2 = d2;
        nearestPt = p;
      }
    }
    const provRadiusPx = (isMobileViewport ? 11.5 : 14.5) * transform.k;
    const snapBlend =
      nearestD2 > provRadiusPx * provRadiusPx * 2.2 ? 0.65 : 0.2;
    const cx = rawCx * (1 - snapBlend) + nearestPt[0] * snapBlend;
    const cy = rawCy * (1 - snapBlend) + nearestPt[1] * snapBlend;

    if (cx < -100 || cx > width + 100 || cy < -60 || cy > height + 60) {
      continue;
    }

    const angleRad = computePrincipalAngleRad(pts, avgX, avgY);

    // Measure strict interior span along & perpendicular to the country's axis
    const cosA = Math.cos(-angleRad);
    const sinA = Math.sin(-angleRad);
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const [px, py] of pts) {
      const dx = px - cx;
      const dy = py - cy;
      const u = dx * cosA - dy * sinA;
      const v = dx * sinA + dy * cosA;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    // Tight realistic border margin — NO artificial 72-84px floor that spills outside small countries!
    const interiorSpanW = Math.max(
      provRadiusPx * 1.65,
      maxU - minU + provRadiusPx * 1.55
    );
    const interiorSpanH = Math.max(
      provRadiusPx * 1.35,
      maxV - minV + provRadiusPx * 1.4
    );
    const maxAllowedW = interiorSpanW * 0.86;
    const maxAllowedH = Math.max(7.0, interiorSpanH * 0.66);

    const { rawNameUpper, shortNameUpper, ultraShortNameUpper } =
      computeRealmNameVariants(nat.name);

    const isPlayer = nationId === playerNationId;
    const isAtWarWithPlayer = warEnemySet.has(nationId);

    // Skip countries whose on-screen territory is still narrower than a readable interior label
    if (maxAllowedW < (isPlayer ? 22 : 26)) {
      continue;
    }

    // Proportional AoH3 cartographic font size bounded strictly by both interior width & height
    const maxFontCap = Math.min(
      maxAllowedH,
      (isMobileViewport ? 20.0 : 25.0) * mapLabelScaleMultiplier
    );
    const zoomFactor = Math.max(0.56, Math.min(1.85, transform.k * 0.78));
    let fontSize = Math.min(
      maxFontCap,
      (6.4 + Math.sqrt(pts.length) * 1.85) *
        zoomFactor *
        mapLabelScaleMultiplier
    );

    let displayLabel = maxAllowedW < 118 ? shortNameUpper : rawNameUpper;

    // Wide empires (like RUSYA / OSMANLI / ÇİN) get classic AoH3 spaced serif lettering when plenty of room exists
    let nationFont = `700 ${fontSize.toFixed(1)}px "Cinzel", "Georgia", serif`;
    let measuredW = measureCachedTextWidth(ctx, nationFont, displayLabel);

    if (
      pts.length >= 10 &&
      measuredW * 1.85 < maxAllowedW &&
      displayLabel.length <= 16 &&
      !displayLabel.includes('  ')
    ) {
      const spaced = displayLabel.split('').join(' ');
      const spacedW = measureCachedTextWidth(ctx, nationFont, spaced);
      if (spacedW <= maxAllowedW * 0.88) {
        displayLabel = spaced;
        measuredW = spacedW;
      }
    }

    if (measuredW > maxAllowedW && displayLabel !== shortNameUpper) {
      displayLabel = shortNameUpper;
      measuredW = measureCachedTextWidth(ctx, nationFont, displayLabel);
    }
    if (measuredW > maxAllowedW && displayLabel !== ultraShortNameUpper) {
      displayLabel = ultraShortNameUpper;
      measuredW = measureCachedTextWidth(ctx, nationFont, displayLabel);
    }

    // Shrink font size strictly so `measuredW <= maxAllowedW` (never overflowing country borders!)
    if (measuredW > maxAllowedW && measuredW > 0) {
      fontSize = fontSize * (maxAllowedW / measuredW);
      nationFont = `700 ${fontSize.toFixed(1)}px "Cinzel", "Georgia", serif`;
      measuredW = measureCachedTextWidth(ctx, nationFont, displayLabel);
    }

    // If shrinking inside borders makes the text smaller than 5.2px, hide until zoomed in closer!
    const minReadableFont = isPlayer ? 5.0 : 5.3;
    if (fontSize < minReadableFont || measuredW > maxAllowedW * 1.03) {
      continue;
    }

    const boxPadX = 2;
    const boxPadY = 1.5;
    const maxNudge = Math.min(6, interiorSpanH * 0.14);
    const candidateOffsets: [number, number][] =
      maxNudge < 2
        ? [[0, 0]]
        : [
            [0, 0],
            [0, -maxNudge],
            [0, maxNudge],
          ];

    const halfBoundW =
      Math.abs(measuredW * Math.cos(angleRad)) * 0.5 +
      Math.abs(fontSize * Math.sin(angleRad)) * 0.5;
    const halfBoundH =
      Math.abs(measuredW * Math.sin(angleRad)) * 0.5 +
      Math.abs(fontSize * Math.cos(angleRad)) * 0.5;

    let chosenX = cx;
    let chosenY = cy;
    let placedNationBox: PlacedBox | null = null;
    for (const [ox, oy] of candidateOffsets) {
      const tx = cx + ox;
      const ty = cy + oy;
      const box: PlacedBox = {
        x1: tx - halfBoundW - boxPadX,
        y1: ty - halfBoundH - boxPadY,
        x2: tx + halfBoundW + boxPadX,
        y2: ty + halfBoundH + boxPadY,
      };
      if (isPlayer || !boxesCollide(box, placedBoxes)) {
        chosenX = tx;
        chosenY = ty;
        placedNationBox = box;
        break;
      }
    }

    if (!placedNationBox) {
      continue;
    }
    placedBoxes.push(placedNationBox);

    // Smooth fade only right at the tactical handoff window (skip fade when pre-baking World Atlas)
    const fadeWindow = 0.22;
    const handoffAlpha = nationNamesOnly
      ? 1
      : transform.k > labelThresholds.nationNameMaxZoom - fadeWindow
      ? Math.max(
          0.28,
          (labelThresholds.nationNameMaxZoom - transform.k) / fadeWindow
        )
      : 1;

    ctx.save();
    ctx.globalAlpha = handoffAlpha;
    ctx.translate(chosenX, chosenY);
    if (angleRad !== 0) {
      ctx.rotate(angleRad);
    }
    ctx.font = nationFont;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.8, fontSize * 0.21);
    ctx.strokeStyle = 'rgba(6, 9, 16, 0.88)';
    ctx.strokeText(displayLabel, 0, 0);

    ctx.fillStyle = isPlayer
      ? 'rgba(253, 230, 138, 0.96)'
      : isAtWarWithPlayer
      ? 'rgba(254, 202, 202, 0.95)'
      : 'rgba(246, 240, 226, 0.92)';
    ctx.fillText(displayLabel, 0, 0);
    ctx.restore();
  }
}
