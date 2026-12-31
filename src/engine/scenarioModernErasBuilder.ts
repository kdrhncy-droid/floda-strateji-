import type { DiplomaticRelation, IdeologyId, Nation, Territory } from '../types/game';
import type { InitialWorldBundle } from './core/worldTypes';
import { relationKey } from './core/diplomacyHelpers';
import { transformBundleTo1876Scenario } from './scenario1876Builder';
import { transformBundleTo1934Scenario } from './scenario1934Builder';

interface NationAdjustment {
  name?: string;
  color?: string;
  ideology?: IdeologyId;
  treasuryMult?: number;
  treasuryBonus?: number;
  manpowerMult?: number;
  armyMult?: number;
  stability?: number;
  unlockedTechs?: string[];
  modernizedArmyTier?: number;
}

interface EraDiplomacySeed {
  a: string;
  b: string;
  score: number;
  isAllied?: boolean;
  allianceType?: 'DEFENSIVE' | 'OFFENSIVE' | null;
  hasTradeAgreement?: boolean;
  hasNonAggression?: boolean;
}

export function cloneScenarioBundle(bundle: InitialWorldBundle): InitialWorldBundle {
  const nations: Record<string, Nation> = {};
  for (const [id, n] of Object.entries(bundle.nations)) {
    nations[id] = {
      ...n,
      unlockedTechs: [...(n.unlockedTechs || [])],
      enactedReforms: [...(n.enactedReforms || [])],
      budget: { ...n.budget },
    };
  }
  const territories: Record<string, Territory> = {};
  for (const [id, t] of Object.entries(bundle.territories)) {
    territories[id] = {
      ...t,
      buildings: { ...t.buildings },
      neighbors: [...t.neighbors],
      units: { ...t.units },
    };
  }
  const relations: Record<string, DiplomaticRelation> = {};
  for (const [k, r] of Object.entries(bundle.relations)) {
    relations[k] = { ...r };
  }
  return {
    features: bundle.features.map((f) => ({ ...f })),
    nations,
    territories,
    relations,
  };
}

/**
 * Cleanly transfers all provinces of `absorbedIds` into `masterId`, removing
 * empty absorbed states from `bundle.nations` and preserving core integrity.
 */
export function absorbCountriesIntoNation(
  bundle: InitialWorldBundle,
  masterId: string,
  absorbedIds: readonly string[],
  grantCore = false
): void {
  const master = bundle.nations[masterId];
  if (!master) return;
  const absorbedSet = new Set(absorbedIds.filter((id) => id !== masterId));
  if (absorbedSet.size === 0) return;

  for (const terr of Object.values(bundle.territories)) {
    if (!terr || !absorbedSet.has(terr.ownerId)) continue;
    terr.ownerId = masterId;
    terr.isCapital = false;
    if (grantCore) {
      terr.coreOwnerId = masterId;
      terr.assimilation = Math.max(terr.assimilation ?? 65, 85);
    } else {
      terr.assimilation = Math.min(terr.assimilation ?? 65, 58);
    }
  }

  for (const oldId of absorbedSet) {
    const oldNation = bundle.nations[oldId];
    if (oldNation) {
      master.treasury = Math.round(master.treasury + Math.max(0, oldNation.treasury * 0.3));
      master.manpower = Math.round(master.manpower + Math.max(0, oldNation.manpower * 0.55));
      delete bundle.nations[oldId];
    }
  }

  for (const [k, rel] of Object.entries(bundle.relations)) {
    if (absorbedSet.has(rel.nationA) || absorbedSet.has(rel.nationB)) {
      delete bundle.relations[k];
    }
  }
}

