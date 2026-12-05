#!/usr/bin/env node
/**
 * Gerçek oyun akışını baştan sona oynayıp ekran görüntüsü alır:
 *   Başlık menüsü → Yeni Sefer → (varsayılan senaryo/ülke) → Sefere Başla → harita.
 *
 * Kullanım:  npm run shots:gameplay
 * Seçenekler:
 *   --url=http://localhost:3000   --w=1440 --h=900
 *   --outdir=artifacts/shots      --wait=25000   (harita yüklenmesi için beklenecek süre)
 *   --nation=Osmanlı              (ülke adına göre seçmek için, isteğe bağlı)
 *   --scenario=2026               (senaryo kartı metni; ör. 2026, 1440, 1683)
 *   --prefix=game-                (çıktı dosya öneki)
 *   --rankings                    (haritadan sonra Dünya Güç Sıralaması ekranını da çek)
 *
 * Not: Chromium `.chromium/` içinde olmalı → `npm run setup:chromium`.
 */
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const get = (name, fallback) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const url = get('url', 'http://localhost:3000');
const width = Number(get('w', 1440));
const height = Number(get('h', 900));
const outDir = path.resolve(ROOT, get('outdir', 'artifacts/shots'));
const mapWait = Number(get('wait', 25000));
const nationQuery = get('nation', '');
const scenarioQuery = get('scenario', '');
const prefix = get('prefix', 'game-');
const shotRankings = argv.includes('--rankings');

const CHROME = path.join(ROOT, '.chromium', 'chromium');
if (!fs.existsSync(CHROME)) {
  console.error('Chromium bulunamadı. Önce: npm run setup:chromium');
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
fs.mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'shell',
  pipe: true,
  args: [
    '--no-sandbox',
    '--no-zygote',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--font-render-hinting=none',
    '--hide-scrollbars',
    `--window-size=${width},${height}`,
    '--lang=tr-TR',
  ],
  env: {
    ...process.env,
    LD_LIBRARY_PATH: [path.join(ROOT, '.chromium', 'lib', 'lib'), process.env.LD_LIBRARY_PATH]
      .filter(Boolean)
      .join(':'),
    FONTCONFIG_PATH: path.join(ROOT, '.chromium', 'fonts'),
    HOME: process.env.HOME || '/tmp',
  },
  protocolTimeout: 240_000,
});

const shot = async (page, name) => {
  const file = path.join(outDir, name);
  await page.screenshot({ path: file });
  console.log(`[gameplay] ✓ ${name} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);
};

try {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  page.on('pageerror', (err) => console.log('[sayfa istisnası]', String(err).slice(0, 200)));

  await page.goto(url, { waitUntil: 'networkidle2', timeout: 90_000 });
  await sleep(6000);
  await shot(page, `${prefix}1-title.png`);

  await page.click('[data-testid="menu-new-game-btn"]');
  await sleep(2500);

  if (scenarioQuery) {
    const pickedScenario = await page.evaluate((q) => {
      const cards = [...document.querySelectorAll('button')].filter((b) =>
        (b.textContent || '').includes(q)
      );
      const card = cards[0];
      if (!card) return null;
      card.click();
      return (card.textContent || '').split('\n')[0].slice(0, 60);
    }, scenarioQuery);
    console.log(`[gameplay] senaryo seçimi (${scenarioQuery}): ${pickedScenario}`);
    await sleep(2500);
  }

  await shot(page, `${prefix}2-setup.png`);

  if (nationQuery) {
    const picked = await page.evaluate((q) => {
      const cards = [...document.querySelectorAll('button')].filter((b) =>
        (b.textContent || '').toLowerCase().includes(q.toLowerCase())
      );
      const card = cards.find((b) => b.getAttribute('data-testid')?.startsWith('nation-card')) || cards[0];
      if (!card) return false;
      card.click();
      return true;
    }, nationQuery);
    console.log(`[gameplay] ülke seçimi (${nationQuery}): ${picked}`);
    await sleep(1200);
  }

  const started = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) =>
      (b.textContent || '').includes('Sefere Başla')
    );
    if (!btn) return false;
    btn.click();
    return true;
  });
  console.log(`[gameplay] Sefere Başla: ${started}`);

  await sleep(mapWait);
  await shot(page, `${prefix}3-map.png`);

  // Haritayı biraz uzaklaştır (fare tekerleği) → ülke isimleri/sınırların uzak görünümü
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel({ deltaY: 600 });
  await sleep(2500);
  await shot(page, `${prefix}4-map-zoomout.png`);

  if (shotRankings) {
    const opened = await page.evaluate(() => {
      const btn = document.querySelector('[data-testid="hud-world-rank-btn"]');
      if (!btn) return false;
      btn.click();
      return true;
    });
    console.log(`[gameplay] Dünya Sıralaması: ${opened}`);
    await sleep(2200);
    await shot(page, `${prefix}5-rankings.png`);
  }
} finally {
  await browser.close().catch(() => {});
}
