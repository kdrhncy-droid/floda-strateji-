import { readdirSync, readFileSync } from 'node:fs';
import { basename, relative, resolve } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const projectRoot = process.cwd();
const ignoredDirectories = new Set([
  '.git',
  'node_modules',
  'dist',
  'coverage',
  '.cache',
  'e2e',
  'e2e-pwa',
  'playwright-report',
  'test-results',
]);
const testFilePattern = /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs|cjs)$/;
const testFiles = [];

function collectTestFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) collectTestFiles(absolutePath);
    } else if (entry.isFile() && testFilePattern.test(entry.name)) {
      testFiles.push(relative(projectRoot, absolutePath));
    }
  }
}

collectTestFiles(projectRoot);
testFiles.sort();

const argv = process.argv.slice(2);
const onlyChanged = argv.includes('--changed');
/** Doğrudan dosya yolu verilirse yalnızca onlar çalışır: `npm test -- src/engine/x.test.ts` */
const explicitFiles = argv.filter((a) => !a.startsWith('--'));

function git(args) {
  try {
    return execFileSync('git', args, { cwd: projectRoot, encoding: 'utf8' })
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Değişen dosyalardan etkilenen test dosyalarını seçer.
 * Kural: test dosyası değiştiyse kendisi; kaynak dosya değiştiyse o modülün
 * adını import eden testler. Eşleşme yoksa (ör. sadece doküman değişti) tüm
 * testler çalışır — sessizce hiçbir şey çalıştırmamak daha kötü olurdu.
 */
function collectChangedTests() {
  const changed = new Set([
    ...git(['diff', '--name-only', 'origin/main...HEAD']),
    ...git(['diff', '--name-only', 'HEAD']),
    ...git(['ls-files', '--others', '--exclude-standard']),
  ]);

  const changedTests = new Set();
  const changedModules = new Map(); // modül adı -> kaynak dosya

  for (const file of changed) {
    if (testFilePattern.test(file)) {
      changedTests.add(file);
      continue;
    }
    if (!/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(file)) continue;
    const name = basename(file).replace(/\.(?:ts|tsx|js|jsx|mjs|cjs)$/, '');
    changedModules.set(name, file);
  }

  const matched = new Set(changedTests);
  if (changedModules.size > 0) {
    for (const testFile of testFiles) {
      if (matched.has(testFile)) continue;
      const content = readFileSync(resolve(projectRoot, testFile), 'utf8');
      for (const name of changedModules.keys()) {
        const importPattern = new RegExp(`from\\s+['"][^'"]*/${name}['"]`);
        if (importPattern.test(content)) {
          matched.add(testFile);
          break;
        }
      }
    }
  }

  if (matched.size === 0) {
    console.log(
      'Değişen kaynak dosyalarla eşleşen test bulunamadı → tüm testler çalıştırılıyor.'
    );
    return testFiles;
  }
  return [...matched].sort();
}

let selected = testFiles;
let label = 'tüm testler';

if (explicitFiles.length > 0) {
  selected = explicitFiles;
  label = 'verilen dosyalar';
} else if (onlyChanged) {
  selected = collectChangedTests();
  label = 'değişenlere bağlı testler';
}

if (selected.length === 0) {
  console.error('Test dosyası bulunamadı (.test.* veya .spec.*).');
  process.exitCode = 1;
} else {
  console.log(`${selected.length}/${testFiles.length} test dosyası (${label}):`);
  for (const file of selected) console.log(`- ${file}`);

  const startedAt = Date.now();
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', '--test', ...selected],
    { cwd: projectRoot, stdio: 'inherit' }
  );

  if (result.error) {
    console.error(result.error);
    process.exitCode = 1;
  } else {
    process.exitCode = result.status ?? 1;
  }
  console.log(`\nSüre: ${((Date.now() - startedAt) / 1000).toFixed(1)} sn`);
}