export function applyNationAdjustments(
  bundle: InitialWorldBundle,
  adjustments: Record<string, NationAdjustment>
): void {
  for (const [nationId, adj] of Object.entries(adjustments)) {
    const nation = bundle.nations[nationId];
    if (!nation) continue;
    if (adj.name) nation.name = adj.name;
    if (adj.color) nation.color = adj.color;
    if (adj.ideology) nation.ideology = adj.ideology;
    if (adj.treasuryMult !== undefined) {
      nation.treasury = Math.max(200, Math.round(nation.treasury * adj.treasuryMult));
    }
    if (adj.treasuryBonus !== undefined) {
      nation.treasury = Math.max(200, Math.round(nation.treasury + adj.treasuryBonus));
    }
    if (adj.manpowerMult !== undefined) {
      nation.manpower = Math.max(1500, Math.round(nation.manpower * adj.manpowerMult));
    }
    if (adj.stability !== undefined) {
      nation.stability = Math.max(20, Math.min(100, adj.stability));
    }
    if (adj.unlockedTechs) {
      nation.unlockedTechs = [...adj.unlockedTechs];
    }
    if (adj.modernizedArmyTier !== undefined) {
      nation.modernizedArmyTier = adj.modernizedArmyTier;
    }
    if (adj.armyMult !== undefined && adj.armyMult !== 1) {
      for (const terr of Object.values(bundle.territories)) {
        if (terr.ownerId === nationId && terr.garrison > 0) {
          terr.garrison = Math.max(200, Math.round(terr.garrison * adj.armyMult));
        }
      }
    }
  }
}

export function seedEraDiplomacy(
  bundle: InitialWorldBundle,
  seeds: readonly EraDiplomacySeed[]
): void {
  // Clear inherited alliances from the base template so only authentic era blocs consume diplomatic quotas
  for (const rel of Object.values(bundle.relations)) {
    if (rel.isAllied || rel.allianceType) {
      rel.isAllied = false;
      rel.allianceType = null;
      rel.allianceExpiresAtTick = undefined;
    }
  }
  for (const s of seeds) {
    if (!bundle.nations[s.a] || !bundle.nations[s.b] || s.a === s.b) continue;
    const key = relationKey(s.a, s.b);
    const [nationA, nationB] = s.a < s.b ? [s.a, s.b] : [s.b, s.a];
    const existing = bundle.relations[key];
    bundle.relations[key] = {
      nationA,
      nationB,
      score: s.score,
      isAllied: Boolean(s.isAllied),
      allianceType: s.isAllied ? (s.allianceType ?? 'DEFENSIVE') : null,
      hasNonAggression: Boolean(s.hasNonAggression ?? existing?.hasNonAggression),
      hasTradeAgreement: Boolean(s.hasTradeAgreement ?? existing?.hasTradeAgreement),
      hasMilitaryAccess: Boolean(s.isAllied || existing?.hasMilitaryAccess),
      hasEmbargo: false,
      truceUntilTick: 0,
    };
  }
}

export function ensureValidCapitalsAndOwners(bundle: InitialWorldBundle): void {
  const ownedByNation: Record<string, Territory[]> = {};
  for (const terr of Object.values(bundle.territories)) {
    if (!bundle.nations[terr.ownerId]) continue;
    if (!ownedByNation[terr.ownerId]) ownedByNation[terr.ownerId] = [];
    ownedByNation[terr.ownerId].push(terr);
  }
  for (const [nationId, nation] of Object.entries(bundle.nations)) {
    const owned = ownedByNation[nationId];
    if (!owned || owned.length === 0) {
      delete bundle.nations[nationId];
      continue;
    }
    const hasValidCap =
      nation.capitalTerritoryId &&
      bundle.territories[nation.capitalTerritoryId]?.ownerId === nationId;
    if (!hasValidCap) {
      owned.sort((a, b) => b.population - a.population);
      const cap = owned[0];
      nation.capitalTerritoryId = cap.id;
      cap.isCapital = true;
    }
  }
}

/**
 * 1836: Viktorya & Tanzimat Çağı
 * Pre-unification Prussia & Austria, Ottoman Sultan II. Mahmud vs. Kavalalı Mehmed Ali,
 * British industrial dominance, Qing China, Tokugawa Japan, and early Americas.
 */
