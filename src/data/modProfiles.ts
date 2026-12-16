export interface ModThemePalette {
  accent: string;
  surface: string;
  text: string;
}

export interface ModThemeManifest {
  schemaVersion: 1;
  id: string;
  name: string;
  version: string;
  description: string;
  palette: ModThemePalette;
}

export interface ModProfile extends ModThemeManifest {
  source: 'builtin' | 'user';
}

export const ORIGINAL_MOD_PROFILE_ID = 'original';
export const MODERN_UI_PROFILE_ID = 'modern-command';
export const HOI4_HYBRID_PROFILE_ID = 'hoi4-hybrid-trial';
/**
 * Temporarily disables alternative UI mods (Modern / HOI4 / user themes) so the
 * game stays locked to FLODA Original while core gameplay and HUD are refined.
 * Flip to `true` to re-enable the Mod Library and alternate HUD profiles later.
 */
export const UI_MODS_ENABLED = false;
export const MOD_PROFILE_CHANGE_EVENT = 'floda:mod-profiles-changed';
export const MAX_USER_MOD_PROFILES = 8;
export const MAX_MANIFEST_BYTES = 32 * 1024;

const USER_MOD_STORAGE_KEY = 'floda.user-theme-mods.v1';
const ACTIVE_MOD_STORAGE_KEY = 'floda.active-theme-mod.v1';
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,39}$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/;
const MANIFEST_KEYS = new Set([
  'schemaVersion',
  'id',
  'name',
  'version',
  'description',
  'palette',
]);

export const BUILT_IN_MOD_PROFILES: readonly ModProfile[] = [
  {
    schemaVersion: 1,
    id: ORIGINAL_MOD_PROFILE_ID,
    name: 'FLODA Original',
    version: '1.0.0',
    description:
      'Oyunun özgün görünümü ve kuralları. Her zaman kullanılabilir; kaldırılamaz.',
    palette: { accent: '#C89D54', surface: '#191612', text: '#F0E6D2' },
    source: 'builtin',
  },
  {
    schemaVersion: 1,
    id: MODERN_UI_PROFILE_ID,
    name: 'Modern Taktik Arayüz (Tam Dönüşüm)',
    version: '2.1.0',
    description:
      'Tüm menüleri, üst kaynak çubuğunu, komuta çekmecelerini, ayarları, minimap çerçevesini ve tüm resimli ikonları modern mat karbon-grafit vektör stile dönüştürür. Oyun kuralları aynı kalır.',
    palette: { accent: '#D8B97A', surface: '#141518', text: '#F3F4F6' },
    source: 'builtin',
  },
  {
    schemaVersion: 1,
    id: HOI4_HYBRID_PROFILE_ID,
    name: 'HOI4 × AoH3 Taktik (Deneme Modu)',
    version: '0.9.0',
    description:
      'HOI4 harita çizimi, kavisli taarruz okları, dairesel muharebe oranları, üst-sağ mini harita, komutan kartı ve camgöbeği Yürüt komuta arayüzünü içeren deneysel tam dönüşüm modu.',
    palette: { accent: '#38BDF8', surface: '#161B22', text: '#EAF0F6' },
    source: 'builtin',
  },
];

export const MOD_THEME_MANIFEST_TEMPLATE = JSON.stringify(
  {
    schemaVersion: 1,
    id: 'my-command-theme',
    name: 'Benim Arayüz Temam',
    version: '1.0.0',
    description: 'Kısa tema açıklaması.',
    palette: {
      accent: '#53BBD0',
      surface: '#102238',
      text: '#E8F5F8',
    },
  },
  null,
  2
);

let memoryUserProfiles: ModThemeManifest[] = [];
let memoryActiveProfileId = ORIGINAL_MOD_PROFILE_ID;

function getStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined'
      ? null
      : globalThis.localStorage;
  } catch {
    return null;
  }
}

function emitChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(MOD_PROFILE_CHANGE_EVENT));
}

function normalizeManifest(value: unknown): ModThemeManifest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Mod dosyası geçerli bir JSON nesnesi değil.');
  }

  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !MANIFEST_KEYS.has(key))) {
    throw new Error('Manifest yalnızca desteklenen tema alanlarını içerebilir; kod veya eklenti betiği çalıştırılmaz.');
  }
  if (input.schemaVersion !== 1) {
    throw new Error('Bu manifest sürümü desteklenmiyor (schemaVersion 1 olmalı).');
  }

  const id = typeof input.id === 'string' ? input.id.trim() : '';
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const version = typeof input.version === 'string' ? input.version.trim() : '';
  const description =
    typeof input.description === 'string' ? input.description.trim() : '';
  const palette = input.palette;

  if (!ID_PATTERN.test(id)) {
    throw new Error('Mod kimliği 2–40 karakter olmalı; yalnızca küçük harf, sayı ve tire kullanın.');
  }
  if (BUILT_IN_MOD_PROFILES.some((profile) => profile.id === id)) {
    throw new Error('Bu kimlik FLODA’nın yerleşik profillerine ayrılmış.');
  }
  if (name.length < 2 || name.length > 48) {
    throw new Error('Mod adı 2–48 karakter arasında olmalı.');
  }
  if (!VERSION_PATTERN.test(version)) {
    throw new Error('Sürüm numarası 1.0.0 biçiminde olmalı.');
  }
  if (description.length > 180) {
    throw new Error('Açıklama en fazla 180 karakter olabilir.');
  }
  if (!palette || typeof palette !== 'object' || Array.isArray(palette)) {
    throw new Error('Manifestte renk paleti bulunamadı.');
  }

  const rawPalette = palette as Record<string, unknown>;
  if (
    Object.keys(rawPalette).length !== 3 ||
    !['accent', 'surface', 'text'].every((key) => key in rawPalette)
  ) {
    throw new Error('Palet yalnızca accent, surface ve text renklerini içermeli.');
  }
  const normalizedPalette = {
    accent: typeof rawPalette.accent === 'string' ? rawPalette.accent.toUpperCase() : '',
    surface: typeof rawPalette.surface === 'string' ? rawPalette.surface.toUpperCase() : '',
    text: typeof rawPalette.text === 'string' ? rawPalette.text.toUpperCase() : '',
  };
  if (Object.values(normalizedPalette).some((color) => !HEX_COLOR_PATTERN.test(color))) {
    throw new Error('Renkler #RRGGBB biçiminde olmalı.');
  }

  return {
    schemaVersion: 1,
    id,
    name,
    version,
    description,
    palette: normalizedPalette,
  };
}

