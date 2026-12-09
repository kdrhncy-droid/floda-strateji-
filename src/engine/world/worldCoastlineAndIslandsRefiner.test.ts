import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from '../worldBuilder';
import { isPointInGeometry, extractOuterRingBBoxes } from './worldGeometryHelpers';
import { groupCoastScanEdges } from './coastalGeography';
import { getStrategicIslandRealRing } from './worldCoastlineAndIslandsRefiner';
import { geoNaturalEarth1 } from 'd3-geo';
import { OCEAN_AND_SEA_LABELS, selectNonOverlappingSeaLabels } from '../../map/oceanCartographyRenderer';

/**
 * v1.7.0 "Dünya Haritası Düzeltmeleri": Türkiye kıyıları (10m Natural Earth), Ege adaları ve
 * eksik stratejik adalar gerçek poligon halkalarıyla haritaya işlenir; kıyı sınıflandırması
 * yüksek çözünürlüklü halkalarda da doğru çalışır.
 */

const ownerAt = (
  world: ReturnType<typeof initializeWorld2026>,
  lon: number,
  lat: number
): string | null => {
  for (const feat of world.features) {
    if (!world.territories[feat.id]) continue;
    if (isPointInGeometry(feat.geometry, lon, lat)) return feat.id;
  }
  return null;
};

test('v1.7.0 refined Türkiye coastline: straits stay open and Marmara/Aegean islands belong to Turkish provinces', () => {
  const world = initializeWorld2026('STANDARD_2026');

  // Türkiye keeps exactly its 81 provinces (Gökçeada/Bozcaada are extra rings, not new seeds).
  const turkishProvinceIds = Object.keys(world.territories).filter((id) => id.startsWith('792'));
  assert.equal(turkishProvinceIds.length, 81, 'Türkiye should still have 81 provinces');

  // Çanakkale (792_GLB) is a multi-part province: mainland + Gökçeada + Bozcaada.
  assert.equal(ownerAt(world, 25.84, 40.17), '792_GLB', 'Gökçeada should belong to Çanakkale');
  assert.equal(ownerAt(world, 26.03, 39.82), '792_GLB', 'Bozcaada should belong to Çanakkale');
  const canakkaleParts = extractOuterRingBBoxes(
    world.features.find((f) => f.id === '792_GLB')!.geometry
  );
  assert.equal(canakkaleParts.length, 4, 'Çanakkale should have Biga + Gelibolu + Gökçeada + Bozcaada');

  // Marmara Adası belongs to Tekirdağ (792_TKD), İstanbul spans both Bosphorus shores.
  assert.equal(ownerAt(world, 27.63, 40.62), '792_TKD', 'Marmara Adası should belong to Tekirdağ');
  assert.equal(ownerAt(world, 28.97, 41.02), '792_IST', 'Avrupa yakası should belong to İstanbul');
  assert.equal(ownerAt(world, 29.03, 41.0), '792_IST', 'Anadolu yakası should belong to İstanbul');

  // Çanakkale Boğazı and the open Marmara are water, not land.
  assert.equal(ownerAt(world, 26.42, 40.22), null, 'Dardanelles must be water');
  assert.equal(ownerAt(world, 27.6, 40.45), null, 'Open Marmara must be water');
  assert.equal(ownerAt(world, 29.07, 41.1), null, 'Bosphorus channel must be water');

  // The refined coastline is detailed (10m) instead of the 53-vertex 110m outline.
  const ankaraParts = extractOuterRingBBoxes(
    world.features.find((f) => f.id === '792')!.geometry
  );
  assert.ok(ankaraParts.length >= 1);
  const turkishRingPoints = world.features
    .filter((f) => String(f.id).startsWith('792'))
    .reduce((sum, f) => sum + extractOuterRingBBoxes(f.geometry).reduce((s, b) => s + b.ring.length, 0), 0);
  assert.ok(turkishRingPoints > 2500, `Refined Türkiye should carry 10m detail, got ${turkishRingPoints} ring points`);
});

