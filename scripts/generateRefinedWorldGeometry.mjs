/**
 * Generates `src/data/json/refinedWorldGeometry.json` from the Natural Earth data shipped in
 * `world-atlas` (10m / 50m / 110m). The runtime world builder only loads 110m; this script extracts
 * the few high-resolution pieces that matter for the "Dünya Haritası Düzeltmeleri" (v1.7.0):
 *
 *  1. Türkiye (792): 10m coastline (Bosphorus, Marmara, Dardanelles, Gelibolu, Hatay/İskenderun,
 *     Çeşme, Bodrum/Datça) while every LAND border vertex is kept exactly on the 110m arcs shared with
 *     Greece/Bulgaria/Georgia/Armenia/Iran/Iraq/Syria, so cross-border province adjacency never breaks.
 *     Gökçeada, Bozcaada, Marmara Adası and Avşa are attached as extra polygon rings.
 *  1b. Yunanistan (300): 10m mainland (Attika, Peloponez, Halkidiki, Epir) with the same 110m
 *     land-border lock against Albania/North Macedonia/Bulgaria/Türkiye, plus every 10m Aegean/Ionian
 *     island above ~10 km² (Eğriboz/Evia, Girit, Skiros, İkaria, Kalimnos, Santorini, Milos, Mikonos,
 *     Egina, Lefkada, İthaki, Kithira…). Islands that exist as their own territory (Midilli, Sakız,
 *     Rodos, Kiklad, Limni, Sisam, İstanköy) or that are appended by the island-attachment pass
 *     (Korfu, Naksos, Kefalonya, Zakintos, Taşoz, Semadirek, Kerpe) are excluded so no province is
 *     generated twice on the same land.
 *  2. Island rings attached onto their parent country geometry so island seeds that 110m forced to
 *     snap onto the mainland (Corfu, Naxos, Gotland, Saaremaa, Jeju, Zanzibar, Lombok, Biak, Nassau,
 *     Munda, Nosy Be, Ambon, Tarakan) land on their real islands.
 *  3. Crimea polygon (a separate 110m ring inside Russia/643) transferred to Ukraine/804, whose
 *     Sevastopol/Simferopol/Kerch seeds currently snap to Kherson.
 *  4. Real island rings for strategic islands (Aegean islands, Canary, Azores, Madeira, Faroe, Åland,
 *     Socotra, Andaman, Okinawa, Hawaii, Galápagos, Mauritius, Comoros) replacing hand-made ellipses.
 *
 * Usage: `node scripts/generateRefinedWorldGeometry.mjs`
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { feature, neighbors } from 'topojson-client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function loadCountriesWithTopo(resolution) {
  const topo = JSON.parse(
    fs.readFileSync(
      path.join(root, 'node_modules/world-atlas', `countries-${resolution}.json`),
      'utf8'
    )
  );
  const fc = feature(topo, topo.objects.countries);
  const map = new Map();
  const byIndex = [];
  fc.features.forEach((f, idx) => {
    const id = String(f.id || `90${idx}`).padStart(3, '0');
    map.set(id, f);
    byIndex.push({ id, f });
  });
  const nbIndices = neighbors(topo.objects.countries.geometries || []);
  const neighborMap = new Map();
  byIndex.forEach((entry, idx) => {
    neighborMap.set(
      entry.id,
      (nbIndices[idx] || []).map((nIdx) => byIndex[nIdx]?.id).filter(Boolean)
    );
  });
  return { map, neighborMap };
}

const { map: C10 } = loadCountriesWithTopo('10m');
const { map: C50 } = loadCountriesWithTopo('50m');
const { map: C110, neighborMap: NB110 } = loadCountriesWithTopo('110m');

/* ------------------------------------------------------------------ geometry helpers */
const roundPt = (p) => [
  Math.round(p[0] * 1e4) / 1e4,
  Math.round(p[1] * 1e4) / 1e4,
];

function outerRings(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return geometry.coordinates[0] ? [geometry.coordinates[0]] : [];
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.map((poly) => poly[0]).filter(Boolean);
  }
  return [];
}

function polygonsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return geometry.coordinates.length ? [geometry.coordinates] : [];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function ringArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(s) / 2;
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function distPointSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq > 1e-14 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + dx * t - px, ay + dy * t - py);
}

