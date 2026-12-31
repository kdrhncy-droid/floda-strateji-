import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { GeoCountryFeature } from '../../engine/core/worldTypes';
import type { MapColorThemeOption } from '../../engine/gameSettings';
import type { Nation, Territory } from '../../types/game';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { harmonizePoliticalColor } from '../../map/terrainCartographyRenderer';
import { cleanNationName, cleanProvinceName, formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

export interface ScenarioNationMapSelectorProps {
  features?: GeoCountryFeature[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  selectedNationId: string;
  searchQuery: string;
  matchedNationIds: Set<string>;
  nationStatsMap: Record<
    string,
    { provinces: number; totalGarrison: number; totalGdp: number }
  >;
  mapColorTheme?: MapColorThemeOption;
  onSelectNation: (nationId: string) => void;
  onOpenFullMapPicker?: () => void;
}

interface ProjectedRing {
  points: [number, number][];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface ProjectedTerritoryGeometry {
  id: string;
  rings: ProjectedRing[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  centroid: [number, number];
}

const BASE_W = 1000;
const BASE_H = 520;

function projectLonLat(lon: number, lat: number): [number, number] {
  const clampedLon = Math.max(-180, Math.min(180, lon));
  const clampedLat = Math.max(-62, Math.min(76, lat));
  const x = ((clampedLon + 180) / 360) * BASE_W;
  const y = ((76 - clampedLat) / (76 - -62)) * BASE_H;
  return [x, y];
}

function pointInRing(px: number, py: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function extractRawRings(feat: GeoCountryFeature): [number, number][][] {
  const geom = feat.geometry;
  if (!geom) return [];
  if (geom.type === 'Polygon') {
    return geom.coordinates
      .filter((r) => r.length >= 3)
      .map((r) => r.map((pt) => [pt[0], pt[1]] as [number, number]));
  }
  if (geom.type === 'MultiPolygon') {
    const out: [number, number][][] = [];
    for (const poly of geom.coordinates) {
      for (const r of poly) {
        if (r.length >= 3) {
          out.push(r.map((pt) => [pt[0], pt[1]] as [number, number]));
        }
      }
    }
    return out;
  }
  return [];
}

export const ScenarioNationMapSelector: React.FC<
  ScenarioNationMapSelectorProps
> = ({
  features = [],
  nations,
  territories,
  selectedNationId,
  searchQuery,
  matchedNationIds,
  nationStatsMap,
  mapColorTheme = 'CLASSIC_AOH3',
  onSelectNation,
  onOpenFullMapPicker,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1.25);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredNationId, setHoveredNationId] = useState<string | null>(null);
  const [hoveredTerritoryName, setHoveredTerritoryName] = useState<string | null>(
    null
  );

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
    moved: false,
  });

  // Pre-project features or centroid fallback nodes once per scenario geometry set
  const projectedGeoms = useMemo<ProjectedTerritoryGeometry[]>(() => {
    if (features && features.length > 0) {
      const list: ProjectedTerritoryGeometry[] = [];
      for (const feat of features) {
        const rawRings = extractRawRings(feat);
        if (rawRings.length === 0) continue;
        const rings: ProjectedRing[] = [];
        let tMinX = Infinity;
        let tMaxX = -Infinity;
        let tMinY = Infinity;
        let tMaxY = -Infinity;

        for (const raw of rawRings) {
          // Skip antimeridian-wrapping rings that span > 250 deg
          let minLon = Infinity;
          let maxLon = -Infinity;
          for (const [lo] of raw) {
            if (lo < minLon) minLon = lo;
            if (lo > maxLon) maxLon = lo;
          }
          if (maxLon - minLon > 240) continue;

          let rMinX = Infinity;
          let rMaxX = -Infinity;
          let rMinY = Infinity;
          let rMaxY = -Infinity;
          const pts: [number, number][] = [];
          for (const [lo, la] of raw) {
            const [px, py] = projectLonLat(lo, la);
            pts.push([px, py]);
            if (px < rMinX) rMinX = px;
            if (px > rMaxX) rMaxX = px;
            if (py < rMinY) rMinY = py;
            if (py > rMaxY) rMaxY = py;
          }
          if (pts.length >= 3) {
            rings.push({
              points: pts,
              minX: rMinX,
              maxX: rMaxX,
              minY: rMinY,
              maxY: rMaxY,
            });
            if (rMinX < tMinX) tMinX = rMinX;
            if (rMaxX > tMaxX) tMaxX = rMaxX;
            if (rMinY < tMinY) tMinY = rMinY;
            if (rMaxY > tMaxY) tMaxY = rMaxY;
          }
        }
        if (rings.length === 0) continue;
        const terr = territories[feat.id];
        const centroid: [number, number] =
          terr && Array.isArray(terr.centroid) && terr.centroid.length >= 2
            ? projectLonLat(terr.centroid[0], terr.centroid[1])
            : [(tMinX + tMaxX) / 2, (tMinY + tMaxY) / 2];

        list.push({
          id: feat.id,
          rings,
          minX: tMinX,
          maxX: tMaxX,
          minY: tMinY,
          maxY: tMaxY,
          centroid,
        });
      }
      return list;
    }

    // Fallback when features array is omitted (e.g. unit test mocks): build hexagonal province tiles around centroids
    const fallbackList: ProjectedTerritoryGeometry[] = [];
    for (const terr of Object.values(territories)) {
      if (!terr || !Array.isArray(terr.centroid) || terr.centroid.length < 2) {
        continue;
      }
      const [cx, cy] = projectLonLat(terr.centroid[0], terr.centroid[1]);
      const r = 7;
      const pts: [number, number][] = [
        [cx - r, cy - r * 0.7],
        [cx, cy - r],
        [cx + r, cy - r * 0.7],
        [cx + r, cy + r * 0.7],
        [cx, cy + r],
        [cx - r, cy + r * 0.7],
      ];
      fallbackList.push({
        id: terr.id,
        rings: [
          {
            points: pts,
            minX: cx - r,
            maxX: cx + r,
            minY: cy - r,
            maxY: cy + r,
          },
        ],
        minX: cx - r,
        maxX: cx + r,
        minY: cy - r,
        maxY: cy + r,
        centroid: [cx, cy],
      });
    }
    return fallbackList;
  }, [features, territories]);

  const nationCapitalCentroids = useMemo(() => {
    const map = new Map<string, [number, number]>();
    for (const n of Object.values(nations)) {
      if (!n || n.isEliminated) continue;
      const capTerr =
        (n.capitalTerritoryId && territories[n.capitalTerritoryId]) ||
        territories[n.id] ||
        Object.values(territories).find((t) => t.ownerId === n.id);
      if (
        capTerr &&
        Array.isArray(capTerr.centroid) &&
        capTerr.centroid.length >= 2
      ) {
        map.set(n.id, projectLonLat(capTerr.centroid[0], capTerr.centroid[1]));
      }
    }
    return map;
  }, [nations, territories]);

  const focusNationOnMap = useCallback(
    (nationId: string, targetZoom = 2.15) => {
      const pt = nationCapitalCentroids.get(nationId);
      if (!pt) return;
      const nextZoom = Math.max(1, Math.min(6, targetZoom));
      setZoom(nextZoom);
      setPan({
        x: BASE_W / 2 - pt[0] * nextZoom,
        y: BASE_H / 2 - pt[1] * nextZoom,
      });
    },
    [nationCapitalCentroids]
  );

  // Center on initial selected nation when first mounted
  const didInitialCenterRef = useRef(false);
  useEffect(() => {
    if (!didInitialCenterRef.current && selectedNationId) {
      didInitialCenterRef.current = true;
      focusNationOnMap(selectedNationId, 1.85);
    }
  }, [selectedNationId, focusNationOnMap]);

  // If searchQuery narrows down to 1-3 nations, pan smoothly toward the first match
  useEffect(() => {
    if (!searchQuery.trim() || matchedNationIds.size === 0) return;
    const firstMatch = Array.from(matchedNationIds)[0];
    if (firstMatch) {
      focusNationOnMap(
        firstMatch,
        matchedNationIds.size === 1 ? 2.4 : 1.75
      );
    }
  }, [searchQuery, matchedNationIds, focusNationOnMap]);

  const hasSearchFilter = searchQuery.trim().length > 0;

  // Render map onto 2D canvas whenever state changes (no continuous rAF loop!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.clearRect(0, 0, BASE_W, BASE_H);

    // Deep historical cartographic sea backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, BASE_H);
    grad.addColorStop(0, '#0c131d');
    grad.addColorStop(0.5, '#101a26');
    grad.addColorStop(1, '#0b1017');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BASE_W, BASE_H);

    // Subtle latitude/longitude graticule lines
    ctx.strokeStyle = 'rgba(202, 161, 90, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = 100; gx < BASE_W; gx += 125) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, BASE_H);
      ctx.stroke();
    }
    for (let gy = 80; gy < BASE_H; gy += 100) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(BASE_W, gy);
      ctx.stroke();
    }

    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    const selectedGeoms: ProjectedTerritoryGeometry[] = [];
    const searchMatchedGeoms: ProjectedTerritoryGeometry[] = [];

    for (const geom of projectedGeoms) {
      const terr = territories[geom.id];
      const ownerId = terr?.ownerId || '';
      const owner = nations[ownerId];
      const baseColor = owner?.color
        ? harmonizePoliticalColor(owner.color, 1.0, mapColorTheme)
        : '#3b352c';
      const isSelected = ownerId === selectedNationId;
      const isHovered = ownerId !== '' && ownerId === hoveredNationId;
      const isSearchMatch =
        hasSearchFilter && ownerId !== '' && matchedNationIds.has(ownerId);

      if (isSelected) selectedGeoms.push(geom);
      else if (isSearchMatch) searchMatchedGeoms.push(geom);

      ctx.beginPath();
      for (const ring of geom.rings) {
        const pts = ring.points;
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.closePath();
      }

      if (hasSearchFilter && !isSearchMatch && !isSelected) {
        ctx.fillStyle = '#1d1a16';
        ctx.globalAlpha = 0.42;
      } else {
        ctx.fillStyle = baseColor;
        ctx.globalAlpha = isSelected
          ? 0.96
          : isHovered || isSearchMatch
          ? 0.92
          : 0.74;
      }
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.lineWidth = 0.55 / zoom;
      ctx.strokeStyle = 'rgba(15, 12, 9, 0.68)';
      ctx.stroke();
    }

    // Highlight search-matched nations with bright amber outlines
    if (searchMatchedGeoms.length > 0) {
      ctx.beginPath();
      for (const geom of searchMatchedGeoms) {
        for (const ring of geom.rings) {
          const pts = ring.points;
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i][0], pts[i][1]);
          }
          ctx.closePath();
        }
      }
      ctx.lineWidth = 1.65 / zoom;
      ctx.strokeStyle = '#fbbf24';
      ctx.stroke();
    }

    // Highlight selected nation with bold sovereign gold border + dark ink halo
    if (selectedGeoms.length > 0) {
      ctx.beginPath();
      for (const geom of selectedGeoms) {
        for (const ring of geom.rings) {
          const pts = ring.points;
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          ctx.closePath();
        }
      }
      ctx.lineWidth = 3.8 / zoom;
      ctx.strokeStyle = 'rgba(18, 12, 5, 0.92)';
      ctx.stroke();
      ctx.lineWidth = 2.2 / zoom;
      ctx.strokeStyle = '#FDE047';
      ctx.stroke();
    }

    // Draw capital stars & major nation labels
    const fontSize = Math.max(7, Math.min(13, 10.5 / Math.sqrt(zoom)));
    ctx.font = `700 ${fontSize}px Cinzel, Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const [nId, pt] of nationCapitalCentroids.entries()) {
      const nat = nations[nId];
      if (!nat || nat.isEliminated) continue;
      const nStats = nationStatsMap[nId];
      const isSelected = nId === selectedNationId;
      const isSearchMatch = hasSearchFilter && matchedNationIds.has(nId);
      const isMajor = (nStats?.provinces || 0) >= 6 || (nStats?.totalGdp || 0) >= 350;

      if (hasSearchFilter && !isSearchMatch && !isSelected) continue;

      if (isSelected || isSearchMatch) {
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], (isSelected ? 4.8 : 3.8) / zoom, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? '#fff3c4' : '#fbbf24';
        ctx.fill();
        ctx.lineWidth = 1.3 / zoom;
        ctx.strokeStyle = '#14100c';
        ctx.stroke();
      }

      if (isSelected || isSearchMatch || (isMajor && zoom >= 1.15) || zoom >= 2.2) {
        const label = cleanNationName(nat.name);
        const yOffset = (isSelected || isSearchMatch ? -8 : 0) / zoom;
        ctx.lineWidth = 2.6 / zoom;
        ctx.strokeStyle = 'rgba(12, 10, 8, 0.92)';
        ctx.strokeText(label, pt[0], pt[1] + yOffset);
        ctx.fillStyle = isSelected
          ? '#fff7d6'
          : isSearchMatch
          ? '#fde68a'
          : '#efe4ce';
        ctx.fillText(label, pt[0], pt[1] + yOffset);
      }
    }

    ctx.restore();
  }, [
    projectedGeoms,
    territories,
    nations,
    selectedNationId,
    hoveredNationId,
    hasSearchFilter,
    matchedNationIds,
    nationCapitalCentroids,
    nationStatsMap,
    mapColorTheme,
    zoom,
    pan,
  ]);

  const hitTestTerritoryAtClientPos = useCallback(
    (clientX: number, clientY: number): Territory | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const canvasX = ((clientX - rect.left) / rect.width) * BASE_W;
      const canvasY = ((clientY - rect.top) / rect.height) * BASE_H;
      const worldX = (canvasX - pan.x) / zoom;
      const worldY = (canvasY - pan.y) / zoom;

      for (let i = projectedGeoms.length - 1; i >= 0; i--) {
        const g = projectedGeoms[i];
        if (
          worldX < g.minX ||
          worldX > g.maxX ||
          worldY < g.minY ||
          worldY > g.maxY
        ) {
          continue;
        }
        for (const r of g.rings) {
          if (
            worldX >= r.minX &&
            worldX <= r.maxX &&
            worldY >= r.minY &&
            worldY <= r.maxY &&
            pointInRing(worldX, worldY, r.points)
          ) {
            return territories[g.id] || null;
          }
        }
      }

      // Nearest centroid fallback within small tolerance
      let bestTerr: Territory | null = null;
      let bestDistSq = (16 / zoom) * (16 / zoom);
      for (const g of projectedGeoms) {
        const dx = worldX - g.centroid[0];
        const dy = worldY - g.centroid[1];
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestTerr = territories[g.id] || null;
        }
      }
      return bestTerr;
    },
    [pan, zoom, projectedGeoms, territories]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active) {
      const dxClient = e.clientX - dragRef.current.startX;
      const dyClient = e.clientY - dragRef.current.startY;
      if (Math.abs(dxClient) > 4 || Math.abs(dyClient) > 4) {
        dragRef.current.moved = true;
      }
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = BASE_W / Math.max(1, rect.width);
        const scaleY = BASE_H / Math.max(1, rect.height);
        setPan({
          x: dragRef.current.origPanX + dxClient * scaleX,
          y: dragRef.current.origPanY + dyClient * scaleY,
        });
      }
      return;
    }

    const hit = hitTestTerritoryAtClientPos(e.clientX, e.clientY);
    if (hit && hit.ownerId && nations[hit.ownerId]) {
      setHoveredNationId(hit.ownerId);
      setHoveredTerritoryName(cleanProvinceName(hit.name));
    } else {
      setHoveredNationId(null);
      setHoveredTerritoryName(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved) {
      const hit = hitTestTerritoryAtClientPos(e.clientX, e.clientY);
      if (hit && hit.ownerId && nations[hit.ownerId]) {
        sound.playSelectTerritory();
        onSelectNation(hit.ownerId);
      }
    }
  };

  const adjustZoom = (factor: number) => {
    sound.playClick();
    setZoom((prevZoom) => {
      const nextZoom = Math.max(1, Math.min(6, Number((prevZoom * factor).toFixed(2))));
      setPan((prevPan) => {
        const cx = BASE_W / 2;
        const cy = BASE_H / 2;
        const wx = (cx - prevPan.x) / prevZoom;
        const wy = (cy - prevPan.y) / prevZoom;
        return {
          x: cx - wx * nextZoom,
          y: cy - wy * nextZoom,
        };
      });
      return nextZoom;
    });
  };

  const resetView = () => {
    sound.playClick();
    setZoom(1.1);
    setPan({ x: 0, y: 0 });
  };

  const inspectedNation =
    (hoveredNationId && nations[hoveredNationId]) || nations[selectedNationId];
  const inspectedStats =
    (inspectedNation && nationStatsMap[inspectedNation.id]) || {
      provinces: 1,
      totalGarrison: 0,
      totalGdp: 0,
    };

  return (
    <div
      data-testid="new-game-interactive-map-selector"
      className="relative flex-1 min-h-[260px] sm:min-h-[340px] lg:min-h-[380px] rounded-xl overflow-hidden border border-[#c89d54]/45 bg-[#0c131d] flex flex-col justify-between select-none"
    >
      <canvas
        ref={canvasRef}
        data-testid="new-game-map-canvas"
        width={BASE_W}
        height={BASE_H}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          setHoveredNationId(null);
          setHoveredTerritoryName(null);
        }}
        onWheel={(e) => {
          e.preventDefault();
          adjustZoom(e.deltaY < 0 ? 1.2 : 0.84);
        }}
        className="w-full h-full object-cover cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Top Overlay: Search Match Count & Zoom Controls */}
      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <div className="px-2.5 py-1 rounded-lg bg-[#14110e]/90 border border-[#c89d54]/45 text-[11px] text-[#f0e6d2] shadow-lg pointer-events-auto flex items-center gap-1.5 min-w-0 max-w-[46%] sm:max-w-[52%]">
          <span className="inline-block w-2 h-2 rounded-full bg-[#e0bc78] shrink-0" />
          {hasSearchFilter ? (
            <span className="truncate">
              Arama:{' '}
              <strong className="text-[#fbbf24] font-mono-num">
                {matchedNationIds.size} Devlet
              </strong>
            </span>
          ) : (
            <span className="truncate">Haritadan devlet seçin</span>
          )}
        </div>

        <div className="flex items-center gap-1 pointer-events-auto shrink-0">
          {onOpenFullMapPicker && (
            <button type="button" data-testid="new-game-map-open-fullscreen" onClick={() => { sound.playClick(); onOpenFullMapPicker(); }} title="Tam Ekran Haritada Seç" className="h-8 px-2 rounded-lg bg-[#c89d54]/20 hover:bg-[#c89d54]/35 border border-[#e0bc78]/65 text-[#f6e3b8] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer">
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Tam Ekran</span>
            </button>
          )}
          <button type="button" data-testid="new-game-map-focus-selected" onClick={() => { sound.playClick(); focusNationOnMap(selectedNationId, 2.2); }} title="Seçili Devlete Odaklan" className="h-8 px-2 rounded-lg bg-[#14110e]/90 hover:bg-[#231d16] border border-[#c89d54]/40 text-[#e0bc78] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer">
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">Odakla</span>
          </button>
          <button type="button" data-testid="new-game-map-zoom-in" onClick={() => adjustZoom(1.3)} aria-label="Haritayı yakınlaştır" className="w-8 h-8 rounded-lg bg-[#14110e]/90 hover:bg-[#231d16] border border-[#c89d54]/40 text-[#f0e6d2] flex items-center justify-center cursor-pointer">
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button type="button" data-testid="new-game-map-zoom-out" onClick={() => adjustZoom(0.76)} aria-label="Haritayı uzaklaştır" className="w-8 h-8 rounded-lg bg-[#14110e]/90 hover:bg-[#231d16] border border-[#c89d54]/40 text-[#f0e6d2] flex items-center justify-center cursor-pointer">
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button type="button" data-testid="new-game-map-reset" onClick={resetView} aria-label="Harita görünümünü sıfırla" className="w-8 h-8 rounded-lg bg-[#14110e]/90 hover:bg-[#231d16] border border-[#c89d54]/40 text-[#f0e6d2] flex items-center justify-center cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Overlay: Hovered / Selected Country Live Card & Quick Search Match Chips */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-col sm:flex-row sm:items-end justify-between gap-2 pointer-events-none">
        {inspectedNation && (
          <div data-testid="new-game-map-inspected-badge" className="px-3 py-2 rounded-xl bg-[#14110e]/92 border border-[#c89d54]/55 text-[#f0e6d2] shadow-xl pointer-events-auto flex items-center gap-2.5 max-w-full sm:max-w-sm">
            <NationFlagCanvasBadge nationId={inspectedNation.id} flagCode={inspectedNation.flagCode} color={inspectedNation.color} width={34} height={24} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold text-[#faf3e3] truncate">{cleanNationName(inspectedNation.name)}</span>
                {inspectedNation.id === selectedNationId && (
                  <span className="px-1.5 py-0.5 rounded bg-[#c89d54]/25 border border-[#e0bc78]/60 text-[9.5px] font-bold text-[#e0bc78] shrink-0">SEÇİLİ</span>
                )}
              </div>
              <div className="text-[10.5px] font-mono-num text-[#c5b79e] truncate">
                {hoveredTerritoryName ? `${hoveredTerritoryName} · ` : ''}
                {inspectedStats.provinces} Eyalet · {inspectedStats.totalGdp} GSYİH · {formatTroopsShort(inspectedStats.totalGarrison)} Asker
              </div>
            </div>
          </div>
        )}

        {hasSearchFilter && matchedNationIds.size > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full sm:max-w-xs py-0.5 pointer-events-auto">
            {Array.from(matchedNationIds).slice(0, 5).map((mId) => {
              const mNat = nations[mId];
              if (!mNat) return null;
              const isSel = mId === selectedNationId;
              return (
                <button key={mId} type="button" data-testid={`new-game-map-match-chip-${mId}`} onClick={() => { sound.playSelectTerritory(); onSelectNation(mId); focusNationOnMap(mId, 2.3); }} className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${isSel ? 'bg-[#c89d54] text-[#110f0d] border-[#fff3c4]' : 'bg-[#14110e]/92 text-[#f0e6d2] border-[#fbbf24]/60 hover:border-[#fbbf24]'}`}>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: mNat.color }} />
                  <span>{cleanNationName(mNat.name)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
