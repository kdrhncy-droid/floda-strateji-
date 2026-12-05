/**
 * Headless cartography preview — renders the real world bundle to PNG **without a browser**.
 *
 * Neden: sandbox'ta Chromium indirilemiyor (cdn.playwright.dev / storage.googleapis.com kapalı) ve
 * Debian depolarına erişim yok, yani oyunun kendisi ekran görüntüsü alınamıyor. Bu betik aynı dünya
 * verisini (`initializeWorld2026`) ve aynı projeksiyonu (`geoNaturalEarth1`, oyunun
 * `getBaseProjectionScale` ölçeği) kullanarak eyalet sınırlarını Skia tabanlı `@napi-rs/canvas` ile
 * çizer. Harita geometrisi, ada kapsaması, kıyı detayı ve eyalet bölünmesi böylece gözle doğrulanır.
 *
 * Kurulum (yalnızca geliştirme): `npm i --no-save @napi-rs/canvas` — package.json'a yazılmaz.
 *
 * Kullanım:
 *   node --import tsx scripts/render-map-preview.ts                        # dünya
 *   node --import tsx scripts/render-map-preview.ts --bbox=19,34.5,28.5,41.5 --out=artifacts/previews/greece.png
 *   node --import tsx scripts/render-map-preview.ts --bbox=... --w=1600 --h=1200 --shade=province
 *   node --import tsx scripts/render-map-preview.ts --bbox=... --snow --snow-res=viewport --month=0
 *
 * `--shade=province` her eyaleti ayrı renge boyar (hangi eyaletin nereyi kapladığını gözle denetlemek için).
 * `--snow` bayrağı kış kar örtüsünü oyunun kendi alan fonksiyonuyla (`getSnowfallIntensityAtCoords`)
 * üstüne bindirir: `--snow-res=game` oyunun 480×240 dokusunu taklit eder, `--snow-res=viewport`
 * önerilen viewport-ölçekli üretimi gösterir; `--month` mevsimi seçer (0 = Ocak).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';
import { initializeWorld2026 } from '../src/engine/worldBuilder';
import {
  getSnowfallIntensityAtCoords,
} from '../src/map/snowEffectRenderer';

const featureAreaDeg2 = (geometry: Geometry): number => {
  // Kaba alan (derece²): büyük poligonlar önce çizilsin diye yaklaşık ağırlık yeterli.
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  let total = 0;
  for (const poly of polys) {
    const ring = poly[0] ?? [];
    let acc = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      acc += x1 * y2 - x2 * y1;
    }
    total += Math.abs(acc) / 2;
  }
  return total;
};

interface PreviewArgs {
  width: number;
  height: number;
  out: string;
  bbox: [number, number, number, number] | null;
  snow: boolean;
  month: number;
  shade: 'nation' | 'province';
  snowRes: 'game' | 'viewport';
}

function parseArgs(): PreviewArgs {
  const argv = process.argv.slice(2);
  const get = (key: string): string | null => {
    const hit = argv.find((a) => a.startsWith(`--${key}=`));
    return hit ? hit.slice(key.length + 3) : null;
  };
  const bboxRaw = get('bbox');
  const bbox = bboxRaw
    ? (bboxRaw.split(',').map(Number) as [number, number, number, number])
    : null;
  if (bbox && (bbox.length !== 4 || bbox.some((n) => !Number.isFinite(n)))) {
    throw new Error('--bbox dört sayı olmalı: minLon,minLat,maxLon,maxLat');
  }
  return {
    width: Number(get('w') ?? 1800),
    height: Number(get('h') ?? 900),
    out: get('out') ?? 'artifacts/previews/world.png',
    bbox,
    snow: argv.includes('--snow'),
    month: Number(get('month') ?? 0),
    shade: (get('shade') ?? 'nation') === 'province' ? 'province' : 'nation',
    snowRes: (get('snow-res') ?? 'game') === 'viewport' ? 'viewport' : 'game',
  };
}

function bboxFeature(bbox: [number, number, number, number]): Feature<Geometry> {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [
        // d3-geo küresel winding: dış halka saat yönünde olmalı, aksi halde bbox'un tersi
        // (tüm dünya) hesaplanır ve fitExtent yakınlaştırmaz.
        [
          [minLon, minLat],
          [minLon, maxLat],
          [maxLon, maxLat],
          [maxLon, minLat],
          [minLon, minLat],
        ],
      ],
    },
  };
}

function main(): void {
  const args = parseArgs();
  const world = initializeWorld2026('STANDARD_2026');
  const canvas = createCanvas(args.width, args.height);
  const ctx = canvas.getContext('2d');
  const asCtx = ctx as unknown as CanvasRenderingContext2D;

  const projection = geoNaturalEarth1();
  if (args.bbox) {
    projection.fitExtent(
      [
        [16, 16],
        [args.width - 16, args.height - 16],
      ],
      bboxFeature(args.bbox) as never
    );
  } else {
    const scale = Math.max(150, Math.min(args.width / 4.2, args.height / 2.35));
    projection.scale(scale).translate([args.width / 2, args.height / 2]);
  }

  // Okyanus + graticule
  ctx.fillStyle = '#0d2c47';
  ctx.fillRect(0, 0, args.width, args.height);
  const drawPath = geoPath(projection, asCtx);
  ctx.strokeStyle = 'rgba(120, 190, 235, 0.16)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  drawPath(geoGraticule10());
  ctx.stroke();

  // Eyalet dolguları (ülke rengi) + ince iç sınır
  const features = [...world.features].sort(
    (a, b) => featureAreaDeg2(b.geometry) - featureAreaDeg2(a.geometry)
  );
  for (const feature of features) {
    const territory = world.territories[feature.id];
    if (!territory) continue;
    const nation = world.nations[territory.ownerId];
    if (args.shade === 'province') {
      // Deterministic hue per province: gözle "hangi eyalet nereyi kaplıyor" kontrolü için.
      let hash = 0;
      for (let i = 0; i < feature.id.length; i++) hash = (hash * 31 + feature.id.charCodeAt(i)) % 360;
      ctx.fillStyle = `hsl(${hash}, 62%, ${38 + (hash % 3) * 9}%)`;
    } else {
      ctx.fillStyle = nation?.color ?? '#6b7280';
    }
    ctx.beginPath();
    drawPath(feature as never);
    ctx.fill();
  }

  // Sınırlar: önce koyu dış çizgi, sonra açık iç çizgi (oyunun 'mürekkep' görünümüne yakın)
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(12, 10, 8, 0.65)';
  ctx.lineWidth = 0.7;
  for (const feature of features) {
    if (!world.territories[feature.id]) continue;
    ctx.beginPath();
    drawPath(feature as never);
    ctx.stroke();
  }

  if (args.snow) {
    const monthTick = args.month * 30 + 15;
    if (args.snowRes === 'viewport') {
      // Önerilen çözüm: dokuyu dünya ekstresine değil görünür viewport'a, ekran pikseli başına
      // yaklaşık iki örnek düşecek şekilde üret (kamera zoom'undan bağımsız keskinlik).
      const step = 2;
      const w = Math.ceil(args.width / step);
      const h = Math.ceil(args.height / step);
      const viewCanvas = createCanvas(w, h);
      const vctx = viewCanvas.getContext('2d');
      const img = vctx.createImageData(w, h);
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const geo = projection.invert?.([px * step, py * step]);
          if (!geo) continue;
          const intensity = getSnowfallIntensityAtCoords(geo[0], geo[1], monthTick, 'STANDARD_2026');
          if (intensity <= 0.01) continue;
          const idx = (py * w + px) * 4;
          img.data[idx] = 240;
          img.data[idx + 1] = 246;
          img.data[idx + 2] = 252;
          img.data[idx + 3] = Math.round(Math.min(0.88, intensity) * 255);
        }
      }
      vctx.putImageData(img, 0, 0);
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(viewCanvas, 0, 0, args.width, args.height);
      ctx.restore();
    } else {
      // Oyunun mevcut yolu: 480×240 doku tüm dünya ekstresine gerilir (1 piksel ≈ 80 km).
      const texW = 480;
      const texH = 240;
      const snowCanvas = createCanvas(texW, texH);
      const sctx = snowCanvas.getContext('2d');
      const img = sctx.createImageData(texW, texH);
      for (let py = 0; py < texH; py++) {
        for (let px = 0; px < texW; px++) {
          const lng = -180 + ((px + 0.5) / texW) * 360;
          const lat = 85 - ((py + 0.5) / texH) * 170;
          const intensity = getSnowfallIntensityAtCoords(lng, lat, monthTick, 'STANDARD_2026');
          const idx = (py * texW + px) * 4;
          img.data[idx] = 240;
          img.data[idx + 1] = 246;
          img.data[idx + 2] = 252;
          img.data[idx + 3] = Math.round(Math.min(0.88, intensity) * 255);
        }
      }
      sctx.putImageData(img, 0, 0);
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.imageSmoothingEnabled = true;
      const tl = projection([-180, 85]);
      const br = projection([180, -85]);
      if (tl && br) {
        ctx.drawImage(snowCanvas, tl[0], tl[1], br[0] - tl[0], br[1] - tl[1]);
      }
      ctx.restore();
    }
  }

  const outPath = path.resolve(process.cwd(), args.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, canvas.toBuffer('image/png'));
  console.log(
    `✓ ${path.relative(process.cwd(), outPath)} (${args.width}×${args.height}, ` +
      `${world.features.length} eyalet${args.snow ? ', kış örtüsü' : ''})`
  );
}

main();
