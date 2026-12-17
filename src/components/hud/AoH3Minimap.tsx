import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoEquirectangular, geoPath } from 'd3-geo';
import { ChevronDown, ChevronUp, Crosshair, Minus, Plus } from 'lucide-react';
import { GeoCountryFeature } from '../../engine/worldBuilder';
import { getBaseProjectionScale } from '../../map/spatialIndex';
import { OwnershipRevisionTracker } from '../../map/mapVisualRevisions';
import { ActiveWar, MapMode, Nation, Territory } from '../../types/game';
import { sound } from '../../utils/soundEngine';
import {
  AoH3GlyphName,
  AoH3GlyphSvg,
} from '../illustrations/AoH3Illustrations';
import {
  AoH3PaintedEmblem,
  AoH3PaintedEmblemId,
} from '../common/AoH3PaintedEmblem';
import { HOI4_HYBRID_PROFILE_ID } from '../../data/modProfiles';
import { useModProfiles } from '../../hooks/useModProfiles';
import {
  getEconomicEfficiencyFillColor,
  getPopulationDensityFillColor,
} from '../../map/efficiencyAndPopulationMapLayers';
import { Hoi4HybridRightMapModes } from './hoi4/Hoi4HybridRightMapModes';

/**
 * AoH3-style interactive bottom-right world minimap HUD.
 * Includes a top header bar with minimize/collapse toggle, clickable/draggable
 * political canvas with live gold viewport frame, and an integrated brass
 * map-mode icon strip replacing the former top-left "Siyasi" menu.
 */

const MINI_WIDTH = 200;
const MINI_HEIGHT = 104;
const MINI_EQUI_SCALE = MINI_WIDTH / (2 * Math.PI);

const MINIMAP_MODE_ICONS: ReadonlyArray<{
  id: MapMode;
  label: string;
  glyph: AoH3GlyphName;
  emblemId: AoH3PaintedEmblemId;
  tone: string;
}> = [
  { id: 'POLITICAL', label: 'Siyasi', glyph: 'crown', emblemId: 'vassal', tone: 'text-[#e0b86e]' },
  { id: 'ECONOMIC', label: 'Ekonomi', glyph: 'gold', emblemId: 'gold', tone: 'text-[#e0b86e]' },
  { id: 'ECONOMIC_EFFICIENCY', label: 'Verimlilik', glyph: 'gold', emblemId: 'bank_vault', tone: 'text-emerald-300' },
  { id: 'POPULATION_DENSITY', label: 'Nüfus Yoğunluğu', glyph: 'globe', emblemId: 'population', tone: 'text-rose-300' },
  { id: 'RESOURCES', label: 'Kaynaklar', glyph: 'gold', emblemId: 'strait_customs', tone: 'text-amber-300' },
  { id: 'WARS', label: 'Savaşlar', glyph: 'sword', emblemId: 'war', tone: 'text-rose-400' },
  { id: 'DIPLOMATIC', label: 'Diplomasi', glyph: 'scale', emblemId: 'trade', tone: 'text-[#e0b86e]' },
  { id: 'MILITARY', label: 'Askeri', glyph: 'shield', emblemId: 'army', tone: 'text-[#e0b86e]' },
  { id: 'RELIGION', label: 'Din', glyph: 'fleur', emblemId: 'map_religion', tone: 'text-[#e0b86e]' },
  { id: 'CULTURE', label: 'Kültür', glyph: 'flag', emblemId: 'map_culture', tone: 'text-[#e0b86e]' },
  { id: 'ASSIMILATION', label: 'Asimilasyon', glyph: 'globe', emblemId: 'nav_province', tone: 'text-[#e0b86e]' },
  { id: 'TERRAIN', label: 'Arazi', glyph: 'compass', emblemId: 'map_terrain', tone: 'text-[#e0b86e]' },
  { id: 'WEATHER', label: 'Hava', glyph: 'bolt', emblemId: 'map_weather', tone: 'text-sky-300' },
  { id: 'IDEOLOGY', label: 'İdeoloji', glyph: 'star', emblemId: 'legacy', tone: 'text-[#e0b86e]' },
];


