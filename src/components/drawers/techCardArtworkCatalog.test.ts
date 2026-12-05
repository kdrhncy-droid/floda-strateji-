import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TECH_TREE_1440 } from '../../data/tech/techTree1440Data';
import { TECH_TREE } from '../../data/tech/techTree2026Data';

test('techCardArtworkCatalog maps all 96 techs to existing paintings with zero duplicates across any 6 consecutive eras', () => {
  const catalogPath = path.resolve(
    process.cwd(),
    'src/components/drawers/techCardArtworkCatalog.ts'
  );
  const src = fs.readFileSync(catalogPath, 'utf8');

  // 1. Verify every imported image asset exists on disk
  const importRegex = /^import\s+(\w+)\s+from\s+'(\.\.\/\.\.\/assets\/images\/[^']+)';/gm;
  const symbolToFile = new Map<string, string>();
  let m: RegExpExecArray | null;
  while ((m = importRegex.exec(src)) !== null) {
    const [, symbol, relPath] = m;
    const absPath = path.resolve(path.dirname(catalogPath), relPath);
    assert.ok(
      fs.existsSync(absPath),
      `Missing artwork file for ${symbol}: ${relPath}`
    );
    symbolToFile.set(symbol, relPath);
  }
  assert.ok(
    symbolToFile.size >= 70,
    `Expected at least 70 distinct paintings, found ${symbolToFile.size}`
  );

  // 2. Parse TECH_ID_ARTWORK_MAP entries
  const entryRegex = /^\s*([a-z0-9_]+):\s*asset\((\w+),/gm;
  const techToFile = new Map<string, string>();
  while ((m = entryRegex.exec(src)) !== null) {
    const [, techId, symbol] = m;
    const file = symbolToFile.get(symbol);
    assert.ok(file, `Unknown artwork symbol ${symbol} for tech ${techId}`);
    techToFile.set(techId, file);
  }

  // 3. Verify 100% coverage & zero duplicates inside any era column and any 6 consecutive eras
  for (const [label, tree] of [
    ['1440', TECH_TREE_1440],
    ['2026', TECH_TREE],
  ] as const) {
    const byTier = new Map<number, string[]>();
    for (const tech of tree) {
      const file = techToFile.get(tech.id);
      assert.ok(file, `Tech ${tech.id} in ${label} tree has no mapped artwork`);
      const list = byTier.get(tech.tier) ?? [];
      list.push(file);
      byTier.set(tech.tier, list);
    }

    // Check every single era column (8 cards) has 0 duplicates
    for (let tier = 1; tier <= 12; tier++) {
      const files = byTier.get(tier) ?? [];
      assert.equal(
        new Set(files).size,
        files.length,
        `${label} Era ${tier} has duplicate research artwork`
      );
    }

    // Check every sliding window of 6 consecutive era columns (48 visible cards!) has 0 duplicates
    for (let startTier = 1; startTier <= 7; startTier++) {
      const windowFiles: string[] = [];
      for (let t = startTier; t < startTier + 6; t++) {
        windowFiles.push(...(byTier.get(t) ?? []));
      }
      assert.equal(
        new Set(windowFiles).size,
        windowFiles.length,
        `${label} Eras ${startTier}..${startTier + 5} contain duplicate research artwork`
      );
    }
  }
});
