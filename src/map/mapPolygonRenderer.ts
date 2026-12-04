import { getNavalFlagCode } from './nationFlagRenderer';
import { armyPlateTone } from './labels/armyPlateStyle';
import { drawArmyCounter } from './labels/armyCounterRenderer';
import { GeoProjection } from 'd3-geo';
import { IDEOLOGIES, RESOURCE_INFO } from '../data/world2026Data';
import {
  CULTURES,
  RELIGIONS,
  resolveTerritoryCulture,
  resolveTerritoryReligion,
} from '../data/religionAndCultureData';
import { TERRAIN_INFO } from '../engine/core/terrainAndRulerHelpers';
import {
  calculateProvinceDevelopment,
  isAtWar,
} from '../engine/simulationEngine';
import {
  evaluateActiveStraits,
  TRADE_CORRIDORS,
} from '../engine/straitsAndTradeEngine';
import {
  GeoCountryFeature,
  isTerritoryCoastal,
  relationKey,
} from '../engine/worldBuilder';
import { findCorridorTransitNationsAStar } from '../engine/pathfindingEngine';
import { reconstructSupplyLinePath } from '../engine/supplyLineEngine';
import { getProvinceWeather } from '../engine/seasonalWeatherEngine';
import {
  renderProvinceGroundSnow,
  renderTopographicWinterBlanket,
} from './snowEffectRenderer';
import { formatTroopsShort } from '../utils/formatters';
import {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  MapMode,
  Nation,
  PendingWarMoveRequest,
  SeaArmy,
  Territory,
} from '../types/game';
import { ClassifiedBorderMap } from './borderClassifier';
import { MapGeometryCache } from './spatialIndex';
import { drawCachedNationFlagOnCanvas } from './flagSpriteCache';
import { renderCartographicOceanLayer } from './oceanCartographyRenderer';
import {
  computeLuminousBorderGlowColor,
  harmonizePoliticalColor,
  renderCloseZoomTerrainDetails,
  renderCoastalElevationShadow,
  renderTopographicReliefOverlay,
} from './terrainCartographyRenderer';
import { REBEL_TERRITORY_COLOR } from '../engine/core/rebelHelpers';
import { computeMapUnitScale } from './labels/mapLabelPolicy';

/** Deterministic 0..1 hash so each province keeps its shade between frames. */
function hashStringToUnit(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 999;
}

function shadeHexColor(hex: string, factor: number): string {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return hex;
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return hex;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((num >> 16) & 255) * factor);
  const g = clamp(((num >> 8) & 255) * factor);
  const b = clamp((num & 255) * factor);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Paints every province with a subtly harmonized historical-atlas stroke of its
 * country colour. Deterministic ±3% brightness keeps realms rich and distinct.
 */
function provinceTint(ownerColor: string, territoryId: string): string {
  return harmonizePoliticalColor(
    ownerColor,
    0.97 + hashStringToUnit(territoryId) * 0.06
  );
}

export function resolveTerritoryFillColor(params: {
  territory: Territory;
  mapMode: MapMode;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  playerNationId: string;
  selectedTerritoryId: string | null;
  tick?: number;
  gameMode?: GameModeId;
}): string {
  const {
    territory: t,
    mapMode,
    nations,
    territories,
    relations,
    wars,
    playerNationId,
    selectedTerritoryId,
    tick = 0,
    gameMode,
  } = params;

  const owner = nations[t.ownerId];
  if (!owner) return '#334155';

  // v1.7.0 Ülkesiz isyan: insurgent-held provinces show the AoH3 rebel slate on political / diplomatic maps
  if (t.rebelHeld && (mapMode === 'POLITICAL' || mapMode === 'DIPLOMATIC' || mapMode === 'IDEOLOGY')) {
    return REBEL_TERRITORY_COLOR;
  }
  if (mapMode === 'POLITICAL') return provinceTint(owner.color, t.id);
  if (mapMode === 'TERRAIN') {
    return TERRAIN_INFO[t.terrain || 'OVA']?.color || '#4ADE80';
  }
  if (mapMode === 'WEATHER') {
    return getProvinceWeather(t, tick, gameMode).mapColor;
  }

  if (mapMode === 'DIPLOMATIC') {
    const refId = selectedTerritoryId
      ? territories[selectedTerritoryId]?.ownerId || playerNationId
      : playerNationId;

    if (t.ownerId === refId) return '#2563EB';
    if (isAtWar(wars, refId, t.ownerId)) return '#DC2626';
    const rel = relations[relationKey(refId, t.ownerId)];
    if (rel?.allianceType === 'OFFENSIVE') return '#10B981';
    if (rel?.allianceType === 'DEFENSIVE') return '#0284C7';
    if (rel?.isAllied) return '#10B981';
    if (rel?.hasTradeAgreement || (rel?.score ?? 0) >= 35) return '#34D399';
    if (rel?.hasEmbargo || (rel?.score ?? 0) <= -35) return '#F97316';
    return '#475569';
  }

  if (mapMode === 'ECONOMIC') {
    // Progressive darkening emerald gradient: more developed cities have visibly darker/richer green tones
    const dev = calculateProvinceDevelopment(t, owner);
    const score = dev.developmentScore;
    if (score >= 88 || dev.effectiveDailyGdp >= 340) return '#042F2E'; // En Koyu Zümrüt (İmparatorluk Metropolü)
    if (score >= 70 || dev.effectiveDailyGdp >= 245) return '#064E3B'; // Çok Koyu Yeşil (Kalkınmış Sanayi Şehri)
    if (score >= 54 || dev.effectiveDailyGdp >= 175) return '#047857'; // Koyu Zümrüt (Gelişen Ticaret Sancağı)
    if (score >= 40 || dev.effectiveDailyGdp >= 120) return '#059669'; // Orta Zümrüt (Orta Ölçekli Eyalet)
    if (score >= 28 || dev.effectiveDailyGdp >= 80) return '#10B981';  // Canlı Yeşil
    if (score >= 20) return '#6EE7B7';                                 // Açık Nane Yeşili (Az Gelişmiş)
    return '#94A3B8';                                                  // Kırsal / Yatırımsız Taşra
  }

  if (mapMode === 'RESOURCES') {
    return RESOURCE_INFO[t.resource]?.color || '#10B981';
  }

  if (mapMode === 'WARS') {
    if (t.rebelHeld) return '#991B1B';
    let playerInWar = false;
    let ownerAtWarWithPlayer = false;
    let ownerInAnyWar = false;
    for (const w of wars) {
      const pAtt = w.attackers.includes(playerNationId);
      const pDef = w.defenders.includes(playerNationId);
      if (pAtt || pDef) playerInWar = true;
      const oAtt = w.attackers.includes(t.ownerId);
      const oDef = w.defenders.includes(t.ownerId);
      if (oAtt || oDef) ownerInAnyWar = true;
      if ((pAtt && oDef) || (pDef && oAtt)) {
        ownerAtWarWithPlayer = true;
      }
    }
    if (ownerAtWarWithPlayer) return '#DC2626'; // Oyuncuyla Savaşta (Kızıl)
    if (t.ownerId === playerNationId && playerInWar) return '#2563EB'; // Savaştaki Oyuncu
    if (ownerInAnyWar) return '#EA580C'; // Dünyada Aktif Savaşta (Ateş Turuncusu)
    return '#334155'; // Barış Halindeki Ülke
  }

  if (mapMode === 'IDEOLOGY') {
    return IDEOLOGIES[owner.ideology]?.color || '#64748B';
  }

  if (mapMode === 'MILITARY') {
    if (t.garrison >= 80000) return '#991B1B';
    if (t.garrison >= 45000) return '#DC2626';
    if (t.garrison >= 25000) return '#F97316';
    if (t.garrison >= 12000) return '#F59E0B';
    return '#475569';
  }

  if (mapMode === 'RELIGION') {
    const relId = resolveTerritoryReligion(t, owner);
    return RELIGIONS[relId]?.color || '#059669';
  }

  if (mapMode === 'CULTURE') {
    const culId = resolveTerritoryCulture(t, owner);
    return CULTURES[culId]?.color || '#DC2626';
  }

  if (mapMode === 'ASSIMILATION') {
    const isCore = t.coreOwnerId === t.ownerId || (t.assimilation ?? 100) >= 100;
    if (isCore) return '#10B981'; // 100% Core & Entegre
    if (t.isAssimilating) return '#F59E0B'; // Asimilasyon devam ediyor
    return '#EF4444'; // Gayri-Milli / İsyan Riski
  }

  return owner.color;
}