function darkenHexColor(hex: string, amount = 0.18): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return 'rgba(150, 132, 104, 0.55)';
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `rgb(${r}, ${g}, ${b})`;
}

interface AoH3MinimapProps {
  features: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars?: ActiveWar[];
  playerNationId: string;
  mapMode: MapMode;
  transform: { k: number; x: number; y: number };
  viewportWidth: number;
  viewportHeight: number;
  onSetMapMode?: (mode: MapMode) => void;
  onJumpToCoords: (coords: [number, number]) => void;
  onZoom: (factor: number) => void;
  onFocusCapital: () => void;
  compactForMobileSelection?: boolean;
  /** Optional precomputed ownership revision from WorldMapCanvas to skip redundant 4,000-province scans. */
  ownershipRev?: number;
}

const AoH3MinimapInner: React.FC<AoH3MinimapProps> = ({
  features,
  territories,
  nations,
  wars = [],
  playerNationId,
  mapMode,
  transform,
  viewportWidth,
  viewportHeight,
  onSetMapMode,
  onJumpToCoords,
  onZoom,
  onFocusCapital,
  compactForMobileSelection = false,
  ownershipRev: externalOwnershipRev,
}) => {
  const { activeProfile } = useModProfiles();
  const isHoi4Hybrid = activeProfile.id === HOI4_HYBRID_PROFILE_ID;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pathsRef = useRef<{ key: string; paths: Record<string, Path2D> }>({
    key: '',
    paths: {},
  });
  const [userCollapsed, setUserCollapsed] = useState(false);
  const [mobileOverrideExpanded, setMobileOverrideExpanded] = useState(false);
  const [baseRevision, setBaseRevision] = useState(0);
  const isDraggingRef = useRef(false);

  const isNarrowMobile =
    viewportWidth > 0 ? viewportWidth <= 640 : typeof window !== 'undefined' && window.innerWidth <= 640;

  useEffect(() => {
    if (!compactForMobileSelection) {
      setMobileOverrideExpanded(false);
    }
  }, [compactForMobileSelection]);

  const collapsed =
    userCollapsed ||
    (isNarrowMobile && compactForMobileSelection && !mobileOverrideExpanded);

  const territoriesRef = useRef(territories);
  territoriesRef.current = territories;
  const nationsRef = useRef(nations);
  nationsRef.current = nations;

  const activeModeMeta =
    MINIMAP_MODE_ICONS.find((m) => m.id === mapMode) || MINIMAP_MODE_ICONS[0];

  const miniProjection = useMemo(() => {
    const scale = MINI_WIDTH / (2 * Math.PI);
    return geoEquirectangular()
      .scale(scale)
      .translate([MINI_WIDTH / 2, MINI_HEIGHT / 2]);
  }, []);

  const ownershipTrackerRef = useRef<OwnershipRevisionTracker | null>(null);
  if (!ownershipTrackerRef.current) {
    ownershipTrackerRef.current = new OwnershipRevisionTracker();
  }
  const ownershipRev =
    externalOwnershipRev !== undefined
      ? externalOwnershipRev
      : ownershipTrackerRef.current.getRevision(territories);

  const nationColorTrackerRef = useRef<{
    lastRef: Record<string, Nation> | null;
    colors: Map<string, string>;
    rev: number;
  }>({ lastRef: null, colors: new Map(), rev: 0 });
  const nationColorHash = (() => {
    const tr = nationColorTrackerRef.current;
    if (tr.lastRef === nations) return tr.rev;
    let count = 0;
    let changed = false;
    for (const id in nations) {
      count += 1;
      const color = nations[id]?.color || '';
      if (tr.colors.get(id) !== color) {
        changed = true;
        break;
      }
    }
    if (!changed && count !== tr.colors.size) changed = true;
    tr.lastRef = nations;
    if (changed) {
      tr.colors.clear();
      for (const id in nations) {
        tr.colors.set(id, nations[id]?.color || '');
      }
      tr.rev += 1;
    }
    return tr.rev;
  })();

  const playerCapitalId =
    nations[playerNationId]?.capitalTerritoryId || playerNationId;
  const playerCapitalCentroid = territories[playerCapitalId]?.centroid;
  const playerCapitalLon = playerCapitalCentroid ? playerCapitalCentroid[0] : NaN;
  const playerCapitalLat = playerCapitalCentroid ? playerCapitalCentroid[1] : NaN;

  const warKey = useMemo(() => {
    if (mapMode !== 'WARS') return '';
    return wars
      .map((w) => `${w.id}:${w.attackers.join(',')}/${w.defenders.join(',')}`)
      .join('|');
  }, [mapMode, wars]);

  const warsRef = useRef(wars);
  warsRef.current = wars;

  // Re-project every province once per feature-set; the paths never change.
  const ensurePaths = useCallback(() => {
    const key = `${features.length}:${MINI_WIDTH}x${MINI_HEIGHT}`;
    if (pathsRef.current.key === key) return pathsRef.current.paths;
    const pathGen = geoPath(miniProjection);
    const paths: Record<string, Path2D> = {};
    for (const feat of features) {
      const d = pathGen(feat);
      if (d) paths[feat.id] = new Path2D(d);
    }
    pathsRef.current = { key, paths };
    return paths;
  }, [features, miniProjection]);

  // Build (and cache) the political base map.
  useEffect(() => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(MINI_WIDTH * dpr);
    canvas.height = Math.round(MINI_HEIGHT * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0d1e30';
    ctx.fillRect(0, 0, MINI_WIDTH, MINI_HEIGHT);

    const paths = ensurePaths();
    const liveTerritories = territoriesRef.current;
    const liveNations = nationsRef.current;
    const isWarsMode = mapMode === 'WARS';
    let playerInWar = false;
    const playerEnemies = new Set<string>();
    const allAtWar = new Set<string>();
    if (isWarsMode) {
      for (const w of warsRef.current) {
        const pAtt = w.attackers.includes(playerNationId);
        const pDef = w.defenders.includes(playerNationId);
        if (pAtt || pDef) playerInWar = true;
        for (const a of w.attackers) {
          allAtWar.add(a);
          if (pDef) playerEnemies.add(a);
        }
        for (const d of w.defenders) {
          allAtWar.add(d);
          if (pAtt) playerEnemies.add(d);
        }
      }
    }

    const canBatchPaths = typeof Path2D !== 'undefined' && typeof Path2D.prototype?.addPath === 'function';
    const colorBatches = canBatchPaths ? new Map<string, Path2D>() : null;

    for (const feat of features) {
      const path = paths[feat.id];
      if (!path) continue;
      const territory = liveTerritories[feat.id];
      let fillStyle: string;
      if (isWarsMode && territory) {
        if (territory.rebelHeld) {
          fillStyle = '#991b1b';
        } else if (playerEnemies.has(territory.ownerId)) {
          fillStyle = '#ef4444';
        } else if (territory.ownerId === playerNationId && playerInWar) {
          fillStyle = '#3b82f6';
        } else if (allAtWar.has(territory.ownerId)) {
          fillStyle = '#ea580c';
        } else {
          fillStyle = '#27313f';
        }
      } else if (mapMode === 'ECONOMIC_EFFICIENCY' && territory) {
        fillStyle = territory.isUnclaimed || territory.ownerId === 'UNCLAIMED'
          ? 'rgba(99, 88, 71, 0.55)'
          : getEconomicEfficiencyFillColor(territory, liveNations[territory.ownerId]);
      } else if (mapMode === 'POPULATION_DENSITY' && territory) {
        fillStyle = territory.isUnclaimed || territory.ownerId === 'UNCLAIMED'
          ? 'rgba(99, 88, 71, 0.55)'
          : getPopulationDensityFillColor(territory);
      } else {
        const ownerColor = territory
          ? liveNations[territory.ownerId]?.color
          : undefined;
        fillStyle = ownerColor
          ? darkenHexColor(ownerColor, 0.16)
          : 'rgba(126, 114, 92, 0.45)';
      }

      if (colorBatches) {
        let batch = colorBatches.get(fillStyle);
        if (!batch) {
          batch = new Path2D();
          colorBatches.set(fillStyle, batch);
        }
        batch.addPath(path);
      } else {
        ctx.fillStyle = fillStyle;
        ctx.fill(path);
      }
    }

    if (colorBatches) {
      colorBatches.forEach((batch, fillStyle) => {
        ctx.fillStyle = fillStyle;
        ctx.fill(batch);
      });
    }

    ctx.strokeStyle = 'rgba(165, 198, 226, 0.16)';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(0.35, 0.35, MINI_WIDTH - 0.7, MINI_HEIGHT - 0.7);

    const vignette = ctx.createRadialGradient(
      MINI_WIDTH / 2,
      MINI_HEIGHT / 2,
      MINI_HEIGHT * 0.25,
      MINI_WIDTH / 2,
      MINI_HEIGHT / 2,
      MINI_HEIGHT * 0.95
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, MINI_WIDTH, MINI_HEIGHT);

    setBaseRevision((v) => v + 1);
  }, [features, ensurePaths, ownershipRev, nationColorHash, mapMode, warKey, playerNationId]);

  // Composite base + live viewport rectangle.
  useEffect(() => {
    if (collapsed) return;
    const canvas = canvasRef.current;
    const base = baseCanvasRef.current;
    if (!canvas || !base || base.width === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(MINI_WIDTH * dpr)) {
      canvas.width = Math.round(MINI_WIDTH * dpr);
      canvas.height = Math.round(MINI_HEIGHT * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, MINI_WIDTH, MINI_HEIGHT);
    ctx.drawImage(base, 0, 0, MINI_WIDTH, MINI_HEIGHT);

    const width = Math.max(1, viewportWidth);
    const height = Math.max(1, viewportHeight);
    const baseScale = getBaseProjectionScale(width, height);
    const miniScale = MINI_EQUI_SCALE;

    const projectedToMiniX = (p: number) =>
      ((p - width / 2) / baseScale) * miniScale + MINI_WIDTH / 2;
    const projectedToMiniY = (p: number) =>
      ((p - height / 2) / baseScale) * miniScale + MINI_HEIGHT / 2;

    const { k, x, y } = transform;
    const rawLeft = projectedToMiniX((0 - x) / k);
    const rawRight = projectedToMiniX((width - x) / k);
    const rawTop = projectedToMiniY((0 - y) / k);
    const rawBottom = projectedToMiniY((height - y) / k);

    const y0 = Math.max(1.5, Math.min(MINI_HEIGHT - 1.5, rawTop));
    const y1 = Math.max(1.5, Math.min(MINI_HEIGHT - 1.5, rawBottom));
    const rectH = Math.max(0, y1 - y0);

    // Draw viewport frame across wrapped horizontal copies if spanning the ±180° seam
    for (const shift of [-MINI_WIDTH, 0, MINI_WIDTH]) {
      const x0 = Math.max(1.5, Math.min(MINI_WIDTH - 1.5, rawLeft + shift));
      const x1 = Math.max(1.5, Math.min(MINI_WIDTH - 1.5, rawRight + shift));
      const rectW = Math.max(0, x1 - x0);
      if (rectW > 2 && rectH > 2) {
        ctx.fillStyle = 'rgba(230, 192, 122, 0.14)';
        ctx.fillRect(x0, y0, rectW, rectH);
        ctx.strokeStyle = 'rgba(246, 214, 156, 0.92)';
        ctx.lineWidth = 1;
        ctx.strokeRect(
          x0 + 0.5,
          y0 + 0.5,
          Math.max(1, rectW - 1),
          Math.max(1, rectH - 1)
        );
      }
    }

    // Player capital diamond
    if (Number.isFinite(playerCapitalLon) && Number.isFinite(playerCapitalLat)) {
      const pt = miniProjection([playerCapitalLon, playerCapitalLat]);
      if (pt) {
        ctx.fillStyle = '#f6e6c6';
        ctx.strokeStyle = 'rgba(20, 12, 8, 0.9)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pt[0], pt[1] - 3.2);
        ctx.lineTo(pt[0] + 2.4, pt[1]);
        ctx.lineTo(pt[0], pt[1] + 3.2);
        ctx.lineTo(pt[0] - 2.4, pt[1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }, [
    collapsed,
    transform,
    viewportWidth,
    viewportHeight,
    baseRevision,
    playerCapitalLon,
    playerCapitalLat,
    miniProjection,
  ]);

  const jumpToClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const mx = ((clientX - rect.left) / rect.width) * MINI_WIDTH;
      const my = ((clientY - rect.top) / rect.height) * MINI_HEIGHT;
      const coords = miniProjection.invert?.([mx, my]) as
        | [number, number]
        | null;
      if (!coords) return;
      onJumpToCoords(coords);
    },
    [miniProjection, onJumpToCoords]
  );

  return (
    <aside
      data-testid="aoh3-minimap-hud"
      className="pointer-events-auto select-none"
      aria-label="Dünya mini haritası ve harita katmanları"
    >
      <div className="aoh3-minimap w-[192px] sm:w-[218px]">
        {/* Top HUD Bar: Active Map Mode + Utility Actions + Minimize Toggle */}
        <div className="aoh3-minimap-toolbar">
          <span className="inline-flex items-center gap-1.5 text-[9.5px] font-bold text-[#e0b86e] tracking-wide truncate pl-0.5">
            <AoH3PaintedEmblem
              id={activeModeMeta.emblemId}
              size="2xs"
              fallback={
                <AoH3GlyphSvg
                  name={activeModeMeta.glyph}
                  className={`w-3 h-3 shrink-0 ${activeModeMeta.tone}`}
                />
              }
            />
            <span className="truncate">{activeModeMeta.label}</span>
          </span>
          <span className="mx-0.5 h-px flex-1 bg-[#caa15a]/25" />

          {!collapsed && (
            <>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  sound.playClick();
                  onFocusCapital();
                }}
                title="Başkente odakla"
                aria-label="Başkente odakla"
                className="aoh3-minimap-btn cursor-pointer"
              >
                <Crosshair className="h-3 w-3" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  sound.playClick();
                  onZoom(1.25);
                }}
                title="Yakınlaştır"
                aria-label="Haritayı yakınlaştır"
                className="aoh3-minimap-btn cursor-pointer"
              >
                <Plus className="h-3 w-3" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  sound.playClick();
                  onZoom(0.8);
                }}
                title="Uzaklaştır"
                aria-label="Haritayı uzaklaştır"
                className="aoh3-minimap-btn cursor-pointer"
              >
                <Minus className="h-3 w-3" />
              </button>
            </>
          )}

          <button
            type="button"
            data-testid="minimap-collapse-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              sound.playClick();
              if (isNarrowMobile && compactForMobileSelection) {
                if (collapsed) {
                  setUserCollapsed(false);
                  setMobileOverrideExpanded(true);
                } else {
                  setMobileOverrideExpanded(false);
                }
              } else {
                setUserCollapsed((v) => !v);
              }
            }}
            title={collapsed ? 'Mini haritayı büyüt' : 'Mini haritayı küçült'}
            aria-label={collapsed ? 'Mini haritayı büyüt' : 'Mini haritayı küçült'}
            aria-expanded={!collapsed}
            className="aoh3-minimap-btn is-active cursor-pointer"
          >
            {collapsed ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Interactive Click/Drag Minimap Canvas + Map Mode Icon Frame */}
        {!collapsed && (
          <>
            <canvas
              ref={canvasRef}
              data-testid="aoh3-minimap-canvas"
              className="aoh3-minimap-canvas block w-full h-[90px] sm:h-[104px] cursor-crosshair touch-none"
              onPointerDown={(e) => {
                e.stopPropagation();
                isDraggingRef.current = true;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                jumpToClientPoint(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!isDraggingRef.current) return;
                e.stopPropagation();
                jumpToClientPoint(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                isDraggingRef.current = false;
                e.currentTarget.releasePointerCapture?.(e.pointerId);
              }}
              onPointerCancel={() => {
                isDraggingRef.current = false;
              }}
            />

            {/* Integrated Frame Strip: Map-Mode Icon Buttons (replaces top-left Siyasi dropdown) */}
            {onSetMapMode && (
              <div
                data-testid="minimap-mapmode-frame"
                role="toolbar"
                aria-label="Harita katman ikonları"
                className="grid grid-cols-7 gap-0.5 p-1 border-t border-[#caa15a]/35 bg-[#120e0a]/95"
              >
                {MINIMAP_MODE_ICONS.map((m) => {
                  const isActive = mapMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`minimap-mode-${m.id}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => {
                        sound.playClick();
                        onSetMapMode(m.id);
                      }}
                      title={m.label}
                      aria-label={`${m.label} haritası`}
                      aria-pressed={isActive}
                      className={`h-[26px] sm:h-[28px] p-0.5 rounded flex items-center justify-center border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#caa15a]/35 border-[#f3ead7] ring-1 ring-[#e0b86e]/70 shadow-sm'
                          : 'bg-[#1a140e]/90 border-[#caa15a]/25 hover:border-[#caa15a]/70 hover:bg-[#251d14]'
                      }`}
                    >
                      <AoH3PaintedEmblem
                        id={m.emblemId}
                        size="xs"
                        className={`w-5 h-5 rounded-[3px] ${
                          isActive ? 'border-[#fff1cc]/75' : 'border-transparent'
                        }`}
                        fallback={
                          <AoH3GlyphSvg
                            name={m.glyph}
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-[#14100c]' : m.tone
                            }`}
                          />
                        }
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        <canvas ref={baseCanvasRef} className="hidden" aria-hidden="true" />
      </div>
      {isHoi4Hybrid && !collapsed && onSetMapMode && (
        <Hoi4HybridRightMapModes mapMode={mapMode} onSetMapMode={onSetMapMode} />
      )}
    </aside>
  );
};

export const AoH3Minimap = React.memo(AoH3MinimapInner, (prev, next) => {
  if (
    prev.features !== next.features ||
    prev.playerNationId !== next.playerNationId ||
    prev.mapMode !== next.mapMode ||
    prev.viewportWidth !== next.viewportWidth ||
    prev.viewportHeight !== next.viewportHeight ||
    prev.compactForMobileSelection !== next.compactForMobileSelection ||
    prev.transform.k !== next.transform.k ||
    prev.transform.x !== next.transform.x ||
    prev.transform.y !== next.transform.y
  ) {
    return false;
  }
  if (prev.mapMode === 'WARS' && prev.wars !== next.wars) return false;
  if (prev.ownershipRev !== undefined && next.ownershipRev !== undefined) {
    if (prev.ownershipRev !== next.ownershipRev) return false;
    const prevCapId = prev.nations[prev.playerNationId]?.capitalTerritoryId || prev.playerNationId;
    const nextCapId = next.nations[next.playerNationId]?.capitalTerritoryId || next.playerNationId;
    if (prevCapId !== nextCapId) return false;
    return true;
  }
  return prev.territories === next.territories && prev.nations === next.nations;
});
