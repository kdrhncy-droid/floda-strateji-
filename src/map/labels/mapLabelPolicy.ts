import { DiplomaticRelation, MapMode, Nation, ActiveWar } from '../../types/game';
import { getOrCreateRelation } from '../../engine/simulationEngine';
import type { MapLabelDensityOption, MapZoomThresholdsSetting } from '../../engine/gameSettings';

export interface PlacedBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface MapLabelThresholds {
  nationNameMaxZoom: number;
  capitalFlagMinZoom: number;
  capitalFlagMaxZoom: number;
  capitalNameMinZoom: number;
  provinceNameMinZoom: number;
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

export type ProvinceLabelTier = 'capital' | 'city' | 'district';

export function boxesCollide(box: PlacedBox, placedBoxes: PlacedBox[]): boolean {
  for (let i = 0; i < placedBoxes.length; i++) {
    const b = placedBoxes[i];
    if (box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1) {
      return true;
    }
  }
  return false;
}

export function buildWarEnemySet(
  wars: ActiveWar[],
  playerNationId: string
): Set<string> {
  const warEnemySet = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(playerNationId)) {
      for (const id of w.defenders) warEnemySet.add(id);
    } else if (w.defenders.includes(playerNationId)) {
      for (const id of w.attackers) warEnemySet.add(id);
    }
  }
  return warEnemySet;
}

