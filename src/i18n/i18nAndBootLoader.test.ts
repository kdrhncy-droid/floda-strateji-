import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import {
  getIntlLocale,
  normalizeLanguage,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  translate,
  type TranslationKey,
} from './translations';
import {
  DEFAULT_GAME_SETTINGS,
  loadGameSettings,
  saveGameSettings,
} from '../engine/gameSettings';
import { BOOT_STAGES, detectHardwareProfile } from '../engine/bootLoader';

function ensureImageExtensionHook() {
  const g = globalThis as Record<string, unknown>;
  if (g.__flodaImgHookInstalled) return;
  const regHooks = (
    nodeModule as unknown as {
      registerHooks?: (hooks: {
        load: (
          url: string,
          context: unknown,
          nextLoad: (u: string, c: unknown) => unknown
        ) => unknown;
      }) => void;
    }
  ).registerHooks;
  if (regHooks) {
    regHooks({
      load(url, context, nextLoad) {
        if (/\.(?:jpg|jpeg|png|webp|gif|svg)(?:\?.*)?$/i.test(url)) {
          return {
            format: 'module',
            shortCircuit: true,
            source: `export default ${JSON.stringify(url)};`,
          };
        }
        return nextLoad(url, context);
      },
    });
  }
  g.__flodaImgHookInstalled = true;
}

test('i18n translations: complete key parity and non-empty strings across tr and en', () => {
  const trKeys = Object.keys(TRANSLATIONS.tr) as TranslationKey[];
  const enKeys = Object.keys(TRANSLATIONS.en) as TranslationKey[];

  assert.equal(SUPPORTED_LANGUAGES.length, 2);
  assert.deepEqual(trKeys.slice().sort(), enKeys.slice().sort());

  for (const key of trKeys) {
    const trVal = TRANSLATIONS.tr[key];
    const enVal = TRANSLATIONS.en[key];
    assert.equal(typeof trVal, 'string');
    assert.equal(typeof enVal, 'string');
    assert.ok(trVal.trim().length > 0, `TR key ${key} must be non-empty`);
    assert.ok(enVal.trim().length > 0, `EN key ${key} must be non-empty`);

    const trTokens = Array.from(trVal.matchAll(/\{\{(\w+)\}\}/g)).map((m) => m[1]).sort();
    const enTokens = Array.from(enVal.matchAll(/\{\{(\w+)\}\}/g)).map((m) => m[1]).sort();
    assert.deepEqual(
      trTokens,
      enTokens,
      `Interpolation tokens mismatch on key "${key}"`
    );
  }
});

test('i18n helpers: translate(), parameter interpolation, normalizeLanguage(), and getIntlLocale()', () => {
  assert.equal(normalizeLanguage('tr'), 'tr');
  assert.equal(normalizeLanguage('en'), 'en');
  assert.equal(normalizeLanguage('fr'), 'tr');
  assert.equal(normalizeLanguage(undefined), 'tr');
  assert.equal(normalizeLanguage(null), 'tr');

  assert.equal(getIntlLocale('tr'), 'tr-TR');
  assert.equal(getIntlLocale('en'), 'en-US');

  assert.equal(translate('tr', 'title.subtitle'), 'Çağların Hükümdarı');
  assert.equal(translate('en', 'title.subtitle'), 'Ruler of Ages');

  assert.equal(
    translate('tr', 'title.filterAll', { count: 142 }),
    'Tüm Devletler (142)'
  );
  assert.equal(
    translate('en', 'title.filterAll', { count: 142 }),
    'All Nations (142)'
  );
  assert.equal(
    translate('en', 'title.startCampaignWithNation', { nation: 'Ottoman Empire' }),
    'Start Campaign as Ottoman Empire'
  );
  assert.equal(
    translate('en', 'system.autoSaveDays', { days: 90 }),
    'Every 90 Days'
  );

  // Unknown runtime language value falls back to Turkish cleanly
  assert.equal(
    translate('de' as unknown as 'tr', 'common.done'),
    'Tamam'
  );
});

test('gameSettings language persistence: defaults to tr, preserves en, normalizes invalid values, and syncs document lang', () => {
  const g = globalThis as Record<string, unknown>;
  const prevStorage = g.localStorage;
  const prevDoc = g.document;

  const storeMap = new Map<string, string>();
  g.localStorage = {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storeMap.set(k, v);
    },
    removeItem: (k: string) => {
      storeMap.delete(k);
    },
  };
  const fakeDoc = { documentElement: { lang: 'tr' } };
  g.document = fakeDoc;

  try {
    assert.equal(DEFAULT_GAME_SETTINGS.language, 'tr');
    assert.equal(loadGameSettings().language, 'tr');

    saveGameSettings({ ...DEFAULT_GAME_SETTINGS, language: 'en' });
    assert.equal(fakeDoc.documentElement.lang, 'en');
    assert.equal(loadGameSettings().language, 'en');

    storeMap.set('IMPERIUM_2026_SETTINGS_V1', JSON.stringify({ language: 'es' }));
    assert.equal(loadGameSettings().language, 'tr');
  } finally {
    g.localStorage = prevStorage;
    g.document = prevDoc;
  }
});

test('bootLoader & media catalog: 10 legacy/investment preloads, stage/tier i18n parity, and unpadded minDisplayMs', async () => {
  ensureImageExtensionHook();
  const { LEGACY_AND_INVESTMENT_PRELOAD_URLS } = await import(
    '../assets/aoh3MediaCatalog'
  );

  assert.equal(LEGACY_AND_INVESTMENT_PRELOAD_URLS.length, 10);
  assert.equal(new Set(LEGACY_AND_INVESTMENT_PRELOAD_URLS).size, 10);

  for (const stage of BOOT_STAGES) {
    const titleKey = `boot.stage.${stage.id}.title` as TranslationKey;
    const detailKey = `boot.stage.${stage.id}.detail` as TranslationKey;
    assert.ok(TRANSLATIONS.tr[titleKey] && TRANSLATIONS.en[titleKey]);
    assert.ok(TRANSLATIONS.tr[detailKey] && TRANSLATIONS.en[detailKey]);
  }

  const high = detectHardwareProfile({ cores: 12, memoryGb: 16, dpr: 2 });
  const balanced = detectHardwareProfile({ cores: 4, memoryGb: 4, dpr: 2 });
  const eco = detectHardwareProfile({ cores: 2, memoryGb: 2, dpr: 1 });

  assert.equal(high.tier, 'HIGH');
  assert.equal(high.minDisplayMs, 2300);
  assert.equal(balanced.tier, 'BALANCED');
  assert.equal(balanced.minDisplayMs, 2500);
  assert.equal(eco.tier, 'ECO');
  assert.equal(eco.minDisplayMs, 2700);

  for (const profile of [high, balanced, eco]) {
    const tierKey = `boot.tier.${profile.tier}` as TranslationKey;
    assert.ok(TRANSLATIONS.tr[tierKey] && TRANSLATIONS.en[tierKey]);
  }
});
