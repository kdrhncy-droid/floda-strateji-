import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  IdeologyId,
  Nation,
  Territory,
} from '../types/game';
import type { InitialWorldBundle } from './core/worldTypes';
import { relationKey } from './core/diplomacyHelpers';
import { getScenarioStartYear } from '../data/scenarioRegistry';

export const COMMUNITY_SCENARIO_SCHEMA_VERSION = 1;
export const COMMUNITY_SCENARIOS_STORAGE_KEY = 'floda_community_scenarios_v1';

export interface CommunityNationOverride {
  nationId: string;
  customName?: string;
  color?: string;
  ideology?: IdeologyId;
  rulerName?: string;
  rulerTitle?: string;
  dynastyName?: string;
  treasury?: number;
  manpower?: number;
  armyMultiplier?: number;
}

export interface CommunityTerritoryTransfer {
  territoryId: string;
  newOwnerId: string;
}

export interface CommunityDiplomacyOverride {
  nationA: string;
  nationB: string;
  relationType: 'ALLIANCE' | 'WAR' | 'NON_AGGRESSION' | 'RIVAL';
}

export interface CommunityScenarioDefinition {
  schemaVersion: number;
  id: string;
  name: string;
  author: string;
  description: string;
  baseModeId: GameModeId;
  startYear: number;
  startingTension: number;
  goldMultiplier: number;
  featuredPlayerNationId: string;
  nationOverrides: CommunityNationOverride[];
  territoryTransfers: CommunityTerritoryTransfer[];
  diplomacyOverrides: CommunityDiplomacyOverride[];
  updatedAt: string;
}

export interface CommunityScenarioParseResult {
  ok: boolean;
  scenario?: CommunityScenarioDefinition;
  error?: string;
}

const VALID_BASE_MODES = new Set<GameModeId>([
  'EMPIRES_1440',
  'EMPIRES_1512',
  'EMPIRES_1683',
  'VICTORIA_1836',
  'SICK_MAN_1876',
  'GREAT_WAR_1914',
  'WW2_1934',
  'WW2_1939',
  'COLD_WAR_1950',
  'POST_SOVIET_1991',
  'STANDARD_2026',
]);

const VALID_IDEOLOGIES = new Set<IdeologyId>([
  'DEMOCRACY',
  'AUTHORITARIAN',
  'MONARCHY',
  'CONSTITUTIONAL_MONARCHY',
  'SOCIALIST',
  'MILITARY_JUNTA',
  'TECHNO_CORPORATISM',
]);

const VALID_REL_TYPES = new Set<CommunityDiplomacyOverride['relationType']>([
  'ALLIANCE',
  'WAR',
  'NON_AGGRESSION',
  'RIVAL',
]);

export function createDefaultCommunityScenario(
  baseModeId: GameModeId = 'GREAT_WAR_1914'
): CommunityScenarioDefinition {
  const startYear = getScenarioStartYear(baseModeId);
  return {
    schemaVersion: COMMUNITY_SCENARIO_SCHEMA_VERSION,
    id: `comm_${Date.now().toString(36)}`,
    name: `Alternatif ${startYear} Senaryosu`,
    author: 'Oyuncu',
    description: `${startYear} haritası üzerine kurulu özel topluluk senaryosu.`,
    baseModeId,
    startYear,
    startingTension: 45,
    goldMultiplier: 1.0,
    featuredPlayerNationId: '792',
    nationOverrides: [],
    territoryTransfers: [],
    diplomacyOverrides: [],
    updatedAt: new Date().toISOString(),
  };
}

export function serializeCommunityScenario(
  scenario: CommunityScenarioDefinition
): string {
  const clean: CommunityScenarioDefinition = {
    ...scenario,
    schemaVersion: COMMUNITY_SCENARIO_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  };
  return JSON.stringify(clean, null, 2);
}

