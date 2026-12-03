/**
 * Generates `src/data/json/refinedWorldGeometry.json` from the Natural Earth data shipped in
 * `world-atlas` (10m / 50m / 110m). The runtime world builder only loads 110m; this script extracts
 * the few high-resolution pieces that matter for the "Dünya Haritası Düzeltmeleri" (v1.7.0):
 *
 *  1. Türkiye (792): 10m coastline (Bosphorus, Marmara, Dardanelles, Gelibolu, Hatay/İskenderun,
 *     Çeşme, Bodrum/Datça) while every LAND border vertex is kept exactly on the 110m arcs shared with
 *     Greece/Bulgaria/Georgia/Armenia/Iran/Iraq/Syria, so cross-border province adjacency never breaks.
 *     Gökçeada, Bozcaada, Marmara Adası and Avşa are attached as extra polygon rings.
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
import { feature } from 'topojson-client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function loadCountries(resolution) {
  const topo = JSON.parse(
    fs.readFileSync(
      path.join(root, 'node_modules/world-atlas', `countries-${resolution}.json`),
      'utf8'
    )
  );
  const fc = feature(topo, topo.objects.countries);
  const map = new Map();
  for (const f of fc.features) {
    map.set(String(f.id).padStart(3, '0'), f);
  }
  return map;
}

const C10 = loadCountries('10m');
const C50 = loadCountries('50m');
const C110 = loadCountries('110m');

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

function bboxOf(ring) {
  return {
    minLon: Math.min(...ring.map((p) => p[0])),
    maxLon: Math.max(...ring.map((p) => p[0])),
    minLat: Math.min(...ring.map((p) => p[1])),
    maxLat: Math.max(...ring.map((p) => p[1])),
  };
}

/* ------------------------------------------------------------------ 1. Türkiye */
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

/* ------------------------------------------------------------------ 2. Island attachments (snapped island seeds) */
/** Natural Earth treats some islands as their own feature (Faroe = 234, Åland = 248). */
const ISLAND_FEATURE_ALIASES = { '208_TOR': ['234', '208'], '246_MHQ': ['248', '246'] };

const ISLAND_ATTACHMENTS = [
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
];

const islandRingsByCountry = {};
for (const att of ISLAND_ATTACHMENTS) {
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

/* ------------------------------------------------------------------ output */
const output = {
  generatedFrom: 'world-atlas@2 (Natural Earth 10m/50m/110m)',
  turkeyNeighbors110: TURKEY_NEIGHBORS_110,
  countryGeometries: { '792': turkeyGeometry },
  islandRingsByCountry,
  crimeaTransfer: { fromCountryId: '643', toCountryId: '804', ring: crimeaRing },
  strategicIslandRings,
};

const outPath = path.join(root, 'src/data/json/refinedWorldGeometry.json');
fs.writeFileSync(outPath, JSON.stringify(output));
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`Turkey: Anatolia ${openRing(turkeyAnatolia).length} pts, Thrace ${openRing(turkeyThrace).length} pts, ${turkeyIslands.length} islands (${turkeyIslands.map((r) => openRing(r).length).join('/')} pts)`);
console.log(`Island attachments: ${Object.values(islandRingsByCountry).flat().length}`);
console.log(`Strategic island rings: ${Object.keys(strategicIslandRings).length}`);
console.log(`Crimea ring: ${openRing(crimeaRing).length} pts`);
console.log(`Wrote ${path.relative(root, outPath)} (${kb} KB)`);
