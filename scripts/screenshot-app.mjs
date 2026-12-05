#!/usr/bin/env node
/**
 * Oyunun gerçek ekran görüntüsünü alır — depo içindeki Chromium ile (`.chromium/`).
 *
 * Chromium kurulumu:  npm run setup:chromium
 * Sunucu:             npm run dev            (http://0.0.0.0:3000)
 * Ekran görüntüsü:    npm run shots
 *
 * Örnekler:
 *   node scripts/screenshot-app.mjs --out=artifacts/shots/app.png
 *   node scripts/screenshot-app.mjs --url=http://localhost:3000 --w=1600 --h=900 --wait=8000
 *   node scripts/screenshot-app.mjs --click="text=Yeni Oyun" --wait=4000 --out=artifacts/shots/new-game.png
 *   node scripts/screenshot-app.mjs --full --out=artifacts/shots/full.png
 */
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = path.join(ROOT, '.chromium', 'chromium');
const LIB = path.join(ROOT, '.chromium', 'lib', 'lib');
const FONTS = path.join(ROOT, '.chromium', 'fonts');

const argv = process.argv.slice(2);
const get = (name, fallback) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const has = (name) => argv.includes(`--${name}`);

const url = get('url', 'http://localhost:3000');
const out = path.resolve(ROOT, get('out', 'artifacts/shots/app.png'));
const width = Number(get('w', 1440));
const height = Number(get('h', 900));
const waitMs = Number(get('wait', 6000));
const clickSelector = get('click', '');
const fullPage = has('full');

if (!fs.existsSync(CHROME)) {
  console.error('Chromium bulunamadı. Önce: npm run setup:chromium');
  process.exit(1);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'shell',
  // WebSocket yerine stdio borusu: bu ortamda debug portu güvenilir değil.
  pipe: true,
  args: [
    '--no-sandbox',
    '--no-zygote',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--disable-setuid-sandbox',
    '--font-render-hinting=none',
    '--hide-scrollbars',
    `--window-size=${width},${height}`,
    '--lang=tr-TR',
  ],
  env: {
    ...process.env,
    LD_LIBRARY_PATH: [LIB, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':'),
    FONTCONFIG_PATH: FONTS,
    HOME: process.env.HOME || '/tmp',
  },
  protocolTimeout: 120_000,
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('[sayfa hatası]', msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => console.log('[sayfa istisnası]', String(err).slice(0, 300)));

  console.log(`[shots] açılıyor: ${url}`);
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 90_000 });

  if (clickSelector) {
    const selector = clickSelector.startsWith('text=')
      ? `::-p-text(${clickSelector.slice(5)})`
      : clickSelector;
    console.log(`[shots] tıklanıyor: ${clickSelector}`);
    await page.waitForSelector(selector, { timeout: 20_000 });
    await page.click(selector);
  }

  await new Promise((resolve) => setTimeout(resolve, waitMs));

  fs.mkdirSync(path.dirname(out), { recursive: true });
  await page.screenshot({ path: out, fullPage, type: 'png' });
  const size = fs.statSync(out).size;
  console.log(`[shots] ✓ ${path.relative(ROOT, out)} (${width}×${height}, ${(size / 1024).toFixed(0)} KB)`);
} finally {
  await browser.close().catch(() => {});
}