export function parseCommunityScenarioJson(
  rawJson: string
): CommunityScenarioParseResult {
  if (!rawJson || !rawJson.trim()) {
    return { ok: false, error: 'JSON metni boş olamaz.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Geçersiz JSON biçimi. Parantez ve tırnakları kontrol edin.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Senaryo dosyası geçerli bir JSON nesnesi olmalıdır.' };
  }
  const obj = parsed as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: 'Senaryo adı 2 ile 80 karakter arasında olmalıdır.' };
  }

  const baseModeId =
    typeof obj.baseModeId === 'string' && VALID_BASE_MODES.has(obj.baseModeId as GameModeId)
      ? (obj.baseModeId as GameModeId)
      : null;
  if (!baseModeId) {
    return { ok: false, error: 'Geçersiz temel dönem kimliği (baseModeId).' };
  }

  const startYearNum = Number(obj.startYear);
  if (!Number.isFinite(startYearNum) || startYearNum < 1000 || startYearNum > 2200) {
    return { ok: false, error: 'Başlangıç yılı 1000 ile 2200 arasında olmalıdır.' };
  }

  const startingTension = Number.isFinite(Number(obj.startingTension))
    ? Math.max(0, Math.min(100, Math.round(Number(obj.startingTension))))
    : 40;
  const goldMultiplier = Number.isFinite(Number(obj.goldMultiplier))
    ? Math.max(0.25, Math.min(5, Number(obj.goldMultiplier)))
    : 1;

  const rawOverrides = Array.isArray(obj.nationOverrides) ? obj.nationOverrides : [];
  const nationOverrides: CommunityNationOverride[] = [];
  for (const item of rawOverrides) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.nationId !== 'string' || !rec.nationId.trim()) continue;
    const ov: CommunityNationOverride = { nationId: rec.nationId.trim() };
    if (typeof rec.customName === 'string' && rec.customName.trim()) {
      ov.customName = rec.customName.trim().slice(0, 48);
    }
    if (typeof rec.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(rec.color.trim())) {
      ov.color = rec.color.trim();
    }
    if (typeof rec.ideology === 'string' && VALID_IDEOLOGIES.has(rec.ideology as IdeologyId)) {
      ov.ideology = rec.ideology as IdeologyId;
    }
    if (typeof rec.rulerName === 'string' && rec.rulerName.trim()) {
      ov.rulerName = rec.rulerName.trim().slice(0, 48);
    }
    if (typeof rec.rulerTitle === 'string' && rec.rulerTitle.trim()) {
      ov.rulerTitle = rec.rulerTitle.trim().slice(0, 28);
    }
    if (typeof rec.dynastyName === 'string' && rec.dynastyName.trim()) {
      ov.dynastyName = rec.dynastyName.trim().slice(0, 40);
    }
    if (Number.isFinite(Number(rec.treasury))) {
      ov.treasury = Math.max(100, Math.min(500000, Math.round(Number(rec.treasury))));
    }
    if (Number.isFinite(Number(rec.manpower))) {
      ov.manpower = Math.max(1000, Math.min(5000000, Math.round(Number(rec.manpower))));
    }
    if (Number.isFinite(Number(rec.armyMultiplier))) {
      ov.armyMultiplier = Math.max(0.25, Math.min(4, Number(rec.armyMultiplier)));
    }
    nationOverrides.push(ov);
  }

  const rawTransfers = Array.isArray(obj.territoryTransfers) ? obj.territoryTransfers : [];
  const territoryTransfers: CommunityTerritoryTransfer[] = [];
  for (const item of rawTransfers) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.territoryId === 'string' && typeof rec.newOwnerId === 'string') {
      const territoryId = rec.territoryId.trim();
      const newOwnerId = rec.newOwnerId.trim();
      if (territoryId && newOwnerId) {
        territoryTransfers.push({ territoryId, newOwnerId });
      }
    }
  }

  const rawDip = Array.isArray(obj.diplomacyOverrides) ? obj.diplomacyOverrides : [];
  const diplomacyOverrides: CommunityDiplomacyOverride[] = [];
  for (const item of rawDip) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const nationA = typeof rec.nationA === 'string' ? rec.nationA.trim() : '';
    const nationB = typeof rec.nationB === 'string' ? rec.nationB.trim() : '';
    const relationType =
      typeof rec.relationType === 'string' &&
      VALID_REL_TYPES.has(rec.relationType as CommunityDiplomacyOverride['relationType'])
        ? (rec.relationType as CommunityDiplomacyOverride['relationType'])
        : null;
    if (nationA && nationB && nationA !== nationB && relationType) {
      diplomacyOverrides.push({ nationA, nationB, relationType });
    }
  }

  const scenario: CommunityScenarioDefinition = {
    schemaVersion: COMMUNITY_SCENARIO_SCHEMA_VERSION,
    id:
      typeof obj.id === 'string' && obj.id.trim().length > 0
        ? obj.id.trim().slice(0, 60)
        : `comm_${Date.now().toString(36)}`,
    name,
    author:
      typeof obj.author === 'string' && obj.author.trim()
        ? obj.author.trim().slice(0, 40)
        : 'Topluluk',
    description:
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim().slice(0, 220)
        : `${Math.round(startYearNum)} topluluk senaryosu.`,
    baseModeId,
    startYear: Math.round(startYearNum),
    startingTension,
    goldMultiplier,
    featuredPlayerNationId:
      typeof obj.featuredPlayerNationId === 'string' && obj.featuredPlayerNationId.trim()
        ? obj.featuredPlayerNationId.trim()
        : '792',
    nationOverrides,
    territoryTransfers,
    diplomacyOverrides,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt
        : new Date().toISOString(),
  };

  return { ok: true, scenario };
}