export function formatTroopBadgeNumber(garrison: number, zoomK: number): string {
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

/**
 * Reference zoom level for map-anchored land army & naval fleet plaques.
 * Across normal/mid tactical zoom (<= MAP_UNIT_DEEP_ZOOM_START), plaques stay strictly proportional
 * to map zoom (`zoomK / MAP_UNIT_REF_ZOOM`) so they remain physically locked to province size.
 * When zoomed in very close (`> MAP_UNIT_DEEP_ZOOM_START`), plaques gently shrink slightly so city
 * names, borders, and neighboring units stay uncluttered, then smoothly return to normal size on zoom-out.
 */
export const MAP_UNIT_REF_ZOOM = 12.6;
export const MAP_UNIT_DEEP_ZOOM_START = 11.5;
export const MAP_UNIT_MIN_SCALE = 0.28;
export const MAP_UNIT_MAX_SCALE = 2.05;

export function computeMapUnitScale(zoomK: number): number {
  const safeK = Number.isFinite(zoomK) && zoomK > 0 ? zoomK : MAP_UNIT_REF_ZOOM;
  if (safeK <= MAP_UNIT_DEEP_ZOOM_START) {
    return Math.max(
      MAP_UNIT_MIN_SCALE,
      Math.min(MAP_UNIT_MAX_SCALE, safeK / MAP_UNIT_REF_ZOOM)
    );
  }
  const kneeScale = MAP_UNIT_DEEP_ZOOM_START / MAP_UNIT_REF_ZOOM;
  const deepZoomT =
    Math.log(safeK / MAP_UNIT_DEEP_ZOOM_START) /
    Math.log(28 / MAP_UNIT_DEEP_ZOOM_START);
  const shrinkFactor = Math.max(0.76, 1 - 0.22 * Math.min(1.1, deepZoomT));
  return Math.max(
    MAP_UNIT_MIN_SCALE,
    Math.min(MAP_UNIT_MAX_SCALE, kneeScale * shrinkFactor)
  );
}

/** Pure zoom-LOD thresholds for army/fleet visibility on the map. */
export function getArmyVisibilityZoomThresholds(
  labelThresholds: MapLabelThresholds,
  mapMode: MapMode
): ArmyVisibilityZoomThresholds {
  if (mapMode === 'MILITARY') {
    const milMin = Math.max(2.6, Number((labelThresholds.nationNameMaxZoom - 0.35).toFixed(2)));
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

export interface EffectiveMapZoomVisibility {
  labelThresholds: MapLabelThresholds;
  armyThresholds: ArmyVisibilityZoomThresholds;
  internalBorderMinZoom: number;
  navyMinZoom: number;
  navyForeignMinZoom: number;
}

const clampCustomZoom = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(1.2, Math.min(12.0, Number(v.toFixed(2)))) : null;

/** Resolves effective map zoom visibility thresholds combining preset density defaults with user settings. */
export function resolveEffectiveMapZoomVisibility(
  density: MapLabelDensityOption,
  isMobileViewport: boolean,
  mapMode: MapMode,
  custom?: MapZoomThresholdsSetting
): EffectiveMapZoomVisibility {
  const baseLabels = getMapLabelThresholds(density, isMobileViewport);
  const customCityMin = clampCustomZoom(custom?.cityNamesMinZoom);
  const customCountryMax = clampCustomZoom(custom?.countryNamesMaxZoom);

  const capitalNameMinZoom = customCityMin ?? baseLabels.capitalNameMinZoom;
  const provinceNameMinZoom = customCityMin != null ? Number((customCityMin + 0.6).toFixed(2)) : baseLabels.provinceNameMinZoom;
  const districtNameMinZoom = customCityMin != null ? Number((customCityMin + 1.4).toFixed(2)) : baseLabels.districtNameMinZoom;
  const nationNameMaxZoom = customCountryMax ?? baseLabels.nationNameMaxZoom;
  const capitalFlagMaxZoom = capitalNameMinZoom;
  const capitalFlagMinZoom =
    customCountryMax != null
      ? Math.max(1.0, Math.min(capitalFlagMaxZoom - 0.1, Number((nationNameMaxZoom - 0.55).toFixed(2))))
      : Math.min(capitalFlagMaxZoom - 0.1, baseLabels.capitalFlagMinZoom);

  const labelThresholds: MapLabelThresholds = {
    nationNameMaxZoom,
    capitalFlagMinZoom,
    capitalFlagMaxZoom,
    capitalNameMinZoom,
    provinceNameMinZoom,
    districtNameMinZoom,
  };

  const baseArmies = getArmyVisibilityZoomThresholds(labelThresholds, mapMode);
  const customArmyMin = clampCustomZoom(custom?.armiesMinZoom);
  const armyThresholds: ArmyVisibilityZoomThresholds =
    customArmyMin != null
      ? {
          playerArmyMinZoom: customArmyMin,
          enemyBorderArmyMinZoom: customArmyMin,
          foreignArmyMinZoom: Math.max(customArmyMin, Number((customArmyMin + 0.6).toFixed(2))),
        }
      : baseArmies;

  const customBorderMin = clampCustomZoom(custom?.provinceBordersMinZoom);
  const customNavyMin = clampCustomZoom(custom?.navyMinZoom);
  return {
    labelThresholds,
    armyThresholds,
    internalBorderMinZoom: customBorderMin ?? armyThresholds.playerArmyMinZoom,
    navyMinZoom: customNavyMin ?? armyThresholds.playerArmyMinZoom,
    navyForeignMinZoom:
      customNavyMin != null
        ? Math.max(customNavyMin, Number((customNavyMin + 0.6).toFixed(2)))
        : armyThresholds.foreignArmyMinZoom,
  };
}

/**
 * Pure zoom-LOD alpha for internal province/city boundaries (`b.internal`).
 * Matches the zoom level where armies appear (`internalBorderMinZoom === playerArmyMinZoom`):
 * below that zoom (where armies are hidden), internal city/province lines vanish completely
 * so realms read as clean, unified macro states; above it, lines fade smoothly in.
 */
export function computeInternalProvinceBorderAlpha(
  zoomK: number,
  internalBorderMinZoom: number
): number {
  if (!Number.isFinite(zoomK) || zoomK < internalBorderMinZoom) {
    return 0;
  }
  const fadeBand = 0.45;
  const t = Math.min(1, (zoomK - internalBorderMinZoom) / fadeBand);
  return Number((0.045 + t * 0.135).toFixed(3));
}

/** Pure zoom-LOD gate for on-map city construction (`BUILD`) and recruitment (`RECRUIT`) badges. */
export function shouldRenderProductionQueueBadge(
  zoomK: number,
  labelThresholds: MapLabelThresholds,
  armyThresholds: ArmyVisibilityZoomThresholds
): boolean {
  return zoomK >= Math.max(labelThresholds.nationNameMaxZoom, armyThresholds.playerArmyMinZoom);
}

/** Pure gate for on-map city building construction badges (`BUILD`). */
export function shouldRenderConstructionBadgeOnMap(zoomK: number, showConstructionBadgesOnMap: boolean): boolean {
  return showConstructionBadgesOnMap && zoomK >= 0.85;
}

/** Pure gate for on-map city unit recruitment badges (`RECRUIT`). */
export function shouldRenderRecruitmentBadgeOnMap(zoomK: number, showRecruitmentBadgesOnMap: boolean): boolean {
  return showRecruitmentBadgesOnMap && zoomK >= 0.85;
}

/**
 * Four-stage zoom-out label LOD:
 *   1. Close Tactical / District View (`>= districtNameMinZoom`) ->
 *      All districts, cities, and capital names are visible.
 *   2. Early Zoom-Out City Fade (`capitalNameMinZoom .. districtNameMinZoom`) ->
 *      Districts vanish first, then cities, then capital names disappear early.
 *   3. Regional Capital-Flag Band (`capitalFlagMinZoom .. capitalFlagMaxZoom`) ->
 *      City names are gone; every country's capital displays its own compact nation flag.
 *   4. Strategic Country Overview (`< capitalFlagMinZoom`) ->
 *      Zoomed further out: capital flags fade away completely so ONLY country realm names remain.
 */
export function getMapLabelThresholds(
  density: MapLabelDensityOption,
  isMobileViewport: boolean
): MapLabelThresholds {
  if (density === 'COMPACT') {
    const capitalNameMinZoom = isMobileViewport ? 6.5 : 6.2;
    return {
      nationNameMaxZoom: isMobileViewport ? 5.1 : 4.8,
      capitalFlagMinZoom: isMobileViewport ? 4.55 : 4.25,
      capitalFlagMaxZoom: capitalNameMinZoom,
      capitalNameMinZoom,
      provinceNameMinZoom: isMobileViewport ? 7.1 : 6.8,
      districtNameMinZoom: isMobileViewport ? 7.9 : 7.6,
    };
  }
  if (density === 'DETAILED') {
    const capitalNameMinZoom = isMobileViewport ? 5.7 : 5.4;
    return {
      nationNameMaxZoom: isMobileViewport ? 4.4 : 4.1,
      capitalFlagMinZoom: isMobileViewport ? 3.85 : 3.55,
      capitalFlagMaxZoom: capitalNameMinZoom,
      capitalNameMinZoom,
      provinceNameMinZoom: isMobileViewport ? 6.3 : 6.0,
      districtNameMinZoom: isMobileViewport ? 7.1 : 6.8,
    };
  }
  const capitalNameMinZoom = isMobileViewport ? 6.1 : 5.8;
  return {
    nationNameMaxZoom: isMobileViewport ? 4.75 : 4.45,
    capitalFlagMinZoom: isMobileViewport ? 4.2 : 3.9,
    capitalFlagMaxZoom: capitalNameMinZoom,
    capitalNameMinZoom,
    provinceNameMinZoom: isMobileViewport ? 6.7 : 6.4,
    districtNameMinZoom: isMobileViewport ? 7.5 : 7.2,
  };
}

/**
 * Pure LOD gate for per-country capital flags:
 * Appears right as city/capital text labels vanish on zoom-out (`zoomK < capitalFlagMaxZoom`)
 * and disappears completely on further zoom-out (`zoomK < capitalFlagMinZoom`) so only
 * country realm names remain at strategic overview zoom.
 */
export function shouldRenderCapitalFlag(
  zoomK: number,
  thresholds: MapLabelThresholds
): boolean {
  return (
    zoomK >= thresholds.capitalFlagMinZoom &&
    zoomK < thresholds.capitalFlagMaxZoom
  );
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

export function sanitizeCityLabelName(raw: string): string {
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
    const singleLineLimit = isMobileViewport ? 14 : 16;

    // Only wrap multi-word city names (never orphan the '★' prefix on its own line)
    const nameWords = cleanName.split(/\s+/).filter(Boolean);
    if (fullText.length <= singleLineLimit || nameWords.length < 2) {
      return { lines: [fullText], isFull: true };
    }

    // Wrap cleanly across 2 balanced lines at word / '&' boundaries without dropping any character
    let bestSplit = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < nameWords.length; i++) {
      const l1 = (isCapital ? '★ ' : '') + nameWords.slice(0, i).join(' ');
      const l2 = nameWords.slice(i).join(' ');
      const diff = Math.abs(l1.length - l2.length);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSplit = i;
      }
    }
    return {
      lines: [
        (isCapital ? '★ ' : '') + nameWords.slice(0, bestSplit).join(' '),
        nameWords.slice(bestSplit).join(' '),
      ],
      isFull: true,
    };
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

export interface WorldLockedCityLabelStyle {
  lines: string[];
  worldFontSize: number;
  fontSize: number;
  lineHeight: number;
  strokeWidth: number;
  screenOffsetY: number;
  deOverlapScale: number;
}

/**
 * Computes a world-locked city/province typography size anchored directly to the territory polygon
 * (`fontSize = worldFontSize * zoomK`), where `worldFontSize` depends strictly on territory dimensions
 * and tier — completely independent of `zoomK`.
 * Consequently, city labels scale 1:1 with their territory on zoom gestures with zero screen-space resize snap.
 */
export function computeWorldLockedCityLabelStyle(params: {
  rawName: string;
  isCapital: boolean;
  isDistrictTier: boolean;
  isSelected: boolean;
  zoomK: number;
  isMobileViewport: boolean;
  mapLabelScaleMultiplier: number;
  worldBounds?: { width: number; height: number };
}): WorldLockedCityLabelStyle {
  const {
    rawName,
    isCapital,
    isDistrictTier,
    isSelected,
    zoomK,
    isMobileViewport,
    mapLabelScaleMultiplier,
    worldBounds,
  } = params;

  const safeK = Number.isFinite(zoomK) && zoomK > 0 ? zoomK : 6.0;
  // Lock line-wrapping once zoomed past macro overview so lines never re-wrap mid-zoom
  const wrapZoomK = isSelected || safeK >= 3.0 ? 5.5 : safeK;
  const { lines } = formatProvinceMapLabel(
    rawName,
    isCapital,
    isSelected,
    wrapZoomK,
    isMobileViewport
  );

  const longestLineLen = Math.max(
    4,
    lines.reduce((maxLen, ln) => Math.max(maxLen, ln.length), 0)
  );
  const minTierWorld = isCapital ? 0.3 : isDistrictTier ? 0.21 : 0.25;
  const maxTierWorld = isCapital ? 0.72 : isDistrictTier ? 0.54 : 0.62;

  let baseWorldSize: number;
  if (
    worldBounds &&
    Number.isFinite(worldBounds.width) &&
    Number.isFinite(worldBounds.height) &&
    worldBounds.width > 0 &&
    worldBounds.height > 0
  ) {
    // Fit strictly inside the territory's interior width/height so large provinces
    // never render oversized city names and long names never spill across borders
    const fitWidth = (worldBounds.width * 0.58) / (longestLineLen * 0.56);
    const fitHeight = (worldBounds.height * 0.18) / Math.max(1, lines.length * 1.05);
    const fitted = Math.min(fitWidth, fitHeight * 1.1);
    baseWorldSize = Math.max(minTierWorld, Math.min(maxTierWorld, fitted));
  } else {
    baseWorldSize = isCapital ? 0.66 : isDistrictTier ? 0.48 : 0.56;
  }

  const worldFontSize =
    baseWorldSize *
    (isSelected ? 1.04 : 1.0) *
    (isMobileViewport ? 0.92 : 1.0) *
    mapLabelScaleMultiplier;

  const minLegibleScreenPx = isSelected ? 5.5 : 3.2;
  const maxLegibleScreenPx = isCapital ? 13.0 : isDistrictTier ? 10.5 : 11.5;
  const fontSize = Math.min(
    maxLegibleScreenPx,
    Math.max(minLegibleScreenPx, worldFontSize * safeK)
  );
  const lineHeight = fontSize * 1.14;
  const strokeWidth = Math.max(0.75, Math.min(1.65, fontSize * 0.12));
  const worldOffsetY = worldFontSize * (lines.length > 1 ? 0.34 : 0.2);
  const screenOffsetY = Math.max(fontSize * 0.18, worldOffsetY * safeK);
  const deOverlapScale = Math.max(0.75, safeK / 6.0);

  return {
    lines,
    worldFontSize,
    fontSize,
    lineHeight,
    strokeWidth,
    screenOffsetY,
    deOverlapScale,
  };
}

/** Computes a world-locked resource icon size anchored to territory bounds so it scales 1:1 with zoomK. */
export function computeWorldLockedResourceIconSize(params: {
  worldBounds?: { width: number; height: number };
  zoomK: number;
  isSelected?: boolean;
}): { worldIconSize: number; iconSize: number } {
  const { worldBounds, zoomK, isSelected = false } = params;
  const safeK = Number.isFinite(zoomK) && zoomK > 0 ? zoomK : 4.0;
  let baseWorld = 2.6;
  if (
    worldBounds &&
    Number.isFinite(worldBounds.width) &&
    Number.isFinite(worldBounds.height) &&
    worldBounds.width > 0 &&
    worldBounds.height > 0
  ) {
    baseWorld = Math.max(1.1, Math.min(6.8, Math.min(worldBounds.width, worldBounds.height) * 0.34));
  }
  const worldIconSize = baseWorld * (isSelected ? 1.08 : 1.0);
  const minPx = isSelected ? 8.0 : 5.0;
  const maxPx = isSelected ? 28.0 : 26.0;
  return { worldIconSize, iconSize: Math.min(maxPx, Math.max(minPx, worldIconSize * safeK)) };
}

export interface ResolvedProvinceLabelPlacement {
  fontSize: number;
  lineHeight: number;
  font: string;
  strokeWidth: number;
  chosenY: number;
  box: PlacedBox;
}

/**
 * Resolves a city/province label's exact screen placement with strict zero horizontal drift (`x === sx`):
 * 1. Tries full polygon-fitted size at exact Polylabel center `(sx, sy - screenOffsetY)`.
 * 2. On collision with a higher-priority label, tries in-place shrink (`0.84x`, `0.72x`).
 * 3. If adjacent same-latitude provinces still touch (e.g. Konstantinopolis & Tekfurdağı),
 *    tries gentle vertical clearance strictly within the province's own polygon height.
 * 4. If still colliding, returns `null` so two city names never draw on top of each other.
 */
export function resolveProvinceNameLabelPlacement(params: {
  ctx: CanvasRenderingContext2D;
  style: WorldLockedCityLabelStyle;
  labelWeight: '400' | '500' | '600' | '700';
  sx: number;
  sy: number;
  zoomK: number;
  isSelected: boolean;
  isCapital: boolean;
  worldBounds?: { width: number; height: number };
  placedBoxes: PlacedBox[];
}): ResolvedProvinceLabelPlacement | null {
  const { ctx, style, labelWeight, sx, sy, zoomK, isSelected, isCapital, worldBounds, placedBoxes } = params;
  const { lines, fontSize: baseFontSize, strokeWidth: baseStrokeWidth, screenOffsetY } = style;

  const makeCandidate = (scale: number, dy: number): ResolvedProvinceLabelPlacement & { estH: number } => {
    const fSize = baseFontSize * scale;
    const lHeight = fSize * 1.14;
    const font = `${labelWeight} ${fSize.toFixed(1)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const widestLine = lines.reduce((maxW, ln) => {
      const mW = measureCachedTextWidth(ctx, font, ln);
      return Math.max(maxW, mW, ln.length * (fSize * 0.52));
    }, 0);
    const estW = widestLine + 5;
    const estH = lines.length * lHeight + 3;
    const chosenY = sy - screenOffsetY + dy;
    return {
      fontSize: fSize,
      lineHeight: lHeight,
      font,
      strokeWidth: Math.max(0.7, Math.min(1.65, baseStrokeWidth * (fSize / Math.max(0.1, baseFontSize)))),
      chosenY,
      box: { x1: sx - estW / 2, y1: chosenY - estH / 2, x2: sx + estW / 2, y2: chosenY + estH / 2 },
      estH,
    };
  };

  const base = makeCandidate(1.0, 0);
  if (isSelected || !boxesCollide(base.box, placedBoxes)) {
    return base;
  }

  const minAdaptiveFontPx = isCapital ? 4.4 : 3.2;
  const maxVerticalClearance =
    worldBounds && worldBounds.height > 0
      ? Math.min(base.estH * 1.15, worldBounds.height * zoomK * 0.34)
      : 0;
  const verticalSteps =
    maxVerticalClearance >= base.estH * 0.6 ? [maxVerticalClearance, -maxVerticalClearance] : [];

  const attempts = [
    { scale: 0.84, dy: 0 },
    { scale: 0.72, dy: 0 },
    ...verticalSteps.map((dy) => ({ scale: 1.0, dy })),
    ...verticalSteps.map((dy) => ({ scale: 0.84, dy })),
  ];

  for (const attempt of attempts) {
    if (baseFontSize * attempt.scale < minAdaptiveFontPx) continue;
    const cand = makeCandidate(attempt.scale, attempt.dy);
    if (!boxesCollide(cand.box, placedBoxes)) {
      return cand;
    }
  }
  return null;
}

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

export function measureCachedTextWidth(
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
