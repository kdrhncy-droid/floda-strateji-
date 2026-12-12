import {
  startTerritoryColonizationOrder,
  startTerritoryExplorationOrder,
} from '../../engine/colonizationEngine';
import {
  applySandboxCustomResource,
  applySandboxDiplomacyOverride,
  applySandboxInstantCompleteQueues,
  applySandboxResourceInjection,
  applySandboxRevealAllWorld,
  applySandboxTerritoryPaint,
  SandboxDiplomacyOverride,
  SandboxResourcePreset,
} from '../../engine/sandboxEngine';
import { sound } from '../../utils/soundEngine';
import { GameStoreSlice, GameStoreState } from '../storeTypes';

type ColonizationAndSandboxSliceKeys =
  | 'sandboxEnabled'
  | 'isSpectatorMode'
  | 'showSandboxModal'
  | 'sandboxPaintMode'
  | 'sandboxTargetNationId'
  | 'setSandboxEnabled'
  | 'setSpectatorMode'
  | 'setShowSandboxModal'
  | 'setSandboxPaintMode'
  | 'setSandboxTargetNationId'
  | 'exploreTerritory'
  | 'colonizeTerritory'
  | 'sandboxPaintTerritory'
  | 'sandboxSwitchPlayerNation'
  | 'sandboxInjectResources'
  | 'sandboxApplyCustomResource'
  | 'sandboxInstantCompleteQueues'
  | 'sandboxRevealAllWorld'
  | 'sandboxDiplomacyOverride';

export const createColonizationAndSandboxSlice: GameStoreSlice<
  Pick<GameStoreState, ColonizationAndSandboxSliceKeys>