export interface AppliedCommunityScenarioResult {
  bundle: InitialWorldBundle;
  startingWars: ActiveWar[];
  recommendedPlayerNationId: string;
}

/**
 * Purely applies a CommunityScenarioDefinition onto a cloned base InitialWorldBundle
 * without mutating the source bundle.
 */
export function applyCommunityScenarioToBundle(
  sourceBundle: InitialWorldBundle,
  scenario: CommunityScenarioDefinition
): AppliedCommunityScenarioResult {
  const nations: Record<string, Nation> = {};
  for (const [id, n] of Object.entries(sourceBundle.nations)) {
    nations[id] = {
      ...n,
      treasury: Math.max(100, Math.round(n.treasury * (scenario.goldMultiplier || 1))),
      ruler: n.ruler ? { ...n.ruler } : undefined,
      unlockedTechs: [...(n.unlockedTechs || [])],
      enactedReforms: [...(n.enactedReforms || [])],
      budget: { ...n.budget },
    };
  }
  const territories: Record<string, Territory> = {};
  for (const [id, t] of Object.entries(sourceBundle.territories)) {
    territories[id] = {
      ...t,
      buildings: { ...t.buildings },
      neighbors: [...t.neighbors],
      units: { ...t.units },
    };
  }
  const relations: Record<string, DiplomaticRelation> = {};
  for (const [k, r] of Object.entries(sourceBundle.relations)) {
    relations[k] = { ...r };
  }
  const features = sourceBundle.features.map((f) => ({ ...f }));

  // 1. Apply territory transfers
  for (const transfer of scenario.territoryTransfers) {
    const terr = territories[transfer.territoryId];
    if (!terr || !nations[transfer.newOwnerId]) continue;
    terr.ownerId = transfer.newOwnerId;
    terr.coreOwnerId = transfer.newOwnerId;
    terr.assimilation = 85;
    terr.isCapital = false;
  }

  // 2. Apply nation overrides
  for (const ov of scenario.nationOverrides) {
    const nation = nations[ov.nationId];
    if (!nation) continue;
    if (ov.customName) nation.name = ov.customName;
    if (ov.color) nation.color = ov.color;
    if (ov.ideology) nation.ideology = ov.ideology;
    if (ov.treasury !== undefined) nation.treasury = ov.treasury;
    if (ov.manpower !== undefined) nation.manpower = ov.manpower;
    if (ov.rulerName) {
      nation.ruler = {
        id: nation.ruler?.id || `comm_ruler_${ov.nationId}`,
        name: ov.rulerName,
        title: ov.rulerTitle || nation.ruler?.title || 'Lider',
        dynastyName: ov.dynastyName || nation.ruler?.dynastyName || nation.name,
        birthYear: scenario.startYear - 42,
        reignStartYear: scenario.startYear,
        reignStartTick: 0,
        admin: nation.ruler?.admin ?? 5,
        diplomacy: nation.ruler?.diplomacy ?? 5,
        military: nation.ruler?.military ?? 5,
        traitId: nation.ruler?.traitId ?? 'REFORMER',
      };
    }
    if (ov.armyMultiplier && ov.armyMultiplier !== 1) {
      for (const terr of Object.values(territories)) {
        if (terr.ownerId === ov.nationId && terr.garrison > 0) {
          terr.garrison = Math.max(200, Math.round(terr.garrison * ov.armyMultiplier));
        }
      }
    }
  }

  // 3. Apply diplomacy overrides & starting wars
  const startingWars: ActiveWar[] = [];
  const seenWarPairs = new Set<string>();
  for (const dip of scenario.diplomacyOverrides) {
    if (!nations[dip.nationA] || !nations[dip.nationB] || dip.nationA === dip.nationB) {
      continue;
    }
    const key = relationKey(dip.nationA, dip.nationB);
    const [nationA, nationB] =
      dip.nationA < dip.nationB ? [dip.nationA, dip.nationB] : [dip.nationB, dip.nationA];
    const baseRel = relations[key] || {
      nationA,
      nationB,
      score: 0,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasMilitaryAccess: false,
      hasEmbargo: false,
      truceUntilTick: 0,
    };

    if (dip.relationType === 'ALLIANCE') {
      relations[key] = {
        ...baseRel,
        score: Math.max(baseRel.score, 85),
        isAllied: true,
        allianceType: 'DEFENSIVE',
        hasMilitaryAccess: true,
        hasEmbargo: false,
      };
    } else if (dip.relationType === 'NON_AGGRESSION') {
      relations[key] = {
        ...baseRel,
        score: Math.max(baseRel.score, 25),
        hasNonAggression: true,
      };
    } else if (dip.relationType === 'RIVAL') {
      relations[key] = {
        ...baseRel,
        score: -75,
        isAllied: false,
        allianceType: null,
        hasNonAggression: false,
      };
    } else if (dip.relationType === 'WAR') {
      relations[key] = {
        ...baseRel,
        score: -100,
        isAllied: false,
        allianceType: null,
        hasNonAggression: false,
        hasTradeAgreement: false,
        hasMilitaryAccess: false,
        truceUntilTick: 0,
      };
      if (!seenWarPairs.has(key)) {
        seenWarPairs.add(key);
        startingWars.push({
          id: `comm_war_${nationA}_${nationB}`,
          name: `${nations[dip.nationA].name} – ${nations[dip.nationB].name} Savaşı`,
          attackerId: dip.nationA,
          defenderId: dip.nationB,
          attackers: [dip.nationA],
          defenders: [dip.nationB],
          startedTick: 0,
          attackerWarScore: 0,
          casualtiesAttacker: 0,
          casualtiesDefender: 0,
        });
      }
    }
  }

  const recommendedPlayerNationId = nations[scenario.featuredPlayerNationId]
    ? scenario.featuredPlayerNationId
    : nations['792']
    ? '792'
    : Object.keys(nations)[0];

  return {
    bundle: { features, nations, territories, relations },
    startingWars,
    recommendedPlayerNationId,
  };
}