test('v1.7.0 island attachments: Ege adaları and snapped island seeds lie inside their own polygons', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const expectations: [string, string, number, number][] = [
    ['300_LES', 'Midilli', 26.1, 39.25],
    ['300_CHI', 'Sakız', 26.0, 38.4],
    ['300_RHO', 'Rodos', 28.0, 36.2],
    ['300_CFU', 'Korfu', 19.9, 39.6],
    ['300_CRT', 'Girit', 25.0, 35.2],
    ['410_JEJ', 'Jeju', 126.55, 33.4],
    ['834_ZNZ', 'Zangibar', 39.25, -6.1],
    ['752_VIS', 'Gotland', 18.3, 57.4],
    ['804_SVP', 'Akyar', 33.5, 44.6],
  ];
  for (const [id, name, lon, lat] of expectations) {
    assert.ok(world.territories[id], `${id} (${name}) should exist`);
    assert.equal(ownerAt(world, lon, lat), id, `${name} probe point should be inside ${id}`);
  }

  // Every territory centroid must fall inside its own polygon (labels/units never spawn in the sea).
  const outside = Object.values(world.territories).filter((t) => {
    const feat = world.features.find((f) => f.id === t.id);
    return !feat || !isPointInGeometry(feat.geometry, t.centroid[0], t.centroid[1]);
  });
  assert.deepEqual(outside.map((t) => t.id), [], 'all centroids must lie inside their own polygon');

  // Every province is connected to the graph.
  const lonely = Object.values(world.territories).filter((t) => t.neighbors.length === 0);
  assert.deepEqual(lonely.map((t) => t.id), [], 'every territory needs at least one neighbor');
});

test('v1.7.0 missing strategic islands are injected with real coastlines, owners and maritime links', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const expectations: Record<string, string> = {
    '300_LMN': '300', // Limnos
    '300_SAM': '300', // Sisam
    '300_KOS': '300', // İstanköy
    '300_CYC': '300', // Kiklad (Paros)
    '724_TFN': '724', // Kanarya
    '620_PDL': '620', // Azorlar
    '620_FNC': '620', // Madeira
    '208_TOR': '208', // Faroe
    '246_MHQ': '246', // Åland
    '887_SCT': '887', // Sokotra
    '356_IXZ': '356', // Andaman
    '392_OKI': '392', // Okinawa
    '218_GPS': '218', // Galapagos
    '462': '462:ellipse', // Maldivler (new nation, atoll drawn as ellipse)
    '480': '480', // Mauritius (new nation)
    '174': '174', // Komorlar (new nation)
  };
  for (const [id, spec] of Object.entries(expectations)) {
    const [ownerId, mode] = spec.split(':');
    const t = world.territories[id];
    assert.ok(t, `${id} should be injected`);
    assert.equal(t.ownerId, ownerId, `${id} owner`);
    assert.ok(t.neighbors.length >= 3, `${id} needs maritime links (got ${t.neighbors.length})`);
    assert.equal(t.isCoastal, true, `${id} must be coastal`);
    const ring = getStrategicIslandRealRing(id);
    if (mode === 'ellipse') {
      assert.equal(ring, undefined, `${id} has no Natural Earth ring and falls back to the ellipse`);
      continue;
    }
    assert.ok(ring, `${id} should have a real coastline ring`);
    assert.ok(ring!.length >= 10, `${id} real ring should be detailed`);
    const feat = world.features.find((f) => f.id === id)!;
    const boxes = extractOuterRingBBoxes(feat.geometry);
    assert.equal(boxes.length, 1);
    assert.ok(
      Math.abs(boxes[0].ring.length - ring!.length) <= 2,
      `${id} should render the real ring, not an ellipse (${boxes[0].ring.length} vs ${ring!.length})`
    );
  }
  assert.ok(world.nations['462'] && world.nations['480'] && world.nations['174'], 'island nations exist');
  // The current dense 3,700-band world has 3,702 features, including the strategic islands.
  assert.equal(world.features.length, 3702);
});

