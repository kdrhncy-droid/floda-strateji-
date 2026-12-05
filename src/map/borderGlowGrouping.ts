import { reconstructSupplyLinePath } from '../engine/supplyLineEngine';
import { GeoCountryFeature } from '../engine/worldBuilder';
import {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  MapMode,
  Nation,
  SeaArmy,
  Territory,
} from '../types/game';
import { ClassifiedBorderMap } from './borderClassifier';
import { MapGeometryCache } from './spatialIndex';
import { computeLuminousBorderGlowColor } from './terrainCartographyRenderer';

export interface CountryBorderGlowGroup {
  baseColor: string;
  clipPath: Path2D;
  intlPath: Path2D | null;
  coastPath: Path2D | null;
}

export function canGroupPath2D(): boolean {
  return (
    typeof Path2D !== 'undefined' &&
    typeof Path2D.prototype?.addPath === 'function'
  );
}

type ResolveFillFn = (args: {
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
}) => string;

export function buildCountryBorderGlowGroups(params: {
  visibleFeatures: GeoCountryFeature[];
  classifiedBorders: ClassifiedBorderMap;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  cache: MapGeometryCache;
  mapMode: MapMode;
  playerNationId: string;
  selectedTerritoryId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  tick: number;
  gameMode?: GameModeId;
  resolveTerritoryFillColor: ResolveFillFn;
}): CountryBorderGlowGroup[] {
  const {
    visibleFeatures,
    classifiedBorders,
    territories,
    nations,
    relations,
    wars,
    cache,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    tick,
    gameMode,
    resolveTerritoryFillColor,
  } = params;

  const groups = new Map<string, CountryBorderGlowGroup>();
  for (let i = 0; i < visibleFeatures.length; i++) {
    const feat = visibleFeatures[i];
    const b = classifiedBorders.get(feat.id);
    if (!b || (!b.international && !b.coastline)) continue;
    const t = territories[feat.id];
    if (!t) continue;
    if (fogOfWarEnabled && !visibleTerritoryIds.has(t.id)) continue;
    const path2d = cache.paths[feat.id];
    const owner = nations[t.ownerId];
    if (!path2d || !owner) continue;

    const baseColor =
      mapMode === 'POLITICAL'
        ? t.rebelHeld
          ? '#475569'
          : owner.color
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

    const key =
      mapMode === 'POLITICAL'
        ? `${t.ownerId}|${t.rebelHeld ? 'R' : baseColor}`
        : `${t.ownerId}|${baseColor}`;
    let group = groups.get(key);
    if (!group) {
      group = { baseColor, clipPath: new Path2D(), intlPath: null, coastPath: null };
      groups.set(key, group);
    }

    group.clipPath.addPath(path2d);
    if (b.international) {
      if (!group.intlPath) group.intlPath = new Path2D();
      group.intlPath.addPath(b.international);
    }
    if (b.coastline) {
      if (!group.coastPath) group.coastPath = new Path2D();
      group.coastPath.addPath(b.coastline);
    }
  }
  return Array.from(groups.values());
}

/**
 * Renders crisp country-colored inner border glow along each realm's outer frontier.
 * Uses per-country Path2D clips when supported so WebKit performs ~57–180 clips instead of ~1,200+.
 */
