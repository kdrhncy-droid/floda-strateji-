#!/usr/bin/env node
/**
 * Savaş içi FPS ölçümü (Chromium, headless).
 *
 * `fps-probe.mjs` boş haritayı ölçüyordu; bu betik aynı seferde önce **sakin harita**
 * FPS'ini, sonra haritaya gerçek `ActiveBattle` kayıtları enjekte edip **muharebe
 * üst üste binmeleri açıkken** FPS'i ölçer. Böylece "savaşta kaç FPS alıyoruz?"
 * sorusu tek komutla, tekrarlanabilir biçimde yanıtlanır.
 *
 * Kullanım:
 *   npm run fps:battle
 *   npm run fps:battle -- --scenario=2026 --nation=Türkiye --seconds=20 --battles=6
 *
 * Çıktı: konsol özeti + `artifacts/shots/fps-battle-report.json` + ekran görüntüsü.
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
const seconds = Number(get('seconds', 20));
const nationQuery = get('nation', 'Türkiye');
const scenarioQuery = get('scenario', '2026');
const battleCount = Number(get('battles', 6));
/** 'both' (varsayılan) · 'war' (yalnız savaş durumu) · 'battle' (yalnız muharebe işaretleri) */
const injectMode = get('inject', 'both');
/** Ölçüm tekrarı: sandbox'ta kare süreleri dalgalı, medyan için 2-3 tur önerilir. */
const reps = Math.max(1, Number(get('reps', 2)));
const outFile = path.resolve(ROOT, get('out', 'artifacts/shots/fps-battle-report.json'));
const shotFile = path.resolve(ROOT, get('shot', 'artifacts/shots/fps-battle-v1716.png'));

