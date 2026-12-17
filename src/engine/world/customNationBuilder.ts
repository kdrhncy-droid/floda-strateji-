import type { InitialWorldBundle } from '../core/worldTypes';
import type {
  CultureId,
  DiplomaticRelation,
  GameModeId,
  IdeologyId,
  Nation,
  ReligionId,
  Territory,
} from '../../types/game';
import { getScenarioStartYear } from '../../data/scenarioRegistry';
import { getTechTreeForMode } from '../../data/world2026Data';
import {
  getOrCreateRelation,
  relationKey,
} from '../core/diplomacyHelpers';
import {
  CustomFlagEmblem,
  CustomFlagPattern,
  encodeCustomFlagCode,
} from '../../map/customFlagRenderer';

export const CUSTOM_PLAYER_NATION_ID = 'CUSTOM_PLAYER';
export const CUSTOM_ANNEX_BASE_RELATION_PENALTY = -40;

export type CustomNationClassId =
  | 'BALANCED'
  | 'MILITARY_EMPIRE'
  | 'TRADE_REPUBLIC'
  | 'SCIENCE_ACADEMY'
  | 'NAVAL_POWER';

export interface CustomNationClassDefinition {
  id: CustomNationClassId;
  name: string;
  tagline: string;
  treasuryMultiplier: number;
  bonusGold: number;
  manpowerMultiplier: number;
  armyBonusRatio: number;
  extraTechCount: number;
  startingLegacyBonus: number;
  bonusHighlights: string[];
}

export const CUSTOM_NATION_CLASSES: Record<
  CustomNationClassId,
  CustomNationClassDefinition
> = {
  BALANCED: {
    id: 'BALANCED',
    name: 'Dengeli Devlet',
    tagline: 'Hazine, ordu ve yönetim arasında sağlam başlangıç dengesi',
    treasuryMultiplier: 1.15,
    bonusGold: 450,
    manpowerMultiplier: 1.1,
    armyBonusRatio: 0.1,
    extraTechCount: 1,
    startingLegacyBonus: 12,
    bonusHighlights: [
      '+450 Altın & %15 Başlangıç Hazinesi',
      '+1 Başlangıç Teknolojisi',
      '+12 Medeniyet Mirası Puanı',
    ],
  },
  MILITARY_EMPIRE: {
    id: 'MILITARY_EMPIRE',
    name: 'Askerî İmparatorluk',
    tagline: 'Yüksek başlangıç garnizonu, büyük insan gücü ve seferberlik',
    treasuryMultiplier: 1.0,
    bonusGold: 300,
    manpowerMultiplier: 1.35,
    armyBonusRatio: 0.4,
    extraTechCount: 1,
    startingLegacyBonus: 15,
    bonusHighlights: [
      '+%40 Başlangıç Ordusu',
      '+%35 İnsan Gücü Havuzu',
      'Kışla ve Askerî Doktrin Odaklı',
    ],
  },
  TRADE_REPUBLIC: {
    id: 'TRADE_REPUBLIC',
    name: 'Ticaret Cumhuriyeti',
    tagline: 'Zengin hazine, ticaret loncaları ve yüksek likidite',
    treasuryMultiplier: 1.55,
    bonusGold: 950,
    manpowerMultiplier: 0.95,
    armyBonusRatio: 0,
    extraTechCount: 1,
    startingLegacyBonus: 16,
    bonusHighlights: [
      '+950 Altın & %55 Hazine Çarpanı',
      '+16 Medeniyet Mirası Puanı',
      'Erken Ekonomi ve İmar Yatırımı',
    ],
  },
  SCIENCE_ACADEMY: {
    id: 'SCIENCE_ACADEMY',
    name: 'Bilim & Akademi Devleti',
    tagline: 'Hızlı teknoloji açılışı ve güçlü araştırma tavanı',
    treasuryMultiplier: 1.15,
    bonusGold: 500,
    manpowerMultiplier: 1.0,
    armyBonusRatio: 0.05,
    extraTechCount: 2,
    startingLegacyBonus: 18,
    bonusHighlights: [
      '+2 Başlangıç Teknolojisi & +1 Teknoloji Avantajı',
      '+18 Medeniyet Mirası & +35 Bilim Puanı',
      'Erken Üniversite / Teknoloji Avantajı',
    ],
  },
  NAVAL_POWER: {
    id: 'NAVAL_POWER',
    name: 'Denizci Güç & Tersane',
    tagline: 'Kıyı egemenliği, tersane altyapısı ve donanma geleneği',
    treasuryMultiplier: 1.25,
    bonusGold: 600,
    manpowerMultiplier: 1.1,
    armyBonusRatio: 0.15,
    extraTechCount: 1,
    startingLegacyBonus: 14,
    bonusHighlights: [
      '+600 Altın & Kıyı/Denizcilik Seferberliği',
      '+%15 Başlangıç Ordusu & Tersane Desteği',
      '+14 Medeniyet Mirası Puanı',
    ],
  },
};

