#!/usr/bin/env node
/**
 * Gerçek oyunda FPS ölçümü (Chromium, headless).
 *
 * Akış: başlık → Yeni Sefer → senaryo (varsayılan 2026) → ülke → Sefere Başla →
 * harita yüklensin → `requestAnimationFrame` ile N saniye kare ölçümü.
 *
 * Kullanım:
 *   npm run fps:probe
 *   npm run fps:probe -- --scenario=2026 --nation=Türkiye --seconds=25 --wait=26000
 *
 * Çıktı: konsol özeti + `artifacts/shots/fps-report.json`.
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
const mapWait = Number(get('wait', 26000));
const seconds = Number(get('seconds', 25));
const nationQuery = get('nation', 'Türkiye');
const scenarioQuery = get('scenario', '2026');
const outFile = path.resolve(ROOT, get('out', 'artifacts/shots/fps-report.json'));

const CHROME = path.join(ROOT, '.chromium', 'chromium');
if (!fs.existsSync(CHROME)) {
  console.error('Chromium bulunamadı. Önce: npm run setup:chromium');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(path.dirname(outFile), { recursive: true });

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

try {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  page.on('pageerror', (err) => console.log('[sayfa istisnası]', String(err).slice(0, 160)));

  await page.goto(url, { waitUntil: 'networkidle2', timeout: 90_000 });
  await sleep(5000);
  await page.click('[data-testid="menu-new-game-btn"]');
  await sleep(2200);

  if (scenarioQuery) {
    await page.evaluate((q) => {
      const card = [...document.querySelectorAll('button')].find((b) =>
        (b.textContent || '').includes(q)
      );
      card?.click();
    }, scenarioQuery);
    await sleep(2200);
  }

  if (nationQuery) {
    await page.evaluate((q) => {
      const cards = [...document.querySelectorAll('button')].filter((b) =>
        (b.textContent || '').toLowerCase().includes(q.toLowerCase())
      );
      const card =
        cards.find((b) => b.getAttribute('data-testid')?.startsWith('nation-card')) || cards[0];
      card?.click();
    }, nationQuery);
    await sleep(1000);
  }

  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) =>
      (b.textContent || '').includes('Sefere Başla')
    );
    btn?.click();
  });

  console.log(`[fps] harita yükleniyor (${Math.round(mapWait / 1000)} sn)…`);
  await sleep(mapWait);

  const result = await page.evaluate(async (durationMs) => {
    const frames = [];
    let last = performance.now();
    const start = last;
    await new Promise((resolve) => {
      const loop = (now) => {
        frames.push(now - last);
        last = now;
        if (now - start >= durationMs) resolve();
        else requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
    const sorted = [...frames].sort((a, b) => b - a);
    const total = frames.reduce((a, b) => a + b, 0);
    const pick = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)))];
    return {
      frames: frames.length,
      avgFps: Number((1000 / (total / frames.length)).toFixed(1)),
      worstFrameMs: Number(sorted[0].toFixed(1)),
      p99FrameMs: Number(pick(0.01).toFixed(1)),
      p95FrameMs: Number(pick(0.05).toFixed(1)),
      framesOver100ms: frames.filter((f) => f > 100).length,
      framesOver250ms: frames.filter((f) => f > 250).length,
      longFrameSharePct: Number(((frames.filter((f) => f > 100).length / frames.length) * 100).toFixed(1)),
    };
  }, seconds * 1000);

  const report = { url, scenario: scenarioQuery, nation: nationQuery, seconds, ...result };
  fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('[fps] sonuç:', JSON.stringify(report, null, 2));
  console.log(`[fps] yazıldı: ${outFile}`);
} finally {
  await browser.close().catch(() => {});
}