> = (set, get) => ({
  sandboxEnabled: false,
  isSpectatorMode: false,
  showSandboxModal: false,
  sandboxPaintMode: 'NONE',
  sandboxTargetNationId: null,

  setSandboxEnabled: (enabled) =>
    set((s) => ({
      sandboxEnabled: enabled,
      ...(enabled
        ? {}
        : {
            showSandboxModal: false,
            sandboxPaintMode: 'NONE',
          }),
      toastMessage:
        s.screenState === 'PLAYING'
          ? enabled
            ? '[Sandbox] Sandbox & Tanrı Modu etkinleştirildi.'
            : '[Sandbox] Sandbox Modu kapatıldı.'
          : s.toastMessage,
    })),

  setSpectatorMode: (enabled) =>
    set((s) => ({
      isSpectatorMode: enabled,
      ...(enabled ? { sandboxEnabled: true } : {}),
      toastMessage:
        s.screenState === 'PLAYING'
          ? enabled
            ? '[İzleyici Modu] Tüm ülkeler YZ kontrolünde! Haritada istediğiniz ülkeye tıklayarak bilgilerini canlı izleyebilirsiniz.'
            : `[İzleyici Modu Kapatıldı] ${s.nations[s.playerNationId]?.name || 'Seçili devlet'} yönetimini devraldınız!`
          : s.toastMessage,
    })),

  setShowSandboxModal: (open) =>
    set((s) => ({
      showSandboxModal: open,
      sandboxTargetNationId: s.sandboxTargetNationId || s.playerNationId,
    })),

  setSandboxPaintMode: (mode) =>
    set((s) => ({
      sandboxPaintMode: mode,
      sandboxTargetNationId: s.sandboxTargetNationId || s.playerNationId,
      toastMessage:
        mode === 'TRANSFER_TO_TARGET'
          ? `[Sandbox Fırçası] Haritada tıkladığınız eyaletler ${
              s.nations[s.sandboxTargetNationId || s.playerNationId]?.name ||
              'seçili devlete'
            } devredilecek.`
          : mode === 'MAKE_UNCLAIMED'
          ? '[Sandbox Fırçası] Haritada tıkladığınız eyaletler Sahipsiz Toprağa dönüştürülecek.'
          : mode === 'ADD_GARRISON'
          ? '[Sandbox Fırçası] Haritada tıkladığınız eyaletlere +10.000 asker eklenecek.'
          : null,
    })),

  setSandboxTargetNationId: (nationId) =>
    set({ sandboxTargetNationId: nationId }),

  exploreTerritory: (territoryId) =>
    set((s) => {
      const res = startTerritoryExplorationOrder({
        nationId: s.playerNationId,
        territoryId,
        nations: s.nations,
        territories: s.territories,
      });
      if (res.ok) {
        sound.playMarch();
      } else {
        sound.playClick();
      }
      return {
        ...(res.updatedNations ? { nations: res.updatedNations } : {}),
        ...(res.updatedTerritories ? { territories: res.updatedTerritories } : {}),
        toastMessage: res.toast,
      };
    }),

  colonizeTerritory: (territoryId) =>
    set((s) => {
      const res = startTerritoryColonizationOrder({
        nationId: s.playerNationId,
        territoryId,
        nations: s.nations,
        territories: s.territories,
      });
      if (res.ok) {
        sound.playBuild();
      } else {
        sound.playClick();
      }
      return {
        ...(res.updatedNations ? { nations: res.updatedNations } : {}),
        ...(res.updatedTerritories ? { territories: res.updatedTerritories } : {}),
        toastMessage: res.toast,
      };
    }),

  sandboxPaintTerritory: (territoryId) => {
    const s = get();
    if (!s.sandboxEnabled || s.sandboxPaintMode === 'NONE') return false;
    const targetNatId = s.sandboxTargetNationId || s.playerNationId;
    const res = applySandboxTerritoryPaint({
      territoryId,
      paintMode: s.sandboxPaintMode,
      targetNationId: targetNatId,
      nations: s.nations,
      territories: s.territories,
    });
    if (!res.applied) return false;
    sound.playClick();
    set({
      ...(res.updatedNations ? { nations: res.updatedNations } : {}),
      ...(res.updatedTerritories ? { territories: res.updatedTerritories } : {}),
      selectedTerritoryId: territoryId,
      toastMessage: res.toast,
    });
    return true;
  },

  sandboxSwitchPlayerNation: (targetNationId) =>
    set((s) => {
      const target = s.nations[targetNationId];
      if (!target || target.isEliminated) {
        return { toastMessage: 'Bu devlet aktif değil.' };
      }
      sound.playTreaty();
      return {
        playerNationId: targetNationId,
        sandboxTargetNationId: targetNationId,
        selectedTerritoryId: target.capitalTerritoryId || null,
        toastMessage: s.isSpectatorMode
          ? `[İzleyici Modu] İzlenen devlet: ${target.name} (Bilgiler üst barda güncellendi)`
          : `[Sandbox] Yönetim devralındı: Artık ${target.name} olarak oynuyorsunuz!`,
      };
    }),

  sandboxInjectResources: (targetNationId, preset: SandboxResourcePreset) =>
    set((s) => {
      const res = applySandboxResourceInjection({
        targetNationId: targetNationId || s.playerNationId,
        preset,
        nations: s.nations,
        territories: s.territories,
      });
      sound.playBuild();
      return {
        nations: res.updatedNations,
        ...(res.updatedTerritories ? { territories: res.updatedTerritories } : {}),
        toastMessage: res.toast,
      };
    }),

  sandboxApplyCustomResource: ({
    targetNationId,
    territoryId,
    resourceType,
    mode,
    amount,
  }) =>
    set((s) => {
      const res = applySandboxCustomResource({
        targetNationId: targetNationId || s.sandboxTargetNationId || s.playerNationId,
        territoryId: territoryId ?? s.selectedTerritoryId,
        resourceType,
        mode,
        amount,
        nations: s.nations,
        territories: s.territories,
      });
      sound.playBuild();
      return {
        nations: res.updatedNations,
        ...(res.updatedTerritories ? { territories: res.updatedTerritories } : {}),
        toastMessage: res.toast,
      };
    }),

  sandboxInstantCompleteQueues: (targetNationId) =>
    set((s) => {
      const res = applySandboxInstantCompleteQueues({
        targetNationId: targetNationId || s.playerNationId,
        nations: s.nations,
        territories: s.territories,
      });
      sound.playBuild();
      return {
        territories: res.updatedTerritories,
        toastMessage: res.toast,
      };
    }),

  sandboxRevealAllWorld: () =>
    set((s) => {
      const res = applySandboxRevealAllWorld(s.territories);
      sound.playTreaty();
      return {
        territories: res.updatedTerritories,
        toastMessage: `[Sandbox] Tüm dünyadaki ${res.revealedCount} keşfedilmemiş bölge haritaya açıldı!`,
      };
    }),

  sandboxDiplomacyOverride: (
    actorNationId,
    targetNationId,
    override: SandboxDiplomacyOverride
  ) =>
    set((s) => {
      const res = applySandboxDiplomacyOverride({
        actorNationId: actorNationId || s.playerNationId,
        targetNationId,
        override,
        tick: s.tick,
        gameMode: s.gameMode,
        playerNationId: s.playerNationId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        newsEvents: s.newsEvents,
      });
      sound.playTreaty();
      return {
        nations: res.updatedNations,
        territories: res.updatedTerritories,
        relations: res.updatedRelations,
        wars: res.updatedWars,
        newsEvents: res.updatedNewsEvents,
        toastMessage: res.toast,
      };
    }),
});