export interface CustomNationDraft {
  countryName: string;
  rulerName: string;
  dynastyName: string;
  mapColor: string;
  ideology: IdeologyId;
  stateReligion: ReligionId;
  primaryCulture: CultureId;
  classId: CustomNationClassId;
  flagPattern: CustomFlagPattern;
  flagColor1: string;
  flagColor2: string;
  flagColor3: string;
  flagEmblem: CustomFlagEmblem;
  provinceIds: string[];
  capitalTerritoryId: string | null;
  contiguousOnly?: boolean;
}

export function createDefaultCustomNationDraft(): CustomNationDraft {
  return {
    countryName: 'Yeni İmparatorluk',
    rulerName: 'I. Hakan',
    dynastyName: 'Kurucu Hanedan',
    mapColor: '#B91C1C',
    ideology: 'MONARCHY',
    stateReligion: 'ISLAM_SUNNI',
    primaryCulture: 'TURKIC_OGHUZ',
    classId: 'BALANCED',
    flagPattern: 'HORIZONTAL_TRICOLOR',
    flagColor1: '#991B1B',
    flagColor2: '#FACC15',
    flagColor3: '#111827',
    flagEmblem: 'CRESCENT_STAR',
    provinceIds: [],
    capitalTerritoryId: null,
    contiguousOnly: false,
  };
}

export interface CustomNationContiguityReport {
  isContiguous: boolean;
  componentCount: number;
  disconnectedProvinceIds: string[];
}

export function isProvinceAdjacentToSelection(
  candidateId: string,
  selectedProvinceIds: string[],
  territories: Record<string, Territory>
): boolean {
  if (selectedProvinceIds.length === 0) return true;
  if (selectedProvinceIds.includes(candidateId)) return true;
  const candidate = territories[candidateId];
  if (!candidate) return false;
  const selectedSet = new Set(selectedProvinceIds);
  if ((candidate.neighbors || []).some((nId) => selectedSet.has(nId))) {
    return true;
  }
  return selectedProvinceIds.some((selId) =>
    (territories[selId]?.neighbors || []).includes(candidateId)
  );
}

export function analyzeCustomNationContiguity(
  provinceIds: string[],
  territories: Record<string, Territory>,
  capitalTerritoryId?: string | null
): CustomNationContiguityReport {
  const validIds = provinceIds.filter((id) => Boolean(territories[id]));
  if (validIds.length <= 1) {
    return {
      isContiguous: true,
      componentCount: validIds.length,
      disconnectedProvinceIds: [],
    };
  }

  const pickedSet = new Set(validIds);
  const adjacency = new Map<string, Set<string>>();
  for (const id of validIds) {
    adjacency.set(id, new Set<string>());
  }
  for (const id of validIds) {
    const neighbors = territories[id]?.neighbors || [];
    for (const nId of neighbors) {
      if (pickedSet.has(nId)) {
        adjacency.get(id)?.add(nId);
        adjacency.get(nId)?.add(id);
      }
    }
  }

  const rootId =
    capitalTerritoryId && pickedSet.has(capitalTerritoryId)
      ? capitalTerritoryId
      : validIds[0];

  const visited = new Set<string>();
  const bfs = (startId: string): Set<string> => {
    const comp = new Set<string>([startId]);
    const queue = [startId];
    visited.add(startId);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const next of adjacency.get(cur) || []) {
        if (!visited.has(next)) {
          visited.add(next);
          comp.add(next);
          queue.push(next);
        }
      }
    }
    return comp;
  };

  const rootComponent = bfs(rootId);
  let componentCount = 1;
  for (const id of validIds) {
    if (!visited.has(id)) {
      bfs(id);
      componentCount += 1;
    }
  }

  const disconnectedProvinceIds = validIds.filter((id) => !rootComponent.has(id));
  return {
    isContiguous: componentCount <= 1,
    componentCount,
    disconnectedProvinceIds,
  };
}

