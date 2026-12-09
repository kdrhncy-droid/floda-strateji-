import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { geoEquirectangular } from 'd3-geo';
import type { GeoJsonObject, MultiPolygon, Polygon, Position } from 'geojson';
import { initializeWorld2026 } from '../src/engine/worldBuilder';
import { SCENARIO_PIPELINE_REGISTRY } from '../src/engine/world/scenarioRegistry';
import type { InitialWorldBundle } from '../src/engine/core/worldTypes';
import type { GameModeId, Nation, Territory } from '../src/types/game';

const SS_W = 1280;
const SS_H = 640;
const OUT_W = 640;
const OUT_H = 320;

const MODES: Array<{ modeId: GameModeId; file: string }> = [
  { modeId: 'EMPIRES_1440', file: 'scenario_map_1440.png' },
  { modeId: 'EMPIRES_1512', file: 'scenario_map_1512.png' },
  { modeId: 'EMPIRES_1683', file: 'scenario_map_1683.png' },
  { modeId: 'SICK_MAN_1876', file: 'scenario_map_1876.png' },
  { modeId: 'WW2_1934', file: 'scenario_map_1934.png' },
  { modeId: 'STANDARD_2026', file: 'scenario_map_2026.png' },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  const n = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(n)) return [90, 100, 112];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function encodePngRgba(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type 0
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * stride + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 4, 'ascii');
    data.copy(out, 8);
    const body = out.subarray(4, 8 + data.length);
    out.writeUInt32BE(crc32(body), 8 + data.length);
    return out;
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawOceanAndGrid(buf: Uint8Array): void {
  for (let y = 0; y < SS_H; y++) {
    const t = y / (SS_H - 1);
    const mid = 1 - Math.abs(t - 0.48) * 2;
    const r = Math.round(11 + mid * 7);
    const g = Math.round(21 + mid * 15);
    const b = Math.round(32 + mid * 22);
    for (let x = 0; x < SS_W; x++) {
      const idx = (y * SS_W + x) * 4;
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = 255;
    }
  }
  // Subtle cartographic graticule lines
  for (let i = 1; i < 6; i++) {
    const y = Math.round((SS_H / 6) * i);
    for (let x = 0; x < SS_W; x++) {
      const idx = (y * SS_W + x) * 4;
      buf[idx] = Math.min(255, buf[idx] + 10);
      buf[idx + 1] = Math.min(255, buf[idx + 1] + 12);
      buf[idx + 2] = Math.min(255, buf[idx + 2] + 14);
    }
  }
  for (let i = 1; i < 12; i++) {
    const x = Math.round((SS_W / 12) * i);
    for (let y = 0; y < SS_H; y++) {
      const idx = (y * SS_W + x) * 4;
      buf[idx] = Math.min(255, buf[idx] + 10);
      buf[idx + 1] = Math.min(255, buf[idx + 1] + 12);
      buf[idx + 2] = Math.min(255, buf[idx + 2] + 14);
    }
  }
}

function extractRings(geom: GeoJsonObject): Position[][] {
  if (!geom || typeof geom !== 'object') return [];
  const g = geom as Polygon | MultiPolygon;
  if (g.type === 'Polygon') {
    return g.coordinates.filter((r) => r.length >= 3);
  }
  if (g.type === 'MultiPolygon') {
    const out: Position[][] = [];
    for (const poly of g.coordinates) {
      for (const ring of poly) {
        if (ring.length >= 3) out.push(ring);
      }
    }
    return out;
  }
  return [];
}

function projectRingSafe(
  ring: Position[],
  proj: (pt: [number, number]) => [number, number] | null
): Array<[number, number]> | null {
  const pts: Array<[number, number]> = [];
  for (const pos of ring) {
    const p = proj([pos[0], pos[1]]);
    if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
      pts.push(p);
    }
  }
  if (pts.length < 3) return null;
  // Guard against antimeridian-spanning rings
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (Math.abs(a[0] - b[0]) > SS_W * 0.45) return null;
  }
  return pts;
}

