import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const SRC_DIR = path.resolve(ROOT_DIR, 'src');
const BASELINE_PATH = path.resolve(ROOT_DIR, 'scripts', 'architecture-baseline.json');

const MAX_NEW_FILE_LINES = 650;
const BASELINE_GROWTH_BUFFER = 15;

const UPDATE_BASELINE = process.argv.includes('--update-baseline');
const SHOW_REPORT = process.argv.includes('--report');

function walkProdFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'testHelpers') continue;
      results.push(...walkProdFiles(full));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.(test|spec)\.(ts|tsx)$/.test(entry.name)
    ) {
      results.push(full);
    }
  }
  return results;
}

function resolveImportTarget(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  for (const cand of candidates) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

function toPosix(p) {
  return p.replace(/\\/g, '/');
}

const srcFiles = walkProdFiles(SRC_DIR).sort();
const serverEntry = path.resolve(ROOT_DIR, 'server.ts');
const allProdFiles = fs.existsSync(serverEntry) ? [serverEntry, ...srcFiles] : [...srcFiles];

const graph = new Map();
const layerViolations = [];
const typeSafetyViolations = [];
const currentEngineSoundImports = new Set();
const currentEngineBrowserGlobals = new Set();
const currentLargeFiles = {};

const importSpecRegex = /(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g;
const soundImportRegex = /(?:soundEngine|musicEngine)/;
const browserGlobalRegex = /\b(?:window|document|localStorage|sessionStorage|AudioContext)\b/;
const anyTypeRegex = /(?::\s*any\b|\bas\s+any\b)/;
const tsSuppressRegex = /@ts-(?:ignore|expect-error|nocheck)\b/;

for (const file of allProdFiles) {
  const relRoot = toPosix(path.relative(ROOT_DIR, file));
  const isInSrc = file.startsWith(SRC_DIR + path.sep);
  const relSrc = isInSrc ? toPosix(path.relative(SRC_DIR, file)) : null;
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');

  // 1. Type-safety lock: no explicit `any` or `@ts-ignore` / `@ts-expect-error` in production code
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) {
      if (tsSuppressRegex.test(trimmed)) {
        typeSafetyViolations.push(`${relRoot}:${i + 1} contains TypeScript suppression directive`);
      }
      continue;
    }
    if (anyTypeRegex.test(line)) {
      typeSafetyViolations.push(`${relRoot}:${i + 1} uses explicit \`any\``);
    }
    if (tsSuppressRegex.test(line)) {
      typeSafetyViolations.push(`${relRoot}:${i + 1} contains TypeScript suppression directive`);
    }
  }

  // 2. Track large non-data files (> MAX_NEW_FILE_LINES)
  const isStaticDataFile = relRoot.startsWith('src/data/');
  if (!isStaticDataFile && lines.length > MAX_NEW_FILE_LINES) {
    currentLargeFiles[relRoot] = lines.length;
  }

  if (!relSrc) continue;

  // 3. Build full src/ dependency graph & check strict architectural layer boundaries
  const deps = new Set();
  importSpecRegex.lastIndex = 0;
  let match;
  while ((match = importSpecRegex.exec(content)) !== null) {
    const spec = match[1];
    const target = resolveImportTarget(file, spec);
    if (target && target.startsWith(SRC_DIR + path.sep)) {
      const targetRel = toPosix(path.relative(SRC_DIR, target));
      deps.add(targetRel);

      if (relSrc.startsWith('engine/')) {
        if (/^(components|hooks|store|server|services)\//.test(targetRel)) {
          layerViolations.push(`${relRoot} -> src/${targetRel} (engine must not depend on UI/store/server/services)`);
        }
        if (soundImportRegex.test(targetRel)) {
          currentEngineSoundImports.add(relRoot);
        }
      } else if (relSrc.startsWith('types/')) {
        if (/^(components|hooks|store|server|services|engine|map)\//.test(targetRel)) {
          layerViolations.push(`${relRoot} -> src/${targetRel} (types must remain dependency-free)`);
        }
      } else if (relSrc.startsWith('server/')) {
        if (/^(components|hooks|store|map|services)\//.test(targetRel)) {
          layerViolations.push(`${relRoot} -> src/${targetRel} (server must not depend on client UI/store/map/services)`);
        }
      }
    }
  }
  graph.set(relSrc, [...deps]);

  // 4. Track engine side-effect leaks (browser globals in executable code, ignoring comments)
  if (relSrc.startsWith('engine/')) {
    const codeWithoutComments = content
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '');
    if (browserGlobalRegex.test(codeWithoutComments)) {
      currentEngineBrowserGlobals.add(relRoot);
    }
  }
}

// 5. Full src/ circular dependency detection
const visited = new Set();
const stack = new Set();
const cycles = [];

function dfs(node, trail) {
  visited.add(node);
  stack.add(node);
  for (const next of graph.get(node) || []) {
    if (!visited.has(next)) {
      dfs(next, [...trail, next]);
    } else if (stack.has(next)) {
      const idx = trail.indexOf(next);
      cycles.push([...trail.slice(idx), next].join(' -> '));
    }
  }
  stack.delete(node);
}

for (const node of graph.keys()) {
  if (!visited.has(node)) dfs(node, [node]);
}

