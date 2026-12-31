import { GameStoreSlice } from '../storeTypes';
import {
  CUSTOM_NATION_CLASSES,
  CustomNationClassId,
  CustomNationDraft,
  createDefaultCustomNationDraft,
  isProvinceAdjacentToSelection,
} from '../../engine/world/customNationBuilder';

import {
  applyCommunityScenarioToBundle,
  type CommunityScenarioDefinition,
} from '../../engine/customScenarioEditorEngine';
import { getOrBuildWorldBundleSync } from '../../workers/worldWorkerClient';
import { generateStartingNavalFleets } from '../../engine/navalFleetEngine';

export const CUSTOM_NATION_DRAFT_STORAGE_KEY = 'floda_custom_nation_draft_v1';

export type CustomNationSliceFields =
  | 'isCustomNationPickerActive'
  | 'customNationDraft'
  | 'openCustomNationCreator'
  | 'closeCustomNationCreator'
  | 'updateCustomNationDraft'
  | 'toggleCustomNationProvince'
  | 'setCustomNationCapital'
  | 'clearCustomNationProvinces'
  | 'resetCustomNationDraft'
  | 'activeCommunityScenario'
  | 'loadCommunityScenarioForSetup'
  | 'clearCommunityScenario';

export function formatCustomNationHighlightLabel(draft: CustomNationDraft): string {
  if (draft.provinceIds.length === 0) {
    return 'Haritadan eyalet seçin';
  }
  return `${draft.countryName.trim() || 'Özel Ülke'} (${draft.provinceIds.length} il)`;
}

export function loadPersistedCustomNationDraft(): CustomNationDraft {
  const defaults = createDefaultCustomNationDraft();
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return defaults;
    }
    const raw = window.localStorage.getItem(CUSTOM_NATION_DRAFT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CustomNationDraft> | null;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const classId: CustomNationClassId =
      parsed.classId && parsed.classId in CUSTOM_NATION_CLASSES
        ? parsed.classId
        : defaults.classId;
    const provinceIds = Array.isArray(parsed.provinceIds)
      ? Array.from(
          new Set(
            parsed.provinceIds.filter(
              (id): id is string => typeof id === 'string' && id.trim().length > 0
            )
          )
        )
      : [];
    const capitalTerritoryId =
      typeof parsed.capitalTerritoryId === 'string' &&
      provinceIds.includes(parsed.capitalTerritoryId)
        ? parsed.capitalTerritoryId
        : provinceIds[0] ?? null;

    return {
      ...defaults,
      countryName:
        typeof parsed.countryName === 'string'
          ? parsed.countryName.slice(0, 32)
          : defaults.countryName,
      rulerName:
        typeof parsed.rulerName === 'string'
          ? parsed.rulerName.slice(0, 28)
          : defaults.rulerName,
      dynastyName:
        typeof parsed.dynastyName === 'string'
          ? parsed.dynastyName.slice(0, 28)
          : defaults.dynastyName,
      mapColor:
        typeof parsed.mapColor === 'string' && parsed.mapColor.startsWith('#')
          ? parsed.mapColor
          : defaults.mapColor,
      ideology: parsed.ideology || defaults.ideology,
      stateReligion: parsed.stateReligion || defaults.stateReligion,
      primaryCulture: parsed.primaryCulture || defaults.primaryCulture,
      classId,
      flagPattern: parsed.flagPattern || defaults.flagPattern,
      flagColor1:
        typeof parsed.flagColor1 === 'string' ? parsed.flagColor1 : defaults.flagColor1,
      flagColor2:
        typeof parsed.flagColor2 === 'string' ? parsed.flagColor2 : defaults.flagColor2,
      flagColor3:
        typeof parsed.flagColor3 === 'string' ? parsed.flagColor3 : defaults.flagColor3,
      flagEmblem: parsed.flagEmblem || defaults.flagEmblem,
      provinceIds,
      capitalTerritoryId,
      contiguousOnly: Boolean(parsed.contiguousOnly),
    };
  } catch {
    return defaults;
  }
}

export function savePersistedCustomNationDraft(draft: CustomNationDraft): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      CUSTOM_NATION_DRAFT_STORAGE_KEY,
      JSON.stringify(draft)
    );
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export const createCustomNationSlice: GameStoreSlice<
  Pick<import('../storeTypes').GameStoreState, CustomNationSliceFields>