export function parseModThemeManifest(value: unknown): ModThemeManifest {
  return normalizeManifest(value);
}

function readUserManifests(): ModThemeManifest[] {
  const storage = getStorage();
  if (!storage) return memoryUserProfiles.map((profile) => ({ ...profile }));

  try {
    const raw = storage.getItem(USER_MOD_STORAGE_KEY);
    if (!raw) return memoryUserProfiles.map((profile) => ({ ...profile }));
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_USER_MOD_PROFILES)
      .flatMap((candidate) => {
        try {
          return [normalizeManifest(candidate)];
        } catch {
          return [];
        }
      });
  } catch {
    return memoryUserProfiles.map((profile) => ({ ...profile }));
  }
}

function writeUserManifests(profiles: ModThemeManifest[]): void {
  memoryUserProfiles = profiles.map((profile) => ({ ...profile }));
  try {
    getStorage()?.setItem(USER_MOD_STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Keep the in-memory copy for this session when browser storage is unavailable.
  }
}

function writeActiveProfileId(id: string): void {
  memoryActiveProfileId = id;
  try {
    getStorage()?.setItem(ACTIVE_MOD_STORAGE_KEY, id);
  } catch {
    // Keep the in-memory choice for this session when browser storage is unavailable.
  }
}

export function getInstalledModProfiles(): ModProfile[] {
  return [
    ...BUILT_IN_MOD_PROFILES,
    ...readUserManifests().map((manifest) => ({ ...manifest, source: 'user' as const })),
  ];
}

function readSavedActiveProfileId(): string {
  let savedId = memoryActiveProfileId;
  try {
    savedId = getStorage()?.getItem(ACTIVE_MOD_STORAGE_KEY) || savedId;
  } catch {
    // The in-memory default is sufficient when storage is unavailable.
  }
  return savedId;
}

export function getActiveModProfile(): ModProfile {
  const savedId = readSavedActiveProfileId();
  return (
    getInstalledModProfiles().find((profile) => profile.id === savedId) ||
    BUILT_IN_MOD_PROFILES[0]
  );
}

/**
 * Runtime profile used by the live UI. Always enforces FLODA Original while
 * `UI_MODS_ENABLED` is false, even if an earlier session stored another mod ID.
 */
export function getRuntimeActiveModProfile(): ModProfile {
  if (!UI_MODS_ENABLED) return BUILT_IN_MOD_PROFILES[0];
  return getActiveModProfile();
}

export function setActiveModProfile(id: string): boolean {
  if (!getInstalledModProfiles().some((profile) => profile.id === id)) return false;
  writeActiveProfileId(id);
  emitChange();
  return true;
}

export function installUserModProfile(value: unknown): ModProfile {
  const manifest = normalizeManifest(value);
  const existing = readUserManifests();
  if (existing.some((profile) => profile.id === manifest.id)) {
    throw new Error('Bu mod kimliği zaten yüklü.');
  }
  if (existing.length >= MAX_USER_MOD_PROFILES) {
    throw new Error(`En fazla ${MAX_USER_MOD_PROFILES} kullanıcı teması yüklenebilir.`);
  }
  writeUserManifests([...existing, manifest]);
  emitChange();
  return { ...manifest, source: 'user' };
}

export function removeUserModProfile(id: string): boolean {
  const existing = readUserManifests();
  if (!existing.some((profile) => profile.id === id)) return false;
  const wasActive = readSavedActiveProfileId() === id;
  writeUserManifests(existing.filter((profile) => profile.id !== id));
  if (wasActive) writeActiveProfileId(ORIGINAL_MOD_PROFILE_ID);
  emitChange();
  return true;
}

export function getContrastingTextColor(hexColor: string): '#07131A' | '#F7FBFC' {
  const color = HEX_COLOR_PATTERN.test(hexColor) ? hexColor.slice(1) : '000000';
  const channels = [0, 2, 4].map((offset) =>
    Number.parseInt(color.slice(offset, offset + 2), 16) / 255
  );
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  );
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  return luminance > 0.42 ? '#07131A' : '#F7FBFC';
}