export function renderCountryInnerBorderGlowPass(params: {
  ctx: CanvasRenderingContext2D;
  visibleFeatures: GeoCountryFeature[];
  classifiedBorders: ClassifiedBorderMap;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  cache: MapGeometryCache;
  mapMode: MapMode;
  playerNationId: string;
  selectedTerritoryId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  tick: number;
  gameMode?: GameModeId;
  zoomK: number;
  zoomBorderScale: number;
  resolveTerritoryFillColor: ResolveFillFn;
}): void {
  const {
    ctx,
    visibleFeatures,
    classifiedBorders,
    territories,
    nations,
    relations,
    wars,
    cache,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    tick,
    gameMode,
    zoomK,
    zoomBorderScale,
    resolveTerritoryFillColor,
  } = params;

  ctx.save();
  ctx.lineJoin = zoomK >= 3.0 ? 'round' : 'bevel';
  ctx.lineCap = zoomK >= 3.0 ? 'round' : 'butt';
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

  const wideW = (18.0 * zoomBorderScale) / zoomK;
  const midW = (8.8 * zoomBorderScale) / zoomK;
  const coreW = (3.6 * zoomBorderScale) / zoomK;
  const coastW = (7.2 * zoomBorderScale) / zoomK;

  if (canGroupPath2D()) {
    const groups = buildCountryBorderGlowGroups({
      visibleFeatures,
      classifiedBorders,
      territories,
      nations,
      relations,
      wars,
      cache,
      mapMode,
      playerNationId,
      selectedTerritoryId,
      fogOfWarEnabled,
      visibleTerritoryIds,
      tick,
      gameMode,
      resolveTerritoryFillColor,
    });
    for (let i = 0; i < groups.length; i++) {
      const grp = groups[i];
      ctx.save();
      ctx.clip(grp.clipPath);
      if (grp.intlPath) {
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = getGlow(grp.baseColor, 0.28);
        ctx.lineWidth = wideW;
        ctx.stroke(grp.intlPath);

        if (zoomK > 2.2) {
          ctx.globalAlpha = 0.36;
          ctx.strokeStyle = getGlow(grp.baseColor, 0.42);
          ctx.lineWidth = midW;
          ctx.stroke(grp.intlPath);
        }

        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = getGlow(grp.baseColor, 0.56);
        ctx.lineWidth = coreW;
        ctx.stroke(grp.intlPath);
      }
      if (grp.coastPath) {
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = getGlow(grp.baseColor, 0.36);
        ctx.lineWidth = coastW;
        ctx.stroke(grp.coastPath);
      }
      ctx.restore();
    }
  } else {
    for (const feat of visibleFeatures) {
      const b = classifiedBorders.get(feat.id);
      if (!b || (!b.international && !b.coastline)) continue;
      const t = territories[feat.id];
      if (!t || (fogOfWarEnabled && !visibleTerritoryIds.has(t.id))) continue;
      const path2d = cache.paths[feat.id];
      const owner = nations[t.ownerId];
      if (!path2d || !owner) continue;
      const baseColor =
        mapMode === 'POLITICAL'
          ? t.rebelHeld
            ? '#475569'
            : owner.color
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
      ctx.save();
      ctx.clip(path2d);
      if (b.international) {
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = getGlow(baseColor, 0.3);
        ctx.lineWidth = wideW;
        ctx.stroke(b.international);
        ctx.globalAlpha = 0.68;
        ctx.strokeStyle = getGlow(baseColor, 0.54);
        ctx.lineWidth = coreW;
        ctx.stroke(b.international);
      }
      if (b.coastline) {
        ctx.globalAlpha = 0.26;
        ctx.strokeStyle = getGlow(baseColor, 0.36);
        ctx.lineWidth = coastW;
        ctx.stroke(b.coastline);
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

let cachedSupplyTraceKey: {
  territoryId: string;
  ownerId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  seaArmies: SeaArmy[];
  result: ReturnType<typeof reconstructSupplyLinePath>;
} | null = null;

export function getCachedSupplyLineTrace(params: {
  targetTerritoryId: string;
  nationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  seaArmies: SeaArmy[];
}): ReturnType<typeof reconstructSupplyLinePath> {
  if (
    cachedSupplyTraceKey &&
    cachedSupplyTraceKey.territoryId === params.targetTerritoryId &&
    cachedSupplyTraceKey.ownerId === params.nationId &&
    cachedSupplyTraceKey.territories === params.territories &&
    cachedSupplyTraceKey.nations === params.nations &&
    cachedSupplyTraceKey.relations === params.relations &&
    cachedSupplyTraceKey.wars === params.wars &&
    cachedSupplyTraceKey.seaArmies === params.seaArmies
  ) {
    return cachedSupplyTraceKey.result;
  }
  const result = reconstructSupplyLinePath(params);
  cachedSupplyTraceKey = {
    territoryId: params.targetTerritoryId,
    ownerId: params.nationId,
    territories: params.territories,
    nations: params.nations,
    relations: params.relations,
    wars: params.wars,
    seaArmies: params.seaArmies,
    result,
  };
  return result;
}