const sortedSoundImports = [...currentEngineSoundImports].sort();
const sortedBrowserGlobals = [...currentEngineBrowserGlobals].sort();
const sortedLargeFiles = Object.fromEntries(
  Object.entries(currentLargeFiles).sort(([a], [b]) => a.localeCompare(b))
);

if (UPDATE_BASELINE) {
  const baselinePayload = {
    maxNewFileLines: MAX_NEW_FILE_LINES,
    baselineGrowthBuffer: BASELINE_GROWTH_BUFFER,
    engineSoundImports: sortedSoundImports,
    engineBrowserGlobals: sortedBrowserGlobals,
    largeFiles: sortedLargeFiles,
  };
  fs.writeFileSync(BASELINE_PATH, `${JSON.stringify(baselinePayload, null, 2)}\n`, 'utf8');
  console.log(
    `✅ Updated ${toPosix(path.relative(ROOT_DIR, BASELINE_PATH))} ` +
      `(soundImports: ${sortedSoundImports.length}, browserGlobals: ${sortedBrowserGlobals.length}, largeFiles: ${Object.keys(sortedLargeFiles).length}).`
  );
  process.exit(0);
}

// 6. Ratchet check against scripts/architecture-baseline.json
const ratchetViolations = [];
const ratchetImprovements = [];

if (fs.existsSync(BASELINE_PATH)) {
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  const allowedSound = new Set(baseline.engineSoundImports || []);
  const allowedGlobals = new Set(baseline.engineBrowserGlobals || []);
  const allowedLarge = baseline.largeFiles || {};
  const buffer = typeof baseline.baselineGrowthBuffer === 'number'
    ? baseline.baselineGrowthBuffer
    : BASELINE_GROWTH_BUFFER;

  for (const f of sortedSoundImports) {
    if (!allowedSound.has(f)) {
      ratchetViolations.push(`New engine -> sound/music import in ${f} (return effect events instead)`);
    }
  }
  for (const f of allowedSound) {
    if (!currentEngineSoundImports.has(f)) {
      ratchetImprovements.push(`Removed engine sound import from ${f}`);
    }
  }

  for (const f of sortedBrowserGlobals) {
    if (!allowedGlobals.has(f)) {
      ratchetViolations.push(`New engine browser global access in ${f} (keep domain pure)`);
    }
  }
  for (const f of allowedGlobals) {
    if (!currentEngineBrowserGlobals.has(f)) {
      ratchetImprovements.push(`Removed engine browser global access from ${f}`);
    }
  }

  for (const [f, count] of Object.entries(sortedLargeFiles)) {
    if (!(f in allowedLarge)) {
      ratchetViolations.push(
        `New/grown file ${f} is ${count} lines (limit for new files is ${MAX_NEW_FILE_LINES} lines)`
      );
    } else if (count > allowedLarge[f] + buffer) {
      ratchetViolations.push(
        `Monolith ${f} grew to ${count} lines (baseline ${allowedLarge[f]} + ${buffer} buffer)`
      );
    }
  }
  for (const [f, prevLines] of Object.entries(allowedLarge)) {
    const nowLines = sortedLargeFiles[f];
    if (nowLines === undefined) {
      ratchetImprovements.push(`${f} dropped below ${MAX_NEW_FILE_LINES} lines (was ${prevLines}L)`);
    } else if (nowLines <= prevLines - 50) {
      ratchetImprovements.push(`${f} shrank from ${prevLines}L to ${nowLines}L`);
    }
  }
} else {
  ratchetViolations.push(
    `Missing ${toPosix(path.relative(ROOT_DIR, BASELINE_PATH))}. Run: node scripts/check-circular-deps.mjs --update-baseline`
  );
}

const totalErrors =
  cycles.length +
  layerViolations.length +
  typeSafetyViolations.length +
  ratchetViolations.length;

if (totalErrors > 0) {
  if (cycles.length > 0) {
    console.error('❌ Circular dependencies detected in src/:');
    for (const c of cycles) console.error(`  - ${c}`);
  }
  if (layerViolations.length > 0) {
    console.error('❌ Architectural layer violations detected:');
    for (const v of layerViolations) console.error(`  - ${v}`);
  }
  if (typeSafetyViolations.length > 0) {
    console.error('❌ Type-safety violations detected:');
    for (const v of typeSafetyViolations) console.error(`  - ${v}`);
  }
  if (ratchetViolations.length > 0) {
    console.error('❌ Technical-debt ratchet violations detected:');
    for (const v of ratchetViolations) console.error(`  - ${v}`);
  }
  process.exit(1);
}

const engineCount = [...graph.keys()].filter((k) => k.startsWith('engine/')).length;
console.log(
  `✅ Architecture check passed: 0 circular dependencies, 0 layer violations, 0 type-safety violations across ${graph.size} src files (${engineCount} engine files).`
);

if (SHOW_REPORT || ratchetImprovements.length > 0) {
  if (ratchetImprovements.length > 0) {
    console.log(
      `📉 Debt reduced (${ratchetImprovements.length} improvement(s) — run with --update-baseline to lock in):`
    );
    for (const imp of ratchetImprovements) console.log(`  - ${imp}`);
  }
  if (SHOW_REPORT) {
    console.log(
      `📊 Current debt baseline: engineSoundImports=${sortedSoundImports.length}, engineBrowserGlobals=${sortedBrowserGlobals.length}, largeFiles(>${MAX_NEW_FILE_LINES}L)=${Object.keys(sortedLargeFiles).length}`
    );
  }
}