export function transformBundleTo1836Scenario(
  baseBundle: InitialWorldBundle
): InitialWorldBundle {
  const bundle = cloneScenarioBundle(transformBundleTo1876Scenario(baseBundle));

  applyNationAdjustments(bundle, {
    '792': {
      name: 'Osmanlı İmparatorluğu',
      ideology: 'MONARCHY',
      treasuryMult: 1.08,
      armyMult: 1.06,
      stability: 70,
      unlockedTechs: ['eco_1', 'mil_1', 'adm_1'],
      modernizedArmyTier: 1,
    },
    '276': {
      name: 'Prusya Krallığı',
      color: '#475569',
      ideology: 'MONARCHY',
      treasuryMult: 0.78,
      armyMult: 0.82,
      stability: 84,
      unlockedTechs: ['eco_1', 'mil_1', 'mil_2', 'adm_1', 'sci_1'],
      modernizedArmyTier: 2,
    },
    '040': {
      name: 'Avusturya İmparatorluğu',
      color: '#eab308',
      ideology: 'MONARCHY',
      treasuryMult: 1.12,
      armyMult: 1.08,
      stability: 76,
    },
    '250': {
      name: 'Fransa Krallığı',
      ideology: 'CONSTITUTIONAL_MONARCHY',
      treasuryMult: 1.05,
      stability: 78,
    },
    '826': {
      name: 'Britanya İmparatorluğu',
      ideology: 'CONSTITUTIONAL_MONARCHY',
      treasuryMult: 1.15,
      stability: 88,
    },
    '643': {
      name: 'Rus İmparatorluğu',
      ideology: 'MONARCHY',
      treasuryMult: 1.02,
      armyMult: 1.12,
      stability: 78,
    },
    '380': {
      name: 'Sardinya-Piyemonte Krallığı',
      ideology: 'MONARCHY',
      treasuryMult: 0.76,
      armyMult: 0.75,
    },
    '392': {
      name: 'Tokugawa Şogunluğu',
      ideology: 'MONARCHY',
      treasuryMult: 0.85,
      unlockedTechs: ['eco_1', 'mil_1'],
      modernizedArmyTier: 0,
    },
    '818': {
      name: 'Mısır Hidivliği (Kavalalı)',
      ideology: 'MONARCHY',
      treasuryMult: 1.35,
      armyMult: 1.3,
      stability: 82,
    },
    '840': {
      name: 'Amerika Birleşik Devletleri',
      ideology: 'DEMOCRACY',
      treasuryMult: 0.78,
      armyMult: 0.7,
    },
  });

  seedEraDiplomacy(bundle, [
    { a: '040', b: '643', score: 62, isAllied: true, allianceType: 'DEFENSIVE' }, // Holy Alliance
    { a: '040', b: '276', score: 48, hasNonAggression: true },
    { a: '826', b: '250', score: 54, hasTradeAgreement: true }, // Liberal Entente
    { a: '826', b: '792', score: 52, hasTradeAgreement: true },
    { a: '792', b: '818', score: -68 }, // Ottoman-Egyptian crisis
    { a: '792', b: '643', score: -42 },
    { a: '840', b: '484', score: -48 }, // Texas crisis
  ]);

  ensureValidCapitalsAndOwners(bundle);
  return bundle;
}

/**
 * 1914: Büyük Savaşın Eşiğinde
 * Triple Entente (UK, France, Russia) vs. Central Powers (Germany, Austria-Hungary, Ottoman tilt).
 */
