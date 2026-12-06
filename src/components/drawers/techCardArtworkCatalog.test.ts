import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TECH_TREE_1440 } from '../../data/tech/techTree1440Data';
import { TECH_TREE_1876 } from '../../data/tech/techTree1876Data';
import { TECH_TREE_1934 } from '../../data/tech/techTree1934Data';
import { TECH_TREE } from '../../data/tech/techTree2026Data';
import { GameModeId, TechDefinition } from '../../types/game';
import {
  resolveSemanticTechAssetId,
  resolveTechArtworkProfile,
  TechArtworkProfile,
} from './techArt/semanticTechArtwork';
import { MODE_TECH_ARTWORK_MAPS } from './techArt/techModeArtworkMaps';

const ASSETS_FILE = path.resolve(
  process.cwd(),
  'src/components/drawers/techArt/techArtAssets.ts'
);

const ANACHRONISTIC_2026_FILE_PATTERN =
  /(?:unit_era1|unit_era2|halberd|archers|akinci|cuirassier|sahi|sipahi|ship_era1|cavalry_charge|siege_bastion|citadel_fortress|madrasa|alchemy|silk_trade|caravanserai|silk_spice|tech_infantry_ranks|tech_siege_artillery|tech_naval_armada|loading_naval_armada)/i;

const MEDIEVAL_1876_FILE_PATTERN =
  /(?:unit_era1|halberd|archers|akinci|sahi|ship_era1_fast|madrasa|alchemy|silk_trade|caravanserai|silk_spice)/i;

function parseAssetFileRegistry(): {
  assetToFile: Map<string, string>;
  assetToMeta: Map<string, { eraBand: string; isMilitaryUnit: boolean }>;
} {
  const src = fs.readFileSync(ASSETS_FILE, 'utf8');

  // 1. Verify every imported image file exists on disk
  const importRegex = /^import\s+(\w+)\s+from\s+'(\.\.\/\.\.\/\.\.\/assets\/images\/[^']+)';/gm;
  const symbolToFile = new Map<string, string>();
  let m: RegExpExecArray | null;
  while ((m = importRegex.exec(src)) !== null) {
    const [, symbol, relPath] = m;
    const absPath = path.resolve(path.dirname(ASSETS_FILE), relPath);
    assert.ok(
      fs.existsSync(absPath),
      `Missing artwork file for ${symbol}: ${relPath}`
    );
    symbolToFile.set(symbol, relPath);
  }
  assert.ok(
    symbolToFile.size >= 76,
    `Expected at least 76 distinct paintings (71 legacy + 6 modern), found ${symbolToFile.size}`
  );

  // 2. Parse TECH_ART_CATALOG entries
  const catalogRegex =
    /^\s*([a-zA-Z0-9_]+):\s*entry\((\w+),\s*[A-Z_]+,\s*'[^']+',\s*'(MEDIEVAL|GUNPOWDER|INDUSTRIAL|MODERN|TIMELESS)'(?:,\s*(true|false))?\)/gm;
  const assetToFile = new Map<string, string>();
  const assetToMeta = new Map<
    string,
    { eraBand: string; isMilitaryUnit: boolean }
  >();
  while ((m = catalogRegex.exec(src)) !== null) {
    const [, assetId, symbol, eraBand, isMilRaw] = m;
    const file = symbolToFile.get(symbol);
    assert.ok(file, `Unknown image symbol ${symbol} for catalog asset ${assetId}`);
    assetToFile.set(assetId, file);
    assetToMeta.set(assetId, {
      eraBand,
      isMilitaryUnit: isMilRaw === 'true',
    });
  }

  return { assetToFile, assetToMeta };
}