export function renderOceanAndPolygons(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  cache: MapGeometryCache;
  visibleFeatures: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  projection: GeoProjection;
  mapMode: MapMode;
  playerNationId: string;
  selectedTerritoryId: string | null;
  multiSelectedTerritoryIds?: string[];
  highlightTerritoryIds?: string[];
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  classifiedBorders?: ClassifiedBorderMap | null;
  borderThicknessMultiplier?: number;
  seasonalSnowEnabled?: boolean;
  borderGlowEnabled?: boolean;
  tick?: number;
  gameMode?: GameModeId;
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    cache,
    visibleFeatures,
    territories,
    nations,
    relations,
    wars,
    projection,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    multiSelectedTerritoryIds = [],
    highlightTerritoryIds = [],
    armyOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    classifiedBorders,
    borderThicknessMultiplier = 1.0,
    seasonalSnowEnabled = true,
    borderGlowEnabled = true,
    tick = 0,
    gameMode,
  } = params;

  // 1. Clean Flat Conquerors Deep-Sea Backdrop & Shallow Coastal Shelf
  renderCartographicOceanLayer({
    ctx,
    width,
    height,
    transform,
    cache,
    visibleFeatures,
    classifiedBorders,
    projection,
    mapMode,
    tick,
    gameMode,
    seasonalSnowEnabled,
  });

  // Enter World Space for Land Polygons, Borders & Overlays (strictly clipped inside Earth globe!)
  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(transform.k, transform.k);

  ctx.save();
  if (cache.spherePath) {
    ctx.clip(cache.spherePath);
  }

  const _unusedOrderId = armyOrderSourceId;
  void _unusedOrderId;

  const zoomBorderScale =
    Math.min(1.85, 1.0 + Math.log2(Math.max(1, transform.k)) * 0.3) *
    borderThicknessMultiplier;

  // Precompute active war enemies once per render instead of O(W) scan per province
  const warEnemySet = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(playerNationId)) {
      for (const id of w.defenders) warEnemySet.add(id);
    } else if (w.defenders.includes(playerNationId)) {
      for (const id of w.attackers) warEnemySet.add(id);
    }
  }

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const seamLineW = 0.62 / transform.k;

  // 1C. Embossed Ocean-Side Coastal Shelf Drop-Shadow (lifts continents physically off the sea)
  if (cache.landUnionPath) {
    renderCoastalElevationShadow({
      ctx,
      landUnionPath: cache.landUnionPath,
      zoomK: transform.k,
    });
  }

  // 2. Render RBush-culled visible province polygons (Streamlined single-pass border for 60 FPS)
  for (const feat of visibleFeatures) {
    const t = territories[feat.id];
    const path2d = cache.paths[feat.id];
    if (!t || !path2d) continue;

    const isSelected = selectedTerritoryId === t.id;
    const isPlayerOwned = t.ownerId === playerNationId;
    const hasIntel = !fogOfWarEnabled || visibleTerritoryIds.has(t.id);
    const isEnemyTerritory =
      t.ownerId !== playerNationId && warEnemySet.has(t.ownerId);

    const fillColor = resolveTerritoryFillColor({
      territory: t,
      mapMode,
      nations,
      territories,
      relations,
      wars,
      playerNationId,
      selectedTerritoryId,
      tick,
      gameMode,
    });
    // Seal land opaquely against ocean bathymetry/sea-lanes: fogged territories get a dark slate
    // undercoat first so Fog of War darkens countries cleanly without letting ocean halos bleed inside land.
    if (!hasIntel) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0B1D31';
      ctx.fill(path2d);
      ctx.lineWidth = seamLineW;
      ctx.strokeStyle = '#0B1D31';
      ctx.stroke(path2d);
    }
    ctx.fillStyle = fillColor;
    ctx.globalAlpha = hasIntel ? 1 : 0.62;
    ctx.fill(path2d);

    // Seal the sub-pixel seams between adjacent provinces by dilating each fill
    // by half a screen pixel in its own colour before any border is drawn.
    if (hasIntel) {
      ctx.lineWidth = seamLineW;
      ctx.strokeStyle = fillColor;
      ctx.stroke(path2d);
    }

    // Conquerors 3.1 Seasonal Snow: subtle province frost boost on high-mountain / severe winter cities
    // (main continuous AoH3 topographic snow & alpine relief blanket composites in 1 pass below!)
    if (
      seasonalSnowEnabled &&
      (mapMode === 'POLITICAL' || mapMode === 'WEATHER') &&
      (!cache.landUnionPath || t.terrain === 'DAGLIK')
    ) {
      renderProvinceGroundSnow({
        ctx,
        path2d,
        territory: t,
        projection,
        tick,
        gameMode,
        zoomK: transform.k,
        zoomBorderScale,
        hasIntel,
        provinceHash01: hashStringToUnit(t.id),
      });
    }

    // Luminous per-country inner border glow now renders AFTER topographic relief below
    // so it shines cleanly without being darkened by multiply terrain shading.

    // AoH3 Diagonal Occupation Stripes across occupied territories
    if (t.isOccupied && t.occupiedById && t.occupiedById !== t.ownerId) {
      const occupant = nations[t.occupiedById];
      const occColor = occupant?.color || '#DC2626';
      ctx.save();
      ctx.clip(path2d);
      ctx.strokeStyle = occColor;
      const pt = projection(t.centroid);
      const cx = pt ? pt[0] : 0;
      const cy = pt ? pt[1] : 0;
      const span = 140;
      const step = 13 / transform.k;
      ctx.beginPath();
      for (let x = cx - span * 1.5; x < cx + span * 1.5; x += step) {
        ctx.moveTo(x, cy - span);
        ctx.lineTo(x + span, cy + span);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (isSelected) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      ctx.fill(path2d);
    } else if (isEnemyTerritory) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.18)';
      ctx.fill(path2d);
    }

    ctx.globalAlpha = 1;

    if (classifiedBorders) {
      // Only accent active enemy-war highlight polygons here;
      // actual sovereign/internal/coastal borders render in clean dedicated passes below.
      if (isEnemyTerritory) {
        ctx.lineWidth = (1.35 * zoomBorderScale) / transform.k;
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.72)';
        ctx.stroke(path2d);
      }
    } else {
      // Fallback single-pass border when classified edge cache is unavailable
      const hasForeignNeighbor = t.neighbors.some((nId) => {
        const n = territories[nId];
        return n && n.ownerId !== t.ownerId;
      });
      const isExternalBorder = hasForeignNeighbor || isEnemyTerritory;
      ctx.lineWidth =
        ((isEnemyTerritory
          ? 1.45
          : isExternalBorder
          ? 1.25
          : 0.65) *
          zoomBorderScale) /
        transform.k;
      ctx.strokeStyle = isEnemyTerritory
        ? '#F87171'
        : isExternalBorder
        ? isPlayerOwned
          ? 'rgba(254, 243, 199, 0.6)'
          : 'rgba(2, 6, 23, 0.95)'
        : isPlayerOwned
        ? 'rgba(254, 243, 199, 0.25)'
        : 'rgba(15, 23, 42, 0.55)';
      ctx.stroke(path2d);
    }
  }

  // 1A. Continuous Offscreen Topographic Mountain Relief + Antique Parchment Grain
  // Composited in ONE single <0.2ms clipped drawImage pass over land polygons!
  if (cache.landUnionPath) {
    renderTopographicReliefOverlay({
      ctx,
      dimsKey: cache.dimsKey,
      landUnionPath: cache.landUnionPath,
      projection,
      mapMode,
      zoomK: transform.k,
    });
  }

  // Subtle Zoom-LOD Micro-Terrain Marks (mountains, woodlands, dunes) & Imperial Road Links (zoom >= 3.0x)
  renderCloseZoomTerrainDetails({
    ctx,
    visibleFeatures,
    territories,
    projection,
    zoomK: transform.k,
    mapMode,
    fogOfWarEnabled,
    visibleTerritoryIds,
  });

  // 1B. Continuous Topographic Mountain & Latitude Winter Snow Blanket
  // Composited in ONE single <0.15ms drawImage pass across land before borders are stroked on top!
  if (
    seasonalSnowEnabled &&
    (mapMode === 'POLITICAL' || mapMode === 'WEATHER') &&
    cache.landUnionPath
  ) {
    renderTopographicWinterBlanket({
      ctx,
      dimsKey: cache.dimsKey,
      landUnionPath: cache.landUnionPath,
      projection,
      tick,
      gameMode,
      zoomK: transform.k,
    });
  }

  // 1D. Soft country-colored inner border light, clipped to each province.
  if (borderGlowEnabled && classifiedBorders) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const glowColorCache = new Map<string, string>();
    const getGlow = (base: string, lift: number) => {
      const key = `${base}|${lift}`;
      let c = glowColorCache.get(key);
      if (!c) {
        c = computeLuminousBorderGlowColor(base, lift);
        glowColorCache.set(key, c);
      }
      return c;
    };

    const wideW = (22.0 * zoomBorderScale) / transform.k;
    const coreW = (5.0 * zoomBorderScale) / transform.k;
    const coastW = (9.0 * zoomBorderScale) / transform.k;

    for (const feat of visibleFeatures) {
      const b = classifiedBorders.get(feat.id);
      if (!b || (!b.international && !b.coastline)) continue;
      const t = territories[feat.id];
      if (!t) continue;
      const hasIntel = !fogOfWarEnabled || visibleTerritoryIds.has(t.id);
      if (!hasIntel) continue;
      const path2d = cache.paths[feat.id];
      const owner = nations[t.ownerId];
      if (!path2d || !owner) continue;

      const baseColor =
        mapMode === 'POLITICAL'
          ? owner.color
          : resolveTerritoryFillColor({
              territory: t,
              mapMode,
              nations,
              territories,
              relations,
              wars,
              playerNationId,
              selectedTerritoryId,
              tick,
              gameMode,
            });

      // A colored outer coastline halo remains visible against the dark sea,
      // including in the world atlas at distant zoom levels.
      if (b.coastline) {
        ctx.globalAlpha = 0.32;
        ctx.strokeStyle = getGlow(baseColor, 0.35);
        ctx.lineWidth = (10 * zoomBorderScale) / transform.k;
        ctx.stroke(b.coastline);
        ctx.globalAlpha = 1;
      }

      ctx.save();
      ctx.clip(path2d);

      if (b.international) {
        // Wide luminous country-tinted inner halo
        ctx.globalAlpha = 0.16;
        ctx.strokeStyle = getGlow(baseColor, 0.25);
        ctx.lineWidth = wideW;
        ctx.stroke(b.international);

        // A second, narrower band gives the halo a gradual falloff without blur filters.
        ctx.globalAlpha = 0.30;
        ctx.strokeStyle = getGlow(baseColor, 0.36);
        ctx.lineWidth = wideW * 0.5;
        ctx.stroke(b.international);

        // Bright inner rim preserves the owning country's hue on both sides.
        ctx.globalAlpha = 0.65;
        ctx.strokeStyle = getGlow(baseColor, 0.50);
        ctx.lineWidth = coreW;
        ctx.stroke(b.international);
      }

      if (b.coastline) {
        // Gentle sunlit inner coastline glow
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = getGlow(baseColor, 0.35);
        ctx.lineWidth = coastW;
        ctx.stroke(b.coastline);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  // 2A. Cartographic Multi-Layer Borders (RBush Viewport-Culled for instant 60 FPS even at 28x zoom)
  if (classifiedBorders) {
    ctx.save();
    // Connected polylines + round joins: beveled joins used to leave a visible
    // notch at every polygon vertex, which read as a "broken" border.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Layer 1: Hairline internal province/sancak boundaries (skipped below 1.35x where sub-pixel)
    if (transform.k >= 1.35) {
      ctx.lineWidth = (0.55 * zoomBorderScale) / transform.k;
      ctx.strokeStyle = 'rgba(18, 14, 10, 0.18)';
      for (const feat of visibleFeatures) {
        const b = classifiedBorders.get(feat.id);
        if (b?.internal) ctx.stroke(b.internal);
      }
    }

    // Layer 2: Sunlit inner shoreline bevel (clipped to land so narrow straits stay crisp!) + dark-ink coastline
    if (transform.k >= 1.25) {
      ctx.save();
      if (cache.landUnionPath) {
        ctx.clip(cache.landUnionPath);
      }
      ctx.lineWidth = (2.2 * zoomBorderScale) / transform.k;
      ctx.strokeStyle = 'rgba(255, 246, 222, 0.2)';
      for (const feat of visibleFeatures) {
        const b = classifiedBorders.get(feat.id);
        if (b?.coastline) ctx.stroke(b.coastline);
      }
      ctx.restore();
    }
    ctx.lineWidth = (0.9 * zoomBorderScale) / transform.k;
    ctx.strokeStyle = '#070b11';
    for (const feat of visibleFeatures) {
      const b = classifiedBorders.get(feat.id);
      if (b?.coastline) ctx.stroke(b.coastline);
    }

    // Layer 3: Crisp sovereign ink frontier + luminous frontier shimmer for every country
    if (borderGlowEnabled) {
      ctx.lineWidth = (4.8 * zoomBorderScale) / transform.k;
      ctx.strokeStyle = 'rgba(10, 9, 8, 0.13)';
      for (const feat of visibleFeatures) {
        const b = classifiedBorders.get(feat.id);
        if (b?.international) ctx.stroke(b.international);
      }
    }

    ctx.lineWidth = (1.95 * zoomBorderScale) / transform.k;
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.85)';
    for (const feat of visibleFeatures) {
      const b = classifiedBorders.get(feat.id);
      if (b?.international) ctx.stroke(b.international);
    }

    if (borderGlowEnabled) {
      ctx.lineWidth = (1.0 * zoomBorderScale) / transform.k;
      ctx.strokeStyle =
        visibleFeatures.length > 950
          ? 'rgba(255, 249, 230, 0.22)'
          : 'rgba(255, 249, 230, 0.14)';
      for (const feat of visibleFeatures) {
        const b = classifiedBorders.get(feat.id);
        if (b?.international) ctx.stroke(b.international);
      }
    }

    // Layer 4: Royal golden frontier accent around the player's empire
    ctx.lineWidth = (1.2 * zoomBorderScale) / transform.k;
    ctx.strokeStyle = 'rgba(246, 200, 100, 0.5)';
    for (const feat of visibleFeatures) {
      const b = classifiedBorders.get(feat.id);
      if (b?.playerFrontier) ctx.stroke(b.playerFrontier);
    }

    ctx.restore();
  }

  // 2b. Dedicated Top-Pass for Formable Civilization Highlights, Batch Multi-Selected, and Selected Province
  if (highlightTerritoryIds.length > 0) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const hId of highlightTerritoryIds) {
      const hPath = cache.paths[hId];
      if (!hPath) continue;
      const hTerr = territories[hId];
      const alreadyOwned = Boolean(
        hTerr && hTerr.ownerId === playerNationId && !hTerr.isOccupied
      );
      ctx.fillStyle = alreadyOwned
        ? 'rgba(16, 185, 129, 0.24)'
        : 'rgba(245, 158, 11, 0.30)';
      ctx.fill(hPath);
      ctx.lineWidth = (3.4 * zoomBorderScale) / transform.k;
      ctx.strokeStyle = 'rgba(10, 7, 4, 0.92)';
      ctx.stroke(hPath);
      ctx.lineWidth = (2.15 * zoomBorderScale) / transform.k;
      ctx.strokeStyle = alreadyOwned ? '#34D399' : '#FBBF24';
      ctx.stroke(hPath);
    }
    ctx.restore();
  }

  if (multiSelectedTerritoryIds.length > 0) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const mId of multiSelectedTerritoryIds) {
      const mPath = cache.paths[mId];
      if (!mPath) continue;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.fill(mPath);
      ctx.lineWidth = (2.8 * zoomBorderScale) / transform.k;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
      ctx.stroke(mPath);
      ctx.lineWidth = (1.75 * zoomBorderScale) / transform.k;
      ctx.strokeStyle = '#38BDF8';
      ctx.stroke(mPath);
    }
    ctx.restore();
  }

  if (selectedTerritoryId && cache.paths[selectedTerritoryId]) {
    const selPath = cache.paths[selectedTerritoryId];
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = (3.2 * zoomBorderScale) / transform.k;
    ctx.strokeStyle = 'rgba(4, 10, 22, 0.96)';
    ctx.stroke(selPath);
    ctx.lineWidth = (2.15 * zoomBorderScale) / transform.k;
    ctx.strokeStyle = '#FBBF24';
    ctx.stroke(selPath);
    ctx.restore();
  }

  // 2c. Strategic Straits & Maritime Harbor Crests + Trade Corridors
  if (mapMode === 'ECONOMIC' || mapMode === 'WARS' || transform.k >= 1.95) {
    const activeStraits = evaluateActiveStraits(territories, wars);

    if (mapMode === 'ECONOMIC') {
      const caravanPhase = (Date.now() / 3400) % 1;
      TRADE_CORRIDORS.forEach((corr, cIdx) => {
        const pts: [number, number][] = [];
        for (const hId of corr.hubIds) {
          const hTerr = territories[hId];
          if (!hTerr) continue;
          const pt = projection(hTerr.centroid);
          if (pt) pts.push(pt);
        }
        if (pts.length < 2) return;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([5 / transform.k, 4 / transform.k]);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          if (Math.abs(pts[i][0] - pts[i - 1][0]) > width * 0.45) {
            ctx.moveTo(pts[i][0], pts[i][1]);
          } else {
            ctx.lineTo(pts[i][0], pts[i][1]);
          }
        }
        ctx.lineWidth = 1.9 / transform.k;
        ctx.strokeStyle = corr.color;
        ctx.globalAlpha = 0.72;
        ctx.stroke();
        ctx.setLineDash([]);

        for (let i = 0; i < pts.length - 1; i++) {
          if (Math.abs(pts[i + 1][0] - pts[i][0]) > width * 0.45) continue;
          const segPhase = (caravanPhase + i * 0.27 + cIdx * 0.13) % 1;
          const cx = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * segPhase;
          const cy = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * segPhase;
          ctx.globalAlpha = 0.92;
          ctx.beginPath();
          ctx.arc(cx, cy, 2.7 / transform.k, 0, Math.PI * 2);
          ctx.fillStyle = '#F3DFAC';
          ctx.fill();
          ctx.lineWidth = 0.9 / transform.k;
          ctx.strokeStyle = '#14100C';
          ctx.stroke();
        }
        ctx.restore();
      });
    }

    // Draw AoH3 Cartographic Brass-and-Obsidian Octagonal Harbor Crests on Active Straits
    const drawOctagon = (cx: number, cy: number, rad: number) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI / 8) + (i * Math.PI) / 4;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    activeStraits.forEach((st) => {
      const anchorPt = projection(st.def.anchorCoord);
      if (!anchorPt) return;

      const playerControls = (st.ownerTollShares[playerNationId] || 0) > 0;
      const radius = (mapMode === 'ECONOMIC' ? 6.8 : 5.4) / transform.k;
      const ax = anchorPt[0];
      const ay = anchorPt[1];

      ctx.save();
      // Subtle maritime drop halo so crest rests cleanly over sea tiles
      drawOctagon(ax, ay + 0.45 / transform.k, radius * 1.18);
      ctx.fillStyle = 'rgba(4, 8, 14, 0.56)';
      ctx.fill();

      // Main octagonal seal body
      drawOctagon(ax, ay, radius);
      ctx.fillStyle = st.isContestedByWar
        ? '#2B1114'
        : playerControls
        ? '#112820'
        : '#131820';
      ctx.fill();

      // Aged brass / antique gold outer rim
      ctx.lineWidth = (mapMode === 'ECONOMIC' ? 1.15 : 0.95) / transform.k;
      ctx.strokeStyle = st.isContestedByWar
        ? '#C25B5B'
        : playerControls
        ? '#D9B266'
        : '#9C8253';
      ctx.stroke();

      // Hairline inner bezel
      drawOctagon(ax, ay, radius * 0.78);
      ctx.lineWidth = Math.max(0.35 / transform.k, 0.55 / transform.k);
      ctx.strokeStyle = st.isContestedByWar
        ? 'rgba(248, 113, 113, 0.35)'
        : playerControls
        ? 'rgba(243, 223, 172, 0.42)'
        : 'rgba(214, 198, 165, 0.28)';
      ctx.stroke();

      // Crisp miniature harbor anchor emblem
      const s = radius * 0.54;
      const glyphColor = st.isContestedByWar
        ? '#F5B7B1'
        : playerControls
        ? '#F3DFAC'
        : '#D8CCB4';

      ctx.strokeStyle = glyphColor;
      ctx.fillStyle = glyphColor;
      ctx.lineWidth = Math.max(0.55 / transform.k, 0.9 / transform.k);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Top shackle ring
      ctx.beginPath();
      ctx.arc(ax, ay - s * 0.62, s * 0.2, 0, Math.PI * 2);
      ctx.stroke();

      // Vertical shank & crossbar
      ctx.beginPath();
      ctx.moveTo(ax, ay - s * 0.42);
      ctx.lineTo(ax, ay + s * 0.64);
      ctx.moveTo(ax - s * 0.42, ay - s * 0.16);
      ctx.lineTo(ax + s * 0.42, ay - s * 0.16);
      ctx.stroke();

      // Curved anchor arms
      ctx.beginPath();
      ctx.arc(ax, ay + s * 0.16, s * 0.54, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();

      // Small triangular fluke tips on left & right arms
      const armR = s * 0.54;
      const leftAngle = 0.82 * Math.PI;
      const rightAngle = 0.18 * Math.PI;
      const lx = ax + Math.cos(leftAngle) * armR;
      const ly = ay + s * 0.16 + Math.sin(leftAngle) * armR;
      const rx = ax + Math.cos(rightAngle) * armR;
      const ry = ay + s * 0.16 + Math.sin(rightAngle) * armR;

      ctx.beginPath();
      ctx.arc(lx, ly, s * 0.11, 0, Math.PI * 2);
      ctx.arc(rx, ry, s * 0.11, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    });
  }

  // End Earth globe clip and draw crisp cartographic globe rim on top of any edge-touching land/borders
  ctx.restore();
  if (cache.spherePath) {
    ctx.lineWidth = 1.4 / transform.k;
    ctx.strokeStyle = 'rgba(4, 10, 18, 0.94)';
    ctx.stroke(cache.spherePath);
  }

  // Exit World Space back to crisp Screen Space
  ctx.restore();
}

