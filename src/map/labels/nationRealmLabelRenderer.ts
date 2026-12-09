import { GeoProjection } from 'd3-geo';
import { ActiveWar, Nation, Territory } from '../../types/game';
import type { MapLabelDensityOption } from '../../engine/gameSettings';
import {
  MapLabelThresholds,
  PlacedBox,
  boxesCollide,
  buildWarEnemySet,
  getMapLabelThresholds,
} from './mapLabelPolicy';
import {
  computeNationRealmTypography,
  drawNationRealmTypography,
} from './nationRealmTypography';

export interface NationRealmLabelLayout {
  nationId: string;
  /** World-space (untransformed projection) center X */
  worldX: number;
  /** World-space (untransformed projection) center Y */
  worldY: number;
  /** Solid interior span along the principal axis (world units) */
  interiorSpanW: number;
  /** Solid interior span perpendicular to the principal axis (world units) */
  interiorSpanH: number;
  /** Real estimated solid land area in world units^2 */
  solidWorldArea: number;
  /** Principal orientation angle in radians */
  angleRad: number;
  /** Province count in the core contiguous landmass */
  coreCount: number;
  rawNameUpper: string;
  shortNameUpper: string;
  ultraShortNameUpper: string;
  isPlayer: boolean;
}

type FeatureBoundMap = Record<
  string,
  { width: number; height: number; area?: number }
>;

function getProvinceWorldExtent(
  t: Territory,
  featureWorldBounds?: FeatureBoundMap,
  fallbackSpan = 7.0
): { w: number; h: number; area: number } {
  const b = featureWorldBounds?.[t.id];
  if (b && Number.isFinite(b.width) && Number.isFinite(b.height) && b.width > 0 && b.height > 0) {
    const area =
      typeof b.area === 'number' && Number.isFinite(b.area) && b.area > 0
        ? b.area
        : Math.max(4, b.width * b.height * 0.65);
    const equivSide = Math.sqrt(area);
    // Clamp archipelago/multi-polygon island provinces (e.g. Tromsø+Svalbard, Harstad)
    // so ocean gaps inside a bounding box never bloat mainland label dimensions
    const w = Math.min(b.width, Math.max(4.0, equivSide * 1.6));
    const h = Math.min(b.height, Math.max(4.0, equivSide * 1.6));
    return { w, h, area };
  }
  return { w: fallbackSpan, h: fallbackSpan, area: fallbackSpan * fallbackSpan * 0.65 };
}