function minDistToRings(lon, lat, rings) {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0; i < ring.length - 1; i++) {
      const d = distPointSeg(lon, lat, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

/** Remove consecutive duplicates and drop the closing vertex (open sequence). */
function openRing(ring) {
  const pts = [];
  for (const p of ring) {
    const q = roundPt(p);
    const last = pts[pts.length - 1];
    if (!last || last[0] !== q[0] || last[1] !== q[1]) pts.push(q);
  }
  if (pts.length > 1) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) pts.pop();
  }
  return pts;
}

const closeRing = (pts) => [...pts.map(roundPt), roundPt(pts[0])];

/**
 * Replaces every LAND-BORDER stretch of a high-resolution ring with the 110m border vertices that are
 * shared with the neighbouring countries, keeping the detailed coastline everywhere else.
 */
function refineMainlandRing(hiRing, loRing, neighborLoRings, threshold = 0.3) {
  const hi = openRing(hiRing);
  const lo = openRing(loRing);
  const n = hi.length;
  if (n < 8 || lo.length < 8) return closeRing(hi);

  const isBorderHi = hi.map((p) => minDistToRings(p[0], p[1], neighborLoRings) < threshold);
  // Fill tiny gaps (coastal inlets/river meanders along a land border) so each border is one run.
  for (let i = 0; i < n; i++) {
    if (isBorderHi[i]) continue;
    const prev = isBorderHi[(i - 1 + n) % n];
    const next = isBorderHi[(i + 1) % n];
    if (prev && next) isBorderHi[i] = true;
  }

  const loBorder = lo
    .map((p, i) => ({ p, i, border: minDistToRings(p[0], p[1], neighborLoRings) < threshold }))
    .filter((x) => x.border);
  if (loBorder.length < 2 || !isBorderHi.some(Boolean)) return closeRing(hi);

  // Assign every 110m border vertex to its nearest high-res vertex index.
  const loAssigned = loBorder.map((x) => {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const d = (hi[i][0] - x.p[0]) ** 2 + (hi[i][1] - x.p[1]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { ...x, hiIndex: best, hiDist: Math.sqrt(bestD) };
  });

  // Circular runs of border vertices in the high-res ring.
  const runs = [];
  if (isBorderHi.every(Boolean)) return closeRing(loBorder.map((x) => x.p).sort((a, b) => lo.indexOf(a) - lo.indexOf(b)));
  const visited = new Array(n).fill(false);
  for (let start = 0; start < n; start++) {
    if (!isBorderHi[start] || visited[start]) continue;
    let s = start;
    while (isBorderHi[(s - 1 + n) % n] && !visited[(s - 1 + n) % n]) s = (s - 1 + n) % n;
    const run = [];
    let cur = s;
    while (isBorderHi[cur] && !visited[cur]) {
      visited[cur] = true;
      run.push(cur);
      cur = (cur + 1) % n;
    }
    runs.push(run);
  }

  const out = [];
  for (let i = 0; i < n; i++) {
    if (!isBorderHi[i]) {
      out.push(hi[i]);
      continue;
    }
    const run = runs.find((r) => r[0] === i);
    if (!run) continue; // interior of a run: emitted once at the run start
    const runStart = run[0];
    const runLen = run.length;
    const rel = (idx) => (idx - runStart + n) % n;
    const members = loAssigned
      .filter((x) => {
        const r = rel(x.hiIndex);
        // belong to this run (allow ±2 vertices of slack at the run ends)
        return r < runLen + 2 || r > n - 2;
      })
      .sort((a, b) => {
        const ra = rel(a.hiIndex);
        const rb = rel(b.hiIndex);
        const na = ra > n - 2 ? -1 : ra;
        const nb = rb > n - 2 ? -1 : rb;
        return na - nb;
      });
    if (members.length === 0) {
      out.push(hi[i]);
      continue;
    }
    for (const m of members) out.push(m.p);
  }
  return closeRing(out);
}

function polygonsWithArea(geometry) {
  return polygonsOf(geometry)
    .map((poly) => ({ ring: openRing(poly[0]), holes: poly.slice(1), area: ringArea(poly[0]) }))
    .sort((a, b) => b.area - a.area);
}

function bboxOf(ring) {
  return {
    minLon: Math.min(...ring.map((p) => p[0])),
    maxLon: Math.max(...ring.map((p) => p[0])),
    minLat: Math.min(...ring.map((p) => p[1])),
    maxLat: Math.max(...ring.map((p) => p[1])),
  };
}

function bboxOverlapArea(a, b) {
  const w = Math.max(0, Math.min(a.maxLon, b.maxLon) - Math.max(a.minLon, b.minLon));
  const h = Math.max(0, Math.min(a.maxLat, b.maxLat) - Math.max(a.minLat, b.minLat));
  return w * h;
}

/**
 * Refines every 110m polygon of a country with its matching high-resolution coastline ring (50m or
 * 10m) while strictly locking shared land-border vertices to its 110m topology neighbors.
 *
 * - `extraIslandMinArea`: minimum ring area (deg²) for additional islands that 110m merged/omitted.
 * - `extraIslandMinOverlap`: minimum bbox overlap (deg²) with the parent 110m ring.
 * - `extraIslandMaxDistance`: when set, an island is kept if its centre is within this many degrees of
 *   the parent ring (better than the bbox gate for archipelagos that spill outside the mainland bbox,
 *   e.g. Kythira/Rhodes/Kastellorizo for Greece).
 * - `excludePoints`: probe points (lon, lat) of islands that already exist as their own territory or
 *   are appended by the island-attachment pass; those rings are skipped so no land is owned twice.
 */
function refineCountryFromMap(countryId, sourceMap, opts = {}) {
  const {
    threshold = 0.28,
    extraIslandMinArea = 0.35,
    extraIslandMinOverlap = 0.05,
    extraIslandMaxDistance = null,
    excludePoints = [],
  } = opts;
  const f110 = C110.get(countryId);
  const fHi = sourceMap.get(countryId);
  if (!f110 || !fHi) return null;

  const nbIds = NB110.get(countryId) || [];
  const nbRings = nbIds.flatMap((id) => outerRings(C110.get(id)?.geometry));
  const polys110 = polygonsWithArea(f110.geometry);
  const polysHi = polygonsWithArea(fHi.geometry);
  const usedHi = new Set();
  const outRings = [];

  const isExcludedRing = (ring) => {
    if (excludePoints.length === 0) return false;
    const b = bboxOf(ring);
    const cx = (b.minLon + b.maxLon) / 2;
    const cy = (b.minLat + b.maxLat) / 2;
    const closed = closeRing(ring);
    return excludePoints.some(
      ([lon, lat]) =>
        pointInRing(lon, lat, closed) ||
        (Math.abs(cx - lon) < 0.1 && Math.abs(cy - lat) < 0.1)
    );
  };

  // Pass 1 — her 110m halkasını en iyi örtüşen yüksek çözünürlüklü halkayla eşleştir.
  // Bu adım ayrı olmak ZORUNDA: aksi halde ana kara geçişi, kendisine sonradan eşleşecek bir
  // "ek ada"yı (ör. Girit, Sicilya) önce tüketir ve o ülkenin 110m halkası kaba haliyle ikinci kez
  // çıktıya girer (aynı adayı iki kez kaplayan, üstüne düz kirişler çizen çift poligon).
  const matchedHi = polys110.map((p110) => {
    const b110 = bboxOf(p110.ring);
    let bestIdx = -1;
    let bestOverlap = 0;
    for (let j = 0; j < polysHi.length; j++) {
      if (usedHi.has(j)) continue;
      const ov = bboxOverlapArea(b110, bboxOf(polysHi[j].ring));
      if (ov > bestOverlap) {
        bestOverlap = ov;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0) usedHi.add(bestIdx);
    return bestIdx;
  });

  // Pass 2 — eşleşen halkaları incelt, sonra her 110m halkası için ek adaları topla.
  for (let k = 0; k < polys110.length; k++) {
    const p110 = polys110[k];
    const b110 = bboxOf(p110.ring);
    const bestIdx = matchedHi[k];
    if (bestIdx === -1) {
      outRings.push(closeRing(p110.ring));
      continue;
    }
    const pHi = polysHi[bestIdx];
    const hasLandNeighbor =
      nbRings.length > 0 &&
      p110.ring.some((pt) => minDistToRings(pt[0], pt[1], nbRings) < threshold + 0.08);
    const refined = hasLandNeighbor
      ? refineMainlandRing(closeRing(pHi.ring), closeRing(p110.ring), nbRings, threshold)
      : closeRing(pHi.ring);
    outRings.push(refined);

    // If 110m merged two major islands (e.g. Japan Honshu+Kyushu), keep all additional high-res
    // islands that fall inside this 110m ring's bounding box too.
    const parentRingClosed = closeRing(p110.ring);
    for (let j = 0; j < polysHi.length; j++) {
      if (usedHi.has(j)) continue;
      const cand = polysHi[j];
      if (cand.area < extraIslandMinArea) continue;
      const cb = bboxOf(cand.ring);
      const near = extraIslandMaxDistance != null
        ? minDistToRings(
            (cb.minLon + cb.maxLon) / 2,
            (cb.minLat + cb.maxLat) / 2,
            [parentRingClosed]
          ) <= extraIslandMaxDistance
        : bboxOverlapArea(b110, cb) > extraIslandMinOverlap;
      if (!near) continue;
      if (isExcludedRing(cand.ring)) continue;
      usedHi.add(j);
      outRings.push(closeRing(cand.ring));
    }
  }

  return outRings.length === 1
    ? { type: 'Polygon', coordinates: [outRings[0]] }
    : { type: 'MultiPolygon', coordinates: outRings.map((r) => [r]) };
}

const refineCountryWith50m = (countryId, threshold = 0.28) =>
  refineCountryFromMap(countryId, C50, { threshold });


/**
 * Finds the polygon (of `countryId`, or of one of the island's own Natural Earth feature ids) that
 * contains `pt`; falls back to the nearest ring within `maxSnap` degrees.
 */
function findIslandPolygon(countryMap, countryId, pt, maxSnap = 0.35, altCountryIds = []) {
  const f = [countryId, ...altCountryIds].map((id) => countryMap.get(id)).find(Boolean);
  if (!f) return null;
  const polys = polygonsWithArea(f.geometry);
  const hit = polys.find((p) => pointInRing(pt[0], pt[1], closeRing(p.ring)));
  if (hit) return { ring: closeRing(hit.ring), area: hit.area, snapped: false };
  let best = null;
  let bestD = Infinity;
  for (const p of polys) {
    const d = minDistToRings(pt[0], pt[1], [closeRing(p.ring)]);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best && bestD <= maxSnap) return { ring: closeRing(best.ring), area: best.area, snapped: true, snapDist: bestD };
  return null;
}

/* ------------------------------------------------------------------ 1. Türkiye (10m) & Key Coastal Countries (50m) */
const TURKEY_NEIGHBORS_110 = ['300', '100', '268', '051', '364', '368', '760'];
const turkey110 = C110.get('792');
const turkey10 = C10.get('792');
const neighborRings110 = TURKEY_NEIGHBORS_110.flatMap((id) => outerRings(C110.get(id)?.geometry));
const turkey110Polys = polygonsWithArea(turkey110.geometry); // [Anatolia, Thrace]
const turkey10Polys = polygonsWithArea(turkey10.geometry); // [Anatolia, Thrace, Bozcaada, Gökçeada, Marmara, Avşa...]

const turkeyAnatolia = refineMainlandRing(
  closeRing(turkey10Polys[0].ring),
  closeRing(turkey110Polys[0].ring),
  neighborRings110
);
const turkeyThrace = refineMainlandRing(
  closeRing(turkey10Polys[1].ring),
  closeRing(turkey110Polys[1].ring),
  neighborRings110
);
const turkeyIslands = turkey10Polys.slice(2).filter((p) => p.area >= 0.002).map((p) => closeRing(p.ring));

const turkeyGeometry = {
  type: 'MultiPolygon',
  coordinates: [turkeyAnatolia, turkeyThrace, ...turkeyIslands].map((ring) => [ring]),
};

const countryGeometries = { '792': turkeyGeometry };

// Refine major jagged 110m coastlines (Egypt/Sinai/Red Sea, Mediterranean, Europe, Arabian Peninsula, East Asia)
// while keeping every shared 110m land-border arc locked so cross-border adjacency never breaks!
const COASTAL_50M_COUNTRIES = [
  '818', // Egypt (fixes jagged Sinai / Gulf of Suez / Red Sea coastline!)
  '380', // Italy (Calabria, Apulia, Sicily, Sardinia)
  '724', // Spain
  '620', // Portugal
  '826', // United Kingdom
  '372', // Ireland
  '208', // Denmark (Jutland, Zealand)
  '682', // Saudi Arabia (Red Sea & Persian Gulf)
  '887', // Yemen
  '512', // Oman
  '364', // Iran (Persian Gulf & Caspian)
  '788', // Tunisia
  '392', // Japan
  '410', // South Korea
];

for (const cid of COASTAL_50M_COUNTRIES) {
  const refined = refineCountryWith50m(cid);
  if (refined) {
    countryGeometries[cid] = refined;
  }
}

/* ------------------------------------------------------------------ 2. Island attachments (snapped island seeds + missing real islands) */
/** Natural Earth treats some islands as their own feature (Faroe = 234, Åland = 248). */
const ISLAND_FEATURE_ALIASES = { '208_TOR': ['234', '208'], '246_MHQ': ['248', '246'] };

const ISLAND_ATTACHMENTS = [
  // Core island seeds that 110m omitted
  { countryId: '300', point: [19.85, 39.6], label: 'Korfu (300_CFU)' },
  { countryId: '300', point: [25.38, 37.1], label: 'Naxos (300_SYR2)' },
  { countryId: '752', point: [18.45, 57.45], label: 'Gotland (752_VIS)' },
  { countryId: '233', point: [22.6, 58.3], label: 'Saaremaa (233_KRS3)' },
  { countryId: '410', point: [126.55, 33.38], label: 'Jeju (410_JEJ)' },
  { countryId: '834', point: [39.25, -6.2], label: 'Zanzibar (834_ZNZ)' },
  { countryId: '360', point: [116.3, -8.5], label: 'Lombok (360_MTR)' },
  { countryId: '360', point: [136.02, -1.15], label: 'Biak (360_BIK)' },
  { countryId: '044', point: [-77.37, 25.03], label: 'New Providence / Nassau (044_NAS)' },
  { countryId: '090', point: [157.5, -8.35], label: 'New Georgia / Munda (090_MUA)' },
  { countryId: '450', point: [48.27, -13.32], label: 'Nosy Be (450_NOS)' },
  { countryId: '360', point: [128.18, -3.68], label: 'Ambon (360_AMQ)' },
  { countryId: '360', point: [117.63, 3.3], label: 'Tarakan (360_TRK2)' },
  // Major missing Mediterranean, European, Middle Eastern & Asian real islands
  { countryId: '300', point: [20.58, 38.25], label: 'Kefalonia (300)' },
  { countryId: '300', point: [20.78, 37.78], label: 'Zakynthos (300)' },
  { countryId: '300', point: [24.65, 40.68], label: 'Taşoz / Thassos (300)' },
  { countryId: '300', point: [25.58, 40.46], label: 'Semadirek / Samothrace (300)' },
  { countryId: '300', point: [27.14, 35.58], label: 'Kerpe / Karpathos (300)' },
  { countryId: '724', point: [4.08, 39.96], label: 'Menorca (724)' },
  { countryId: '724', point: [1.42, 38.98], label: 'Ibiza (724)' },
  { countryId: '724', point: [-15.58, 27.95], label: 'Gran Canaria (724)' },
  { countryId: '724', point: [-14.02, 28.42], label: 'Fuerteventura (724)' },
  { countryId: '724', point: [-13.62, 29.04], label: 'Lanzarote (724)' },
  { countryId: '380', point: [10.28, 42.78], label: 'Elba (380)' },
  { countryId: '191', point: [14.6, 45.08], label: 'Krk (191)' },
  { countryId: '191', point: [16.65, 43.32], label: 'Brač (191)' },
  { countryId: '191', point: [16.68, 43.15], label: 'Hvar (191)' },
  { countryId: '826', point: [-1.3, 50.67], label: 'Isle of Wight (826)' },
  { countryId: '826', point: [-6.25, 57.3], label: 'Isle of Skye (826)' },
  { countryId: '826', point: [-6.65, 58.15], label: 'Lewis & Harris (826)' },
  { countryId: '826', point: [-3.05, 59.0], label: 'Orkney (826)' },
  { countryId: '826', point: [-1.25, 60.35], label: 'Shetland (826)' },
  { countryId: '208', point: [10.4, 55.35], label: 'Funen / Fyn (208)' },
  { countryId: '208', point: [14.92, 55.13], label: 'Bornholm (208)' },
  { countryId: '752', point: [16.65, 56.75], label: 'Öland (752)' },
  { countryId: '233', point: [22.62, 58.92], label: 'Hiiumaa (233)' },
  { countryId: '788', point: [10.88, 33.78], label: 'Cerbe / Djerba (788)' },
  { countryId: '364', point: [55.9, 26.82], label: 'Keşm / Qeshm (364)' },
  { countryId: '392', point: [138.38, 38.05], label: 'Sado (392)' },
  { countryId: '392', point: [129.32, 34.4], label: 'Tsuşima / Tsushima (392)' },
  { countryId: '392', point: [134.85, 34.38], label: 'Awaji (392)' },
];

const islandRingsByCountry = {};
for (const att of ISLAND_ATTACHMENTS) {
  // 10m önce denenir: Ege/Adriyatik adalarının gerçek kıyı çizgisi 50m'de fazla yuvarlatılmış.
  const found =
    findIslandPolygon(C10, att.countryId, att.point) ??
    findIslandPolygon(C50, att.countryId, att.point);
  if (!found) {
    console.warn(`! island not found for ${att.label}`);
    continue;
  }
  if (found.snapped) console.warn(`  ~ ${att.label}: seed ${found.snapDist.toFixed(3)}° off the ring, snapped`);
  (islandRingsByCountry[att.countryId] ||= []).push({ label: att.label, ring: found.ring });
}

/* ------------------------------------------------------------------ 3. Crimea transfer 643 -> 804 */
const russia110 = C110.get('643');
const crimea = polygonsWithArea(russia110.geometry).find((p) => {
  const b = bboxOf(p.ring);
  return b.minLon > 31 && b.maxLon < 37.2 && b.minLat > 43.5 && b.maxLat < 47 && p.area < 10;
});
if (!crimea) throw new Error('Crimea polygon not found inside 110m Russia');
const crimeaRing = closeRing(crimea.ring);

/* ------------------------------------------------------------------ 4. Strategic island real rings */
const STRATEGIC_ISLAND_LOOKUPS = [
  { id: '300_LES', countryId: '300', point: [26.25, 39.2], label: 'Midilli (Lesbos)' },
  { id: '300_CHI', countryId: '300', point: [26.0, 38.4], label: 'Sakız (Chios)' },
  { id: '300_RHO', countryId: '300', point: [28.05, 36.25], label: 'Rodos' },
  { id: '300_CYC', countryId: '300', point: [25.17, 37.06], label: 'Kiklad (Paros)' },
  { id: '300_LMN', countryId: '300', point: [25.2, 39.9], label: 'Limni (Lemnos)' },
  { id: '300_SAM', countryId: '300', point: [26.85, 37.78], label: 'Sisam (Samos)' },
  { id: '300_KOS', countryId: '300', point: [27.22, 36.88], label: 'İstanköy (Kos)' },
  { id: '724_TFN', countryId: '724', point: [-16.6, 28.3], label: 'Kanarya (Tenerife)' },
  { id: '620_PDL', countryId: '620', point: [-25.5, 37.77], label: 'Azorlar (São Miguel)' },
  { id: '620_FNC', countryId: '620', point: [-16.95, 32.75], label: 'Madeira' },
  { id: '208_TOR', countryId: '208', point: [-6.95, 62.12], label: 'Faroe (Streymoy)' },
  { id: '246_MHQ', countryId: '246', point: [20.0, 60.25], label: 'Åland (Fasta Åland)' },
  { id: '887_SCT', countryId: '887', point: [53.95, 12.5], label: 'Sokotra' },
  { id: '356_IXZ', countryId: '356', point: [92.65, 11.6], label: 'Andaman (South Andaman)' },
  { id: '392_OKI', countryId: '392', point: [127.75, 26.4], label: 'Okinawa' },
  { id: '218_GPS', countryId: '218', point: [-91.0, -0.5], label: 'Galapagos (Isabela)' },
  { id: '480', countryId: '480', point: [57.55, -20.25], label: 'Mauritius' },
  { id: '174', countryId: '174', point: [43.3, -11.65], label: 'Komorlar (Grande Comore)' },
  { id: '470', countryId: '470', point: [14.45, 35.9], label: 'Malta' },
  { id: '292', countryId: '292', point: [-5.35, 36.13], label: 'Cebelitarık' },
  { id: '724_PMI', countryId: '724', point: [2.95, 39.6], label: 'Palma (Mallorca)' },
];
const strategicIslandRings = {};
for (const s of STRATEGIC_ISLAND_LOOKUPS) {
  const aliases = ISLAND_FEATURE_ALIASES[s.id] ?? [s.countryId];
  const found =
    findIslandPolygon(C10, aliases[0], s.point, 0.35, aliases.slice(1)) ??
    findIslandPolygon(C50, aliases[0], s.point, 0.35, aliases.slice(1));
  if (!found) {
    console.warn(`! strategic island ring not found for ${s.label} (${s.id})`);
    continue;
  }
  if (found.snapped) console.warn(`  ~ ${s.label}: lookup point ${found.snapDist.toFixed(3)}° off the ring`);
  strategicIslandRings[s.id] = found.ring;
}

/* ------------------------------------------------------------------ 1b. Yunanistan (300) — 10m
 * Nedeni: 110m verisinde Yunanistan yalnızca 2 halka / 54 köşe noktasıdır; Atina-Sparta-Peloponez
 * hattı köşeli görünür ve Eğriboz (Evia) dahil Ege adalarının tamamı yoktur. 10m veride 74 halka /
 * ~6.000 nokta vardır. Kara sınırları (Arnavutluk, Kuzey Makedonya, Bulgaristan, Türkiye) 110m
 * yaylarına kilitlenir; böylece Türkiye'nin v1.7.0 yamasıyla paylaşılan sınır birebir aynı kalır.
 * Kendi bölgesi olan adalar (Midilli, Sakız, Rodos, Kiklad, Limni, Sisam, İstanköy) ve ada-ekleme
 * geçişinin ayrıca eklediği adalar (Korfu, Naksos, Kefalonya, Zakintos, Taşoz, Semadirek, Kerpe)
 * hariç tutulur ki aynı toprak iki kez sahiplenilmesin.
 */
const GREECE_NEIGHBORS_110 = ['008', '100', '807', '792'];
const GREECE_SEPARATE_ISLAND_POINTS = [
  ...STRATEGIC_ISLAND_LOOKUPS.filter((s) => s.countryId === '300').map((s) => s.point),
  ...ISLAND_ATTACHMENTS.filter((a) => a.countryId === '300').map((a) => a.point),
];
const greeceGeometry = refineCountryFromMap('300', C10, {
  threshold: 0.3,
  extraIslandMinArea: 0.0012, // ~10 km²: Santorini, Milos, Mikonos, Egina, İthaki… dahil
  extraIslandMaxDistance: 8, // Girit/Kythira/Rodos/Kastellorizo anakara kutusunun dışına taşar
  excludePoints: GREECE_SEPARATE_ISLAND_POINTS,
});
if (!greeceGeometry) throw new Error('Yunanistan (300) 10m geometrisi üretilemedi');
countryGeometries['300'] = greeceGeometry;

/* ------------------------------------------------------------------ output */
const output = {
  generatedFrom: 'world-atlas@2 (Natural Earth 10m/50m/110m)',
  turkeyNeighbors110: TURKEY_NEIGHBORS_110,
  countryGeometries,
  islandRingsByCountry,
  crimeaTransfer: { fromCountryId: '643', toCountryId: '804', ring: crimeaRing },
  strategicIslandRings,
};

const outPath = path.join(root, 'src/data/json/refinedWorldGeometry.json');
fs.writeFileSync(outPath, JSON.stringify(output));
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`Refined countries: ${Object.keys(countryGeometries).length} (${Object.keys(countryGeometries).join(', ')})`);
console.log(`Turkey: Anatolia ${openRing(turkeyAnatolia).length} pts, Thrace ${openRing(turkeyThrace).length} pts, ${turkeyIslands.length} islands`);
const greeceRings = greeceGeometry.coordinates;
console.log(
  `Greece (300): ${greeceRings.length} rings, ${greeceRings.reduce((s, r) => s + r[0].length, 0)} pts, ` +
    `${greeceRings.length} islands+mainland (excluded separate-territory islands: ${GREECE_SEPARATE_ISLAND_POINTS.length})`
);
console.log(`Island attachments: ${Object.values(islandRingsByCountry).flat().length}`);
console.log(`Strategic island rings: ${Object.keys(strategicIslandRings).length}`);
console.log(`Crimea ring: ${openRing(crimeaRing).length} pts`);
console.log(`Wrote ${path.relative(root, outPath)} (${kb} KB)`);
