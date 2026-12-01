import { GeoProjection } from 'd3-geo';
import { RESOURCE_INFO } from '../data/world2026Data';
import {
  ActiveBattle,
  ActiveWar,
  DiplomaticRelation,
  MapMode,
  Nation,
  Territory,
} from '../types/game';
import {
  calculateProvinceDevelopment,
  getOrCreateRelation,
} from '../engine/simulationEngine';
import type { MapLabelDensityOption } from '../engine/gameSettings';
import { TERRAIN_INFO } from '../engine/core/terrainAndRulerHelpers';
import {
  computeSupplyMoraleAndCombatPenalty,
  getTerritorySupplyGraceDays,
} from '../engine/supplyLineEngine';
import { GeoCountryFeature } from '../engine/worldBuilder';
import { drawCachedNationFlagOnCanvas } from './flagSpriteCache';
import { formatTroopsShort } from '../utils/formatters';
import {
  computeProductionBadgeLayout,
  drawOnMapProductionBadge,
  resolveBuildingProductionImageUrl,
  resolveRecruitProductionImageUrl,
} from './productionBadgeRenderer';
import type { GameModeId } from '../types/game';

export interface PlacedBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface RenderLabelsParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { x: number; y: number; k: number };
  visibleFeatures: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  projection: GeoProjection;
  mapMode: MapMode;
  mapLabelDensity?: MapLabelDensityOption;
  mapLabelScaleMultiplier?: number;
  playerNationId: string;
  selectedTerritoryId: string | null;
  armyOrderSourceId?: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  projectedCentroids?: Record<string, [number, number]>;
  timelapseMode?: boolean;
  garrisonPulseUntilMs?: Record<string, number>;
  nowMs?: number;
  gameMode?: GameModeId;
  onAssetReady?: () => void;
  /** When true, renders ONLY world-space distant country realm names (used for offscreen World Atlas baking). */
  nationNamesOnly?: boolean;
  /** When true, skips the 1,341-province nation realm BFS (already baked into World Atlas). */
  skipNationNames?: boolean;
  /** Optional viewport mobile flag override when rendering into a large World-Space Atlas canvas. */
  isMobileViewportOverride?: boolean;
  /** When true (Construction menu is active), shows active building construction badges over player cities on the map; when false, hides them. */
  showConstructionBadgesOnMap?: boolean;
}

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

    const visited = new Set<string>();
    const components: Territory[][] = [];
    const capitalId = nat.capitalTerritoryId;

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
    if (components.length === 0) continue;

    components.sort((a, b) => b.length - a.length);
    const largestCount = components[0].length;
    const capitalComp = capitalId
      ? components.find((c) => c.some((t) => t.id === capitalId))
      : undefined;
    const coreComp =
      capitalComp && capitalComp.length >= Math.max(2, largestCount * 0.55)
        ? capitalComp
        : components[0];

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

    let angleRad = 0;
    if (pts.length >= 3) {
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
      if (anisotropy >= 1.55) {
        let rawAngle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
        if (rawAngle > Math.PI * 0.5) rawAngle -= Math.PI;
        if (rawAngle < -Math.PI * 0.5) rawAngle += Math.PI;
        const weight = Math.min(1, (anisotropy - 1.55) / 2.2);
        angleRad = Math.max(-0.44, Math.min(0.44, rawAngle * 0.72 * weight));
      }
    }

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

    const rawName = nat.name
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

    layouts.push({
      nationId,
      worldX,
      worldY,
      interiorSpanW: Math.max(baseRadius * 1.65, maxU - minU + baseRadius * 1.55),
      interiorSpanH: Math.max(baseRadius * 1.35, maxV - minV + baseRadius * 1.4),
      angleRad,
      coreCount: pts.length,
      rawNameUpper: rawName.toLocaleUpperCase('tr-TR'),
      shortNameUpper: shortName.toLocaleUpperCase('tr-TR'),
      ultraShortNameUpper: ultraShortName.toLocaleUpperCase('tr-TR'),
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

  const warEnemySet = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(playerNationId)) {
      for (const d of w.defenders) warEnemySet.add(d);
    } else if (w.defenders.includes(playerNationId)) {
      for (const a of w.attackers) warEnemySet.add(a);
    }
  }

  const placedBoxes: PlacedBox[] = [];
  const collides = (box: PlacedBox): boolean => {
    for (let i = 0; i < placedBoxes.length; i++) {
      const b = placedBoxes[i];
      if (box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1) {
        return true;
      }
    }
    return false;
  };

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
      if (lay.isPlayer || !collides(box)) {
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

function formatTroopBadgeNumber(garrison: number, zoomK: number): string {
  const val = Math.max(0, garrison || 0);
  if (val === 0) return '0';
  if (val >= 1000) {
    const inThousands = val / 1000;
    if (
      (zoomK >= 2.2 || inThousands < 10) &&
      Math.abs(inThousands - Math.round(inThousands)) >= 0.05
    ) {
      return inThousands.toFixed(1);
    }
    return `${Math.round(inThousands)}`;
  }
  return Math.max(0.1, Number((val / 1000).toFixed(1))).toFixed(1);
}

export interface MapLabelThresholds {
  /** Below this zoom only nation realm names are drawn (overview). */
  nationNameMaxZoom: number;
  /** Capitals (★) appear from here on. */
  capitalNameMinZoom: number;
  /** Major cities (Tier 2, legacy 448-map cities) appear from here on. */
  provinceNameMinZoom: number;
  /** District / sancak names (Tier 3) appear last, only when zoomed in. */
  districtNameMinZoom: number;
}

export interface ArmyVisibilityZoomThresholds {
  /** Minimum zoom to display player & allied armies (hidden in macro Country Overview). */
  playerArmyMinZoom: number;
  /** Minimum zoom to display active war enemy border armies within intel range. */
  enemyBorderArmyMinZoom: number;
  /** Minimum zoom to display neutral/peaceful foreign armies within intel range. */
  foreignArmyMinZoom: number;
}

/**
 * Pure zoom-LOD thresholds for army/fleet visibility on the map:
 * - Below `nationNameMaxZoom` (Strategic Country Overview where country names are drawn),
 *   ALL army/fleet badges are hidden so viewing countries from afar stays completely clean.
 * - At regional zoom (`>= nationNameMaxZoom`), player/allied armies and visible war-enemy armies appear.
 * - Neutral foreign armies only appear when zoomed into close province view (`>= provinceNameMinZoom`) AND inside Fog-of-War vision.
 */
export function getArmyVisibilityZoomThresholds(
  labelThresholds: MapLabelThresholds,
  mapMode: MapMode
): ArmyVisibilityZoomThresholds {
  if (mapMode === 'MILITARY') {
    const milMin = Math.max(
      3.4,
      Number((labelThresholds.nationNameMaxZoom - 0.35).toFixed(2))
    );
    return {
      playerArmyMinZoom: milMin,
      enemyBorderArmyMinZoom: milMin,
      foreignArmyMinZoom: labelThresholds.nationNameMaxZoom,
    };
  }
  return {
    playerArmyMinZoom: labelThresholds.nationNameMaxZoom,
    enemyBorderArmyMinZoom: labelThresholds.nationNameMaxZoom,
    foreignArmyMinZoom: labelThresholds.provinceNameMinZoom,
  };
}

/**
 * Pure zoom-LOD gate for on-map city construction (`BUILD`) and recruitment (`RECRUIT`) badges.
 * Hides production/recruitment icons whenever the map is zoomed out to Strategic Country Overview
 * (`zoomK < nationNameMaxZoom`), keeping the macro world map completely clean.
 */
export function shouldRenderProductionQueueBadge(
  zoomK: number,
  labelThresholds: MapLabelThresholds,
  armyThresholds: ArmyVisibilityZoomThresholds
): boolean {
  const minZoom = Math.max(
    labelThresholds.nationNameMaxZoom,
    armyThresholds.playerArmyMinZoom
  );
  return zoomK >= minZoom;
}

/**
 * Pure gate for on-map city building construction badges (`BUILD`):
 * Visible over player cities ONLY while the player is inside the Construction Menu (`showConstructionBadgesOnMap === true`),
 * and hidden immediately upon exiting the Construction Menu so the map stays clean.
 */
export function shouldRenderConstructionBadgeOnMap(
  zoomK: number,
  showConstructionBadgesOnMap: boolean
): boolean {
  if (!showConstructionBadgesOnMap) return false;
  return zoomK >= 0.85;
}

/**
 * Three-stage label LOD:
 *   1. Strategic Country Overview (`< nationNameMaxZoom`, up to ~4.25x desktop / 4.55x mobile) →
 *      Country realm names are prominently visible across all nations; armies & city clutter are hidden.
 *   2. Regional Tactical View (`>= capitalNameMinZoom` / `provinceNameMinZoom`) →
 *      Capitals, major cities, and armies appear cleanly only when zoomed in closer.
 *   3. Front / District View (`>= districtNameMinZoom`) →
 *      Sub-province districts appear.
 */
export function getMapLabelThresholds(
  density: MapLabelDensityOption,
  isMobileViewport: boolean
): MapLabelThresholds {
  if (density === 'COMPACT') {
    const capitalNameMinZoom = isMobileViewport ? 4.95 : 4.65;
    return {
      nationNameMaxZoom: capitalNameMinZoom,
      capitalNameMinZoom,
      provinceNameMinZoom: isMobileViewport ? 5.45 : 5.15,
      districtNameMinZoom: isMobileViewport ? 6.2 : 5.9,
    };
  }
  if (density === 'DETAILED') {
    const capitalNameMinZoom = isMobileViewport ? 4.15 : 3.85;
    return {
      nationNameMaxZoom: capitalNameMinZoom,
      capitalNameMinZoom,
      provinceNameMinZoom: isMobileViewport ? 4.55 : 4.25,
      districtNameMinZoom: isMobileViewport ? 5.1 : 4.8,
    };
  }
  const capitalNameMinZoom = isMobileViewport ? 4.55 : 4.25;
  return {
    nationNameMaxZoom: capitalNameMinZoom,
    capitalNameMinZoom,
    provinceNameMinZoom: isMobileViewport ? 4.95 : 4.65,
    districtNameMinZoom: isMobileViewport ? 5.55 : 5.25,
  };
}

const DYNASTY_PREFIX_TO_CITY_MAP: Record<string, string> = {
  'Candaroğulları Sancağı': 'Kastamonu',
  'Candaroğulları': 'Kastamonu',
  'Ramazanoğulları Sancağı': 'Adana',
  'Ramazanoğulları': 'Adana',
  'Dulkadiroğulları Sancağı': 'Maraş',
  'Dulkadiroğulları': 'Maraş',
  'Germiyan Sancağı': 'Kütahya',
  'Karaman Beylerbeyliği': 'Konya',
  'Eflak Voyvodalığı': 'Bükreş',
  'Boğdan Voyvodalığı': 'Yaş',
  'Bohemya Krallığı': 'Prag',
  'Bavyera Dükalığı': 'Münih',
  'Saksonya & Brandenburg': 'Berlin',
  'Avusturya Arşidüklüğü': 'Viyana',
  'Hicaz & Mekke-i Mükerreme': 'Mekke',
  'Kudüs & Filistin': 'Kudüs',
};

function sanitizeCityLabelName(raw: string): string {
  const withoutStar = raw.replace(/^★\s*/, '').trim();
  const withoutParens = withoutStar.replace(/\s*\([^)]*\)/g, '').trim();
  if (DYNASTY_PREFIX_TO_CITY_MAP[withoutParens]) {
    return DYNASTY_PREFIX_TO_CITY_MAP[withoutParens];
  }
  const stripped =
    withoutParens
      .replace(
        /\s+(Sancağı|Beylerbeyliği|Eyaleti|Dükalığı|Arşidüklüğü|Voyvodalığı|Krallığı|İmamlığı|Kalesi|Boğazı|Serhaddi|Prensliği|Hanlığı|Beyliği|Sultanlığı)$/i,
        ''
      )
      .trim() || withoutParens;
  return DYNASTY_PREFIX_TO_CITY_MAP[stripped] || stripped;
}

