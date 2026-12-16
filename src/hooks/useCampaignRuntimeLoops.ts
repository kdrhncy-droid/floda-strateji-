import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { BottomDrawerTab } from '../types/game';
import type { GameStoreState } from '../store/storeTypes';
import type { MapMacroMode } from '../components/hud/MapModePillBar';
import { useVerifiedAutosave } from './useVerifiedAutosave';
import { useGameKeyboardShortcuts } from './useGameKeyboardShortcuts';
import { useSimulationLoop } from './useSimulationLoop';
import type { useCampaignSessionState } from './useCampaignSessionState';

type SessionStoreSlice = ReturnType<typeof useCampaignSessionState>['state'];

export interface UseCampaignRuntimeLoopsParams {
  portraitBlocked: boolean;
  state: SessionStoreSlice;
  actions: Pick<
    GameStoreState,
    | 'saveToSlot'
    | 'togglePause'
    | 'setSpeed'
    | 'setMapMode'
    | 'setArmyOrderSourceId'
    | 'setSeaArmyOrderSourceId'
    | 'selectTerritoryOnMap'
    | 'setSelectedSeaArmyId'
  >;
  macroMode: MapMacroMode;
  setMacroMode: Dispatch<SetStateAction<MapMacroMode>>;
  setBatchMarchTargetPicking: Dispatch<SetStateAction<boolean>>;
  setFocusCapitalSignal: Dispatch<SetStateAction<number>>;
  inspectedNationId: string | null;
  setInspectedNationId: Dispatch<SetStateAction<string | null>>;
  inspectedNationIdRef: MutableRefObject<string | null>;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

/** Coordinates verified autosave, global keyboard shortcuts, and the campaign simulation loop. */
export function useCampaignRuntimeLoops({
  portraitBlocked,
  state,
  actions,
  macroMode,
  setMacroMode,
  setBatchMarchTargetPicking,
  setFocusCapitalSignal,
  inspectedNationId,
  setInspectedNationId,
  inspectedNationIdRef,
  onSetActiveTab,
}: UseCampaignRuntimeLoopsParams) {
  const { isAutoSaving, autoSaveVerified, saveSplashMode, saveSplashLabel } = useVerifiedAutosave({
    screenState: state.screenState,
    tick: state.tick,
    intervalDays: state.settings.autoSaveIntervalDays,
    saveToSlot: actions.saveToSlot,
  });

  useGameKeyboardShortcuts({
    portraitBlocked,
    screenState: state.screenState,
    showSystemModal: state.showSystemModal,
    activeCrisis: state.activeCrisis,
    activeSuccession: state.activeSuccession,
    pendingWarMove: state.pendingWarMove,
    pendingWarDeclarationTargetId: state.pendingWarDeclarationTargetId,
    pendingEnemyPeaceDictate: state.pendingEnemyPeaceDictate,
    incomingDiplomaticOffer: state.incomingDiplomaticOffer,
    showAssimilationModal: state.showAssimilationModal,
    campaignOutcome: state.campaignOutcome,
    activeWarModalId: state.activeWarModalId,
    inspectedNationId,
    inspectedNationIdRef,
    showNewsDrawer: state.showNewsDrawer,
    activeBattleOverviewTerritoryId: state.activeBattleOverviewTerritoryId,
    macroMode,
    armyOrderSourceId: state.armyOrderSourceId,
    seaArmyOrderSourceId: state.seaArmyOrderSourceId,
    activeTab: state.activeTab,
    selectedTerritoryId: state.selectedTerritoryId,
    selectedSeaArmyId: state.selectedSeaArmyId,
    setMacroMode,
    setBatchMarchTargetPicking,
    setFocusCapitalSignal,
    setInspectedNationId,
    togglePause: actions.togglePause,
    setSpeed: actions.setSpeed,
    setMapMode: actions.setMapMode,
    setArmyOrderSourceId: actions.setArmyOrderSourceId,
    setSeaArmyOrderSourceId: actions.setSeaArmyOrderSourceId,
    setActiveTab: onSetActiveTab,
    selectTerritoryOnMap: actions.selectTerritoryOnMap,
    setSelectedSeaArmyId: actions.setSelectedSeaArmyId,
  });

  useSimulationLoop({
    screenState: state.screenState,
    speed: state.speed,
    isPausedByModal: Boolean(
      portraitBlocked ||
        isAutoSaving ||
        state.activeCrisis ||
        state.activeSuccession ||
        state.showAnnualNewspaperModal ||
        state.pendingWarMove ||
        state.pendingEnemyPeaceDictate ||
        state.activeCasusBelliJustificationId ||
        state.pendingMilitaryAidOffers.length > 0
    ),
  });

  return { isAutoSaving, autoSaveVerified, saveSplashMode, saveSplashLabel };
}