> = (set) => ({
  isCustomNationPickerActive: false,
  customNationDraft: loadPersistedCustomNationDraft(),

  openCustomNationCreator: () =>
    set((s) => {
      const validProvs = s.customNationDraft.provinceIds.filter((id) =>
        Boolean(s.territories[id])
      );
      const validCap =
        s.customNationDraft.capitalTerritoryId &&
        validProvs.includes(s.customNationDraft.capitalTerritoryId)
          ? s.customNationDraft.capitalTerritoryId
          : validProvs[0] ?? null;
      const sanitizedDraft: CustomNationDraft =
        validProvs.length !== s.customNationDraft.provinceIds.length ||
        validCap !== s.customNationDraft.capitalTerritoryId
          ? {
              ...s.customNationDraft,
              provinceIds: validProvs,
              capitalTerritoryId: validCap,
            }
          : s.customNationDraft;
      if (sanitizedDraft !== s.customNationDraft) {
        savePersistedCustomNationDraft(sanitizedDraft);
      }
      return {
        isCustomNationPickerActive: true,
        customNationDraft: sanitizedDraft,
        mapHighlightTerritoryIds: sanitizedDraft.provinceIds,
        mapHighlightLabel: formatCustomNationHighlightLabel(sanitizedDraft),
      };
    }),

  closeCustomNationCreator: () =>
    set({
      isCustomNationPickerActive: false,
      mapHighlightTerritoryIds: [],
      mapHighlightLabel: null,
    }),

  updateCustomNationDraft: (partial: Partial<CustomNationDraft>) =>
    set((s) => {
      const nextDraft = { ...s.customNationDraft, ...partial };
      savePersistedCustomNationDraft(nextDraft);
      return {
        customNationDraft: nextDraft,
        mapHighlightLabel: s.isCustomNationPickerActive
          ? formatCustomNationHighlightLabel(nextDraft)
          : s.mapHighlightLabel,
      };
    }),

  toggleCustomNationProvince: (territoryId: string) =>
    set((s) => {
      if (!territoryId || !s.territories[territoryId]) return {};
      const validCurrentProvs = s.customNationDraft.provinceIds.filter((id) =>
        Boolean(s.territories[id])
      );
      const exists = validCurrentProvs.includes(territoryId);
      if (
        !exists &&
        s.customNationDraft.contiguousOnly &&
        validCurrentProvs.length > 0 &&
        !isProvinceAdjacentToSelection(territoryId, validCurrentProvs, s.territories)
      ) {
        return {
          toastMessage:
            'Komşu il modu açık: yalnızca seçili topraklara sınırdaş eyalet ekleyebilirsiniz.',
        };
      }

      const nextProvs = exists
        ? validCurrentProvs.filter((id) => id !== territoryId)
        : [...validCurrentProvs, territoryId];
      const nextCap =
        s.customNationDraft.capitalTerritoryId &&
        nextProvs.includes(s.customNationDraft.capitalTerritoryId)
          ? s.customNationDraft.capitalTerritoryId
          : nextProvs[0] ?? null;
      const nextDraft: CustomNationDraft = {
        ...s.customNationDraft,
        provinceIds: nextProvs,
        capitalTerritoryId: nextCap,
      };
      savePersistedCustomNationDraft(nextDraft);
      return {
        customNationDraft: nextDraft,
        selectedTerritoryId: territoryId,
        mapHighlightTerritoryIds: nextProvs,
        mapHighlightLabel: formatCustomNationHighlightLabel(nextDraft),
      };
    }),

  setCustomNationCapital: (territoryId: string) =>
    set((s) => {
      if (!s.customNationDraft.provinceIds.includes(territoryId)) return {};
      const nextDraft: CustomNationDraft = {
        ...s.customNationDraft,
        capitalTerritoryId: territoryId,
      };
      savePersistedCustomNationDraft(nextDraft);
      return {
        customNationDraft: nextDraft,
      };
    }),

  clearCustomNationProvinces: () =>
    set((s) => {
      const nextDraft: CustomNationDraft = {
        ...s.customNationDraft,
        provinceIds: [],
        capitalTerritoryId: null,
      };
      savePersistedCustomNationDraft(nextDraft);
      return {
        customNationDraft: nextDraft,
        mapHighlightTerritoryIds: [],
        mapHighlightLabel: formatCustomNationHighlightLabel(nextDraft),
      };
    }),

  resetCustomNationDraft: () =>
    set((s) => {
      const fresh = createDefaultCustomNationDraft();
      savePersistedCustomNationDraft(fresh);
      return {
        customNationDraft: fresh,
        mapHighlightTerritoryIds: s.isCustomNationPickerActive ? [] : s.mapHighlightTerritoryIds,
        mapHighlightLabel: s.isCustomNationPickerActive
          ? formatCustomNationHighlightLabel(fresh)
          : s.mapHighlightLabel,
      };
    }),

  activeCommunityScenario: null,

  loadCommunityScenarioForSetup: (scenario: CommunityScenarioDefinition) => {
    const baseBundle = getOrBuildWorldBundleSync(scenario.baseModeId);
    const applied = applyCommunityScenarioToBundle(baseBundle, scenario);
    const nextNationId = applied.recommendedPlayerNationId;
    set({
      activeCommunityScenario: scenario,
      gameMode: scenario.baseModeId,
      features: applied.bundle.features,
      nations: applied.bundle.nations,
      territories: applied.bundle.territories,
      relations: applied.bundle.relations,
      playerNationId: nextNationId,
      selectedTerritoryId: nextNationId,
      wars: applied.startingWars,
      seaArmies: [],
      navalFleets: generateStartingNavalFleets(
        applied.bundle.nations,
        applied.bundle.territories,
        scenario.baseModeId
      ),
      navalBattles: [],
      selectedSeaArmyId: null,
      selectedNavalFleetId: null,
      isCustomNationPickerActive: false,
      mapHighlightTerritoryIds: [],
      mapHighlightLabel: null,
      toastMessage: `Topluluk senaryosu yüklendi: ${scenario.name}`,
    });
  },

  clearCommunityScenario: () => set({ activeCommunityScenario: null }),
});