/**
 * Formats a city/province map label so that only pure city names are shown
 * (no legacy dynasty/country names), and zooming in (>= 3.0) or selecting a province
 * shows its full name without truncation.
 */
export function formatProvinceMapLabel(
  rawName: string,
  isCapital: boolean,
  isSelected: boolean,
  zoomK: number,
  isMobileViewport: boolean
): { lines: string[]; isFull: boolean } {
  const cleanName = sanitizeCityLabelName(rawName);
  const showFull = isSelected || zoomK >= 3.0;

  if (showFull) {
    const fullText = isCapital ? `★ ${cleanName}` : cleanName;
    const singleLineLimit = zoomK >= 5.5 ? 28 : isMobileViewport ? 18 : 22;

    if (fullText.length <= singleLineLimit) {
      return { lines: [fullText], isFull: true };
    }

    // Wrap cleanly across 2 balanced lines at word / '&' boundaries without dropping any character
    const words = fullText.split(/\s+/);
    if (words.length >= 2) {
      let bestSplit = 1;
      let bestDiff = Infinity;
      for (let i = 1; i < words.length; i++) {
        const l1 = words.slice(0, i).join(' ');
        const l2 = words.slice(i).join(' ');
        const diff = Math.abs(l1.length - l2.length);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestSplit = i;
        }
      }
      return {
        lines: [
          words.slice(0, bestSplit).join(' '),
          words.slice(bestSplit).join(' '),
        ],
        isFull: true,
      };
    }

    return { lines: [fullText], isFull: true };
  }

  // Overview zoom (< 3.0): pure city label
  const rawLabel = isCapital ? `★ ${cleanName}` : cleanName;
  const maxChars = isMobileViewport ? 20 : 24;
  const labelText =
    rawLabel.length > maxChars
      ? `${rawLabel.slice(0, maxChars - 1)}…`
      : rawLabel;

  return { lines: [labelText], isFull: !labelText.endsWith('…') };
}