export function transformBundleTo1914Scenario(
  baseBundle: InitialWorldBundle
): InitialWorldBundle {
  const bundle = cloneScenarioBundle(transformBundleTo1876Scenario(baseBundle));

  applyNationAdjustments(bundle, {
    '792': {
      name: 'Osmanlı İmparatorluğu',
      ideology: 'CONSTITUTIONAL_MONARCHY',
      treasuryMult: 1.05,
      armyMult: 1.18,
      stability: 66,
      unlockedTechs: ['eco_1', 'eco_2', 'mil_1', 'mil_2', 'adm_1', 'sci_1'],
      modernizedArmyTier: 2,
    },
    '276': {
      name: 'Alman İmparatorluğu',
      ideology: 'MONARCHY',
      treasuryMult: 1.32,
      armyMult: 1.36,
      manpowerMult: 1.25,
      stability: 86,
      unlockedTechs: ['eco_1', 'eco_2', 'eco_3', 'mil_1', 'mil_2', 'mil_3', 'adm_1', 'sci_1', 'sci_2'],
      modernizedArmyTier: 3,
    },
    '040': {
      name: 'Avusturya-Macaristan İmparatorluğu',
      ideology: 'MONARCHY',
      treasuryMult: 1.14,
      armyMult: 1.22,
      stability: 68,
      unlockedTechs: ['eco_1', 'eco_2', 'mil_1', 'mil_2', 'adm_1', 'sci_1'],
      modernizedArmyTier: 2,
    },
    '826': {
      name: 'Britanya İmparatorluğu',
      ideology: 'CONSTITUTIONAL_MONARCHY',
      treasuryMult: 1.35,
      armyMult: 1.2,
      stability: 88,
      unlockedTechs: ['eco_1', 'eco_2', 'eco_3', 'mil_1', 'mil_2', 'mil_3', 'adm_1', 'sci_1', 'sci_2'],
      modernizedArmyTier: 3,
    },
    '250': {
      name: 'Fransa Üçüncü Cumhuriyeti',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.22,
      armyMult: 1.28,
      stability: 82,
      unlockedTechs: ['eco_1', 'eco_2', 'mil_1', 'mil_2', 'mil_3', 'adm_1', 'sci_1', 'sci_2'],
      modernizedArmyTier: 3,
    },
    '643': {
      name: 'Rus İmparatorluğu',
      ideology: 'MONARCHY',
      treasuryMult: 1.15,
      armyMult: 1.35,
      manpowerMult: 1.35,
      stability: 66,
      unlockedTechs: ['eco_1', 'eco_2', 'mil_1', 'mil_2', 'adm_1', 'sci_1'],
      modernizedArmyTier: 2,
    },
    '392': {
      name: 'Japon İmparatorluğu',
      ideology: 'CONSTITUTIONAL_MONARCHY',
      treasuryMult: 1.3,
      armyMult: 1.35,
      stability: 86,
      unlockedTechs: ['eco_1', 'eco_2', 'mil_1', 'mil_2', 'mil_3', 'sci_1', 'sci_2'],
      modernizedArmyTier: 3,
    },
    '840': {
      name: 'Amerika Birleşik Devletleri',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.45,
      armyMult: 1.15,
      stability: 90,
      unlockedTechs: ['eco_1', 'eco_2', 'eco_3', 'mil_1', 'mil_2', 'sci_1', 'sci_2'],
      modernizedArmyTier: 3,
    },
    '156': {
      name: 'Çin Cumhuriyeti',
      ideology: 'AUTHORITARIAN',
      stability: 58,
    },
  });

  seedEraDiplomacy(bundle, [
    // Central Powers
    { a: '276', b: '040', score: 85, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '276', b: '792', score: 66, hasTradeAgreement: true, hasNonAggression: true },
    { a: '040', b: '688', score: -82 }, // July Crisis
    // Triple Entente
    { a: '826', b: '250', score: 82, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '250', b: '643', score: 78, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '826', b: '643', score: 68, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '643', b: '688', score: 76, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '826', b: '392', score: 72, isAllied: true, allianceType: 'DEFENSIVE' }, // Anglo-Japanese Alliance
    // Major Rivalries
    { a: '276', b: '250', score: -78 },
    { a: '276', b: '643', score: -72 },
    { a: '276', b: '826', score: -60 },
  ]);

  ensureValidCapitalsAndOwners(bundle);
  return bundle;
}

/**
 * 1939: II. Dünya Savaşı Şafağı
 * Post-Anschluss & Munich Agreement Europe, Axis Pact of Steel, Allied Guarantee to Poland,
 * Republican Turkey under İsmet İnönü.
 */