test('techCardArtworkCatalog maps all 96 techs across all 4 scenario trees with era accuracy, zero column duplicates, and zero military units in SCIENCE', () => {
  const { assetToFile, assetToMeta } = parseAssetFileRegistry();

  const scenarios: ReadonlyArray<{
    label: string;
    mode: GameModeId;
    profile: TechArtworkProfile;
    tree: TechDefinition[];
  }> = [
    { label: '1440', mode: 'EMPIRES_1440', profile: 'HISTORICAL_1440', tree: TECH_TREE_1440 },
    { label: '1876', mode: 'SICK_MAN_1876', profile: 'INDUSTRIAL_1876', tree: TECH_TREE_1876 },
    { label: '1934', mode: 'WW2_1934', profile: 'WW2_1934', tree: TECH_TREE_1934 },
    { label: '2026', mode: 'STANDARD_2026', profile: 'MODERN_2026', tree: TECH_TREE },
  ];

  for (const { label, mode, profile, tree } of scenarios) {
    assert.equal(resolveTechArtworkProfile(mode), profile);
    const modeMap = MODE_TECH_ARTWORK_MAPS[profile];
    const byTier = new Map<number, string[]>();

    for (const tech of tree) {
      const assetId = modeMap[tech.id];
      assert.ok(assetId, `Tech ${tech.id} in ${label} tree has no mapped artwork`);
      const file = assetToFile.get(assetId);
      const meta = assetToMeta.get(assetId);
      assert.ok(file && meta, `Missing asset metadata for ${assetId} (${label} ${tech.id})`);

      // Rule A: SCIENCE branch must NEVER show military combat unit / warship paintings
      if (tech.branch === 'SCIENCE') {
        assert.equal(
          meta.isMilitaryUnit,
          false,
          `${label} SCIENCE tech ${tech.id} (${tech.name}) must not use military unit artwork ${assetId} (${file})`
        );
      }

      // Rule B: 2026 & 1934 must NEVER show medieval or gunpowder imagery
      if (mode === 'STANDARD_2026' || mode === 'WW2_1934') {
        assert.notEqual(
          meta.eraBand,
          'MEDIEVAL',
          `${label} tech ${tech.id} (${tech.name}) uses MEDIEVAL asset ${assetId}`
        );
        assert.notEqual(
          meta.eraBand,
          'GUNPOWDER',
          `${label} tech ${tech.id} (${tech.name}) uses GUNPOWDER asset ${assetId}`
        );
        assert.equal(
          ANACHRONISTIC_2026_FILE_PATTERN.test(file),
          false,
          `${label} tech ${tech.id} (${tech.name}) uses anachronistic file ${file}`
        );
      }

      // Rule C: 1876 must NEVER show medieval halberds/archers/galleys/madrasa
      if (mode === 'SICK_MAN_1876') {
        assert.notEqual(
          meta.eraBand,
          'MEDIEVAL',
          `${label} tech ${tech.id} (${tech.name}) uses MEDIEVAL asset ${assetId}`
        );
        assert.equal(
          MEDIEVAL_1876_FILE_PATTERN.test(file),
          false,
          `${label} tech ${tech.id} (${tech.name}) uses medieval file ${file}`
        );
      }

      const list = byTier.get(tech.tier) ?? [];
      list.push(file);
      byTier.set(tech.tier, list);
    }

    // Rule D: Every single era column (8 cards) has ZERO duplicates
    for (let tier = 1; tier <= 12; tier++) {
      const files = byTier.get(tier) ?? [];
      assert.equal(
        new Set(files).size,
        files.length,
        `${label} Era ${tier} has duplicate research artwork: ${files.join(', ')}`
      );
    }

    // Rule E: Any 2 consecutive era columns (16 visible cards) have ZERO duplicates
    for (let startTier = 1; startTier <= 11; startTier++) {
      const windowFiles = [
        ...(byTier.get(startTier) ?? []),
        ...(byTier.get(startTier + 1) ?? []),
      ];
      assert.equal(
        new Set(windowFiles).size,
        windowFiles.length,
        `${label} consecutive Eras ${startTier}..${startTier + 1} contain duplicate artwork`
      );
    }

    // Rule F: adm_7..adm_12 must NOT be a 6-tier identical clone of adm_1..adm_6
    const firstSixAdm = [1, 2, 3, 4, 5, 6].map((t) => modeMap[`adm_${t}`]);
    const secondSixAdm = [7, 8, 9, 10, 11, 12].map((t) => modeMap[`adm_${t}`]);
    assert.notDeepEqual(
      firstSixAdm,
      secondSixAdm,
      `${label} adm_7..adm_12 repeats adm_1..adm_6 identically`
    );
  }
});

test('high-profile 2026 & 1440 tech cards map to exact subject-matched artwork and semantic fallback respects era', () => {
  const m2026 = MODE_TECH_ARTWORK_MAPS.MODERN_2026;
  assert.equal(m2026.mil_1, 'unitEra4Commando');
  assert.equal(m2026.mil_2, 'unitEra4Ucav');
  assert.equal(m2026.mil_3, 'techModernIcbmMissile');
  assert.equal(m2026.mil_4, 'techModernAirDefense');
  assert.equal(m2026.mil_8, 'techModernAirDefense');
  assert.equal(m2026.mil_10, 'techModernIcbmMissile');
  assert.equal(m2026.eco_2, 'techModernMegaIndustry');
  assert.equal(m2026.sci_1, 'techModernQuantumLab');
  assert.equal(m2026.sci_1b, 'techModernBiotechLab');
  assert.equal(m2026.sci_4b, 'techModernFusionGrid');

  const m1440 = MODE_TECH_ARTWORK_MAPS.HISTORICAL_1440;
  assert.equal(m1440.mil_1, 'unitEra1Infantry');
  assert.equal(m1440.mil_3, 'unitSahiCannon');
  assert.equal(m1440.mil_8, 'unitEra3Tank');
  assert.equal(m1440.mil_10, 'techModernIcbmMissile');
  assert.equal(m1440.mil_10b, 'unitEra4Ucav');

  // Verify semantic fallback never drops a modern military tech to medieval art
  assert.equal(
    resolveSemanticTechAssetId(
      { name: 'SİHA Sürü Doktrini', branch: 'MILITARY', tier: 2 },
      'MODERN_2026'
    ),
    'unitEra4Ucav'
  );
  assert.equal(
    resolveSemanticTechAssetId(
      { name: 'Kuantum Şifreleme', branch: 'SCIENCE', tier: 3 },
      'MODERN_2026'
    ),
    'techModernQuantumLab'
  );
  assert.equal(
    resolveSemanticTechAssetId(
      { name: 'Bilinmeyen Askeri Doktrin', branch: 'MILITARY', tier: 1 },
      'MODERN_2026'
    ),
    'unitEra4Commando'
  );
});