test('v1.7.0 coastal classification stays correct on refined 10m coastlines (Trabzon, Rize, Giresun…)', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const coastal = [
    '792_IST', '792_TKD', '792_GLB', '792_BUR', '792_KOC', '792_SAK', '792_DUZ',
    '792_ZNG', '792_SNP', '792_SAM', '792_ORD', '792_GIR', '792_TRB', '792_RIZ',
    '792_IZM', '792_AYD', '792_MUG', '792_ANT', '792_MER', '792_ADA', '792_HTY',
  ];
  const inland = ['792', '792_KNY', '792_ERZ', '792_KUT', '792_AFY', '792_KMR', '792_KRS'];
  for (const id of coastal) {
    assert.equal(world.territories[id]?.isCoastal, true, `${id} should be coastal`);
  }
  for (const id of inland) {
    assert.equal(world.territories[id]?.isCoastal, false, `${id} should be inland`);
  }
});

test('groupCoastScanEdges merges detailed straight coasts into chords and leaves coarse 110m rings alone', () => {
  // A 0.7° coast drawn with twenty 0.035° edges between two long land borders.
  const detailed: [number, number][] = [];
  for (let i = 0; i <= 20; i++) detailed.push([39.74 + i * 0.034, 41.0 + (i % 2) * 0.004]);
  detailed.push([40.9, 40.4], [39.8, 40.4], detailed[0]);
  const grouped = groupCoastScanEdges(detailed);
  assert.ok(grouped, 'detailed ring should be grouped');
  const coastChord = grouped.find(
    (e) => Math.abs(e[0][0] - 39.74) < 1e-9 && Math.abs(e[1][0] - 40.42) < 0.05
  );
  assert.ok(coastChord, 'the whole straight coast should collapse into one chord');
  assert.ok(Math.hypot(coastChord[1][0] - coastChord[0][0], coastChord[1][1] - coastChord[0][1]) > 0.6);
  assert.ok(grouped.length <= 5, `expected a handful of chords, got ${grouped.length}`);

  // Coarse 110m-style ring: few short edges → scanned edge-by-edge (null).
  const coarse: [number, number][] = [
    [27.0, 40.0], [28.0, 40.0], [28.5, 41.0], [27.2, 41.2], [27.0, 40.0],
  ];
  assert.equal(groupCoastScanEdges(coarse), null);
});

test('v1.7.0 deniz bölge isimleri: every ocean/sea label sits strictly in open water with zero overlap', () => {
  const world = initializeWorld2026('STANDARD_2026');
  assert.ok(OCEAN_AND_SEA_LABELS.length >= 30, `expected curated sea name catalog, got ${OCEAN_AND_SEA_LABELS.length}`);
  const ids = new Set(OCEAN_AND_SEA_LABELS.map((l) => l.id));
  assert.equal(ids.size, OCEAN_AND_SEA_LABELS.length, 'sea label ids must be unique');
  for (const lbl of OCEAN_AND_SEA_LABELS) {
    assert.ok(['OCEAN', 'SEA', 'COASTAL'].includes(lbl.tier), `${lbl.id} tier`);
    const hit = ownerAt(world, lbl.coords[0], lbl.coords[1]);
    assert.equal(hit, null, `${lbl.name} label must be in water, but hits ${hit}`);
  }
  // Türkiye çevresindeki denizler: Ege, Marmara, Akdeniz, Karadeniz, Azak.
  const names = new Set(OCEAN_AND_SEA_LABELS.map((l) => l.name));
  for (const n of ['EGE DENİZİ', 'MARMARA DENİZİ', 'AKDENİZ', 'KARADENİZ', 'AZAK DENİZİ', 'LEVANT DENİZİ']) {
    assert.ok(names.has(n), `missing sea label ${n}`);
  }
  assert.equal(OCEAN_AND_SEA_LABELS.find((l) => l.id === 'sea_marmara')?.tier, 'COASTAL');
  assert.equal(OCEAN_AND_SEA_LABELS.find((l) => l.id === 'sea_azov')?.tier, 'COASTAL');

  // Verify zero bounding-box collisions across representative zoom levels
  const proj = geoNaturalEarth1().scale(220).translate([512, 320]);
  for (const zoomK of [1.0, 2.0, 2.5, 3.6, 5.5]) {
    const placed = selectNonOverlappingSeaLabels(OCEAN_AND_SEA_LABELS, proj, zoomK);
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i].box;
        const b = placed[j].box;
        const overlaps = !(a.maxX <= b.minX || a.minX >= b.maxX || a.maxY <= b.minY || a.minY >= b.maxY);
        assert.equal(overlaps, false, `${placed[i].label.id} and ${placed[j].label.id} overlap at zoom ${zoomK}`);
      }
    }
  }
});


