/**
 * 2026 senaryosu güç profillerini `countries2026.json` içine uygular.
 *
 * Kullanım:  npx tsx scripts/apply-2026-power-profiles.ts [--dry]
 *
 * Tek kaynak: `src/data/powerProfiles2026.ts` (gerçek GSYH + kuvvet yasası).
 * Script idempotenttir; tekrar çalıştırmak aynı sonucu üretir.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  POWER_GDP_EXPONENT,
  REAL_GDP_2026,
  gameGdpForRealGdp,
  preview2026PowerTable,
} from '../src/data/powerProfiles2026';

const JSON_PATH = resolve('src/data/json/countries2026.json');
const dryRun = process.argv.includes('--dry');

type Preset = {
  tag: string;
  name: string;
  baseGdp: number;
  [key: string]: unknown;
};

const raw = JSON.parse(readFileSync(JSON_PATH, 'utf8')) as {
  presetCountriesByTag: Record<string, Preset>;
  [key: string]: unknown;
};

let changed = 0;
const rows: string[] = [];

for (const preset of Object.values(raw.presetCountriesByTag)) {
  const real = REAL_GDP_2026[preset.tag];
  if (!real) continue;
  const next = gameGdpForRealGdp(real);
  if (next === null) continue;
  const before = preset.baseGdp;
  if (before !== next) {
    preset.baseGdp = next;
    changed++;
  }
  rows.push(
    `${preset.tag.padEnd(4)} ${preset.name.slice(0, 20).padEnd(22)} ` +
      `gerçek=${String(real).padStart(6)}B  oyun: ${String(before).padStart(4)} → ${String(next).padStart(4)}`
  );
}

console.log(`Üs: ${POWER_GDP_EXPONENT} · değişen kayıt: ${changed}`);
console.log(rows.join('\n'));

console.log('\n=== Yeni oyun içi güç tablosu (ilk 24) ===');
for (const row of preview2026PowerTable().slice(0, 24)) {
  console.log(
    `${row.tag.padEnd(4)} ${String(row.realGdpBn).padStart(6)}B → ${String(row.gameGdp).padStart(4)}  ${row.tier}`
  );
}

if (dryRun) {
  console.log('\n--dry: dosya yazılmadı.');
} else {
  writeFileSync(JSON_PATH, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
  console.log(`\nYazıldı: ${JSON_PATH}`);
}