function fillPolygonScanline(
  buf: Uint8Array,
  pts: Array<[number, number]>,
  rgb: [number, number, number]
): void {
  let minY = SS_H;
  let maxY = -1;
  for (const [, py] of pts) {
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const yStart = Math.max(0, Math.floor(minY));
  const yEnd = Math.min(SS_H - 1, Math.ceil(maxY));
  if (yStart > yEnd) return;

  const nodes: number[] = [];
  const n = pts.length;
  for (let y = yStart; y <= yEnd; y++) {
    nodes.length = 0;
    const scanY = y + 0.5;
    let j = n - 1;
    for (let i = 0; i < n; i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if ((yi < scanY && yj >= scanY) || (yj < scanY && yi >= scanY)) {
        nodes.push(xi + ((scanY - yi) / (yj - yi)) * (xj - xi));
      }
      j = i;
    }
    nodes.sort((a, b) => a - b);
    for (let i = 0; i + 1 < nodes.length; i += 2) {
      const x0 = Math.max(0, Math.floor(nodes[i]));
      const x1 = Math.min(SS_W - 1, Math.ceil(nodes[i + 1]));
      for (let x = x0; x <= x1; x++) {
        const idx = (y * SS_W + x) * 4;
        buf[idx] = rgb[0];
        buf[idx + 1] = rgb[1];
        buf[idx + 2] = rgb[2];
        buf[idx + 3] = 255;
      }
    }
  }
}

function strokeRingCoastline(
  buf: Uint8Array,
  pts: Array<[number, number]>,
  alpha = 0.38
): void {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
    for (let s = 0; s <= steps; s++) {
      const px = Math.round(x0 + (dx * s) / steps);
      const py = Math.round(y0 + (dy * s) / steps);
      if (px < 0 || px >= SS_W || py < 0 || py >= SS_H) continue;
      const idx = (py * SS_W + px) * 4;
      buf[idx] = Math.round(buf[idx] * (1 - alpha) + 12 * alpha);
      buf[idx + 1] = Math.round(buf[idx + 1] * (1 - alpha) + 16 * alpha);
      buf[idx + 2] = Math.round(buf[idx + 2] * (1 - alpha) + 22 * alpha);
    }
  }
}

function downsample2x(src: Uint8Array): Uint8Array {
  const dst = new Uint8Array(OUT_W * OUT_H * 4);
  for (let y = 0; y < OUT_H; y++) {
    for (let x = 0; x < OUT_W; x++) {
      const sx = x * 2;
      const sy = y * 2;
      const i00 = (sy * SS_W + sx) * 4;
      const i10 = (sy * SS_W + sx + 1) * 4;
      const i01 = ((sy + 1) * SS_W + sx) * 4;
      const i11 = ((sy + 1) * SS_W + sx + 1) * 4;
      const di = (y * OUT_W + x) * 4;
      dst[di] = (src[i00] + src[i10] + src[i01] + src[i11]) >> 2;
      dst[di + 1] = (src[i00 + 1] + src[i10 + 1] + src[i01 + 1] + src[i11 + 1]) >> 2;
      dst[di + 2] = (src[i00 + 2] + src[i10 + 2] + src[i01 + 2] + src[i11 + 2]) >> 2;
      dst[di + 3] = 255;
    }
  }
  return dst;
}

function cloneForTransform(base: InitialWorldBundle): InitialWorldBundle {
  const nations: Record<string, Nation> = {};
  for (const [id, n] of Object.entries(base.nations)) {
    nations[id] = { ...n, unlockedTechs: [...n.unlockedTechs] };
  }
  const territories: Record<string, Territory> = {};
  for (const [id, t] of Object.entries(base.territories)) {
    territories[id] = {
      ...t,
      buildings: { ...t.buildings },
      neighbors: [...t.neighbors],
    };
  }
  return {
    ...base,
    nations,
    territories,
    relations: { ...base.relations },
    features: [...base.features],
  };
}

function main() {
  const outDir = path.resolve(process.cwd(), 'src/assets/images');
  fs.mkdirSync(outDir, { recursive: true });

  const base = initializeWorld2026('STANDARD_2026');
  const projection = geoEquirectangular()
    .scale((SS_W / (2 * Math.PI)) * 1.06)
    .translate([SS_W / 2, SS_H / 2 + 52]);
  const projFn = (pt: [number, number]) => projection(pt);

  // Pre-project all polygon rings once
  const projectedFeatures = base.features.map((feat) => {
    const rings = extractRings(feat.geometry as GeoJsonObject)
      .map((r) => projectRingSafe(r, projFn))
      .filter((r): r is Array<[number, number]> => Boolean(r));
    return {
      id: feat.id,
      isCoastal: Boolean(base.territories[feat.id]?.isCoastal),
      rings,
    };
  });

  const oceanTemplate = new Uint8Array(SS_W * SS_H * 4);
  drawOceanAndGrid(oceanTemplate);

  for (const { modeId, file } of MODES) {
    const t0 = Date.now();
    const entry = SCENARIO_PIPELINE_REGISTRY[modeId];
    const world = entry?.transform ? entry.transform(cloneForTransform(base)) : base;
    const ssBuf = new Uint8Array(oceanTemplate);

    for (const pf of projectedFeatures) {
      const terr = world.territories[pf.id];
      const owner = terr ? world.nations[terr.ownerId] : undefined;
      const rgb = hexToRgb(owner?.color || '#4a5568');
      for (const ring of pf.rings) {
        fillPolygonScanline(ssBuf, ring, rgb);
      }
    }

    // Subtle coastline contour pass
    for (const pf of projectedFeatures) {
      if (!pf.isCoastal) continue;
      for (const ring of pf.rings) {
        strokeRingCoastline(ssBuf, ring, 0.42);
      }
    }

    const downsampled = downsample2x(ssBuf);
    const png = encodePngRgba(OUT_W, OUT_H, downsampled);
    const outPath = path.join(outDir, file);
    fs.writeFileSync(outPath, png);
    console.log(`Generated ${file} (${png.length} bytes) in ${Date.now() - t0}ms`);
  }
}

main();