export interface CustomNationGarrisonPlan {
  capitalId: string | null;
  capitalGarrison: number;
  secondaryGarrison: number;
  garrisonsByProvinceId: Record<string, number>;
  totalArmy: number;
}

export function computeCustomNationGarrisonPlan(
  draft: CustomNationDraft,
  territories: Record<string, Territory>
): CustomNationGarrisonPlan {
  const cls = CUSTOM_NATION_CLASSES[draft.classId] || CUSTOM_NATION_CLASSES.BALANCED;
  const validIds = draft.provinceIds.filter((id) => Boolean(territories[id]));
  if (validIds.length === 0) {
    return {
      capitalId: null,
      capitalGarrison: 0,
      secondaryGarrison: 0,
      garrisonsByProvinceId: {},
      totalArmy: 0,
    };
  }

  const pickedSet = new Set(validIds);
  const capitalId =
    draft.capitalTerritoryId && pickedSet.has(draft.capitalTerritoryId)
      ? draft.capitalTerritoryId
      : validIds[0];

  const rawBaseArmy = validIds.reduce(
    (acc, id) => acc + Math.max(800, territories[id]?.garrison || 0),
    0
  );
  const capitalGarrison = Math.max(
    4500,
    Math.round(Math.max(rawBaseArmy, validIds.length * 3200) * (1 + cls.armyBonusRatio))
  );
  const secondaryGarrison =
    validIds.length > 1
      ? Math.max(1200, Math.round(capitalGarrison / Math.max(2, validIds.length * 2)))
      : 0;

  const garrisonsByProvinceId: Record<string, number> = {};
  let totalArmy = 0;
  for (const pid of validIds) {
    const g = pid === capitalId ? capitalGarrison : secondaryGarrison;
    garrisonsByProvinceId[pid] = g;
    totalArmy += g;
  }

  return {
    capitalId,
    capitalGarrison,
    secondaryGarrison,
    garrisonsByProvinceId,
    totalArmy,
  };
}

export interface CustomNationDraftPreview {
  provinceCount: number;
  totalPopulation: number;
  totalGdp: number;
  startingTreasury: number;
  startingManpower: number;
  startingArmy: number;
  capitalGarrison: number;
  startingTechCount: number;
  className: string;
  flagCode: string;
}

export function computeCustomNationDraftPreview(
  draft: CustomNationDraft,
  territories: Record<string, Territory>,
  _gameMode: GameModeId
): CustomNationDraftPreview {
  const cls = CUSTOM_NATION_CLASSES[draft.classId] || CUSTOM_NATION_CLASSES.BALANCED;
  const picked = draft.provinceIds
    .map((id) => territories[id])
    .filter((t): t is Territory => Boolean(t));
  const totalPopulation = picked.reduce((acc, t) => acc + (t.population || 0), 0);
  const totalGdp = picked.reduce((acc, t) => acc + (t.baseGdp || 0), 0);
  const garrisonPlan = computeCustomNationGarrisonPlan(draft, territories);

  const startingTreasury = Math.round(
    (550 + totalGdp * 6.5) * cls.treasuryMultiplier + cls.bonusGold
  );
  const startingManpower = Math.round(
    Math.max(8000, totalPopulation * 28 + picked.length * 4500) * cls.manpowerMultiplier
  );

  return {
    provinceCount: picked.length,
    totalPopulation,
    totalGdp,
    startingTreasury,
    startingManpower,
    startingArmy: garrisonPlan.totalArmy,
    capitalGarrison: garrisonPlan.capitalGarrison,
    startingTechCount: Math.max(0, cls.extraTechCount),
    className: cls.name,
    flagCode: encodeCustomFlagCode({
      pattern: draft.flagPattern,
      color1: draft.flagColor1,
      color2: draft.flagColor2,
      color3: draft.flagColor3,
      emblem: draft.flagEmblem,
    }),
  };
}

