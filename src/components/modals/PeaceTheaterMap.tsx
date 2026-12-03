import React, { useMemo, useRef, useState } from "react";
import { ZoomIn, ZoomOut, RotateCcw, Lock } from "lucide-react";
import type { GeoCountryFeature } from "../../engine/core/worldTypes";
import type { Nation, Territory } from "../../types/game";

export interface PeaceTheaterMapProps {
  features: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  claimableEnemyProvinces: Territory[];
  playerNationId: string;
  playerSideIds: string[];
  selectedTerritoryIds: string[];
  recipientByTerritoryId: Record<string, string>;
  grantAllyOccupationsToAllies: boolean;
  isPlayerWarLeader: boolean;
  allyWarLeaderId?: string;
  canDemandTerritory: boolean;
  warBalanceScore: number;
  provinceCostMap: Record<string, number>;
  borderHopMap: Record<string, number>;
  formableHighlightTerritoryIds?: string[];
  formableHighlightName?: string | null;
  onToggleProvince: (territoryId: string) => void;
}

function unwrapLon(lon: number, refLon: number): number {
  let d = lon - refLon;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return refLon + d;
}

function extractFeatureRings(
  feat: GeoCountryFeature
): [number, number][][] {
  const geom = feat.geometry;
  if (!geom) return [];
  if (geom.type === "Polygon") {
    return geom.coordinates
      .filter((ring) => ring.length >= 3)
      .map((ring) => ring.map((pt) => [pt[0], pt[1]] as [number, number]));
  }
  if (geom.type === "MultiPolygon") {
    const out: [number, number][][] = [];
    for (const poly of geom.coordinates) {
      for (const ring of poly) {
        if (ring.length >= 3) {
          out.push(ring.map((pt) => [pt[0], pt[1]] as [number, number]));
        }
      }
    }
    return out;
  }
  return [];
}

