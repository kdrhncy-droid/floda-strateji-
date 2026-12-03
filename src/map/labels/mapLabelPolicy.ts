import { DiplomaticRelation, MapMode, Nation, ActiveWar } from '../../types/game';
import { getOrCreateRelation } from '../../engine/simulationEngine';
import type { MapLabelDensityOption } from '../../engine/gameSettings';

export interface PlacedBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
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
 * Pure gate for on-map city unit recruitment badges (`RECRUIT`):
 * Visible over player cities ONLY while the player is inside the Military/Recruitment mode
 * (`showRecruitmentBadgesOnMap === true`), and hidden immediately upon exiting recruitment mode
 * just like Construction mode.
 */
export function shouldRenderRecruitmentBadgeOnMap(
  zoomK: number,
  showRecruitmentBadgesOnMap: boolean
): boolean {
  if (!showRecruitmentBadgesOnMap) return false;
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
