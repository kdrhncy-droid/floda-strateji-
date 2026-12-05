#!/usr/bin/env node
/**
 * Chromium'u deponun içine kurar: `.chromium/` klasörüne gerçek bir Chromium binary'si çıkarır.
 *
 * Neden böyle: bu ortamda `cdn.playwright.dev` ve `storage.googleapis.com` kapalı (TLS kesiliyor),
 * `apt` depolarına da erişim yok; yani `npx playwright install` / `puppeteer` indirmesi çalışmaz.
 * Ama **npm registry açık** ve `@sparticuz/chromium` paketi Chromium binary'sini brotli sıkıştırılmış
 * olarak *paketin içinde* taşıyor. Bu betik onu `.chromium/` altına açar.
 *
 * Kurulum (tek komut):   npm run setup:chromium
 * Sonuç:
 *   .chromium/chromium          → Chromium 158 headless (çalıştırılabilir)
 *   .chromium/lib/*.so          → Eksik sistem kütüphaneleri (libnss3, libnspr4, ...)
 *   .chromium/fonts/            → Fontlar (Türkçe karakterler dahil)
 *   .chromium/swiftshader/      → Yazılım WebGL katmanı
 *
 * Not: binary'ler ~230 MB olduğu için `.gitignore`'da; depo *klasöründe* durur, git'e girmez.
 * (GitHub 100 MB üzeri dosyayı reddeder.)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const TARGET = path.join(ROOT, '.chromium');
const PKG_DIR = path.join(ROOT, 'node_modules', '@sparticuz', 'chromium');
const BIN_DIR = path.join(PKG_DIR, 'bin');
const CHROME = path.join(TARGET, 'chromium');

const log = (msg) => console.log(`[setup:chromium] ${msg}`);

function ensurePackage() {
  if (fs.existsSync(BIN_DIR)) return;
  log('@sparticuz/chromium bulunamadı, npm üzerinden kuruluyor...');
  execFileSync(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['install', '--no-save', '--no-package-lock', '@sparticuz/chromium', 'puppeteer-core'],
    { cwd: ROOT, stdio: 'inherit' }
  );
}

function inflateFile(from, to, mode) {
  if (fs.existsSync(to)) {
    log(`atlandı (zaten var): ${path.relative(ROOT, to)}`);
    return;
  }
  log(`açılıyor: ${path.basename(from)} → ${path.relative(ROOT, to)}`);
  const raw = fs.readFileSync(from);
  const out = zlib.brotliDecompressSync(raw, { maxOutputLength: 512 * 1024 * 1024 });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, out, mode ? { mode } : undefined);
  log(`  ${(out.length / (1024 * 1024)).toFixed(1)} MB`);
}

function extractTarBr(from, toDir) {
  if (fs.existsSync(toDir) && fs.readdirSync(toDir).length > 0) {
    log(`atlandı (zaten var): ${path.relative(ROOT, toDir)}`);
    return;
  }
  log(`arşiv açılıyor: ${path.basename(from)} → ${path.relative(ROOT, toDir)}`);
  const raw = fs.readFileSync(from);
  const tarBuf = zlib.brotliDecompressSync(raw, { maxOutputLength: 512 * 1024 * 1024 });
  const tmpTar = path.join(TARGET, `${path.basename(from, '.br')}.tar`);
  fs.writeFileSync(tmpTar, tarBuf);
  fs.mkdirSync(toDir, { recursive: true });
  execFileSync('tar', ['-xf', tmpTar, '-C', toDir]);
  fs.rmSync(tmpTar, { force: true });
}

function main() {
  ensurePackage();
  fs.mkdirSync(TARGET, { recursive: true });

  // 1) Chromium binary'si
  inflateFile(path.join(BIN_DIR, 'chromium.br'), CHROME, 0o755);

  // 2) Eksik sistem kütüphaneleri (Debian'da libnss3/libnspr4/libnssutil3 yok — bunlar oradan geliyor)
  extractTarBr(path.join(BIN_DIR, 'al2023.tar.br'), path.join(TARGET, 'lib'));

  // 3) Fontlar (Türkçe karakterler ve arayüz yazıları için)
  extractTarBr(path.join(BIN_DIR, 'fonts.tar.br'), path.join(TARGET, 'fonts'));

  // 4) SwiftShader (yazılım WebGL; GPU olmayan ortamda WebGL2 denemeleri için)
  extractTarBr(path.join(BIN_DIR, 'swiftshader.tar.br'), path.join(TARGET, 'swiftshader'));

  writeFontConfig();

  // Doğrulama
  const version = execFileSync(CHROME, ['--version'], {
    env: { ...process.env, LD_LIBRARY_PATH: libPath() },
    encoding: 'utf8',
  }).trim();
  log(`hazır: ${version}`);
  log(`konum: ${path.relative(ROOT, CHROME)}`);
}

/**
 * Fontconfig yapılandırması yazar.
 *
 * Neden gerekli: bu ortamda sistemde hiç font yok ve Google Fonts (Cinzel / Plus Jakarta Sans /
 * JetBrains Mono) kapalı. Paketin içinden gelen Open Sans'ı hem doğrudan hem de uygulamanın
 * kullandığı aile adlarının yerine (alias) bağlıyoruz; aksi hâlde arayüzdeki yazılar hiç çizilmiyor.
 */
function writeFontConfig() {
  const fontsRoot = path.join(TARGET, 'fonts', 'fonts');
  const confPath = path.join(TARGET, 'fonts', 'fonts.conf');
  const families = new Set();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ttf|otf)$/i.test(entry.name)) families.add(entry.name.replace(/-[A-Za-z]+\.(ttf|otf)$/i, ''));
    }
  };
  if (fs.existsSync(fontsRoot)) walk(fontsRoot);
  const primary = families.size > 0 ? 'Open Sans' : 'sans-serif';
  const aliases = [
    'sans-serif', 'serif', 'monospace', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace',
    'Plus Jakarta Sans', 'Cinzel', 'Cinzel Decorative', 'Trajan Pro', 'JetBrains Mono',
    'Georgia', 'Times New Roman', 'Cambria', 'Menlo', 'SFMono-Regular',
  ];
  const aliasXml = aliases
    .map(
      (name) => `  <match target="pattern">
    <test qual="any" name="family"><string>${name}</string></test>
    <edit name="family" mode="assign" binding="strong"><string>${primary}</string></edit>
  </match>`
    )
    .join('\n');
  const xml = `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${fontsRoot}</dir>
  <cachedir>${path.join(TARGET, 'fonts-cache')}</cachedir>
  <alias>
    <family>sans-serif</family>
    <prefer><family>${primary}</family></prefer>
  </alias>
${aliasXml}
</fontconfig>
`;
  fs.writeFileSync(confPath, xml);
  log(`font yapılandırması yazıldı (${families.size} aile, alias'lar: Cinzel/Plus Jakarta Sans/JetBrains Mono → ${primary})`);
}

function libPath() {
  const libDir = path.join(TARGET, 'lib', 'lib');
  return fs.existsSync(libDir) ? libDir : path.join(TARGET, 'lib');
}

main();