test('Matadi is a reachable coastal port for the Congo estuary even under simplified map geometry', () => {
  const world = initializeWorld2026('WW2_1934');
  const matadi = world.territories['180_MAT3'];
  assert.equal(matadi.ownerId, '056');
  assert.equal(matadi.isCoastal, true);
  assert.ok(matadi.portAnchor, 'Matadi must have an offshore anchor');
  assert.ok(matadi.portAnchor[0] < matadi.centroid[0], 'anchor is toward the Atlantic');
  assert.equal(world.territories['180_KKW'].isCoastal, false, 'inland Kikwit remains inland');
});

test('Yunanistan 10m kıyı çizgisi: Attika/Peloponez keskinliği biter, Ege ve İyon adaları haritaya gelir', () => {
  const world = initializeWorld2026('STANDARD_2026');

  // 110m verisinde Yunanistan yalnızca 2 halka / 54 köşe noktasıydı ve Eğriboz (Evia) hiç yoktu.
  const greekRingPoints = world.features
    .filter((f) => String(f.id).startsWith('300'))
    .reduce(
      (sum, f) => sum + extractOuterRingBBoxes(f.geometry).reduce((s, b) => s + b.ring.length, 0),
      0
    );
  assert.ok(greekRingPoints > 4000, `Yunanistan 10m detayı taşımalı, ${greekRingPoints} köşe bulundu`);

  // Anakara ve 110m'in tamamen düşürdüğü adalar artık Yunan eyaletlerinin içinde.
  const landProbes: [string, number, number][] = [
    ['Atina', 23.72, 37.98],
    ['Sparta', 22.43, 37.07],
    ['Selanik', 22.94, 40.64],
    ['Eğriboz / Evia', 24.0, 38.4],
    ['Skiros', 24.57, 38.87],
    ['Santorini (Thera)', 25.44, 36.36],
    ['Milos', 24.44, 36.7],
    ['Mikonos', 25.34, 37.44],
    ['İkaria', 26.15, 37.6],
    ['Kalimnos', 26.99, 37.0],
    ['Kithira', 23.0, 36.28],
    ['Lefkada', 20.66, 38.75],
  ];
  for (const [name, lon, lat] of landProbes) {
    const owner = ownerAt(world, lon, lat);
    assert.ok(owner && owner.startsWith('300'), `${name} bir Yunan eyaletine ait olmalı, bulunan: ${owner}`);
  }

  // Kendi bölgesi olan adalar iki kez sahiplenilmez: ada-ekleme/stratejik ada bölgeleri kendi toprağında kalır.
  const separateIslands: [string, string, number, number][] = [
    ['Midilli', '300_LES', 26.1, 39.25],
    ['Sakız', '300_CHI', 26.0, 38.4],
    ['Rodos', '300_RHO', 28.0, 36.2],
    ['Kiklad (Paros)', '300_CYC', 25.17, 37.06],
    ['Korfu', '300_CFU', 19.9, 39.6],
  ];
  for (const [name, id, lon, lat] of separateIslands) {
    assert.equal(ownerAt(world, lon, lat), id, `${name} yalnız ${id} bölgesine ait olmalı`);
  }

  // Adalar eklenirken deniz deniz kalır: açık Ege ve Girit'in güneyi.
  assert.equal(ownerAt(world, 25.0, 38.6), null, 'açık Ege su olmalı');
  assert.equal(ownerAt(world, 25.0, 34.7), null, 'Girit güneyi su olmalı');
});
