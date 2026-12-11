import {
  ActiveWar,
  FormableEmpireDefinition,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import { FORMABLE_CIVILIZATIONS } from '../../data/formableCivilizationsData';
import { HISTORICAL_CONQUEST_DECISIONS } from '../../data/historicalConquestDecisionsData';
import { formatGameDate } from '../core/combatAndNavalCalc';
import { EmpireActionPatch } from './empireActionTypes';

export interface FormableCityStatus {
  id: string;
  name: string;
  owned: boolean;
  occupiedByEnemy: boolean;
  /** This nation controls the province only temporarily, pending a treaty. */
  temporarilyOccupied: boolean;
}

export interface FormableCivilizationEvaluation {
  ok: boolean;
  alreadyFormed: boolean;
  alreadyExistsElsewhere: boolean;
  missing: string[];
  cityStatuses: FormableCityStatus[];
  progress: {
    citiesOwned: number;
    citiesRequired: number;
    provincesOwned: number;
    provincesRequired: number;
    isAtPeace: boolean;
    isIndependent: boolean;
    hasGold: boolean;
    hasStability: boolean;
    hasTech: boolean;
  };
}

/**
 * Returns all historical formable civilizations eligible for `nationId`.
 */
export function listFormableCivilizationsFor(
  nationId: string,
  gameMode?: GameModeId
): FormableEmpireDefinition[] {
  if (!nationId) return [];
  // Türkiye's formables are intentionally focused on its own Ottoman eras, plus the
  // explicitly requested pan-Turkic Turan option; unrelated empire lists stay hidden.
  if (nationId === '792') {
    const isModernRepublicanEra =
      gameMode === 'STANDARD_2026' || gameMode === 'WW2_1934';
    return FORMABLE_CIVILIZATIONS.filter(
      (civ) =>
        (civ.id === 'civ_turan_khaganate' ||
          civ.id === 'civ_ottoman_empire' ||
          civ.id.startsWith('civ_ottoman_')) &&
        !(isModernRepublicanEra && civ.id === 'civ_ottoman_1920')
    );
  }
  return FORMABLE_CIVILIZATIONS.filter(
    (civ) =>
      !civ.allowedNationIds ||
      civ.allowedNationIds.length === 0 ||
      civ.allowedNationIds.includes(nationId)
  );
}

/**
 * Returns ALL exact territory IDs that belong to this civilization's full historical borders
 * on the current map (combining key `requiredTerritoryIds` + every territory matching
 * `requiredCountryPrefixes`, excluding any `excludedTerritoryIds`).
 * Used for "Haritada Göster", Peace Conference border previews, and strict formation checks.
 */
export function resolveFormableHighlightTerritoryIds(
  civ: FormableEmpireDefinition,
  territories: Record<string, Territory>
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const excluded = new Set<string>(civ.excludedTerritoryIds || []);
  const pushIfPresent = (id?: string) => {
    if (!id || seen.has(id) || excluded.has(id) || !territories[id]) return;
    seen.add(id);
    out.push(id);
  };
  pushIfPresent(civ.capitalTerritoryId);
  for (const id of civ.requiredTerritoryIds || []) {
    pushIfPresent(id);
  }
  const prefixes = civ.requiredCountryPrefixes || [];
  if (prefixes.length > 0) {
    const prefixSet = new Set(prefixes);
    for (const id in territories) {
      const us = id.indexOf('_');
      const base = us === -1 ? id : id.slice(0, us);
      if (prefixSet.has(base)) {
        pushIfPresent(id);
      }
    }
  }
  return out;
}

/**
 * Collects all unowned required territory IDs across the player's unformed eligible civilizations,
 * optionally filtered to a single targeted civilization.
 */
export function getFormablePriorityTerritoryIds(params: {
  nationId: string;
  nation?: Nation | null;
  territories: Record<string, Territory>;
  gameMode?: GameModeId;
  targetCivId?: string | null;
}): {
  priorityTerritoryIds: string[];
  targetedCivs: FormableEmpireDefinition[];
} {
  const { nationId, nation, territories, gameMode, targetCivId } = params;
  if (!nationId || !nation) {
    return { priorityTerritoryIds: [], targetedCivs: [] };
  }
  const completed = new Set<string>(nation.completedCivilizationIds || []);
  if (nation.formedCivilizationId) completed.add(nation.formedCivilizationId);

  const eligible = listFormableCivilizationsFor(nationId, gameMode).filter(
    (civ) => !completed.has(civ.id)
  );
  const selected = targetCivId
    ? eligible.filter((civ) => civ.id === targetCivId)
    : eligible;

  const idSet = new Set<string>();
  for (const civ of selected) {
    for (const tid of resolveFormableHighlightTerritoryIds(civ, territories)) {
      const terr = territories[tid];
      if (!terr) continue;
      if (terr.ownerId !== nationId || terr.isOccupied) {
        idSet.add(tid);
      }
    }
  }
  return {
    priorityTerritoryIds: Array.from(idSet),
    targetedCivs: selected,
  };
}

/** O(1) precondition guard rejecting unready formables before scanning all 4,000+ prefix territories. */
export function canQuickPassFormableCheck(params: {
  civ: FormableEmpireDefinition;
  nation: Nation;
  territories: Record<string, Territory>;
  ownedProvinceCount: number;
  isAtPeace: boolean;
}): boolean {
  const { civ, nation, territories, ownedProvinceCount, isAtPeace } = params;
  if (
    nation.formedCivilizationId === civ.id ||
    nation.formedEmpireId === civ.id ||
    nation.completedCivilizationIds?.includes(civ.id) ||
    nation.completedRiseEraIds?.includes(civ.id) ||
    nation.vassalOf ||
    (civ.requiresPeace && !isAtPeace) ||
    nation.treasury < (civ.goldCost || 0) ||
    nation.stability < (civ.requiredStability || 0) ||
    (nation.unlockedTechs?.length || 0) < (civ.requiredTechCount || 0) ||
    ownedProvinceCount < civ.requiredProvinces
  ) return false;
  const ex = civ.excludedTerritoryIds;
  if (civ.capitalTerritoryId && (!ex || !ex.includes(civ.capitalTerritoryId))) {
    const cap = territories[civ.capitalTerritoryId];
    if (cap && (cap.ownerId !== nation.id || cap.isOccupied)) return false;
  }
  const reqIds = civ.requiredTerritoryIds;
  if (reqIds) {
    for (let i = 0; i < reqIds.length; i++) {
      const rid = reqIds[i];
      if (ex && ex.includes(rid)) continue;
      const rt = territories[rid];
      if (rt && (rt.ownerId !== nation.id || rt.isOccupied)) return false;
    }
  }
  return true;
}

/**
 * Pure AoH3-style evaluation of whether `nation` currently meets every requirement
 * to form `civ` (ALL required historical provinces unoccupied, province count, peace, independence, gold, stability).
 */
export function evaluateCivilizationFormation(params: {
  civ: FormableEmpireDefinition;
  nation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars?: ActiveWar[];
  gameMode?: GameModeId;
}): FormableCivilizationEvaluation {
  const { civ, nation, nations, territories, wars = [] } = params;
  const completed = nation.completedCivilizationIds || [];
  const completedEras = nation.completedRiseEraIds || [];
  const alreadyFormed =
    nation.formedCivilizationId === civ.id ||
    completed.includes(civ.id) ||
    nation.formedEmpireId === civ.id ||
    completedEras.includes(civ.id);

  const isConquestDecision = civ.category === 'CONQUEST_DECISION';
  const alreadyExistsElsewhere =
    !isConquestDecision &&
    Object.values(nations).some(
      (other) =>
        other &&
        !other.isEliminated &&
        other.id !== nation.id &&
        other.formedCivilizationId === civ.id
    );

  let permanentOwnedCount = 0;
  for (const tid in territories) {
    const t = territories[tid];
    if (t && t.ownerId === nation.id && !t.isOccupied) permanentOwnedCount++;
  }

  const isAtPeace = !wars.some(
    (w) => w.attackers.includes(nation.id) || w.defenders.includes(nation.id)
  );
  const isIndependent = !nation.vassalOf;

  // Map friendly labels for explicit key cities
  const explicitNameMap = new Map<string, string>();
  (civ.requiredTerritoryIds || []).forEach((reqId, idx) => {
    const customName = civ.requiredTerritoryNames?.[idx];
    if (customName) explicitNameMap.set(reqId, customName);
  });

  // Era Ottoman prefixes preview borders; city requirements come from core IDs + era province count.
  const excludedTerritories = new Set(civ.excludedTerritoryIds || []);
  const requiredTerritories = (
    /^civ_ottoman_(1512|1520|1600|1700|1800|1839|1876|1908|1914|1920)$/.test(civ.id)
      ? [civ.capitalTerritoryId, ...(civ.requiredTerritoryIds || [])]
      : resolveFormableHighlightTerritoryIds(civ, territories)
  ).filter((id): id is string => Boolean(id && territories[id] && !excludedTerritories.has(id)));
  const cityStatuses: FormableCityStatus[] = [];
  const missingCityNames: string[] = [];
  for (const reqId of requiredTerritories) {
    const terr = territories[reqId];
    if (!terr) continue;
    const label = explicitNameMap.get(reqId) || terr.name.replace(/^★\s*/, '');
    const owned = terr.ownerId === nation.id && !terr.isOccupied;
    const temporarilyOccupied = terr.ownerId === nation.id && Boolean(terr.isOccupied);
    const occupiedByEnemy = Boolean(terr.isOccupied && terr.occupiedFromId === nation.id && terr.ownerId !== nation.id);
    cityStatuses.push({ id: reqId, name: label, owned, occupiedByEnemy, temporarilyOccupied });
    if (!owned) missingCityNames.push(label);
  }

  const citiesOwned = cityStatuses.filter((c) => c.owned).length;
  const citiesRequired = cityStatuses.length;
  const effectiveRequiredProvinces = Math.max(civ.requiredProvinces, citiesRequired);

  const requiredStability = civ.requiredStability || 0;
  const hasStability = nation.stability >= requiredStability;

  const requiredTechCount = civ.requiredTechCount || 0;
  const hasTech = (nation.unlockedTechs?.length || 0) >= requiredTechCount;

  const goldCost = civ.goldCost || 0;
  const hasGold = nation.treasury >= goldCost;

  const missing: string[] = [];
  if (alreadyFormed) {
    missing.push(`${civ.name} zaten kuruldu`);
  }
  if (alreadyExistsElsewhere) {
    missing.push(`${civ.name} haritada zaten mevcut`);
  }
  if (!isIndependent) {
    missing.push('Bağımsız devlet olmalısınız (vassal iken kurulamaz)');
  }
  if (civ.requiresPeace && !isAtPeace) {
    missing.push('Barış halinde olmalısınız');
  }
  if (permanentOwnedCount < effectiveRequiredProvinces) {
    missing.push(
      `En az ${effectiveRequiredProvinces} kalıcı eyalet gerekli (${permanentOwnedCount}/${effectiveRequiredProvinces})`
    );
  }
  if (missingCityNames.length > 0) {
    const preview = missingCityNames.slice(0, 5).join(', ');
    const more =
      missingCityNames.length > 5
        ? ` (+${missingCityNames.length - 5} toprak)`
        : '';
    missing.push(`Eksik topraklar (${missingCityNames.length}): ${preview}${more}`);
  }
  if (!hasStability) {
    missing.push(
      `İstikrar en az %${requiredStability} olmalı (Mevcut: %${Math.round(nation.stability)})`
    );
  }
  if (!hasTech) {
    missing.push(
      `En az ${requiredTechCount} teknoloji gerekli (${nation.unlockedTechs?.length || 0}/${requiredTechCount})`
    );
  }
  if (!hasGold) {
    missing.push(
      `Hazine en az ${goldCost.toLocaleString('tr-TR')} Altın olmalı`
    );
  }

  return {
    ok: missing.length === 0,
    alreadyFormed,
    alreadyExistsElsewhere,
    missing,
    cityStatuses,
    progress: {
      citiesOwned,
      citiesRequired,
      provincesOwned: permanentOwnedCount,
      provincesRequired: civ.requiredProvinces,
      isAtPeace,
      isIndependent,
      hasGold,
      hasStability,
      hasTech,
    },
  };
}

function buildFormedNationAndTerritories(params: {
  civ: FormableEmpireDefinition;
  nation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
}): {
  updatedNation: Nation;
  updatedNations: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
} {
  const { civ, nation, nations, territories } = params;
  const goldCost = civ.goldCost || 0;
  const nextCompleted = Array.from(
    new Set([...(nation.completedCivilizationIds || []), civ.id])
  );

  // Move capital to historical capital if permanently owned by this nation
  let nextCapitalId = nation.capitalTerritoryId;
  let updatedTerritories: Record<string, Territory> | undefined;
  const targetCap =
    civ.capitalTerritoryId ? territories[civ.capitalTerritoryId] : undefined;
  if (
    targetCap &&
    targetCap.ownerId === nation.id &&
    !targetCap.isOccupied &&
    targetCap.id !== nation.capitalTerritoryId
  ) {
    nextCapitalId = targetCap.id;
    updatedTerritories = { ...territories };
    if (nation.capitalTerritoryId && updatedTerritories[nation.capitalTerritoryId]) {
      updatedTerritories[nation.capitalTerritoryId] = {
        ...updatedTerritories[nation.capitalTerritoryId],
        isCapital: false,
      };
    }
    updatedTerritories[targetCap.id] = {
      ...targetCap,
      isCapital: true,
    };
  }

  const isConquestDecision = civ.category === 'CONQUEST_DECISION';
  const preserveIdentity = Boolean(civ.keepIdentity);
  const nextCompletedEras = isConquestDecision
    ? Array.from(new Set([...(nation.completedRiseEraIds || []), civ.id]))
    : nation.completedRiseEraIds;

  const updatedNation: Nation = {
    ...nation,
    name: preserveIdentity ? nation.name : civ.name,
    flagCode: preserveIdentity ? nation.flagCode : civ.newFlagCode,
    color: preserveIdentity ? nation.color : civ.newColor,
    defaultMapColor: preserveIdentity ? nation.defaultMapColor : undefined,
    ...(civ.ideologyOnFormation ? { ideology: civ.ideologyOnFormation } : {}),
    capitalTerritoryId: nextCapitalId,
    formedCivilizationId: isConquestDecision
      ? nation.formedCivilizationId
      : civ.id,
    completedCivilizationIds: nextCompleted,
    ...(nextCompletedEras ? { completedRiseEraIds: nextCompletedEras } : {}),
    ...(civ.imperialTitleReward
      ? { imperialTitle: civ.imperialTitleReward }
      : {}),
    prestige: (nation.prestige ?? 0) + (civ.prestigeReward ?? 75),
    treasury: Math.max(0, nation.treasury - goldCost) + civ.treasuryReward,
    manpower: nation.manpower + civ.manpowerReward,
    stability: Math.min(100, nation.stability + civ.stabilityReward),
  };

  return {
    updatedNation,
    updatedNations: {
      ...nations,
      [nation.id]: updatedNation,
    },
    updatedTerritories,
  };
}

/**
 * Player domain action: transforms the player's nation into the selected Formable Civilization
 * or enacts a Historical Conquest Decision (Tarihî Fetih Fermanı).
 */
export function formCivilizationDomain(params: {
  civId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars?: ActiveWar[];
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  newsEvents: WorldNewsEvent[];
}): EmpireActionPatch {
  const {
    civId,
    nations,
    territories,
    wars = [],
    playerNationId,
    tick,
    gameMode,
    newsEvents,
  } = params;

  const nation = nations[playerNationId];
  const civ =
    FORMABLE_CIVILIZATIONS.find((c) => c.id === civId) ??
    HISTORICAL_CONQUEST_DECISIONS.find((d) => d.id === civId);
  if (!nation || !civ) return {};

  const isConquestDecision = civ.category === 'CONQUEST_DECISION';

  if (
    civ.allowedNationIds &&
    civ.allowedNationIds.length > 0 &&
    !civ.allowedNationIds.includes(playerNationId)
  ) {
    return {
      toastMessage: `${nation.name} bu kararı uygulayamaz.`,
    };
  }

  const evaluation = evaluateCivilizationFormation({
    civ,
    nation,
    nations,
    territories,
    wars,
    gameMode,
  });

  if (!evaluation.ok) {
    return {
      toastMessage: `${civ.name}: ${evaluation.missing[0] || 'Koşullar sağlanmadı.'}`,
    };
  }

  const oldName = nation.name;
  const { updatedNations, updatedTerritories } = buildFormedNationAndTerritories({
    civ,
    nation,
    nations,
    territories,
  });

  return {
    soundCue: 'warHorn',
    nations: updatedNations,
    ...(updatedTerritories ? { territories: updatedTerritories } : {}),
    newsEvents: [
      {
        id: `news_${Date.now()}_civ_${civ.id}`,
        tick,
        dateStr: formatGameDate(tick, gameMode),
        title: isConquestDecision
          ? `TARİHÎ FETİH FERMANI: ${civ.name}!`
          : `YENİ MEDENİYET: ${civ.name}!`,
        description: isConquestDecision
          ? `${oldName}, "${civ.name}" fermanını resmen ilan etti! (${civ.bonusSummary})`
          : `${oldName}, tarihî topraklarını birleştirerek ${civ.name} medeniyetini yeniden kurdu! (${civ.bonusSummary})`,
        type: 'REFORM',
      },
      ...newsEvents.slice(0, 39),
    ],
    toastMessage: isConquestDecision
      ? `Tarihî Fetih Fermanı İlan Edildi: ${civ.name}!`
      : `${civ.name} resmen şekillendirildi! Bayrak, isim ve renk güncellendi.`,
  };
}

/**
 * AI evaluation step: if an AI nation satisfies every requirement for an unformed eligible
 * civilization and holds at least 1.2× its gold cost, it forms the civilization and broadcasts a news event.
 */
export function evaluateAiCivilizationFormation(params: {
  actorId: string;
  actorNation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  tick: number;
  gameMode: GameModeId;
  ownedProvinceCount?: number;
  isAtPeace?: boolean;
}): {
  formed: boolean;
  actorNation: Nation;
  updatedNations: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
  newsEvent?: WorldNewsEvent;
} {
  const { actorId, actorNation, nations, territories, wars, tick, gameMode, ownedProvinceCount, isAtPeace } = params;
  const eligible = listFormableCivilizationsFor(actorId, gameMode);
  if (eligible.length === 0) {
    return { formed: false, actorNation, updatedNations: nations };
  }

  const isModernRepublicanEra =
    gameMode === 'STANDARD_2026' || gameMode === 'WW2_1934';
  for (const civ of eligible) {
    // Modern/WW2 AI Türkiye should never auto-rename into historical Ottoman sub-era snapshots
    if (
      isModernRepublicanEra &&
      actorId === '792' &&
      civ.id.startsWith('civ_ottoman_') &&
      civ.id !== 'civ_ottoman_empire'
    ) {
      continue;
    }
    const minTreasury = Math.round((civ.goldCost || 0) * 1.2);
    if (actorNation.treasury < minTreasury) continue;
    if (
      ownedProvinceCount !== undefined &&
      !canQuickPassFormableCheck({
        civ,
        nation: actorNation,
        territories,
        ownedProvinceCount,
        isAtPeace: isAtPeace ?? true,
      })
    ) {
      continue;
    }
    const ev = evaluateCivilizationFormation({
      civ,
      nation: actorNation,
      nations,
      territories,
      wars,
      gameMode,
    });
    if (!ev.ok) continue;

    const oldName = actorNation.name;
    const { updatedNation, updatedNations, updatedTerritories } =
      buildFormedNationAndTerritories({
        civ,
        nation: actorNation,
        nations,
        territories,
      });

    return {
      formed: true,
      actorNation: updatedNation,
      updatedNations,
      updatedTerritories,
      newsEvent: {
        id: `news_ai_civ_${actorId}_${civ.id}_${tick}`,
        tick,
        dateStr: formatGameDate(tick, gameMode),
        title: `MEDENİYET KURULDU: ${civ.name}!`,
        description: `${oldName}, ${civ.name} medeniyetini yeniden kurdu!`,
        type: 'REFORM',
      },
    };
  }

  return { formed: false, actorNation, updatedNations: nations };
}