const CHROME = path.join(ROOT, '.chromium', 'chromium');
if (!fs.existsSync(CHROME)) {
  console.error('Chromium bulunamadı. Önce: npm run setup:chromium');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.mkdirSync(path.dirname(shotFile), { recursive: true });

/** Sayfa içinde `durationMs` boyunca rAF karelerini toplar ve özetler. */
async function measureFrames(durationMs) {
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
  const pick = (p) =>
    sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)))];
  return {
    frames: frames.length,
    avgFps: Number((1000 / (total / frames.length)).toFixed(1)),
    worstFrameMs: Number(sorted[0].toFixed(1)),
    p99FrameMs: Number(pick(0.01).toFixed(1)),
    p95FrameMs: Number(pick(0.05).toFixed(1)),
    framesOver100ms: frames.filter((f) => f > 100).length,
    longFrameSharePct: Number(
      ((frames.filter((f) => f > 100).length / frames.length) * 100).toFixed(1)
    ),
  };
}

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

  console.log(`[fps-savaş] harita yükleniyor (${Math.round(mapWait / 1000)} sn)…`);
  await sleep(mapWait);

  const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const summarize = (runs) => ({
    runs: runs.length,
    avgFps: Number(median(runs.map((r) => r.avgFps)).toFixed(1)),
    worstFrameMs: Number(Math.max(...runs.map((r) => r.worstFrameMs)).toFixed(1)),
    p99FrameMs: Number(median(runs.map((r) => r.p99FrameMs)).toFixed(1)),
    p95FrameMs: Number(median(runs.map((r) => r.p95FrameMs)).toFixed(1)),
    longFrameSharePct: Number(median(runs.map((r) => r.longFrameSharePct)).toFixed(1)),
    allAvgFps: runs.map((r) => r.avgFps),
  });

  // 1) Sakin harita referansı
  const idleRuns = [];
  for (let i = 0; i < reps; i++) idleRuns.push(await page.evaluate(measureFrames, seconds * 1000));
  const idle = summarize(idleRuns);
  console.log('[fps-savaş] sakin harita:', JSON.stringify(idle));

  // 2) Muharebe enjeksiyonu: oyuncunun kendi vilayetlerinde N adet aktif savaş
  const injected = await page.evaluate(async ({ count, injectMode }) => {
    const mod = await import('/src/store/useGameStore.ts');
    const store = mod.useGameStore;
    const state = store.getState();
    const playerId = state.playerNationId;
    const enemyIds = Object.keys(state.nations).filter((id) => id !== playerId);
    const playerProvinces = Object.values(state.territories)
      .filter((t) => t && t.ownerId === playerId)
      .slice(0, Math.max(1, count));
    const units = { infantry: 8000, armor: 500, airDrone: 120 };
    const battles = playerProvinces.map((t, i) => ({
      id: `probe_battle_${i}`,
      territoryId: t.id,
      fromTerritoryId: t.neighbors?.[0] ?? t.id,
      attackerId: playerId,
      defenderId: enemyIds[i % enemyIds.length],
      attackerTroops: 14000,
      attackerInitialTroops: 14000,
      attackerUnits: units,
      defenderTroops: 12000,
      defenderInitialTroops: 12000,
      defenderUnits: units,
      round: 3,
      attackerMorale: 78,
      defenderMorale: 64,
      attackerCommanderName: 'Probe Paşa',
      defenderCommanderName: 'Probe Han',
    }));
    const war = {
      id: 'probe_war',
      name: 'Ölçüm Savaşı',
      attackerId: playerId,
      defenderId: enemyIds[0],
      attackers: [playerId],
      defenders: [enemyIds[0]],
      startedTick: state.tick,
      attackerWarScore: 12,
      casualtiesAttacker: 400,
      casualtiesDefender: 900,
    };
    store.setState({
      battles: injectMode === 'war' ? state.battles || [] : battles,
      wars: injectMode === 'battle' ? state.wars || [] : [...(state.wars || []), war],
    });
    return { battles: battles.length, playerId, enemyId: enemyIds[0] };
  }, { count: battleCount, injectMode });
  console.log('[fps-savaş] enjekte edilen muharebe:', JSON.stringify(injected));

  await sleep(2500);
  const battleRuns = [];
  for (let i = 0; i < reps; i++) battleRuns.push(await page.evaluate(measureFrames, seconds * 1000));
  const battle = summarize(battleRuns);
  console.log('[fps-savaş] muharebe hâli:', JSON.stringify(battle));

  await page.screenshot({ path: shotFile });

  const pct = (a, b) => Number((((b - a) / a) * 100).toFixed(1));
  const report = {
    url,
    scenario: scenarioQuery,
    nation: nationQuery,
    seconds,
    injectMode,
    battleCount: injected.battles,
    idle,
    battle,
    deltaAvgFpsPct: pct(idle.avgFps, battle.avgFps),
    deltaP95FrameMsPct: pct(idle.p95FrameMs, battle.p95FrameMs),
    screenshot: path.relative(ROOT, shotFile),
    generatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  console.log('\n=== SAVAŞ FPS RAPORU ===');
  console.log(
    `sakin : ${idle.avgFps} FPS ort · p95 ${idle.p95FrameMs} ms · >100ms kare %${idle.longFrameSharePct}`
  );
  console.log(
    `savaş : ${battle.avgFps} FPS ort · p95 ${battle.p95FrameMs} ms · >100ms kare %${battle.longFrameSharePct}`
  );
  console.log(
    `fark  : ${report.deltaAvgFpsPct >= 0 ? '+' : ''}${report.deltaAvgFpsPct}% FPS · p95 ${report.deltaP95FrameMsPct >= 0 ? '+' : ''}${report.deltaP95FrameMsPct}%`
  );
  console.log(`[fps-savaş] yazıldı: ${outFile}`);

  // İsteğe bağlı eşik: `--gate` ile çalıştırılırsa muharebe FPS'i düşükse hata kodu döner.
  if (argv.includes('--gate')) {
    const minFps = Number(get('min-fps', 30));
    const maxP95 = Number(get('max-p95', 200));
    const fails = [];
    if (battle.avgFps < minFps) fails.push(`ortalama ${battle.avgFps} < ${minFps} FPS`);
    if (battle.p95FrameMs > maxP95) fails.push(`p95 ${battle.p95FrameMs} ms > ${maxP95} ms`);
    if (fails.length) {
      console.error(`[fps-savaş] EŞİK AŞILDI: ${fails.join(' · ')}`);
      process.exitCode = 1;
    } else {
      console.log('[fps-savaş] eşik geçildi');
    }
  }
} finally {
  await browser.close().catch(() => {});
}