export type ProvinceLabelTier = 'capital' | 'city' | 'district';

/**
 * Pure LOD decision for a province label. Used by the canvas renderer and
 * covered directly by tests:
 *   - selected province is always labelled (touch/selection override)
 *   - capitals from capitalNameMinZoom
 *   - major cities from provinceNameMinZoom
 *   - districts/sancaks only from districtNameMinZoom
 */
export function shouldRenderProvinceLabel(
  tier: ProvinceLabelTier,
  zoomK: number,
  thresholds: MapLabelThresholds,
  isSelected: boolean
): boolean {
  if (isSelected) return true;
  if (tier === 'capital') return zoomK >= thresholds.capitalNameMinZoom;
  if (tier === 'district') return zoomK >= thresholds.districtNameMinZoom;
  return zoomK >= thresholds.provinceNameMinZoom;
}

export function isNationPlayerOrAlly(
  nationId: string | undefined,
  playerNationId: string,
  nations: Record<string, Nation>,
  relations: Record<string, DiplomaticRelation>
): boolean {
  if (!nationId) return false;
  if (nationId === playerNationId) return true;
  const rel = getOrCreateRelation(relations, playerNationId, nationId);
  if (rel.isAllied || Boolean(rel.allianceType)) return true;
  const nat = nations[nationId];
  const playerNat = nations[playerNationId];
  if (nat?.vassalOf === playerNationId || playerNat?.vassalOf === nationId) {
    return true;
  }
  return false;
}

const textWidthCache = new Map<string, number>();

function measureCachedTextWidth(
  ctx: CanvasRenderingContext2D,
  font: string,
  text: string
): number {
  const key = `${font}|${text}`;
  const cached = textWidthCache.get(key);
  if (cached !== undefined) return cached;
  ctx.font = font;
  const w = ctx.measureText(text).width;
  if (textWidthCache.size > 2500) {
    textWidthCache.clear();
  }
  textWidthCache.set(key, w);
  return w;
}