/**
 * Lightweight Dynamic Layer for Active Army Movements.
 * Runs in <0.2ms on top of the cached base polygon canvas so AI & Player army movements run at locked 60 FPS!
 */
export function renderArmyMovementsLayer(params: {
  ctx: CanvasRenderingContext2D;
  transform: { k: number; x: number; y: number };
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  seaArmies?: SeaArmy[];
  movements: ArmyMovement[];
  pendingWarMove?: PendingWarMoveRequest | null;
  selectedTerritoryId?: string | null;
  selectedMovementId?: string | null;
  armyOrderSourceId?: string | null;
  projection: GeoProjection;
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  minArmyZoom?: number;
  interpolatedProgress?: Record<string, number>;
  animPhaseOverride?: number;
}): void {
  const {
    ctx,
    transform,
    territories,
    nations,
    relations = {},
    wars = [],
    seaArmies = [],
    movements,
    pendingWarMove = null,
    selectedTerritoryId = null,
    selectedMovementId = null,
    armyOrderSourceId = null,
    projection,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    minArmyZoom = 2.15,
    interpolatedProgress,
  } = params;

  const hasPendingCorridorPreview = Boolean(
    pendingWarMove &&
      !pendingWarMove.sourceSeaArmyId &&
      pendingWarMove.fromId &&
      pendingWarMove.toId
  );

  const supplyFocusTerritoryId = armyOrderSourceId || selectedTerritoryId;
  const supplyFocusTerr = supplyFocusTerritoryId
    ? territories[supplyFocusTerritoryId]
    : undefined;
  const hasSupplyFocusPreview = Boolean(
    supplyFocusTerr &&
      (!fogOfWarEnabled ||
        supplyFocusTerr.ownerId === playerNationId ||
        visibleTerritoryIds.has(supplyFocusTerr.id)) &&
      (supplyFocusTerr.garrison > 0 ||
        (supplyFocusTerr.stationedArmies &&
          supplyFocusTerr.stationedArmies.length > 0))
  );

  if (
    !hasPendingCorridorPreview &&
    !hasSupplyFocusPreview &&
    (movements.length === 0 || transform.k < minArmyZoom)
  ) {
    return;
  }

  const isPlayerOrAlly = (nationId: string | undefined): boolean => {
    if (!nationId) return false;
    if (nationId === playerNationId) return true;
    const rel = relations[relationKey(playerNationId, nationId)];
    if (rel?.isAllied || Boolean(rel?.allianceType)) return true;
    const nat = nations[nationId];
    const playerNat = nations[playerNationId];
    return Boolean(
      nat?.vassalOf === playerNationId || playerNat?.vassalOf === nationId
    );
  };

  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(transform.k, transform.k);

  // 0A. Conquerors 3.1 Supply Line Arrow for Selected / Active-Order Army (Gray when supplied, Red when severed)
  if (hasSupplyFocusPreview && supplyFocusTerr && !hasPendingCorridorPreview) {
    const playerDetachment = (supplyFocusTerr.stationedArmies || []).find(
      (st) => st.ownerId === playerNationId && st.troops > 0
    );
    const supplyOwnerId = playerDetachment
      ? playerNationId
      : supplyFocusTerr.ownerId;
    const supplyTrace = reconstructSupplyLinePath({
      targetTerritoryId: supplyFocusTerr.id,
      nationId: supplyOwnerId,
      territories,
      nations,
      relations,
      wars,
      seaArmies,
    });

    if (supplyTrace && supplyTrace.hops.length >= 2) {
      const isSevered = !supplyTrace.isSupplied;
      const lineColor = isSevered
        ? '#EF4444'
        : supplyTrace.status === 'GRACE_PERIOD'
        ? '#F59E0B'
        : 'rgba(203, 213, 225, 0.78)';

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([4.2 / transform.k, 3.6 / transform.k]);

      for (let i = 0; i < supplyTrace.hops.length - 1; i++) {
        const aT = territories[supplyTrace.hops[i]];
        const bT = territories[supplyTrace.hops[i + 1]];
        if (!aT || !bT) continue;
        const pA = projection(aT.centroid);
        const pB = projection(bT.centroid);
        if (!pA || !pB) continue;

        ctx.beginPath();
        ctx.moveTo(pA[0], pA[1]);
        ctx.lineTo(pB[0], pB[1]);
        ctx.lineWidth = (isSevered ? 3.8 : 3.1) / transform.k;
        ctx.strokeStyle = 'rgba(5, 10, 18, 0.84)';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(pA[0], pA[1]);
        ctx.lineTo(pB[0], pB[1]);
        ctx.lineWidth = (isSevered ? 2.2 : 1.7) / transform.k;
        ctx.strokeStyle = lineColor;
        ctx.stroke();

        const mx = (pA[0] + pB[0]) * 0.5;
        const my = (pA[1] + pB[1]) * 0.5;
        if (isSevered) {
          ctx.save();
          ctx.setLineDash([]);
          const r = 5.2 / transform.k;
          ctx.beginPath();
          ctx.arc(mx, my, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(127, 29, 29, 0.95)';
          ctx.fill();
          ctx.lineWidth = 1.1 / transform.k;
          ctx.strokeStyle = '#FCA5A5';
          ctx.stroke();

          const xArm = 2.4 / transform.k;
          ctx.beginPath();
          ctx.moveTo(mx - xArm, my - xArm);
          ctx.lineTo(mx + xArm, my + xArm);
          ctx.moveTo(mx + xArm, my - xArm);
          ctx.lineTo(mx - xArm, my + xArm);
          ctx.lineWidth = 1.25 / transform.k;
          ctx.strokeStyle = '#FEF2F2';
          ctx.stroke();
          ctx.restore();
        } else {
          const ang = Math.atan2(pB[1] - pA[1], pB[0] - pA[0]);
          const chev = 4.6 / transform.k;
          ctx.save();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(
            mx + chev * 0.4 * Math.cos(ang),
            my + chev * 0.4 * Math.sin(ang)
          );
          ctx.lineTo(
            mx - chev * Math.cos(ang - Math.PI / 5),
            my - chev * Math.sin(ang - Math.PI / 5)
          );
          ctx.moveTo(
            mx + chev * 0.4 * Math.cos(ang),
            my + chev * 0.4 * Math.sin(ang)
          );
          ctx.lineTo(
            mx - chev * Math.cos(ang + Math.PI / 5),
            my - chev * Math.sin(ang + Math.PI / 5)
          );
          ctx.lineWidth = 1.4 / transform.k;
          ctx.strokeStyle = lineColor;
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  // 0. Diplomatic Corridor / Pending War Move Route Preview (each leg colored in that nation's own color)
  if (hasPendingCorridorPreview && pendingWarMove) {
    const corridor = findCorridorTransitNationsAStar({
      fromId: pendingWarMove.fromId,
      toId: pendingWarMove.toId,
      moverNationId: playerNationId,
      territories,
      nations,
      relations,
      wars,
    });
    const hopChain =
      corridor.hops.length > 0
        ? [pendingWarMove.fromId, ...corridor.hops]
        : [pendingWarMove.fromId, pendingWarMove.toId];
    const blockingSet = new Set(corridor.transitNationIds);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < hopChain.length - 1; i++) {
      const aT = territories[hopChain[i]];
      const bT = territories[hopChain[i + 1]];
      if (!aT || !bT) continue;
      const pA = projection(aT.centroid);
      const pB = projection(bT.centroid);
      if (!pA || !pB) continue;

      const segmentNationColor =
        nations[bT.ownerId]?.color ||
        nations[aT.ownerId]?.color ||
        '#F59E0B';
      const isBlockedNeutralLeg = blockingSet.has(bT.ownerId);

      // Dark outer contrast casing so country-colored arrow stands out over matching land
      ctx.setLineDash(
        isBlockedNeutralLeg ? [5.5 / transform.k, 4 / transform.k] : []
      );
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(pB[0], pB[1]);
      ctx.lineWidth = 4.6 / transform.k;
      ctx.strokeStyle = 'rgba(5, 10, 18, 0.9)';
      ctx.stroke();

      // Inner nation-colored corridor vector
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(pB[0], pB[1]);
      ctx.lineWidth = 2.6 / transform.k;
      ctx.strokeStyle = shadeHexColor(segmentNationColor, 1.12);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional arrowhead per leg in the traversed nation's color
      const segAngle = Math.atan2(pB[1] - pA[1], pB[0] - pA[0]);
      const headLen = 7.8 / transform.k;
      const tipX = pA[0] + (pB[0] - pA[0]) * 0.78;
      const tipY = pA[1] + (pB[1] - pA[1]) * 0.78;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(
        tipX - headLen * Math.cos(segAngle - Math.PI / 6),
        tipY - headLen * Math.sin(segAngle - Math.PI / 6)
      );
      ctx.lineTo(
        tipX - headLen * Math.cos(segAngle + Math.PI / 6),
        tipY - headLen * Math.sin(segAngle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fillStyle = shadeHexColor(segmentNationColor, 1.15);
      ctx.fill();
      ctx.lineWidth = 0.95 / transform.k;
      ctx.strokeStyle = 'rgba(5, 10, 18, 0.92)';
      ctx.stroke();
    }
    ctx.restore();
  }

  if (movements.length === 0 || transform.k < minArmyZoom) {
    ctx.restore();
    return;
  }

  const renderedPlates: Array<{ sx: number; sy: number; edgeKey: string }> = [];
  const unitScale = computeMapUnitScale(transform.k);
  const worldUnitScale = unitScale / transform.k;
  const overlapRadius = 14 * unitScale;

  movements.forEach((mv) => {
    const fromT = territories[mv.fromTerritoryId];
    const toT = territories[mv.toTerritoryId];
    if (!mv.fromCoords && !fromT) return;
    if (!mv.toCoords && !toT) return;

    // Hide distant war movements between non-allied foreign nations
    const involvesPlayerOrAlly =
      isPlayerOrAlly(mv.ownerId) ||
      isPlayerOrAlly(fromT?.ownerId) ||
      isPlayerOrAlly(toT?.ownerId);

    if (!involvesPlayerOrAlly) {
      return;
    }

    if (
      fogOfWarEnabled &&
      !isPlayerOrAlly(mv.ownerId) &&
      !visibleTerritoryIds.has(mv.fromTerritoryId) &&
      !visibleTerritoryIds.has(mv.toTerritoryId)
    ) {
      return;
    }

    const p1 = mv.fromCoords
      ? projection(mv.fromCoords)
      : fromT
      ? projection(fromT.centroid)
      : null;
    const p2 = mv.toCoords
      ? projection(mv.toCoords)
      : toT
      ? projection(toT.centroid)
      : null;
    if (!p1 || !p2) return;

    const displayProgress = Math.max(
      0,
      Math.min(100, interpolatedProgress?.[mv.id] ?? mv.progress)
    );
    const curX = p1[0] + (p2[0] - p1[0]) * (displayProgress / 100);
    const curY = p1[1] + (p2[1] - p1[1]) * (displayProgress / 100);
    const mvOwner = nations[mv.ownerId];
    const nationArrowBase = mvOwner?.color || '#38BDF8';
    const nationArrowBright = shadeHexColor(nationArrowBase, 1.15);

    // AoH3-style marching pass-through: armies crossing or passing each other in opposite directions
    // glide smoothly right past/through each other without snapping or merging.
    // Only armies marching together on the exact same directed leg at nearly identical screen coordinates
    // stack vertically so both counters stay readable.
    const screenX = curX * transform.k + transform.x;
    const screenY = curY * transform.k + transform.y;
    const edgeKey = `${mv.fromTerritoryId}->${mv.toTerritoryId}`;
    let stackIndex = 0;
    for (const prev of renderedPlates) {
      if (prev.edgeKey !== edgeKey) continue;
      const dx = screenX - prev.sx;
      const dy = screenY - prev.sy;
      if (dx * dx + dy * dy < overlapRadius * overlapRadius) {
        stackIndex++;
      }
    }
    renderedPlates.push({ sx: screenX, sy: screenY, edgeKey });
    const stackedCurY = curY + stackIndex * 19 * worldUnitScale;

    // Draw remaining multi-hop A* routeQueue trajectory ahead of current leg in the army's nation color!
    if (mv.routeQueue && mv.routeQueue.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([4.5 * worldUnitScale, 3.2 * worldUnitScale]);
      ctx.beginPath();
      ctx.moveTo(p2[0], p2[1]);
      let prevPt: [number, number] | null = p2;
      for (const hopId of mv.routeQueue) {
        const hopT = territories[hopId];
        const hopPt = hopT ? projection(hopT.centroid) : null;
        if (hopPt && prevPt) {
          ctx.lineTo(hopPt[0], hopPt[1]);
          prevPt = hopPt;
        }
      }
      ctx.lineWidth = 3.5 * worldUnitScale;
      ctx.strokeStyle = 'rgba(5, 10, 18, 0.86)';
      ctx.stroke();
      ctx.lineWidth = 2.0 * worldUnitScale;
      ctx.strokeStyle = nationArrowBright;
      ctx.stroke();
      ctx.restore();
    }

    // v1.7.0 AoH3 ricat: retreating stacks march home along a dashed amber vector
    const isRetreatingStack = Boolean(mv.isRetreating);
    const vectorColor = isRetreatingStack ? '#F59E0B' : nationArrowBright;

    // Main marching vector line (dark outer casing + nation.color inner arrow)
    ctx.save();
    ctx.lineCap = 'round';
    if (isRetreatingStack) ctx.setLineDash([3.6 * worldUnitScale, 3.0 * worldUnitScale]);
    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.lineWidth = 4.6 * worldUnitScale;
    ctx.strokeStyle = 'rgba(5, 10, 18, 0.9)';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.lineWidth = 2.6 * worldUnitScale;
    ctx.strokeStyle = vectorColor;
    ctx.stroke();
    ctx.restore();

    // Directional Arrowhead at target end of current leg (nation.color + dark contrast rim)
    const angle = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
    const headLen = 8.0 * worldUnitScale;
    const midX = p1[0] + (p2[0] - p1[0]) * 0.72;
    const midY = p1[1] + (p2[1] - p1[1]) * 0.72;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(
      midX - headLen * Math.cos(angle - Math.PI / 6),
      midY - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      midX - headLen * Math.cos(angle + Math.PI / 6),
      midY - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fillStyle = vectorColor;
    ctx.fill();
    ctx.lineWidth = 0.95 * worldUnitScale;
    ctx.strokeStyle = 'rgba(5, 10, 18, 0.92)';
    ctx.stroke();

    // Clean AoH3-Style Floating Marching Counter Plate at (curX, stackedCurY)
    ctx.save();
    ctx.translate(curX, stackedCurY);
    ctx.scale(worldUnitScale, worldUnitScale);

    const troopLabel = formatTroopsShort(mv.troops, 1);
    const flagStr = mv.isNaval ? getNavalFlagCode((mvOwner?.flagCode || 'ORD').slice(0, 3)) : (mvOwner?.flagCode || 'ORD');
    const pillW = 62;
    const pillH = 19;

    // Relation, rather than attack order or flag color, identifies the army.
    const isSelectedMovement = Boolean(selectedMovementId && mv.id === selectedMovementId);
    const isEnemyMovement = wars.some((war) =>
      (war.attackers.includes(playerNationId) && war.defenders.includes(mv.ownerId)) ||
      (war.defenders.includes(playerNationId) && war.attackers.includes(mv.ownerId))
    );
    const relationTone = armyPlateTone(mv.ownerId === playerNationId ? 'player' : isEnemyMovement ? 'enemy' : isPlayerOrAlly(mv.ownerId) ? 'ally' : 'neutral');
    if (mv.isNaval) {
      // Naval transports retain their previous appearance.
      ctx.fillStyle = relationTone.background;
      ctx.strokeStyle = isSelectedMovement || isRetreatingStack ? '#FBBF24' : relationTone.accent;
      ctx.lineWidth = isSelectedMovement ? 2.0 : 1.25;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 3.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = relationTone.accent;
      ctx.fillRect(-pillW / 2 + 24, -pillH / 2 + 2, 2, pillH - 5);
    } else {
      drawArmyCounter(ctx, {
        x: -pillW / 2, y: -pillH / 2, width: pillW, height: pillH,
        nationId: mv.ownerId, flagCode: flagStr, nationColor: mvOwner?.color || '#183222',
        text: troopLabel,
        highlighted: isSelectedMovement || isRetreatingStack,
      });
    }

    if (isRetreatingStack) {
      // AoH3 "RICAT" tag above the plate (recovery target shown alongside the current strength)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.font = '800 8px "JetBrains Mono", monospace';
      ctx.fillStyle = '#FCD34D';
      const recoverK = mv.retreatRecoverTarget
        ? `→${formatTroopsShort(mv.retreatRecoverTarget, 1)}`
        : '';
      ctx.fillText(`RICAT ${recoverK}`.trim(), 0, -pillH / 2 - 2.5);
    }

    if (mv.isNaval) {
      drawCachedNationFlagOnCanvas(ctx, -pillW / 2 + 1.5, -pillH / 2 + 1.5,
        22, pillH - 3, mv.ownerId, flagStr, mvOwner?.color || '#183222');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(troopLabel, 10, -1);
    }

    if (mv.isNaval) {
      // 5. Live Progress bar at bottom of moving army pill (nation color)
      const progW = Math.max(
        2,
        ((pillW - 26) * Math.min(100, displayProgress)) / 100
      );
      ctx.fillStyle = nationArrowBright;
      ctx.fillRect(-pillW / 2 + 24, pillH / 2 - 3, progW, 2);
    }

    ctx.restore();
  });

  ctx.restore();
}

/**
 * Renders armies stationed on open sea (SeaArmies / Naval Fleets) with a crisp ship silhouette,
 * nation flag, and troop count badge directly on the ocean canvas.
 */
export function renderSeaArmiesLayer(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  seaArmies: SeaArmy[];
  territories?: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  projection: GeoProjection;
  playerNationId: string;
  selectedSeaArmyId: string | null;
  fogOfWarEnabled?: boolean;
  visibleTerritoryIds?: Set<string>;
  minArmyZoom?: number;
  foreignArmyMinZoom?: number;
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    seaArmies,
    territories,
    nations,
    relations = {},
    wars,
    projection,
    playerNationId,
    selectedSeaArmyId,
    fogOfWarEnabled = true,
    visibleTerritoryIds,
    minArmyZoom = 2.15,
    foreignArmyMinZoom = 2.6,
  } = params;

  if (!seaArmies || seaArmies.length === 0 || transform.k < minArmyZoom) return;

  const isPlayerOrAlly = (nationId: string | undefined): boolean => {
    if (!nationId) return false;
    if (nationId === playerNationId) return true;
    const rel = relations[relationKey(playerNationId, nationId)];
    if (rel?.isAllied || Boolean(rel?.allianceType)) return true;
    const nat = nations[nationId];
    const playerNat = nations[playerNationId];
    return Boolean(
      nat?.vassalOf === playerNationId || playerNat?.vassalOf === nationId
    );
  };

  const allTerritories = territories ? Object.values(territories) : [];
  const visibleCoastPoints: Array<[number, number]> = [];
  if (fogOfWarEnabled && visibleTerritoryIds && allTerritories.length > 0) {
    for (const t of allTerritories) {
      if (visibleTerritoryIds.has(t.id) && (t.isCoastal || isTerritoryCoastal(t))) {
        visibleCoastPoints.push(t.centroid);
      }
    }
  }

  const unitScale = computeMapUnitScale(transform.k);
  const cullMargin = 60 * Math.max(1, unitScale);

  for (const fleet of seaArmies) {
    const isPlayer = fleet.ownerId === playerNationId;
    const isSelected = fleet.id === selectedSeaArmyId;
    const isEnemy =
      !isPlayer &&
      Boolean(isAtWar(wars, playerNationId, fleet.ownerId));
    const isAlliedFleet = !isPlayer && isPlayerOrAlly(fleet.ownerId);

    if (!isPlayer && !isAlliedFleet) {
      const reqZoom = isEnemy ? minArmyZoom : foreignArmyMinZoom;
      if (!isSelected && transform.k < reqZoom) continue;
      if (fogOfWarEnabled && visibleTerritoryIds) {
        const withinRecon = visibleCoastPoints.some(([lon, lat]) => {
          const dx = lon - fleet.coords[0];
          const dy = lat - fleet.coords[1];
          return dx * dx + dy * dy <= 6.0 * 6.0;
        });
        if (!withinRecon) continue;
      }
    }

    const pt = projection(fleet.coords);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;
    if (
      sx < -cullMargin ||
      sx > width + cullMargin ||
      sy < -cullMargin ||
      sy > height + cullMargin
    ) {
      continue;
    }

    const owner = nations[fleet.ownerId];

    // Check active coastal naval blockades (fleet >= 2,000 troops within 4.5° of hostile coastal city)
    const blockadedPorts: Array<{ tx: number; ty: number }> = [];
    if (fleet.troops >= 2000 && allTerritories.length > 0 && wars.length > 0) {
      for (const t of allTerritories) {
        if (t.ownerId === fleet.ownerId) continue;
        if (!(t.isCoastal || isTerritoryCoastal(t))) continue;
        if (!isAtWar(wars, fleet.ownerId, t.ownerId)) continue;
        const dxDeg = t.centroid[0] - fleet.coords[0];
        const dyDeg = t.centroid[1] - fleet.coords[1];
        if (dxDeg * dxDeg + dyDeg * dyDeg <= 4.5 * 4.5) {
          const tPt = projection(t.centroid);
          if (tPt) {
            blockadedPorts.push({
              tx: tPt[0] * transform.k + transform.x,
              ty: tPt[1] * transform.k + transform.y,
            });
          }
        }
      }
    }

    const isBlockading = blockadedPorts.length > 0;

    if (isBlockading) {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = isPlayer
        ? 'rgba(251, 191, 36, 0.78)'
        : 'rgba(248, 113, 113, 0.82)';
      for (const port of blockadedPorts) {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(port.tx, port.ty);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(port.tx, port.ty, 5.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.88)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.setLineDash([5, 4]);
      }
      ctx.restore();
    }

    const troopStr = formatTroopsShort(fleet.troops, 1);
    const badgeW = 72;
    const badgeH = 22;
    const bx = -badgeW / 2;
    const by = -badgeH / 2;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(unitScale, unitScale);

    // Subtle ocean ripple ring around anchored fleet
    ctx.beginPath();
    ctx.ellipse(0, 11, 22, 6, 0, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected
      ? 'rgba(251, 191, 36, 0.7)'
      : 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = isSelected ? 1.5 : 1.0;
    ctx.stroke();

    // Ship silhouette crest above plate
    ctx.fillStyle = isSelected
      ? '#FDE68A'
      : isPlayer
      ? '#7DD3FC'
      : isEnemy
      ? '#FCA5A5'
      : '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(-9, by - 2);
    ctx.lineTo(9, by - 2);
    ctx.lineTo(6, by + 1);
    ctx.lineTo(-6, by + 1);
    ctx.closePath();
    ctx.fill();
    // Sail triangle
    ctx.beginPath();
    ctx.moveTo(0, by - 10);
    ctx.lineTo(6, by - 3);
    ctx.lineTo(-4, by - 3);
    ctx.closePath();
    ctx.fill();

    // Main naval counter plate
    ctx.fillStyle = isPlayer
      ? 'rgba(8, 30, 52, 0.96)'
      : isEnemy
      ? 'rgba(76, 18, 28, 0.96)'
      : 'rgba(15, 25, 42, 0.94)';
    ctx.strokeStyle = isSelected
      ? '#FBBF24'
      : isPlayer
      ? '#38BDF8'
      : isEnemy
      ? '#F87171'
      : 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = isSelected ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, badgeW, badgeH, 4.5);
    ctx.fill();
    ctx.stroke();

    // Flag on left (cached sprite)
    drawCachedNationFlagOnCanvas(
      ctx,
      bx + 2,
      by + 2,
      22,
      badgeH - 4,
      fleet.ownerId,
      getNavalFlagCode((owner?.flagCode || 'DNZ').slice(0, 3)),
      owner?.color || '#0284C7'
    );

    // Divider
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx + 26, by + 2);
    ctx.lineTo(bx + 26, by + badgeH - 2);
    ctx.stroke();

    // Troop count
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillStyle = isSelected ? '#FEF08A' : '#F0F9FF';
    ctx.fillText(troopStr, bx + 26 + (badgeW - 26) / 2, 0);

    // Compact ABLUKA tag below plate when blockading hostile coastal ports
    if (isBlockading) {
      const tagW = 48;
      const tagH = 12;
      const tx = -tagW / 2;
      const ty = by + badgeH + 2;
      ctx.fillStyle = 'rgba(127, 29, 29, 0.94)';
      ctx.strokeStyle = '#F87171';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tagW, tagH, 3);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 7.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#FECACA';
      ctx.fillText('ABLUKA', 0, ty + tagH / 2 + 0.5);
    }

    ctx.restore();
  }
}