export function transformBundleTo1939Scenario(
  baseBundle: InitialWorldBundle
): InitialWorldBundle {
  const bundle = cloneScenarioBundle(transformBundleTo1934Scenario(baseBundle));

  // Historical 1938-1939 territorial shifts
  absorbCountriesIntoNation(bundle, '276', ['040', '203'], true); // Anschluss + Bohemia/Moravia
  absorbCountriesIntoNation(bundle, '380', ['008', '231'], false); // Italian Albania & Ethiopia

  applyNationAdjustments(bundle, {
    '276': {
      name: 'III. Reich (Almanya)',
      ideology: 'AUTHORITARIAN',
      treasuryMult: 1.28,
      armyMult: 1.48,
      manpowerMult: 1.28,
      stability: 84,
      unlockedTechs: ['eco_1', 'eco_2', 'eco_3', 'mil_1', 'mil_2', 'mil_3', 'mil_4', 'adm_1', 'sci_1', 'sci_2'],
      modernizedArmyTier: 4,
    },
    '643': {
      name: 'Sovyetler Birliği (SSCB)',
      ideology: 'SOCIALIST',
      treasuryMult: 1.22,
      armyMult: 1.38,
      manpowerMult: 1.35,
      stability: 80,
      unlockedTechs: ['eco_1', 'eco_2', 'eco_3', 'mil_1', 'mil_2', 'mil_3', 'mil_4', 'adm_1', 'sci_1', 'sci_2'],
      modernizedArmyTier: 4,
    },
    '826': {
      name: 'Birleşik Krallık',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.24,
      armyMult: 1.25,
      stability: 88,
      unlockedTechs: ['eco_1', 'eco_2', 'eco_3', 'mil_1', 'mil_2', 'mil_3', 'mil_4', 'adm_1', 'sci_1', 'sci_2'],
      modernizedArmyTier: 4,
    },
    '250': {
      name: 'Fransa Cumhuriyeti',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.15,
      armyMult: 1.28,
      stability: 78,
    },
    '792': {
      name: 'Türkiye Cumhuriyeti',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.18,
      armyMult: 1.22,
      stability: 88,
    },
    '380': {
      name: 'İtalya Krallığı',
      ideology: 'AUTHORITARIAN',
      treasuryMult: 1.12,
      armyMult: 1.24,
    },
    '392': {
      name: 'Japon İmparatorluğu',
      ideology: 'MILITARY_JUNTA',
      treasuryMult: 1.22,
      armyMult: 1.4,
    },
    '840': {
      name: 'Amerika Birleşik Devletleri',
      ideology: 'DEMOCRACY',
      treasuryMult: 1.35,
      armyMult: 1.18,
      stability: 90,
    },
    '724': {
      name: 'İspanya Devleti',
      ideology: 'AUTHORITARIAN',
      stability: 72,
    },
  });

  seedEraDiplomacy(bundle, [
    // Axis
    { a: '276', b: '380', score: 86, isAllied: true, allianceType: 'OFFENSIVE' },
    { a: '276', b: '392', score: 66, hasNonAggression: true, hasTradeAgreement: true },
    { a: '276', b: '643', score: 15, hasNonAggression: true }, // Molotov-Ribbentrop
    // Allies
    { a: '826', b: '250', score: 88, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '826', b: '616', score: 82, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '250', b: '616', score: 82, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '826', b: '124', score: 90, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '826', b: '036', score: 90, isAllied: true, allianceType: 'DEFENSIVE' },
    { a: '826', b: '792', score: 58, hasNonAggression: true, hasTradeAgreement: true },
    // Flashpoints
    { a: '276', b: '616', score: -92 },
    { a: '276', b: '826', score: -82 },
    { a: '276', b: '250', score: -84 },
    { a: '392', b: '156', score: -88 },
  ]);

  ensureValidCapitalsAndOwners(bundle);
  return bundle;
}
