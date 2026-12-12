import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActiveModProfile,
  getInstalledModProfiles,
  HOI4_HYBRID_PROFILE_ID,
  installUserModProfile,
  MODERN_UI_PROFILE_ID,
  ORIGINAL_MOD_PROFILE_ID,
  parseModThemeManifest,
  removeUserModProfile,
  setActiveModProfile,
} from './modProfiles';

const validTheme = {
  schemaVersion: 1,
  id: 'northern-command',
  name: 'Kuzey Komuta Teması',
  version: '1.0.0',
  description: 'Soğuk mavi arayüz.',
  palette: {
    accent: '#57BED0',
    surface: '#112334',
    text: '#EAF5F7',
  },
};

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  clear(): void {
    this.values.clear();
  }
}

test('theme mod profiles are safe, switchable, removable, and always retain the original game', () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: storage as unknown as Storage,
  });

  try {
    assert.equal(getActiveModProfile().id, ORIGINAL_MOD_PROFILE_ID);
    assert.ok(getInstalledModProfiles().some((profile) => profile.id === MODERN_UI_PROFILE_ID));
    assert.ok(getInstalledModProfiles().some((profile) => profile.id === HOI4_HYBRID_PROFILE_ID));

    assert.deepEqual(parseModThemeManifest(validTheme), validTheme);
    assert.throws(
      () => parseModThemeManifest({ ...validTheme, script: 'alert(1)' }),
      /yalnızca desteklenen tema alanları/
    );
    assert.throws(
      () =>
        parseModThemeManifest({
          ...validTheme,
          palette: { ...validTheme.palette, accent: 'url(javascript:alert(1))' },
        }),
      /#RRGGBB/
    );

    assert.equal(setActiveModProfile(HOI4_HYBRID_PROFILE_ID), true);
    assert.equal(getActiveModProfile().id, HOI4_HYBRID_PROFILE_ID);
    assert.equal(removeUserModProfile(HOI4_HYBRID_PROFILE_ID), false, 'built-in hybrid trial cannot be deleted');
    assert.equal(setActiveModProfile(ORIGINAL_MOD_PROFILE_ID), true);

    const installed = installUserModProfile(validTheme);
    assert.equal(installed.source, 'user');
    assert.equal(setActiveModProfile(installed.id), true);
    assert.equal(getActiveModProfile().id, installed.id);
    assert.equal(removeUserModProfile(installed.id), true);
    assert.equal(getActiveModProfile().id, ORIGINAL_MOD_PROFILE_ID);
    assert.equal(
      getInstalledModProfiles().some((profile) => profile.id === installed.id),
      false
    );
    assert.equal(removeUserModProfile(MODERN_UI_PROFILE_ID), false, 'built-in profiles cannot be deleted');
  } finally {
    if (previousStorage) {
      Object.defineProperty(globalThis, 'localStorage', previousStorage);
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }
});