export const PeaceTheaterMap: React.FC<PeaceTheaterMapProps> = ({
  features,
  territories,
  nations,
  claimableEnemyProvinces,
  playerNationId,
  playerSideIds,
  selectedTerritoryIds,
  recipientByTerritoryId,
  grantAllyOccupationsToAllies,
  isPlayerWarLeader,
  allyWarLeaderId,
  canDemandTerritory,
  warBalanceScore,
  provinceCostMap,
  borderHopMap,
  formableHighlightTerritoryIds = [],
  formableHighlightName = null,
  onToggleProvince,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  const selectedSet = useMemo(
    () => new Set(selectedTerritoryIds),
    [selectedTerritoryIds]
  );

  const claimableSet = useMemo(
    () => new Set(claimableEnemyProvinces.map((t) => t.id)),
    [claimableEnemyProvinces]
  );

  const formableHighlightSet = useMemo(
    () => new Set(formableHighlightTerritoryIds),
    [formableHighlightTerritoryIds]
  );

  const theaterData = useMemo(() => {
    if (features.length === 0 || claimableEnemyProvinces.length === 0) {
      return null;
    }

    // Compute reference lon/lat from claimable enemy provinces
    let sumLon = 0;
    let sumLat = 0;
    let count = 0;
    for (const t of claimableEnemyProvinces) {
      if (Array.isArray(t.centroid) && t.centroid.length >= 2) {
        sumLon += t.centroid[0];
        sumLat += t.centroid[1];
        count++;
      }
    }
    const refLon = count > 0 ? sumLon / count : 35;
    const refLat = count > 0 ? sumLat / count : 39;
    const cosLat = Math.max(0.32, Math.cos((refLat * Math.PI) / 180));

    // Include claimable enemy provinces + neighboring player/ally border provinces for clear frontier orientation
    const friendlyContextSet = new Set<string>();
    for (const ep of claimableEnemyProvinces) {
      for (const nId of ep.neighbors || []) {
        const nt = territories[nId];
        if (!nt || claimableSet.has(nId)) continue;
        if (playerSideIds.includes(nt.ownerId) && !nt.isOccupied) {
          friendlyContextSet.add(nId);
        }
      }
    }
    // Also add 1 extra ring of player homeland around border provinces for context
    const firstRing = Array.from(friendlyContextSet);
    for (const fid of firstRing) {
      const ft = territories[fid];
      for (const nId of ft?.neighbors || []) {
        const nt = territories[nId];
        if (
          nt &&
          !claimableSet.has(nId) &&
          nt.ownerId === playerNationId &&
          !nt.isOccupied
        ) {
          friendlyContextSet.add(nId);
        }
      }
    }

    const featureMap = new Map<string, GeoCountryFeature>();
    for (const f of features) {
      if (
        claimableSet.has(f.id) ||
        friendlyContextSet.has(f.id) ||
        formableHighlightSet.has(f.id)
      ) {
        featureMap.set(f.id, f);
      }
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const rawEntries: {
      id: string;
      isClaimable: boolean;
      rings: [number, number][][];
      labelPt: [number, number];
    }[] = [];

    const project = (lon: number, lat: number): [number, number] => {
      const uLon = unwrapLon(lon, refLon);
      return [uLon * cosLat, -lat];
    };

    for (const [id, feat] of featureMap) {
      const rings = extractFeatureRings(feat);
      if (rings.length === 0) continue;
      const isClaimable = claimableSet.has(id);
      const projRings = rings.map((r) => r.map(([lo, la]) => project(lo, la)));
      if (isClaimable) {
        for (const r of projRings) {
          for (const [px, py] of r) {
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
      }
      const terr = territories[id];
      const labelPt =
        terr && Array.isArray(terr.centroid) && terr.centroid.length >= 2
          ? project(terr.centroid[0], terr.centroid[1])
          : projRings[0][0];
      rawEntries.push({ id, isClaimable, rings: projRings, labelPt });
    }

    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;

    const spanX = Math.max(2, maxX - minX);
    const spanY = Math.max(2, maxY - minY);
    const padX = spanX * 0.14;
    const padY = spanY * 0.16;
    minX -= padX;
    maxX += padX;
    minY -= padY;
    maxY += padY;

    const W = 640;
    const H = 260;
    const availW = W - 24;
    const availH = H - 20;
    const scale = Math.min(availW / (maxX - minX), availH / (maxY - minY));
    const offsetX = (W - (maxX - minX) * scale) / 2 - minX * scale;
    const offsetY = (H - (maxY - minY) * scale) / 2 - minY * scale;

    const toSvg = ([px, py]: [number, number]): [number, number] => [
      px * scale + offsetX,
      py * scale + offsetY,
    ];

    const polygons = rawEntries
      .sort((a, b) => Number(a.isClaimable) - Number(b.isClaimable))
      .map((entry) => {
        const dParts: string[] = [];
        let bMinX = Infinity;
        let bMaxX = -Infinity;
        for (const ring of entry.rings) {
          const pts = ring.map(toSvg);
          if (pts.length < 3) continue;
          let s = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
          for (let i = 1; i < pts.length; i++) {
            s += `L${pts[i][0].toFixed(1)},${pts[i][1].toFixed(1)}`;
            if (pts[i][0] < bMinX) bMinX = pts[i][0];
            if (pts[i][0] > bMaxX) bMaxX = pts[i][0];
          }
          s += "Z";
          dParts.push(s);
        }
        const [lx, ly] = toSvg(entry.labelPt);
        const pixelSpan = bMaxX - bMinX;
        return {
          id: entry.id,
          isClaimable: entry.isClaimable,
          d: dParts.join(" "),
          lx,
          ly,
          pixelSpan,
        };
      });

    return { W, H, polygons };
  }, [
    features,
    claimableEnemyProvinces,
    claimableSet,
    formableHighlightSet,
    territories,
    playerSideIds,
    playerNationId,
  ]);

  if (!theaterData) return null;

  const resolveRecipient = (t: Territory): string => {
    const requested = recipientByTerritoryId[t.id];
    if (!isPlayerWarLeader && allyWarLeaderId) {
      return t.ownerId === playerNationId ? playerNationId : allyWarLeaderId;
    }
    if (requested === playerNationId) return playerNationId;
    if (requested && playerSideIds.includes(requested)) return requested;
    if (
      grantAllyOccupationsToAllies &&
      t.isOccupied &&
      t.ownerId !== playerNationId &&
      playerSideIds.includes(t.ownerId)
    ) {
      return t.ownerId;
    }
    return playerNationId;
  };

  const hoveredTerr = hoveredId ? territories[hoveredId] : null;
  const hoveredClaimable = hoveredId ? claimableSet.has(hoveredId) : false;
  const hoveredRecipient = hoveredTerr ? resolveRecipient(hoveredTerr) : null;
  const hoveredHop = hoveredId ? borderHopMap[hoveredId] : undefined;

  return (
    <div
      data-testid="peace-theater-map"
      className="rounded-xl bg-[#0b0f14] border border-[#caa15a]/35 overflow-hidden relative select-none"
    >
      {/* Top Info & Zoom Bar */}
      <div className="px-2.5 py-1.5 bg-[#120e0b]/95 border-b border-[#caa15a]/25 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-bold text-[#e0b86e]">
            Barış Haritası (Dokunarak Seç / Bırak)
          </span>
          <span className="inline-flex items-center gap-1 text-[#d8cbb5]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#3b3120] border border-[#cbb07a]" />
            Senin Sınırın
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-300">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#1f6f54] border border-[#f0c465]" />
            Sana Seçili
          </span>
          <span className="inline-flex items-center gap-1 text-sky-300">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#22558f] border border-[#7cc4fa]" />
            Müttefike Seçili
          </span>
          {formableHighlightSet.size > 0 && (
            <span
              data-testid="peace-map-formable-legend"
              className="inline-flex items-center gap-1 text-amber-300 font-semibold"
            >
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-400/25 border-2 border-amber-400" />
              {formableHighlightName ? `${formableHighlightName} Sınırı` : "Medeniyet Sınırı"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {!canDemandTerritory && (
            <span className="px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-500/45 text-rose-200 font-bold inline-flex items-center gap-1 mr-1">
              <Lock className="w-2.5 h-2.5" />
              <span>%90+ Toprak Gerekli (Şu an: %{warBalanceScore})</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4.5, +(z * 1.35).toFixed(2)))}
            aria-label="Haritayı yakınlaştır"
            className="w-6 h-6 rounded bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 flex items-center justify-center text-[#e0b86e] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, +(z / 1.35).toFixed(2)))}
            aria-label="Haritayı uzaklaştır"
            className="w-6 h-6 rounded bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 flex items-center justify-center text-[#e0b86e] cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Haritayı sıfırla"
            className="w-6 h-6 rounded bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 flex items-center justify-center text-[#d8cbb5] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Interactive SVG Map */}
      <div
        className="relative w-full h-48 sm:h-60 [@media(max-height:540px)_and_(orientation:landscape)]:h-[7.25rem] overflow-hidden cursor-grab active:cursor-grabbing bg-[#091019]"
        onMouseDown={(e) => {
          dragRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: pan.x,
            origY: pan.y,
            moved: false,
          };
        }}
        onMouseMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
          setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
        }}
        onMouseUp={() => {
          dragRef.current.active = false;
        }}
        onMouseLeave={() => {
          dragRef.current.active = false;
          setHoveredId(null);
        }}
      >
        <svg
          viewBox={`0 0 ${theaterData.W} ${theaterData.H}`}
          className="w-full h-full"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
          }}
        >
          {theaterData.polygons.map((poly) => {
            const terr = territories[poly.id];
            if (!terr) return null;
            const isSelected = poly.isClaimable && selectedSet.has(poly.id);
            const recip = poly.isClaimable ? resolveRecipient(terr) : terr.ownerId;
            const isAllyTarget = isSelected && recip !== playerNationId;
            const isOccByPlayer =
              poly.isClaimable && terr.isOccupied && terr.ownerId === playerNationId;
            const isOccByAlly =
              poly.isClaimable &&
              terr.isOccupied &&
              terr.ownerId !== playerNationId &&
              playerSideIds.includes(terr.ownerId);
            const isHov = hoveredId === poly.id;

            let fill = "#1a232e";
            let stroke = "#4b627b";
            let strokeWidth = 0.7 / Math.sqrt(zoom);

            if (!poly.isClaimable) {
              if (terr.ownerId === playerNationId) {
                fill = "#3b3120";
                stroke = "#cbb07a";
                strokeWidth = 1.0 / Math.sqrt(zoom);
              } else {
                fill = "#1f2e3f";
                stroke = "#6483a6";
                strokeWidth = 0.85 / Math.sqrt(zoom);
              }
            } else if (isSelected) {
              if (isAllyTarget) {
                fill = isHov ? "#2c6cb3" : "#22558f";
                stroke = "#7cc4fa";
              } else {
                fill = isHov ? "#2a8b69" : "#1f6f54";
                stroke = "#f0c465";
              }
              strokeWidth = 1.6 / Math.sqrt(zoom);
            } else if (isOccByPlayer) {
              fill = isHov ? "#654d23" : "#4b391a";
              stroke = isHov ? "#f0c465" : "#caa15a";
              strokeWidth = (isHov ? 1.4 : 0.85) / Math.sqrt(zoom);
            } else if (isOccByAlly) {
              fill = isHov ? "#354b63" : "#26374a";
              stroke = isHov ? "#93c5fd" : "#60a5fa";
              strokeWidth = (isHov ? 1.4 : 0.85) / Math.sqrt(zoom);
            } else {
              fill = isHov ? "#5a242f" : "#3f1b22";
              stroke = isHov ? "#fda4af" : "#8b3646";
              strokeWidth = (isHov ? 1.4 : 0.8) / Math.sqrt(zoom);
            }

            return (
              <g key={poly.id}>
                <path
                  d={poly.d}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeLinejoin="round"
                  className={
                    poly.isClaimable ? "cursor-pointer transition-colors" : "opacity-85"
                  }
                  onMouseEnter={() => setHoveredId(poly.id)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dragRef.current.moved || !poly.isClaimable) return;
                    onToggleProvince(poly.id);
                  }}
                />
                {((poly.isClaimable && poly.pixelSpan * zoom >= 26) ||
                  (!poly.isClaimable &&
                    terr.ownerId === playerNationId &&
                    poly.pixelSpan * zoom >= 34)) && (
                  <text
                    x={poly.lx}
                    y={poly.ly}
                    textAnchor="middle"
                    dominantBaseline="central"
                    pointerEvents="none"
                    fill={
                      !poly.isClaimable
                        ? "#cbb894"
                        : isSelected
                        ? "#fff8e7"
                        : "#dfd3bc"
                    }
                    fontSize={Math.max(4.5, (poly.isClaimable ? 7.2 : 6.2) / Math.sqrt(zoom))}
                    fontWeight={isSelected ? 700 : 500}
                    style={{ textShadow: "0 1px 2px #000" }}
                  >
                    {terr.name.replace(/^★\s*/, "")}
                  </text>
                )}
              </g>
            );
          })}

          {/* Dedicated Top Overlay Pass: Target Formable Civilization Borders (Glowing Gold) */}
          {formableHighlightSet.size > 0 &&
            theaterData.polygons.map((poly) => {
              if (!formableHighlightSet.has(poly.id)) return null;
              const isSelected = poly.isClaimable && selectedSet.has(poly.id);
              return (
                <g key={`formable-hl-${poly.id}`} pointerEvents="none">
                  {poly.isClaimable && !isSelected && (
                    <path
                      d={poly.d}
                      fill="rgba(251, 191, 36, 0.16)"
                      stroke="none"
                    />
                  )}
                  <path
                    data-testid={`peace-formable-highlight-${poly.id}`}
                    d={poly.d}
                    fill="none"
                    stroke="#090704"
                    strokeWidth={2.7 / Math.sqrt(zoom)}
                    strokeLinejoin="round"
                    opacity={0.75}
                  />
                  <path
                    d={poly.d}
                    fill="none"
                    stroke="#FBBF24"
                    strokeWidth={1.65 / Math.sqrt(zoom)}
                    strokeLinejoin="round"
                    strokeDasharray={isSelected ? undefined : `${3.4 / Math.sqrt(zoom)} ${2 / Math.sqrt(zoom)}`}
                  />
                </g>
              );
            })}
        </svg>

        {/* Bottom-left Live Hover Inspection Chip */}
        <div className="pointer-events-none absolute left-2 bottom-2 px-2.5 py-1 rounded-lg bg-[#100d09]/92 border border-[#caa15a]/45 text-[11px] text-[#f3ead7] shadow-lg">
          {hoveredTerr ? (
            hoveredClaimable ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <strong className="text-[#e0b86e]">
                  {hoveredTerr.name.replace(/^★\s*/, "")}
                </strong>
                <span className="font-mono-num text-[#caa15a]">
                  ({provinceCostMap[hoveredTerr.id] ?? 0}P)
                </span>
                {hoveredHop === 1 && (
                  <span className="text-emerald-300 font-semibold">· Sınırda</span>
                )}
                {formableHighlightSet.has(hoveredTerr.id) && (
                  <span className="text-amber-300 font-bold">
                    · {formableHighlightName || "Medeniyet"} Sınırı
                  </span>
                )}
                {hoveredTerr.isOccupied && (
                  <span className="text-[#c5b79e]">
                    ·{" "}
                    {hoveredTerr.ownerId === playerNationId
                      ? "Senin İşgalin"
                      : `Müttefik İşgali (${nations[hoveredTerr.ownerId]?.name.replace(/\s*\((1440|2026)\)\s*$/, "") || "Müttefik"})`}
                  </span>
                )}
                {selectedSet.has(hoveredTerr.id) && hoveredRecipient && (
                  <span className="font-bold text-sky-300">
                    →{" "}
                    {hoveredRecipient === playerNationId
                      ? "Sana"
                      : nations[hoveredRecipient]?.name.replace(/\s*\((1440|2026)\)\s*$/, "") ||
                        "Müttefik"}
                  </span>
                )}
              </span>
            ) : (
              <span>
                <strong className="text-[#d8cbb5]">
                  {hoveredTerr.name.replace(/^★\s*/, "")}
                </strong>{" "}
                ·{" "}
                {hoveredTerr.ownerId === playerNationId
                  ? "Senin Toprağın (Sınır)"
                  : "Müttefik Toprağı"}
              </span>
            )
          ) : (
            <span className="text-[#b8a990]">
              Eyaletin üzerine gelip tıklayarak toprak seç; sürükleyerek kaydır.
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