export function applyCustomNationToWorldBundle(params: {
  bundle: InitialWorldBundle;
  draft: CustomNationDraft;
  gameMode: GameModeId;
}): { bundle: InitialWorldBundle; customNationId: string } {
  const { bundle, draft, gameMode } = params;
  const cls = CUSTOM_NATION_CLASSES[draft.classId] || CUSTOM_NATION_CLASSES.BALANCED;

  const validProvinceIds = draft.provinceIds.filter((id) => Boolean(bundle.territories[id]));
  if (validProvinceIds.length === 0) {
    return { bundle, customNationId: Object.keys(bundle.nations)[0] };
  }

  const garrisonPlan = computeCustomNationGarrisonPlan(
    { ...draft, provinceIds: validProvinceIds },
    bundle.territories
  );
  const capitalId = garrisonPlan.capitalId || validProvinceIds[0];

  const preview = computeCustomNationDraftPreview(
    { ...draft, provinceIds: validProvinceIds, capitalTerritoryId: capitalId },
    bundle.territories,
    gameMode
  );

  const nextTerritories: Record<string, Territory> = { ...bundle.territories };
  const affectedOwners = new Set<string>();
  const annexedCountByOwner = new Map<string, number>();
  const lostCapitalOwners = new Set<string>();

  for (const pid of validProvinceIds) {
    const prev = nextTerritories[pid];
    if (!prev) continue;
    if (prev.ownerId && prev.ownerId !== CUSTOM_PLAYER_NATION_ID) {
      affectedOwners.add(prev.ownerId);
      annexedCountByOwner.set(
        prev.ownerId,
        (annexedCountByOwner.get(prev.ownerId) || 0) + 1
      );
      if (
        prev.isCapital ||
        bundle.nations[prev.ownerId]?.capitalTerritoryId === prev.id
      ) {
        lostCapitalOwners.add(prev.ownerId);
      }
    }
    const isCap = pid === capitalId;
    const garrison = garrisonPlan.garrisonsByProvinceId[pid] ?? garrisonPlan.capitalGarrison;
    const armor = Math.round(garrison * 0.16);
    const airDrone = Math.round(garrison * 0.06);
    const infantry = Math.max(0, garrison - armor - airDrone);
    nextTerritories[pid] = {
      ...prev,
      ownerId: CUSTOM_PLAYER_NATION_ID,
      coreOwnerId: CUSTOM_PLAYER_NATION_ID,
      occupiedFromId: undefined,
      isOccupied: false,
      isCapital: isCap,
      assimilation: 100,
      unrest: 4,
      garrison,
      units: { infantry, armor, airDrone },
    };
  }

  const nextNations: Record<string, Nation> = { ...bundle.nations };
  const nextRelations: Record<string, DiplomaticRelation> = {
    ...(bundle.relations || {}),
  };
  const ownedCounts = new Map<string, Territory[]>();
  for (const terr of Object.values(nextTerritories)) {
    if (!terr || !terr.ownerId || terr.ownerId === CUSTOM_PLAYER_NATION_ID) continue;
    const list = ownedCounts.get(terr.ownerId) ?? [];
    list.push(terr);
    ownedCounts.set(terr.ownerId, list);
  }

  // Reassign fallback capital or mark eliminated if an AI lost all provinces,
  // and record diplomatic hostility from every surviving nation whose lands were annexed.
  for (const prevOwnerId of affectedOwners) {
    const owner = nextNations[prevOwnerId];
    if (!owner) continue;
    const remaining = ownedCounts.get(prevOwnerId) ?? [];
    if (remaining.length === 0) {
      nextNations[prevOwnerId] = {
        ...owner,
        isEliminated: true,
        vassalOf: null,
      };
      continue;
    }

    if (!remaining.some((t) => t.id === owner.capitalTerritoryId && t.isCapital)) {
      const sorted = [...remaining].sort((a, b) => (b.baseGdp || 0) - (a.baseGdp || 0));
      const newCap = sorted[0];
      nextTerritories[newCap.id] = { ...newCap, isCapital: true };
      nextNations[prevOwnerId] = {
        ...owner,
        capitalTerritoryId: newCap.id,
      };
    }

    const takenCount = annexedCountByOwner.get(prevOwnerId) || 1;
    const extraProvincePenalty = Math.max(0, takenCount - 1) * 8;
    const capitalPenalty = lostCapitalOwners.has(prevOwnerId) ? 15 : 0;
    const startingScore = Math.max(
      -85,
      CUSTOM_ANNEX_BASE_RELATION_PENALTY - extraProvincePenalty - capitalPenalty
    );
    const relKey = relationKey(CUSTOM_PLAYER_NATION_ID, prevOwnerId);
    const baseRel = getOrCreateRelation(
      nextRelations,
      CUSTOM_PLAYER_NATION_ID,
      prevOwnerId
    );
    nextRelations[relKey] = {
      ...baseRel,
      score: Math.min(baseRel.score, startingScore),
    };
  }

  const techTree = getTechTreeForMode(gameMode);
  const starterTechCount = Math.max(0, cls.extraTechCount);
  const starterTechs = techTree.slice(0, starterTechCount).map((t) => t.id);

  const cleanName = draft.countryName.trim() || 'Yeni İmparatorluk';
  const cleanTag =
    cleanName
      .replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'CST';

  const startYear = getScenarioStartYear(gameMode);
  const rulerTitle =
    draft.ideology === 'DEMOCRACY'
      ? 'Cumhurbaşkanı'
      : draft.ideology === 'AUTHORITARIAN'
      ? 'Devlet Başkanı'
      : 'Hükümdar';

  const customNation: Nation = {
    id: CUSTOM_PLAYER_NATION_ID,
    tag: cleanTag,
    name: cleanName,
    flagCode: preview.flagCode,
    color: draft.mapColor || '#B91C1C',
    capitalTerritoryId: capitalId,
    ideology: draft.ideology,
    stateReligion: draft.stateReligion,
    primaryCulture: draft.primaryCulture,
    treasury: preview.startingTreasury,
    manpower: preview.startingManpower,
    stability: 82,
    inflation: 2.5,
    researchPoints: draft.classId === 'SCIENCE_ACADEMY' ? 42 : 18,
    legacyPoints: 24 + cls.startingLegacyBonus,
    civilizationLegacies: {},
    economyInvestmentTier: draft.classId === 'TRADE_REPUBLIC' ? 1 : 0,
    researchInvestmentTier: draft.classId === 'SCIENCE_ACADEMY' ? 1 : 0,
    constructionOfficeTier: 0,
    researchProgressByTech: {},
    techAdvantagePoints: draft.classId === 'SCIENCE_ACADEMY' ? 1 : 0,
    techAdvantages: {},
    startingResearchCapBonus: draft.classId === 'SCIENCE_ACADEMY' ? 8 : 0,
    taxRate: 24,
    budget: {
      military: 30,
      economy: 30,
      research: 20,
      welfare: 20,
    },
    aggressiveExpansion: 0,
    unlockedTechs: starterTechs,
    modernizedArmyTier: 0,
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    clanInfluence: 100,
    bannerCalledLordIds: [],
    formedEmpireId: null,
    vassalOf: null,
    warExhaustion: 0,
    isEliminated: false,
    ruler: {
      id: 'ruler_custom_player',
      name: draft.rulerName.trim() || 'I. Hakan',
      title: rulerTitle,
      dynastyName: draft.dynastyName.trim() || 'Kurucu Hanedan',
      birthYear: startYear - 34,
      reignStartYear: startYear,
      reignStartTick: 0,
      admin: 4,
      diplomacy: 4,
      military: 4,
      traitId: 'REFORMER',
    },
    spyNetworks: {},
  };

  nextNations[CUSTOM_PLAYER_NATION_ID] = customNation;

  return {
    customNationId: CUSTOM_PLAYER_NATION_ID,
    bundle: {
      ...bundle,
      nations: nextNations,
      territories: nextTerritories,
      relations: nextRelations,
    },
  };
}