export function renderMapLabelsAndBattles(params: RenderLabelsParams): void {
  const {
    ctx,
    width,
    height,
    transform,
    visibleFeatures,
    territories,
    nations,
    relations = {},
    wars,
    battles,
    projection,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    mapLabelDensity = 'BALANCED',
    mapLabelScaleMultiplier = 1.0,
    projectedCentroids,
    timelapseMode = false,
    gameMode = 'EMPIRES_1440',
    onAssetReady,
    nationNamesOnly = false,
    skipNationNames = false,
    isMobileViewportOverride,
    showConstructionBadgesOnMap = false,
  } = params;

  const isMobileViewport =
    isMobileViewportOverride !== undefined
      ? isMobileViewportOverride
      : width < 768 || height < 540;
  const labelThresholds = getMapLabelThresholds(
    mapLabelDensity,
    isMobileViewport
  );
  const armyThresholds = getArmyVisibilityZoomThresholds(
    labelThresholds,
    mapMode
  );
  const placedBoxes: PlacedBox[] = [];
  const collides = (box: PlacedBox) =>
    placedBoxes.some(
      (b) =>
        box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1
    );

  // Precompute active war enemies of the player once per frame (O(W) instead of O(N*W))
  const warEnemySet = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(playerNationId)) {
      for (const id of w.defenders) warEnemySet.add(id);
    } else if (w.defenders.includes(playerNationId)) {
      for (const id of w.attackers) warEnemySet.add(id);
    }
  }

  const getProjPt = (t: Territory): [number, number] | null =>
    projectedCentroids?.[t.id] ?? projection(t.centroid);

  // Only show battles when zoomed into tactical view (never in distant country overview) and involving player/ally
  const visibleBattles =
    transform.k < armyThresholds.playerArmyMinZoom
      ? []
      : battles.filter(
          (b) =>
            isNationPlayerOrAlly(b.attackerId, playerNationId, nations, relations) ||
            isNationPlayerOrAlly(b.defenderId, playerNationId, nations, relations) ||
            territories[b.territoryId]?.ownerId === playerNationId
        );

  // Track provinces with visible active battles so stationary shield doesn't overlap the live battle widget
  const battleTerritorySet = new Set(visibleBattles.map((b) => b.territoryId));

  const visibleTerritories: Territory[] = [];
  for (const feat of visibleFeatures) {
    const t = territories[feat.id];
    if (t) visibleTerritories.push(t);
  }

  // 0. AoH3 Grand Strategy Country Realm Names (overview LOD only, centered over each country's core contiguous landmass)
  if (
    !skipNationNames &&
    (nationNamesOnly || transform.k < labelThresholds.nationNameMaxZoom)
  ) {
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
      const visited = new Set<string>();
      const components: Territory[][] = [];
      const capitalId = nations[nationId]?.capitalTerritoryId;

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

      if (components.length === 0) continue;
      components.sort((a, b) => b.length - a.length);
      const largestCount = components[0].length;
      const capitalComp = capitalId
        ? components.find((c) => c.some((t) => t.id === capitalId))
        : undefined;
      const coreComp =
        capitalComp && capitalComp.length >= Math.max(2, largestCount * 0.55)
          ? capitalComp
          : components[0];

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

      // Compute PCA principal elongation axis so tilted realms (Safavid, Khiva, Italy, Spain, Chile)
      // orient their label naturally inside their borders like Age of History 3!
      let angleRad = 0;
      if (pts.length >= 3) {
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
        if (anisotropy >= 1.55) {
          let rawAngle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
          if (rawAngle > Math.PI * 0.5) rawAngle -= Math.PI;
          if (rawAngle < -Math.PI * 0.5) rawAngle += Math.PI;
          // Dampen gently and clamp to ±25° for effortless cartographic legibility
          const weight = Math.min(1, (anisotropy - 1.55) / 2.2);
          angleRad = Math.max(
            -0.44,
            Math.min(0.44, rawAngle * 0.72 * weight)
          );
        }
      }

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

      const rawName = nat.name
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

      let displayLabel =
        maxAllowedW < 118
          ? shortName.toLocaleUpperCase('tr-TR')
          : rawName.toLocaleUpperCase('tr-TR');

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

      if (
        measuredW > maxAllowedW &&
        displayLabel !== shortName.toLocaleUpperCase('tr-TR')
      ) {
        displayLabel = shortName.toLocaleUpperCase('tr-TR');
        measuredW = measureCachedTextWidth(ctx, nationFont, displayLabel);
      }
      if (
        measuredW > maxAllowedW &&
        displayLabel !== ultraShortName.toLocaleUpperCase('tr-TR')
      ) {
        displayLabel = ultraShortName.toLocaleUpperCase('tr-TR');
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
        if (isPlayer || !collides(box)) {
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

  if (nationNamesOnly) {
    return;
  }

  // Pre-filter on-screen territories that actually need a label, siege, resource badge, or army shield
  // so zoomed-out frames never sort or inspect hundreds of off-screen / hidden provinces.
  const isResourceOrEcoLens =
    mapMode === 'RESOURCES' || mapMode === 'ECONOMIC';
  const alliedCache = new Map<string, boolean>();
  const isAlliedNation = (ownerId: string): boolean => {
    if (!ownerId || ownerId === playerNationId) return false;
    const cached = alliedCache.get(ownerId);
    if (cached !== undefined) return cached;
    const rel = getOrCreateRelation(relations, playerNationId, ownerId);
    const owner = nations[ownerId];
    const val =
      Boolean(rel?.isAllied) ||
      Boolean(rel?.allianceType) ||
      owner?.vassalOf === playerNationId ||
      nations[playerNationId]?.vassalOf === ownerId;
    alliedCache.set(ownerId, val);
    return val;
  };

  interface PreparedLabelItem {
    t: Territory;
    sx: number;
    sy: number;
    isSelected: boolean;
    isPlayerTerritory: boolean;
    isEnemy: boolean;
    isAlliedOrVassal: boolean;
    isCapital: boolean;
    isDistrictTier: boolean;
    hasIntel: boolean;
    wantsName: boolean;
    canSeeSiege: boolean;
    wantsResourceBadge: boolean;
    wantsArmyShield: boolean;
    rank: number;
  }

  const labelCandidates: PreparedLabelItem[] = [];
  for (const t of visibleTerritories) {
    const pt = getProjPt(t);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;
    if (sx < -60 || sx > width + 60 || sy < -60 || sy > height + 60) {
      continue;
    }

    const isSelected = t.id === selectedTerritoryId;
    const isPlayerTerritory = t.ownerId === playerNationId;
    const isEnemy = !isPlayerTerritory && warEnemySet.has(t.ownerId);
    const isAlliedOrVassal = !isPlayerTerritory && isAlliedNation(t.ownerId);
    const ownerNation = nations[t.ownerId];
    const isCapital = Boolean(
      t.isCapital ||
        (ownerNation ? ownerNation.capitalTerritoryId === t.id : t.id === t.ownerId)
    );
    const isDistrictTier = Boolean(t.isDistrict) && !isCapital;
    const hasIntel = !fogOfWarEnabled || visibleTerritoryIds.has(t.id);
    const inBattle = battleTerritorySet.has(t.id);

    const labelTier: ProvinceLabelTier = isCapital
      ? 'capital'
      : isDistrictTier
      ? 'district'
      : 'city';
    const wantsName =
      !inBattle &&
      shouldRenderProvinceLabel(
        labelTier,
        transform.k,
        labelThresholds,
        isSelected
      );

    const canSeeSiege =
      !timelapseMode &&
      transform.k >= armyThresholds.playerArmyMinZoom &&
      Boolean(t.siege) &&
      !inBattle &&
      (hasIntel ||
        isPlayerTerritory ||
        isAlliedOrVassal ||
        isNationPlayerOrAlly(t.siege?.attackerId, playerNationId, nations, relations) ||
        isNationPlayerOrAlly(t.siege?.defenderId, playerNationId, nations, relations));

    const wantsResourceBadge =
      !timelapseMode &&
      isResourceOrEcoLens &&
      !inBattle &&
      !canSeeSiege &&
      (isSelected ||
        isPlayerTerritory ||
        isCapital ||
        transform.k >= (isMobileViewport ? 1.35 : 1.2));

    const garrison = t.garrison || 0;
    const stationedList = (t.stationedArmies || []).filter(
      (st) =>
        st &&
        st.troops > 0 &&
        (hasIntel ||
          st.ownerId === playerNationId ||
          isAlliedNation(st.ownerId))
    );
    const hasFriendlyStationed = stationedList.some(
      (st) => st.ownerId === playerNationId || isAlliedNation(st.ownerId)
    );
    const hasForeignStationed = stationedList.some(
      (st) => st.ownerId !== playerNationId && !isAlliedNation(st.ownerId)
    );
    const hasStationedArmies = stationedList.length > 0;
    const canShowRecruitAtZoom = shouldRenderProductionQueueBadge(
      transform.k,
      labelThresholds,
      armyThresholds
    );
    const canShowBuildOnMap = shouldRenderConstructionBadgeOnMap(
      transform.k,
      showConstructionBadgesOnMap
    );
    const hasPlayerQueueBadge =
      !timelapseMode &&
      isPlayerTerritory &&
      Boolean(
        (canShowBuildOnMap &&
          t.constructionQueue &&
          t.constructionQueue.length > 0) ||
          (canShowRecruitAtZoom &&
            t.recruitmentQueue &&
            t.recruitmentQueue.length > 0)
      );

    // Hide all armies when zoomed out to Country Overview (`transform.k < playerArmyMinZoom`)
    // and strictly enforce Fog-of-War (`hasIntel`) + closer tactical zoom for foreign countries!
    const wantsArmyShield =
      !timelapseMode &&
      !isResourceOrEcoLens &&
      !inBattle &&
      !canSeeSiege &&
      transform.k >= armyThresholds.playerArmyMinZoom &&
      (garrison > 0 || isSelected || hasStationedArmies) &&
      ((isSelected && (isPlayerTerritory || isAlliedOrVassal || hasIntel)) ||
        hasFriendlyStationed ||
        (hasIntel &&
          ((garrison >= 300 && (isPlayerTerritory || isAlliedOrVassal)) ||
            (isEnemy &&
              (garrison >= 500 || hasForeignStationed) &&
              transform.k >= armyThresholds.enemyBorderArmyMinZoom) ||
            ((garrison >= 500 || hasForeignStationed) &&
              transform.k >= armyThresholds.foreignArmyMinZoom))));

    if (
      !wantsName &&
      !canSeeSiege &&
      !wantsResourceBadge &&
      !wantsArmyShield &&
      !hasPlayerQueueBadge
    ) {
      continue;
    }

    const rank = isSelected
      ? 0
      : canSeeSiege
      ? 0.5
      : isCapital
      ? isPlayerTerritory
        ? 1
        : 2
      : isDistrictTier
      ? isPlayerTerritory
        ? 6
        : 7
      : isPlayerTerritory
      ? 3
      : isEnemy
      ? 4
      : 5;

    labelCandidates.push({
      t,
      sx,
      sy,
      isSelected,
      isPlayerTerritory,
      isEnemy,
      isAlliedOrVassal,
      isCapital,
      isDistrictTier,
      hasIntel,
      wantsName,
      canSeeSiege,
      wantsResourceBadge,
      wantsArmyShield,
      rank,
    });
  }

  labelCandidates.sort((a, b) => {
    const rankDiff = a.rank - b.rank;
    if (rankDiff !== 0) return rankDiff;
    return (b.t.garrison || 0) - (a.t.garrison || 0);
  });

  const maxCityLabelsOnScreen = isMobileViewport ? 36 : 64;
  let placedCityLabelCount = 0;

  for (const item of labelCandidates) {
    const {
      t,
      sx,
      sy,
      isSelected,
      isPlayerTerritory,
      isEnemy,
      isAlliedOrVassal,
      isCapital,
      isDistrictTier,
      hasIntel,
      wantsName,
      canSeeSiege,
      wantsResourceBadge,
      wantsArmyShield,
    } = item;
    const owner = nations[t.ownerId];

    // 1. Province / City Name Label (Only pure city names, hidden when zoomed out)
    let namePlaced = false;
    let placedNameBox: { y1: number; y2: number } | null = null;
    if (wantsName && (isSelected || placedCityLabelCount < maxCityLabelsOnScreen)) {
      const { lines } = formatProvinceMapLabel(
        t.name,
        isCapital,
        isSelected,
        transform.k,
        isMobileViewport
      );

      const mobileScale = (isMobileViewport ? 0.87 : 1.0) * mapLabelScaleMultiplier;
      const baseFontSize = isSelected
        ? 10.2
        : isCapital
        ? Math.min(10.4, Math.max(7.8, 7.4 + Math.min(12, transform.k) * 0.22))
        : isDistrictTier
        ? Math.min(8.2, Math.max(6.4, 6.0 + Math.min(12, transform.k) * 0.17))
        : Math.min(9.2, Math.max(7.1, 6.7 + Math.min(12, transform.k) * 0.19));
      const fontSize = baseFontSize * mobileScale;
      const labelWeight: '500' | '600' | '700' =
        isCapital || isSelected ? '700' : isDistrictTier ? '500' : '600';
      const labelFont = `${labelWeight} ${fontSize.toFixed(1)}px "Plus Jakarta Sans", system-ui, sans-serif`;

      const lineHeight = fontSize + 1.8;
      const widestLine = lines.reduce((maxW, ln) => {
        const mW = measureCachedTextWidth(ctx, labelFont, ln);
        return Math.max(maxW, mW, ln.length * (fontSize * 0.52));
      }, 0);
      const estW = widestLine + 8;
      const estH = lines.length * lineHeight + 3;
      const baseCenterY = lines.length > 1 ? sy - 14 : sy - 10;

      // Try primary position + gentle vertical/horizontal nudges so dense city clusters never overlap
      const candidateOffsets: [number, number][] = isSelected
        ? [[0, 0]]
        : [
            [0, 0],
            [0, -11],
            [0, 14],
            [-14, -6],
            [14, -6],
          ];

      let chosenX = sx;
      let chosenY = baseCenterY;
      let chosenBox: PlacedBox | null = null;

      for (const [ox, oy] of candidateOffsets) {
        const cx = sx + ox;
        const cy = baseCenterY + oy;
        const box: PlacedBox = {
          x1: cx - estW / 2,
          y1: cy - estH / 2,
          x2: cx + estW / 2,
          y2: cy + estH / 2,
        };
        if (isSelected || !collides(box)) {
          chosenX = cx;
          chosenY = cy;
          chosenBox = box;
          break;
        }
      }

      if (chosenBox) {
        placedBoxes.push(chosenBox);
        namePlaced = true;
        placedNameBox = { y1: chosenBox.y1, y2: chosenBox.y2 };
        placedCityLabelCount += 1;

        ctx.font = labelFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = isSelected ? 2.7 : isDistrictTier ? 1.9 : 2.25;
        ctx.strokeStyle = 'rgba(2, 6, 20, 0.94)';
        ctx.fillStyle = isSelected
          ? '#FDE68A'
          : isPlayerTerritory
          ? '#E2FBE8'
          : isEnemy
          ? '#FECDD3'
          : isCapital
          ? '#FEF3C7'
          : isDistrictTier
          ? '#CBD5E1'
          : '#F1F5F9';

        const startY =
          chosenY - ((lines.length - 1) * lineHeight) / 2;
        for (let idx = 0; idx < lines.length; idx++) {
          const ly = startY + idx * lineHeight;
          ctx.strokeText(lines[idx], chosenX, ly);
          ctx.fillText(lines[idx], chosenX, ly);
        }
      }
    }

    // 1B. Clean Under-Army Siege Bar (normal besieging army plate + slim progress bar directly underneath)
    if (canSeeSiege && t.siege) {
      const siege = t.siege;
      const siegeAttacker = nations[siege.attackerId];
      const isPlayerBesieging = siege.attackerId === playerNationId;
      const siegePct = Math.max(0, Math.min(100, Math.round(siege.progress)));
      const siegeBadgeY = namePlaced ? sy + 11 : sy;
      const plateW = 68;
      const plateH = 18;
      const barH = 4;
      const barGap = 2.5;
      const totalH = plateH + barGap + barH;
      const sBox: PlacedBox = {
        x1: sx - plateW / 2 - 2,
        y1: siegeBadgeY - totalH / 2 - 2,
        x2: sx + plateW / 2 + 2,
        y2: siegeBadgeY + totalH / 2 + 2,
      };

      if (isSelected || canSeeSiege || !collides(sBox)) {
        placedBoxes.push(sBox);
        const bx = sx - plateW / 2;
        const by = siegeBadgeY - totalH / 2;

        // Besieging army plate (attacker flag + troop count, matching normal map army badges)
        ctx.fillStyle = 'rgba(13, 18, 28, 0.94)';
        ctx.strokeStyle = isPlayerBesieging
          ? 'rgba(245, 158, 11, 0.9)'
          : 'rgba(244, 63, 94, 0.85)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(bx, by, plateW, plateH, 4);
        ctx.fill();
        ctx.stroke();

        drawCachedNationFlagOnCanvas(
          ctx,
          bx + 2,
          by + 2,
          18,
          plateH - 4,
          siege.attackerId,
          (siegeAttacker?.flagCode || 'ORD').slice(0, 3),
          siegeAttacker?.color || '#DC2626'
        );

        const troopText = formatTroopsShort(siege.attackerTroops, 1);
        ctx.font = '800 9.5px "JetBrains Mono", monospace';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(troopText, bx + 22 + (plateW - 24) / 2, by + plateH / 2 + 0.5);

        // Crossed rifles / sabers siege crest badge directly above the besieging army plate
        const crestX = bx + plateW / 2;
        const crestY = by - 5.5;
        ctx.save();
        ctx.fillStyle = 'rgba(20, 15, 11, 0.96)';
        ctx.strokeStyle = isPlayerBesieging ? '#FBBF24' : '#FB7185';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(crestX, crestY, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = isPlayerBesieging ? '#FDE68A' : '#FFE4E6';
        ctx.lineWidth = 1.25;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(crestX - 2.7, crestY + 2.5);
        ctx.lineTo(crestX + 2.7, crestY - 2.5);
        ctx.moveTo(crestX + 2.7, crestY + 2.5);
        ctx.lineTo(crestX - 2.7, crestY - 2.5);
        ctx.stroke();
        ctx.restore();

        // Simple slim siege progress bar directly underneath the besieging army plate
        const barX = bx;
        const barY = by + plateH + barGap;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.7)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.roundRect(barX, barY, plateW, barH, 2);
        ctx.fill();
        ctx.stroke();

        const fillW = Math.max(
          siegePct > 0 ? 3 : 0,
          (plateW * siegePct) / 100
        );
        if (fillW > 0) {
          const grad = ctx.createLinearGradient(barX, 0, barX + plateW, 0);
          if (isPlayerBesieging) {
            grad.addColorStop(0, '#D97706');
            grad.addColorStop(1, '#FACC15');
          } else {
            grad.addColorStop(0, '#BE123C');
            grad.addColorStop(1, '#FB7185');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(barX, barY, fillW, barH, 2);
          ctx.fill();
        }
      }
    }

    // 1C. Compact Resource Dot & Investment Value Badge (in RESOURCES or ECONOMIC MapMode)
    if (wantsResourceBadge) {
      const resMeta = RESOURCE_INFO[t.resource] || RESOURCE_INFO.TAHIL;
      const dev = calculateProvinceDevelopment(t, owner);
      const resY = namePlaced ? sy + 8 : sy;
      const showDetailText = isSelected || transform.k >= 2.25;
      const pillText =
        mapMode === 'RESOURCES'
          ? showDetailText
            ? `${resMeta.shortName} ${dev.effectiveResourceValue}A`
            : `${resMeta.shortName.slice(0, 3).toUpperCase()} ${dev.effectiveResourceValue}A`
          : showDetailText
          ? `${dev.developmentScore}P · ${resMeta.shortName} ${dev.effectiveResourceValue}A`
          : `${dev.developmentScore}P`;

      const fontPx = isSelected ? 10 : transform.k >= 1.8 ? 9.2 : 8.4;
      const pillFont = `700 ${fontPx}px "JetBrains Mono", "Plus Jakarta Sans", sans-serif`;
      const textW = measureCachedTextWidth(ctx, pillFont, pillText);
      const dotReserve = 9;
      const pillW = Math.max(38, textW + 10 + dotReserve);
      const pillH = isSelected ? 17 : 15;
      const rBox: PlacedBox = {
        x1: sx - pillW / 2 - 1,
        y1: resY - pillH / 2 - 1,
        x2: sx + pillW / 2 + 1,
        y2: resY + pillH / 2 + 1,
      };

      if (isSelected || !collides(rBox)) {
        placedBoxes.push(rBox);
        const rx = sx - pillW / 2;
        const ry = resY - pillH / 2;

        ctx.save();
        ctx.font = pillFont;
        ctx.fillStyle = 'rgba(7, 12, 24, 0.92)';
        ctx.strokeStyle =
          mapMode === 'RESOURCES'
            ? resMeta.color
            : dev.developmentScore >= 68
            ? '#34D399'
            : '#F59E0B';
        ctx.lineWidth = isSelected ? 1.6 : 1.15;
        ctx.beginPath();
        ctx.roundRect(rx, ry, pillW, pillH, 5);
        ctx.fill();
        ctx.stroke();

        // Crisp colored resource indicator dot
        ctx.fillStyle = resMeta.color;
        ctx.beginPath();
        ctx.arc(rx + 6.5, resY, 2.7, 0, Math.PI * 2);
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isSelected ? '#FEF08A' : '#F8FAFC';
        ctx.fillText(pillText, sx + 4, resY + 0.5);
        ctx.restore();
      }
    }

    // 2. Clean AoH3-Style Army Counter Plates (Local Garrison + Stationed Allied/Player Armies stacked vertically)
    const garrison = t.garrison || 0;
    const stationedList = (t.stationedArmies || []).filter(
      (st) =>
        st &&
        st.troops > 0 &&
        (hasIntel ||
          st.ownerId === playerNationId ||
          isAlliedNation(st.ownerId))
    );
    const hasStationedArmies = stationedList.length > 0;
    const isCompactZoom = transform.k < 1.55 && !isSelected;
    const badgeH = isCompactZoom ? 16 : 18;
    const flagBoxW = isCompactZoom ? 21 : 24;
    const baseBadgeY = namePlaced ? sy + 9 : sy + 2;
    let widestPlateW = 0;
    let placedArmyBox: { y1: number; y2: number } | null = null;

    if (wantsArmyShield && (garrison > 0 || isSelected || hasStationedArmies)) {
      interface StackPlate {
        ownerId: string;
        troops: number;
        units?: Territory['units'];
        unsuppliedDays: number;
        isPlayer: boolean;
        isEnemyPlate: boolean;
        isAlliedPlate: boolean;
        isLocalGarrison: boolean;
      }

      const platesToDraw: StackPlate[] = [];
      const canShowLocalGarrison =
        isPlayerTerritory ||
        isAlliedOrVassal ||
        (hasIntel &&
          (isSelected ||
            (isEnemy && transform.k >= armyThresholds.enemyBorderArmyMinZoom) ||
            transform.k >= armyThresholds.foreignArmyMinZoom));
      if (
        canShowLocalGarrison &&
        (garrison > 0 || (isSelected && !hasStationedArmies))
      ) {
        platesToDraw.push({
          ownerId: t.ownerId,
          troops: garrison,
          units: t.units,
          unsuppliedDays: t.unsuppliedDays || 0,
          isPlayer: isPlayerTerritory,
          isEnemyPlate: isEnemy,
          isAlliedPlate: isAlliedOrVassal,
          isLocalGarrison: true,
        });
      }
      for (const st of stationedList) {
        const stIsPlayer = st.ownerId === playerNationId;
        const stIsAllied =
          stIsPlayer ||
          isNationPlayerOrAlly(st.ownerId, playerNationId, nations, relations);
        platesToDraw.push({
          ownerId: st.ownerId,
          troops: st.troops,
          units: st.units,
          unsuppliedDays: st.unsuppliedDays || 0,
          isPlayer: stIsPlayer,
          isEnemyPlate: !stIsAllied && isEnemy,
          isAlliedPlate: stIsAllied && !stIsPlayer,
          isLocalGarrison: false,
        });
      }

      // Never hide player, player stationed, or allied armies behind label collision boxes!
      const allowForcePlace =
        isSelected || isPlayerTerritory || isAlliedOrVassal || hasStationedArmies;
      const nowStamp = params.nowMs ?? Date.now();
      const pulseUntil = params.garrisonPulseUntilMs?.[t.id] || 0;
      const pulseRemaining = Math.max(0, pulseUntil - nowStamp);
      const pulseRatio = pulseRemaining > 0 ? Math.min(1, pulseRemaining / 1400) : 0;

      platesToDraw.forEach((plate, stackIdx) => {
        const plateOwner = nations[plate.ownerId];
        const plateY = baseBadgeY - stackIdx * (badgeH + 3);
        const troopStr =
          hasIntel || plate.isPlayer || plate.isAlliedPlate
            ? formatTroopBadgeNumber(plate.troops, transform.k)
            : '?';
        const flagCode = (plateOwner?.flagCode || '??').slice(0, 3);
        const numBoxW = Math.max(
          isCompactZoom ? 28 : 34,
          troopStr.length * (isCompactZoom ? 5.6 : 6.2) + 8
        );
        const badgeW = flagBoxW + numBoxW;
        widestPlateW = Math.max(widestPlateW, badgeW);

        const badgeBox: PlacedBox = {
          x1: sx - badgeW / 2 - 2,
          y1: plateY - badgeH / 2 - 2,
          x2: sx + badgeW / 2 + 2,
          y2: plateY + badgeH / 2 + 2,
        };

        if (allowForcePlace || stackIdx > 0 || !collides(badgeBox)) {
          placedBoxes.push(badgeBox);
          placedArmyBox = placedArmyBox
            ? {
                y1: Math.min(placedArmyBox.y1, badgeBox.y1),
                y2: Math.max(placedArmyBox.y2, badgeBox.y2),
              }
            : { y1: badgeBox.y1, y2: badgeBox.y2 };

          const bx = sx - badgeW / 2;
          const by = plateY - badgeH / 2;

          // Subtle animated gold pulse glow when troops were recruited or garrison grew!
          if (plate.isLocalGarrison && plate.isPlayer && pulseRatio > 0) {
            ctx.save();
            ctx.strokeStyle = `rgba(251, 191, 36, ${(0.85 * pulseRatio).toFixed(2)})`;
            ctx.lineWidth = 2.4 + (1 - pulseRatio) * 1.4;
            ctx.shadowColor = 'rgba(251, 191, 36, 0.75)';
            ctx.shadowBlur = 10 * pulseRatio;
            ctx.beginPath();
            ctx.roundRect(bx - 1.5, by - 1.5, badgeW + 3, badgeH + 3, 5);
            ctx.stroke();
            ctx.restore();
          }

          ctx.fillStyle = plate.isPlayer
            ? 'rgba(15, 34, 28, 0.96)'
            : plate.isEnemyPlate
            ? 'rgba(80, 18, 24, 0.95)'
            : plate.isAlliedPlate
            ? 'rgba(14, 46, 72, 0.96)'
            : 'rgba(18, 22, 30, 0.94)';

          ctx.strokeStyle =
            plate.isLocalGarrison && plate.isPlayer && pulseRatio > 0
              ? '#FBBF24'
              : isSelected && stackIdx === 0
              ? '#F8FAFC'
              : plate.isPlayer
              ? 'rgba(110, 231, 183, 0.65)'
              : plate.isEnemyPlate
              ? '#F87171'
              : plate.isAlliedPlate
              ? '#38BDF8'
              : 'rgba(148, 163, 184, 0.55)';
          ctx.lineWidth = isSelected && stackIdx === 0 ? 1.45 : 1.05;

          ctx.beginPath();
          ctx.roundRect(bx, by, badgeW, badgeH, 3.5);
          ctx.fill();
          ctx.stroke();

          drawCachedNationFlagOnCanvas(
            ctx,
            bx + 1.5,
            by + 1.5,
            flagBoxW - 2,
            badgeH - 3,
            plate.ownerId,
            flagCode,
            plateOwner?.color || '#475569'
          );

          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(bx + flagBoxW, by + 1.5);
          ctx.lineTo(bx + flagBoxW, by + badgeH - 1.5);
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `700 ${isCompactZoom ? '9px' : '10px'} "JetBrains Mono", monospace`;
          ctx.fillStyle =
            !hasIntel && !plate.isPlayer && !plate.isAlliedPlate
              ? '#94A3B8'
              : plate.isEnemyPlate
              ? '#FFE4E6'
              : plate.isPlayer && pulseRatio > 0
              ? '#FDE68A'
              : '#F8FAFC';
          ctx.fillText(
            troopStr,
            bx + flagBoxW + numBoxW / 2,
            plateY - (hasIntel || plate.isPlayer ? 1.0 : 0)
          );

          if ((hasIntel || plate.isPlayer) && plate.troops > 0) {
            const barX = bx + flagBoxW + 2;
            const barY = by + badgeH - 3.0;
            const fullBarW = Math.max(4, numBoxW - 6);

            // Vertical morale/supply status bar on the right inner edge of the army plate
            const supplyProf =
              plate.unsuppliedDays > 0
                ? computeSupplyMoraleAndCombatPenalty(
                    plate.unsuppliedDays,
                    getTerritorySupplyGraceDays(t)
                  )
                : null;
            const moraleFrac = supplyProf
              ? Math.max(0.18, Math.min(1, supplyProf.moraleCap / 100))
              : 1;
            const vBarX = bx + badgeW - 3.1;
            const vBarTop = by + 2;
            const vBarFullH = Math.max(4, badgeH - 4);
            const vBarFillH = Math.max(2, vBarFullH * moraleFrac);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.fillRect(vBarX, vBarTop, 1.8, vBarFullH);
            ctx.fillStyle = !supplyProf
              ? '#10B981'
              : supplyProf.status === 'STARVING'
              ? '#EF4444'
              : '#F59E0B';
            ctx.fillRect(
              vBarX,
              vBarTop + (vBarFullH - vBarFillH),
              1.8,
              vBarFillH
            );

            if (plate.unsuppliedDays > 0 && supplyProf) {
              // Out-of-Supply Morale Bar + Corner `!` Alert Dot
              const isStarving = supplyProf.status === 'STARVING';
              const moraleW = Math.max(
                2,
                fullBarW * (supplyProf.moraleCap / 100)
              );
              ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
              ctx.fillRect(barX, barY, fullBarW, 2.0);
              ctx.fillStyle = isStarving ? '#EF4444' : '#F59E0B';
              ctx.fillRect(barX, barY, moraleW, 2.0);

              // Crisp corner supply-cut alert dot (`!`)
              const dotX = bx + badgeW - 2;
              const dotY = by + 1.5;
              ctx.beginPath();
              ctx.arc(dotX, dotY, 4.2, 0, Math.PI * 2);
              ctx.fillStyle = isStarving ? '#DC2626' : '#D97706';
              ctx.fill();
              ctx.lineWidth = 0.9;
              ctx.strokeStyle = '#FEF2F2';
              ctx.stroke();
              ctx.font = '800 6.5px Inter, sans-serif';
              ctx.fillStyle = '#FFFBEB';
              ctx.fillText('!', dotX, dotY + 0.4);
            } else if (plate.units) {
              const totalU = Math.max(
                1,
                (plate.units.infantry || 0) +
                  (plate.units.armor || 0) +
                  (plate.units.airDrone || 0)
              );
              const infW = ((plate.units.infantry || 0) / totalU) * fullBarW;
              const armW = ((plate.units.armor || 0) / totalU) * fullBarW;
              const airW = Math.max(0, fullBarW - infW - armW);

              ctx.fillStyle = '#34D399';
              ctx.fillRect(barX, barY, infW, 1.8);
              ctx.fillStyle = '#FBBF24';
              ctx.fillRect(barX + infW, barY, armW, 1.8);
              ctx.fillStyle = '#38BDF8';
              ctx.fillRect(barX + infW + armW, barY, airW, 1.8);
            }
          }

          if (
            stackIdx === 0 &&
            (mapMode === 'TERRAIN' || isSelected) &&
            transform.k >= 2.2
          ) {
            const tMeta = TERRAIN_INFO[t.terrain || 'OVA'] || TERRAIN_INFO.OVA;
            const wallHp = t.castleWallHp ?? 100;
            const subTag = `${tMeta.name}${wallHp < 100 ? ` %${wallHp}` : ''}`;
            ctx.font = '600 8px Inter, sans-serif';
            ctx.fillStyle = '#CBD5E1';
            ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
            ctx.lineWidth = 2.2;
            ctx.strokeText(subTag, sx, plateY + badgeH / 2 + 11);
            ctx.fillText(subTag, sx, plateY + badgeH / 2 + 11);
          }
        }
      });
    }

    // 2F. Live On-Map Construction & Recruitment Visual Badges (Construction shown ONLY while in Construction Menu)
    const canShowBuildNow = shouldRenderConstructionBadgeOnMap(
      transform.k,
      showConstructionBadgesOnMap
    );
    const canShowRecruitNow = shouldRenderProductionQueueBadge(
      transform.k,
      labelThresholds,
      armyThresholds
    );
    const activeBuild =
      isPlayerTerritory && canShowBuildNow ? t.constructionQueue?.[0] : undefined;
    const activeRecruit =
      isPlayerTerritory && canShowRecruitNow
        ? t.recruitmentQueue?.[0]
        : undefined;
    if (
      !timelapseMode &&
      isPlayerTerritory &&
      (activeBuild || activeRecruit)
    ) {
      const queueItems: Array<{
        kind: 'BUILD' | 'RECRUIT';
        progressRatio: number;
        imageUrl: string;
      }> = [];
      if (activeBuild) {
        queueItems.push({
          kind: 'BUILD',
          progressRatio: Math.max(
            0.05,
            Math.min(1, activeBuild.progressDays / Math.max(1, activeBuild.totalDays))
          ),
          imageUrl: resolveBuildingProductionImageUrl(
            activeBuild.building,
            activeBuild.specialtyName
          ),
        });
      }
      if (activeRecruit) {
        const playerTier = nations[playerNationId]?.modernizedArmyTier ?? 0;
        queueItems.push({
          kind: 'RECRUIT',
          progressRatio: Math.max(
            0.05,
            Math.min(
              1,
              activeRecruit.progressDays / Math.max(1, activeRecruit.totalDays)
            )
          ),
          imageUrl: resolveRecruitProductionImageUrl(
            activeRecruit,
            gameMode,
            playerTier
          ),
        });
      }

      const layout = computeProductionBadgeLayout({
        sx,
        sy,
        count: queueItems.length,
        zoomK: transform.k,
        nameBox: placedNameBox,
        armyBox: placedArmyBox,
      });

      placedBoxes.push(layout.bounds);

      queueItems.forEach((qi, qIdx) => {
        const qx = layout.startX + qIdx * (layout.size + layout.itemGap);
        drawOnMapProductionBadge({
          ctx,
          x: qx,
          y: layout.y,
          size: layout.size,
          barH: layout.barH,
          barGap: layout.barGap,
          kind: qi.kind,
          progressRatio: qi.progressRatio,
          imageUrl: qi.imageUrl,
          onAssetReady,
        });
      });
    }
  }

  // 3. AoH3 Live On-Map Battle Widget (Clean Graphical Flags + Tug-of-War Bar, hidden when zoomed out to Country Overview)
  if (transform.k >= armyThresholds.playerArmyMinZoom) {
    for (const btl of visibleBattles) {
    const t = territories[btl.territoryId];
    if (!t) continue;
    const pt = projection(t.centroid);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;

    const attNation = nations[btl.attackerId];
    const defNation = nations[btl.defenderId];
    const attFlag = (attNation?.flagCode || 'SLD').slice(0, 3);
    const defFlag = (defNation?.flagCode || 'SVN').slice(0, 3);
    const attStr = formatTroopBadgeNumber(btl.attackerTroops, 2.5);
    const defStr = formatTroopBadgeNumber(btl.defenderTroops, 2.5);

    const totalTroops = Math.max(1, btl.attackerTroops + btl.defenderTroops);
    const attRatio = Math.max(
      0.12,
      Math.min(0.88, btl.attackerTroops / totalTroops)
    );

    const pillW = 120;
    const pillH = 22;
    const bx = sx - pillW / 2;
    const by = sy - 8 - pillH / 2;

    // Main dark battle frame (clean crisp border, no yellow glow)
    ctx.fillStyle = 'rgba(14, 16, 22, 0.96)';
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(bx, by, pillW, pillH, 4);
    ctx.fill();
    ctx.stroke();

    // 3c. Left Attacker Graphical Flag & Right Defender Graphical Flag (cached sprites)
    drawCachedNationFlagOnCanvas(
      ctx,
      bx + 1.5,
      by + 1.5,
      20,
      pillH - 6.5,
      btl.attackerId,
      attFlag,
      attNation?.color || '#DC2626'
    );
    drawCachedNationFlagOnCanvas(
      ctx,
      bx + pillW - 21.5,
      by + 1.5,
      20,
      pillH - 6.5,
      btl.defenderId,
      defFlag,
      defNation?.color || '#2563EB'
    );

    // 3d. Attacker Troops vs Defender Troops
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.fillStyle =
      btl.attackerId === playerNationId ? '#A7F3D0' : '#FECDD3';
    ctx.fillText(attStr, bx + 38, by + 9);

    // Crisp crossed swords vector emblem between attacker and defender counts
    const cy = by + 9;
    ctx.save();
    ctx.strokeStyle = '#F87171';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 3.6, cy + 3.4);
    ctx.lineTo(sx + 3.6, cy - 3.4);
    ctx.moveTo(sx + 3.6, cy + 3.4);
    ctx.lineTo(sx - 3.6, cy - 3.4);
    ctx.stroke();
    ctx.restore();

    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.fillStyle =
      btl.defenderId === playerNationId ? '#A7F3D0' : '#E2E8F0';
    ctx.fillText(defStr, bx + pillW - 38, by + 9);

    // 3e. Bottom Tug-of-War Balance Bar
    const barY = by + pillH - 4;
    const barW = pillW - 4;
    const attBarW = Math.round(barW * attRatio);

    ctx.fillStyle =
      btl.attackerId === playerNationId ? '#10B981' : '#EF4444';
    ctx.fillRect(bx + 2, barY, attBarW, 2.5);

    ctx.fillStyle =
      btl.defenderId === playerNationId ? '#10B981' : '#3B82F6';
    ctx.fillRect(bx + 2 + attBarW, barY, barW - attBarW, 2.5);
    }
  }
}
