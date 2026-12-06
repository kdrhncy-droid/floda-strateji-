/**
 * v1.7.18 — Kredi kartı görsel/akış doğrulaması.
 *
 * Gerçek oyunda 2026 · Türkiye seferini açar, ekonomi çekmecesini açar,
 * kredi çeker, hazine/borç değişimini okur ve ekran görüntüsünü yazar.
 *
 * Kullanım: npm run shots:loan [-- --out=artifacts/shots/loan-v1718.png]
 */
import path from 'node:path';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const url = arg('url', 'http://localhost:3000');
const outPath = arg('out', 'artifacts/shots/loan-v1718.png');
const width = Number(arg('width', 1440));
const height = Number(arg('height', 900));
const mapWait = Number(arg('wait', 26_000));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: path.join(ROOT, '.chromium', 'chromium'),
  headless: 'shell',
  pipe: true,
  args: [
    '--no-sandbox',
    '--no-zygote',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--hide-scrollbars',
    `--window-size=${width},${height}`,
    '--lang=tr-TR',
  ],
  env: {
    ...process.env,
    LD_LIBRARY_PATH: [path.join(ROOT, '.chromium', 'lib'), path.join(ROOT, '.chromium', 'lib', 'lib')]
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

  await page.evaluate(() => {
    const card = [...document.querySelectorAll('button')].find((b) =>
      (b.textContent || '').includes('2026')
    );
    card?.click();
  });
  await sleep(2200);

  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) =>
      (b.textContent || '').includes('Sefere Başla')
    );
    btn?.click();
  });

  console.log(`[kredi] harita yükleniyor (${Math.round(mapWait / 1000)} sn)…`);
  await sleep(mapWait);

  // Ekonomi çekmecesini aç ve banka kartını göster
  const opened = await page.evaluate(async () => {
    const mod = await import('/src/store/useGameStore.ts');
    mod.useGameStore.getState().setActiveTab('ECONOMY');
    return true;
  });
  await sleep(1200);

  const before = await page.evaluate(async () => {
    const mod = await import('/src/store/useGameStore.ts');
    const s = mod.useGameStore.getState();
    const p = s.nations[s.playerNationId];
    return {
      treasury: Math.round(p.treasury),
      loans: (p.loans ?? []).length,
      creditScore: p.creditScore ?? 70,
      cardPresent: Boolean(document.querySelector('[data-testid="economy-loan-card"]')),
    };
  });

  // 500 A'lık dilimi seç, sonra kredi çek (gerçek tıklamalar)
  const clicked = await page.evaluate(() => {
    const chip = document.querySelector('[data-testid="economy-loan-tranche-500"]');
    if (chip instanceof HTMLElement) chip.click();
    return Boolean(chip);
  });
  await sleep(600);
  const drawn = await page.evaluate(() => {
    const btn = document.querySelector('[data-testid="economy-take-loan-btn"]');
    if (!(btn instanceof HTMLElement) || btn.disabled) return false;
    btn.click();
    return true;
  });
  await sleep(1500);

  const after = await page.evaluate(async () => {
    const mod = await import('/src/store/useGameStore.ts');
    const s = mod.useGameStore.getState();
    const p = s.nations[s.playerNationId];
    const loan = (p.loans ?? [])[0];
    return {
      treasury: Math.round(p.treasury),
      loans: (p.loans ?? []).length,
      creditScore: p.creditScore ?? 70,
      outstanding: loan ? Math.round(loan.outstanding) : 0,
      dailyInstallment: loan ? Math.round(loan.dailyInstallment) : 0,
      toast: s.toastMessage || '',
      cardText: (document.querySelector('[data-testid="economy-loan-card"]')?.textContent || '')
        .replace(/\s+/g, ' ')
        .trim(),
    };
  });

  // Günlük servis gerçek tick'te çalışıyor mu? 3x'te ~15 oyun günü geçsin.
  await page.evaluate(async () => {
    const mod = await import('/src/store/useGameStore.ts');
    mod.useGameStore.getState().setSpeed(3);
  });
  await sleep(12_000);
  const serviced = await page.evaluate(async () => {
    const mod = await import('/src/store/useGameStore.ts');
    const s = mod.useGameStore.getState();
    const p = s.nations[s.playerNationId];
    const loan = (p.loans ?? [])[0];
    return {
      treasury: Math.round(p.treasury),
      outstanding: loan ? Math.round(loan.outstanding) : 0,
      missedDays: loan ? loan.missedDays : 0,
      creditScore: p.creditScore ?? 70,
      tick: s.tick,
    };
  });
  await page.evaluate(async () => {
    const mod = await import('/src/store/useGameStore.ts');
    mod.useGameStore.getState().setSpeed(0);
  });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await page.screenshot({ path: outPath });
  console.log(
    '[kredi] sonuç:',
    JSON.stringify({ opened, tranchePicked: clicked, drawn, before, after, serviced }, null, 2)
  );
  console.log(`[kredi] ekran görüntüsü: ${outPath}`);
} finally {
  await browser.close();
}
