import { GameStoreSlice } from '../storeTypes';
import {
  CustomNationDraft,
  createDefaultCustomNationDraft,
} from '../../engine/world/customNationBuilder';

export type CustomNationSliceFields =
  | 'isCustomNationPickerActive'
  | 'customNationDraft'
  | 'openCustomNationCreator'
  | 'closeCustomNationCreator'
  | 'updateCustomNationDraft'
  | 'toggleCustomNationProvince'
  | 'setCustomNationCapital'
  | 'clearCustomNationProvinces'
  | 'resetCustomNationDraft';

export const createCustomNationSlice: GameStoreSlice<
  Pick<import('../storeTypes').GameStoreState, CustomNationSliceFields>
> = (set) => ({
  isCustomNationPickerActive: false,
  customNationDraft: createDefaultCustomNationDraft(),

  openCustomNationCreator: () =>
    set((s) => ({
      isCustomNationPickerActive: true,
      mapHighlightTerritoryIds: s.customNationDraft.provinceIds,
      mapHighlightLabel:
        s.customNationDraft.provinceIds.length > 0
          ? `${s.customNationDraft.countryName || 'Özel Ülke'} (${s.customNationDraft.provinceIds.length} il)`
          : 'Haritadan eyalet seçin',
    })),

  closeCustomNationCreator: () =>
    set({
      isCustomNationPickerActive: false,
      mapHighlightTerritoryIds: [],
      mapHighlightLabel: null,
    }),

  updateCustomNationDraft: (partial: Partial<CustomNationDraft>) =>
    set((s) => {
      const nextDraft = { ...s.customNationDraft, ...partial };
      return {
        customNationDraft: nextDraft,
        mapHighlightLabel: s.isCustomNationPickerActive
          ? `${nextDraft.countryName || 'Özel Ülke'} (${nextDraft.provinceIds.length} il)`
          : s.mapHighlightLabel,
      };
    }),

  toggleCustomNationProvince: (territoryId: string) =>
    set((s) => {
      if (!territoryId || !s.territories[territoryId]) return {};
      const exists = s.customNationDraft.provinceIds.includes(territoryId);
      const nextProvs = exists
        ? s.customNationDraft.provinceIds.filter((id) => id !== territoryId)
        : [...s.customNationDraft.provinceIds, territoryId];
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
      return {
        customNationDraft: nextDraft,
        selectedTerritoryId: territoryId,
        mapHighlightTerritoryIds: nextProvs,
        mapHighlightLabel: `${nextDraft.countryName || 'Özel Ülke'} (${nextProvs.length} il)`,
      };
    }),

  setCustomNationCapital: (territoryId: string) =>
    set((s) => {
      if (!s.customNationDraft.provinceIds.includes(territoryId)) return {};
      return {
        customNationDraft: {
          ...s.customNationDraft,
          capitalTerritoryId: territoryId,
        },
      };
    }),

  clearCustomNationProvinces: () =>
    set((s) => ({
      customNationDraft: {
        ...s.customNationDraft,
        provinceIds: [],
        capitalTerritoryId: null,
      },
      mapHighlightTerritoryIds: [],
      mapHighlightLabel: 'Haritadan eyalet seçin',
    })),

  resetCustomNationDraft: () =>
    set((s) => {
      const fresh = createDefaultCustomNationDraft();
      return {
        customNationDraft: fresh,
        mapHighlightTerritoryIds: s.isCustomNationPickerActive ? [] : s.mapHighlightTerritoryIds,
        mapHighlightLabel: s.isCustomNationPickerActive ? 'Haritadan eyalet seçin' : s.mapHighlightLabel,
      };
    }),
});