function findCoreContiguousComponent(
  nationId: string,
  owned: Territory[],
  territories: Record<string, Territory>,
  capitalId: string | undefined,
  getWorldPt?: (t: Territory) => [number, number] | null,
  featureWorldBounds?: FeatureBoundMap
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
      const curPt = getWorldPt ? getWorldPt(cur) : null;
      const curExt = getProvinceWorldExtent(cur, featureWorldBounds);
      for (const nbId of cur.neighbors) {
        if (visited.has(nbId)) continue;
        const nb = territories[nbId];
        if (!nb || nb.ownerId !== nationId) continue;

        // Prevent sea-strait adjacency hops (e.g. Denmark->Norway->Iceland->Greenland)
        // from fusing disconnected islands/peninsulas when real polygon extents are known
        if (curPt && getWorldPt && featureWorldBounds?.[cur.id] && featureWorldBounds?.[nb.id]) {
          const nbPt = getWorldPt(nb);
          if (nbPt) {
            const dist = Math.hypot(nbPt[0] - curPt[0], nbPt[1] - curPt[1]);
            const nbExt = getProvinceWorldExtent(nb, featureWorldBounds);
            const avgSize = (curExt.w + curExt.h + nbExt.w + nbExt.h) * 0.25;
            const maxLandHop = Math.max(9.5, avgSize * 1.95);
            if (dist > maxLandHop) continue;
          }
        }

        visited.add(nbId);
        queue.push(nb);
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
  return capitalComp && capitalComp.length >= Math.max(2, largestCount * 0.42)
    ? capitalComp
    : components[0];
}

function computePrincipalAngleRad(
  pts: { x: number; y: number; weight: number }[],
  avgX: number,
  avgY: number
): number {
  if (pts.length < 3) return 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let totalW = 0;
  for (const p of pts) {
    const dx = p.x - avgX;
    const dy = p.y - avgY;
    sxx += dx * dx * p.weight;
    syy += dy * dy * p.weight;
    sxy += dx * dy * p.weight;
    totalW += p.weight;
  }
  if (totalW <= 0) return 0;
  const trace = sxx + syy;
  const det = sxx * syy - sxy * sxy;
  const disc = Math.sqrt(Math.max(0, trace * trace * 0.25 - det));
  const lambda1 = trace * 0.5 + disc;
  const lambda2 = Math.max(1e-3, trace * 0.5 - disc);
  const anisotropy = lambda1 / lambda2;
  if (anisotropy < 1.42) return 0;

  let rawAngle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  if (rawAngle > Math.PI * 0.5) rawAngle -= Math.PI;
  if (rawAngle < -Math.PI * 0.5) rawAngle += Math.PI;
  const weight = Math.min(1, (anisotropy - 1.42) / 1.9);
  return Math.max(-0.5, Math.min(0.5, rawAngle * 0.78 * weight));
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

interface CoreLandmassGeometry {
  worldX: number;
  worldY: number;
  interiorSpanW: number;
  interiorSpanH: number;
  solidWorldArea: number;
  angleRad: number;
}

function solveCoreLandmassGeometry(
  coreComp: Territory[],
  getProjPt: (t: Territory) => [number, number] | null,
  featureWorldBounds?: FeatureBoundMap
): CoreLandmassGeometry | null {
  const coreIds = new Set(coreComp.map((t) => t.id));
  const nodes: {
    x: number;
    y: number;
    w: number;
    h: number;
    area: number;
    coreDeg: number;
  }[] = [];
  for (const t of coreComp) {
    const pt = getProjPt(t);
    if (!pt) continue;
    const ext = getProvinceWorldExtent(t, featureWorldBounds);
    let coreDeg = 0;
    for (const nbId of t.neighbors) {
      if (coreIds.has(nbId)) coreDeg++;
    }
    nodes.push({ x: pt[0], y: pt[1], w: ext.w, h: ext.h, area: ext.area, coreDeg });
  }
  if (nodes.length === 0) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let totalArea = 0;
  let sumW = 0;
  let sumH = 0;
  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
    totalArea += n.area;
    sumW += n.w;
    sumH += n.h;
  }

  const avgProvW = sumW / nodes.length;
  const avgProvH = sumH / nodes.length;
  const avgProvR = (avgProvW + avgProvH) * 0.25;
  const clusterRadius = Math.max(8, avgProvR * 3.6);
  const clusterR2 = clusterRadius * clusterRadius;

  let wSumX = 0;
  let wSumY = 0;
  let totalWeight = 0;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    let localDensity = 1;
    if (nodes.length >= 5) {
      for (let j = 0; j < nodes.length; j++) {
        if (i === j) continue;
        const m = nodes[j];
        const dx = m.x - n.x;
        const dy = m.y - n.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= clusterR2 * 2.5) {
          localDensity += 1 / (1 + d2 / clusterR2);
        }
      }
    }
    // Anchor labels into the thickest, densest mainland belly rather than
    // polar-stretched Arctic/coastal extremities (e.g. northern Norway fjords).
    const posW =
      Math.min(6.5, Math.sqrt(Math.max(4, n.area))) *
      (0.55 + 0.22 * Math.min(5, n.coreDeg)) *
      Math.pow(localDensity, nodes.length >= 8 ? 1.25 : 0.7);
    wSumX += n.x * posW;
    wSumY += n.y * posW;
    totalWeight += posW;
  }

  const avgX = wSumX / totalWeight;
  const avgY = wSumY / totalWeight;

  const rawCx = avgX * 0.9 + (minX + maxX) * 0.5 * 0.1;
  const rawCy = avgY * 0.9 + (minY + maxY) * 0.5 * 0.1;

  let nearestNode = nodes[0];
  let nearestD2 = Infinity;
  for (const n of nodes) {
    const dx = n.x - rawCx;
    const dy = n.y - rawCy;
    const d2 = dx * dx + dy * dy;
    if (d2 < nearestD2) {
      nearestD2 = d2;
      nearestNode = n;
    }
  }
  const snapBlend = nearestD2 > avgProvR * avgProvR * 1.4 ? 0.85 : 0.28;
  const worldX = rawCx * (1 - snapBlend) + nearestNode.x * snapBlend;
  const worldY = rawCy * (1 - snapBlend) + nearestNode.y * snapBlend;

  const angleRad = computePrincipalAngleRad(
    nodes.map((n) => ({ x: n.x, y: n.y, weight: Math.min(24, n.area) })),
    avgX,
    avgY
  );

  const cosA = Math.cos(-angleRad);
  const sinA = Math.sin(-angleRad);
  const projected = nodes.map((n) => {
    const dx = n.x - worldX;
    const dy = n.y - worldY;
    const u = dx * cosA - dy * sinA;
    const v = dx * sinA + dy * cosA;
    const hw = Math.max(1.4, n.w * 0.44);
    const hh = Math.max(1.4, n.h * 0.44);
    return { u, v, hw, hh };
  });

  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of projected) {
    if (p.u - p.hw < minU) minU = p.u - p.hw;
    if (p.u + p.hw > maxU) maxU = p.u + p.hw;
    if (p.v - p.hh < minV) minV = p.v - p.hh;
    if (p.v + p.hh > maxV) maxV = p.v + p.hh;
  }
  const fullU = Math.max(avgProvW, maxU - minU);
  const fullV = Math.max(avgProvH, maxV - minV);

  // Measure actual solid cross-section strictly near the label center so U-shapes,
  // coastlines, and long peninsulas stay well inside real land borders
  const centerBandV = Math.max(avgProvH * 1.15, fullV * 0.22);
  const centerBandU = Math.max(avgProvW * 1.15, fullU * 0.18);
  let bandMinU = Infinity;
  let bandMaxU = -Infinity;
  let bandMinV = Infinity;
  let bandMaxV = -Infinity;
  for (const p of projected) {
    if (Math.abs(p.v) <= centerBandV) {
      if (p.u - p.hw < bandMinU) bandMinU = p.u - p.hw;
      if (p.u + p.hw > bandMaxU) bandMaxU = p.u + p.hw;
    }
    if (Math.abs(p.u) <= centerBandU) {
      if (p.v - p.hh < bandMinV) bandMinV = p.v - p.hh;
      if (p.v + p.hh > bandMaxV) bandMaxV = p.v + p.hh;
    }
  }
  const localSpanW =
    Number.isFinite(bandMinU) && bandMaxU > bandMinU ? bandMaxU - bandMinU : fullU;
  const localSpanH =
    Number.isFinite(bandMinV) && bandMaxV > bandMinV ? bandMaxV - bandMinV : fullV;

  const equivSpan = Math.sqrt(Math.max(8, totalArea));
  const interiorSpanW = Math.max(
    avgProvW * 1.1,
    Math.min(localSpanW, equivSpan * 2.1)
  );
  const interiorSpanH = Math.max(
    avgProvH * 1.1,
    Math.min(localSpanH, equivSpan * 1.4)
  );

  return {
    worldX,
    worldY,
    interiorSpanW,
    interiorSpanH,
    solidWorldArea: totalArea,
    angleRad,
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
  featureWorldBounds?: Record<string, { width: number; height: number }>;
  playerNationId: string;
}): NationRealmLabelLayout[] {
  const {
    territories,
    nations,
    projection,
    projectedCentroids,
    featureWorldBounds,
    playerNationId,
  } = params;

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
      nat.capitalTerritoryId,
      getProjPt,
      featureWorldBounds
    );
    if (!coreComp) continue;

    const geom = solveCoreLandmassGeometry(coreComp, getProjPt, featureWorldBounds);
    if (!geom) continue;

    const variants = computeRealmNameVariants(nat.name);

    layouts.push({
      nationId,
      worldX: geom.worldX,
      worldY: geom.worldY,
      interiorSpanW: geom.interiorSpanW,
      interiorSpanH: geom.interiorSpanH,
      solidWorldArea: geom.solidWorldArea,
      angleRad: geom.angleRad,
      coreCount: coreComp.length,
      rawNameUpper: variants.rawNameUpper,
      shortNameUpper: variants.shortNameUpper,
      ultraShortNameUpper: variants.ultraShortNameUpper,
      isPlayer: nationId === playerNationId,
    });
  }

  layouts.sort((a, b) => {
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return b.solidWorldArea - a.solidWorldArea;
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
  warEnemySet?: Set<string>;
  mapLabelDensity?: MapLabelDensityOption;
  mapLabelScaleMultiplier?: number;
  isMobileViewport?: boolean;
  labelThresholdsOverride?: MapLabelThresholds;
}): PlacedBox[] {
  const {
    ctx,
    width,
    height,
    transform,
    layouts,
    wars,
    playerNationId,
    warEnemySet: precomputedWarEnemySet,
    mapLabelDensity = 'BALANCED',
    mapLabelScaleMultiplier = 1.0,
    isMobileViewport = width < 768 || height < 540,
    labelThresholdsOverride,
  } = params;

  const labelThresholds = labelThresholdsOverride ?? getMapLabelThresholds(mapLabelDensity, isMobileViewport);
  if (transform.k >= labelThresholds.nationNameMaxZoom || layouts.length === 0) {
    return [];
  }

  const warEnemySet =
    precomputedWarEnemySet ?? buildWarEnemySet(wars, playerNationId);
  const placedBoxes: PlacedBox[] = [];

  const fadeWindow = 0.25;
  const handoffAlpha =
    transform.k > labelThresholds.nationNameMaxZoom - fadeWindow
      ? Math.max(
          0.25,
          (labelThresholds.nationNameMaxZoom - transform.k) / fadeWindow
        )
      : 1;

  for (let i = 0; i < layouts.length; i++) {
    const lay = layouts[i];
    const cx = lay.worldX * transform.k + transform.x;
    const cy = lay.worldY * transform.k + transform.y;
    if (cx < -110 || cx > width + 110 || cy < -65 || cy > height + 65) {
      continue;
    }

    const spanW = lay.interiorSpanW * transform.k;
    const spanH = lay.interiorSpanH * transform.k;
    const typography = computeNationRealmTypography({
      ctx,
      spanW,
      spanH,
      worldSpanW: lay.interiorSpanW,
      solidWorldArea: lay.solidWorldArea,
      coreCount: lay.coreCount,
      shortNameUpper: lay.shortNameUpper,
      ultraShortNameUpper: lay.ultraShortNameUpper,
      isPlayer: lay.isPlayer,
      zoomK: transform.k,
      isMobileViewport,
      mapLabelScaleMultiplier,
    });
    if (!typography) continue;

    const totalTextH = typography.lines.length * typography.lineHeight;
    const cosR = Math.cos(lay.angleRad);
    const sinR = Math.sin(lay.angleRad);
    const halfBoundW =
      Math.abs(typography.maxLineWidth * cosR) * 0.5 +
      Math.abs(totalTextH * sinR) * 0.5;
    const halfBoundH =
      Math.abs(typography.maxLineWidth * sinR) * 0.5 +
      Math.abs(totalTextH * cosR) * 0.5;

    const box: PlacedBox = {
      x1: cx - halfBoundW - 2,
      y1: cy - halfBoundH - 1.5,
      x2: cx + halfBoundW + 2,
      y2: cy + halfBoundH + 1.5,
    };
    if (!lay.isPlayer && boxesCollide(box, placedBoxes)) {
      continue;
    }
    placedBoxes.push(box);

    drawNationRealmTypography({
      ctx,
      typography,
      x: Math.round(cx),
      y: Math.round(cy),
      angleRad: lay.angleRad,
      alpha: handoffAlpha,
      isPlayer: lay.isPlayer,
      isAtWarWithPlayer: warEnemySet.has(lay.nationId),
    });
  }
  return placedBoxes;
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
  featureWorldBounds?: Record<string, { width: number; height: number }>;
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
    featureWorldBounds,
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

  const resolved: {
    nationId: string;
    geom: CoreLandmassGeometry;
    coreCount: number;
  }[] = [];

  for (const [nationId, owned] of Object.entries(ownedTerrsByNation)) {
    const nat = nations[nationId];
    if (!nat || owned.length === 0) continue;
    const coreComp = findCoreContiguousComponent(
      nationId,
      owned,
      territories,
      nat.capitalTerritoryId,
      getProjPt,
      featureWorldBounds
    );
    if (!coreComp) continue;
    const geom = solveCoreLandmassGeometry(coreComp, getProjPt, featureWorldBounds);
    if (!geom) continue;
    const cx = geom.worldX * transform.k + transform.x;
    const cy = geom.worldY * transform.k + transform.y;
    if (cx < -110 || cx > width + 110 || cy < -65 || cy > height + 65) {
      continue;
    }
    resolved.push({ nationId, geom, coreCount: coreComp.length });
  }

  resolved.sort((a, b) => {
    if (a.nationId === playerNationId) return -1;
    if (b.nationId === playerNationId) return 1;
    return b.geom.solidWorldArea - a.geom.solidWorldArea;
  });

  const fadeWindow = 0.22;
  const handoffAlpha = nationNamesOnly
    ? 1
    : transform.k > labelThresholds.nationNameMaxZoom - fadeWindow
    ? Math.max(
        0.28,
        (labelThresholds.nationNameMaxZoom - transform.k) / fadeWindow
      )
    : 1;

  for (const { nationId, geom, coreCount } of resolved) {
    const nat = nations[nationId];
    if (!nat) continue;
    const cx = geom.worldX * transform.k + transform.x;
    const cy = geom.worldY * transform.k + transform.y;
    const spanW = geom.interiorSpanW * transform.k;
    const spanH = geom.interiorSpanH * transform.k;
    const { shortNameUpper, ultraShortNameUpper } =
      computeRealmNameVariants(nat.name);

    const isPlayer = nationId === playerNationId;
    const isAtWarWithPlayer = warEnemySet.has(nationId);
    const typography = computeNationRealmTypography({
      ctx,
      spanW,
      spanH,
      worldSpanW: geom.interiorSpanW,
      solidWorldArea: geom.solidWorldArea,
      coreCount,
      shortNameUpper,
      ultraShortNameUpper,
      isPlayer,
      zoomK: transform.k,
      isMobileViewport,
      mapLabelScaleMultiplier,
    });
    if (!typography) continue;

    const totalTextH = typography.lines.length * typography.lineHeight;
    const halfBoundW =
      Math.abs(typography.maxLineWidth * Math.cos(geom.angleRad)) * 0.5 +
      Math.abs(totalTextH * Math.sin(geom.angleRad)) * 0.5;
    const halfBoundH =
      Math.abs(typography.maxLineWidth * Math.sin(geom.angleRad)) * 0.5 +
      Math.abs(totalTextH * Math.cos(geom.angleRad)) * 0.5;

    const placedNationBox: PlacedBox = {
      x1: cx - halfBoundW - 2,
      y1: cy - halfBoundH - 1.5,
      x2: cx + halfBoundW + 2,
      y2: cy + halfBoundH + 1.5,
    };
    if (!isPlayer && boxesCollide(placedNationBox, placedBoxes)) {
      continue;
    }
    placedBoxes.push(placedNationBox);

    drawNationRealmTypography({
      ctx,
      typography,
      x: cx,
      y: cy,
      angleRad: geom.angleRad,
      alpha: handoffAlpha,
      isPlayer,
      isAtWarWithPlayer,
    });
  }
}
