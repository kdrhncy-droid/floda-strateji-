import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { BottomDrawerTab, GameModeId, GameScreenState, MapMode, Territory } from '../types/game';
import { RESOURCE_INFO } from '../data/world2026Data';
import { cleanProvinceName } from '../utils/formatters';
import type { GameStoreState } from '../store/storeTypes';
import { useGameStore } from '../store/useGameStore';
import { useEconomyInvestUiStore } from '../store/useEconomyInvestUiStore';
import type { ConstructionSelectionTarget } from '../components/drawers/drawerTypes';
import type { ArmyInspectionSelection } from './useArmyInspection';
import { OPEN_OIL_TRADE_SUPPLIER_EVENT } from '../components/drawers/military/ResourceBottleneckQuickFixBar';

export interface FocusCoordsSignal {
  coords: [number, number];
  seq: number;
}

export interface ZoomCommandSignal {
  factor: number;
  seq: number;
}

export interface UseGameHudNavigationParams {
  screenState: GameScreenState;
  activeTab: BottomDrawerTab;
  playerNationId: string;
  territories: Record<string, Territory>;
  incidentWorldSeed: number;
  pendingWarDeclarationTargetId: string | null;
  setSelectedArmyInspect: (selection: ArmyInspectionSelection) => void;
  setDismissedIncidents: Dispatch<SetStateAction<Record<string, number>>>;
  actions: Pick<
    GameStoreState,
    | 'setActiveTab'
    | 'setMapMode'
    | 'selectScenarioModeAsync'
    | 'setShowSystemModal'
    | 'setShowNewsDrawer'
    | 'setMapHighlightTerritoryIds'
    | 'setArmyOrderSourceId'
    | 'setSeaArmyOrderSourceId'
    | 'setNavalFleetOrderSourceId'
    | 'showToast'
  >;
}

/** Owns HUD modal/drawer navigation state, camera focus signals, and shortcut wiring. */
export function useGameHudNavigation({
  screenState,
  activeTab,
  playerNationId,
  territories,
  incidentWorldSeed,
  pendingWarDeclarationTargetId,
  setSelectedArmyInspect,
  setDismissedIncidents,
  actions,
}: UseGameHudNavigationParams) {
  const [openAdvantagesSignal, setOpenAdvantagesSignal] = useState<number>(0);
  const [showParchmentHub, setShowParchmentHub] = useState<boolean>(false);
  const [activeConstructionSelection, setActiveConstructionSelection] =
    useState<ConstructionSelectionTarget>(null);
  const [zoomCommand, setZoomCommand] = useState<ZoomCommandSignal | null>(null);
  const [focusCapitalSignal, setFocusCapitalSignal] = useState<number>(0);
  const [focusCoordsSignal, setFocusCoordsSignal] = useState<FocusCoordsSignal | null>(null);
  const [inspectedNationId, setInspectedNationId] = useState<string | null>(null);
  const [inspectedNationInitialTab, setInspectedNationInitialTab] = useState<
    'INVESTMENTS' | 'OVERVIEW' | 'FORMABLES'
  >('OVERVIEW');
  const [showLegacyModal, setShowLegacyModal] = useState<boolean>(false);
  const [showTechTreeModal, setShowTechTreeModal] = useState<boolean>(false);
  const [showWorldRankingsModal, setShowWorldRankingsModal] = useState<boolean>(false);
  const [showCouncilModal, setShowCouncilModal] = useState<boolean>(false);
  const [councilInitialTab, setCouncilInitialTab] = useState<
    'COUNCIL' | 'INVESTMENTS' | 'MORE'
  >('COUNCIL');

  const inspectedNationIdRef = useRef<string | null>(null);
  inspectedNationIdRef.current = inspectedNationId;

  useEffect(() => {
    setDismissedIncidents({});
  }, [incidentWorldSeed, playerNationId]);

  const prevMapModeBeforeEcoInvestRef = useRef<MapMode | null>(null);

  const isAnyProvinceInvestTab =
    activeTab === 'ECONOMY_INVEST' ||
    activeTab === 'POPULATION_GROWTH' ||
    activeTab === 'TAX_EFFICIENCY' ||
    activeTab === 'MANPOWER_INVEST';
  const provinceInvestmentMapMode: MapMode =
    activeTab === 'ECONOMY_INVEST' ? 'ECONOMIC' : 'POLITICAL';

  useEffect(() => {
    if (activeTab !== 'CONSTRUCTION') {
      setActiveConstructionSelection(null);
    }
    if (isAnyProvinceInvestTab) {
      const currentMode = useGameStore.getState().mapMode;
      if (prevMapModeBeforeEcoInvestRef.current === null) {
        prevMapModeBeforeEcoInvestRef.current = currentMode;
      }
      if (currentMode !== provinceInvestmentMapMode) {
        actions.setMapMode(provinceInvestmentMapMode);
      }
    } else if (prevMapModeBeforeEcoInvestRef.current !== null) {
      const restoreMode = prevMapModeBeforeEcoInvestRef.current;
      prevMapModeBeforeEcoInvestRef.current = null;
      useEconomyInvestUiStore.getState().reset();
      if (useGameStore.getState().mapMode === 'ECONOMIC') {
        actions.setMapMode(restoreMode);
      }
    }
  }, [activeTab, isAnyProvinceInvestTab, provinceInvestmentMapMode, actions]);

  // Ensure NationDiplomacyModal yields cleanly when WarDeclarationModal opens
  useEffect(() => {
    if (pendingWarDeclarationTargetId) {
      setInspectedNationId(null);
    }
  }, [pendingWarDeclarationTargetId]);

  // 1-tap "Petrol Satın Al" shortcut from recruitment bottleneck alerts
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenOilTrade = (ev: Event) => {
      const detail = (ev as CustomEvent<{ nationId?: string }>).detail;
      if (detail?.nationId) {
        actions.setActiveTab('NONE');
        setInspectedNationInitialTab('OVERVIEW');
        setInspectedNationId(detail.nationId);
      }
    };
    window.addEventListener(OPEN_OIL_TRADE_SUPPLIER_EVENT, onOpenOilTrade);
    return () => window.removeEventListener(OPEN_OIL_TRADE_SUPPLIER_EVENT, onOpenOilTrade);
  }, [actions]);

  const handleMapZoom = useCallback(
    (factor: number) =>
      setZoomCommand((prev) => ({ factor, seq: (prev?.seq ?? 0) + 1 })),
    []
  );
  const handleZoomIn = useCallback(() => handleMapZoom(1.3), [handleMapZoom]);
  const handleZoomOut = useCallback(() => handleMapZoom(0.77), [handleMapZoom]);
  const handleFocusCapital = useCallback(
    () => setFocusCapitalSignal((v) => v + 1),
    []
  );
  const focusCoords = useCallback((coords: [number, number]) => {
    setFocusCoordsSignal((prev) => ({
      coords,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleSetActiveTab = useCallback(
    (tab: BottomDrawerTab) => {
      if (useGameStore.getState().isSpectatorMode && tab !== 'NONE') {
        actions.setActiveTab('NONE');
        return;
      }
      if (tab !== 'NONE') {
        setShowCouncilModal(false);
        setSelectedArmyInspect(null);
      }
      actions.setActiveTab(tab);
    },
    [actions, setSelectedArmyInspect]
  );

  const handleSelectScenarioMode = useCallback(
    (mode: GameModeId) => {
      startTransition(() => {
        void actions.selectScenarioModeAsync(mode);
      });
    },
    [actions]
  );

  const handleOpenSystemModal = useCallback(
    () => actions.setShowSystemModal(true),
    [actions]
  );
  const handleOpenNewsDrawer = useCallback(
    () => actions.setShowNewsDrawer(true),
    [actions]
  );

  const handleInspectNation = useCallback(
    (nId: string) => {
      setShowLegacyModal(false);
      setShowTechTreeModal(false);
      setShowWorldRankingsModal(false);
      if (
        !useGameStore.getState().isSpectatorMode &&
        nId === playerNationId &&
        activeTab !== 'DIPLOMACY' &&
        inspectedNationId === null
      ) {
        setInspectedNationId(null);
        setCouncilInitialTab('COUNCIL');
        setShowCouncilModal(true);
        actions.setActiveTab('NONE');
        return;
      }
      setShowCouncilModal(false);
      setInspectedNationInitialTab('OVERVIEW');
      setInspectedNationId(nId);
    },
    [playerNationId, activeTab, inspectedNationId, actions]
  );

  const handleOpenCouncil = useCallback(() => {
    if (useGameStore.getState().isSpectatorMode) {
      setShowCouncilModal(false);
      setInspectedNationInitialTab('OVERVIEW');
      setInspectedNationId(playerNationId);
      return;
    }
    setInspectedNationId(null);
    setShowLegacyModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(false);
    actions.setActiveTab('NONE');
    setCouncilInitialTab('COUNCIL');
    setShowCouncilModal((prev) => !prev);
  }, [actions, playerNationId]);

  const handleOpenPlayerInvestments = useCallback(() => {
    if (useGameStore.getState().isSpectatorMode) {
      setShowCouncilModal(false);
      setInspectedNationInitialTab('INVESTMENTS');
      setInspectedNationId(playerNationId);
      return;
    }
    setInspectedNationId(null);
    setShowLegacyModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(false);
    actions.setActiveTab('NONE');
    setCouncilInitialTab('INVESTMENTS');
    setShowCouncilModal(true);
  }, [actions, playerNationId]);

  const handleOpenFormableCivilizations = useCallback(() => {
    if (useGameStore.getState().isSpectatorMode) return;
    setShowCouncilModal(false);
    setShowLegacyModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(false);
    actions.setActiveTab('NONE');
    setInspectedNationInitialTab('FORMABLES');
    setInspectedNationId(playerNationId);
  }, [actions, playerNationId]);

  const handleShowFormableOnMap = useCallback(
    (territoryIds: string[], label: string, focusTerritoryId?: string) => {
      actions.setMapHighlightTerritoryIds(territoryIds, label);
      setInspectedNationId(null);
      setShowCouncilModal(false);
      actions.setActiveTab('NONE');
      const targetId = focusTerritoryId || territoryIds[0];
      const terr = targetId ? territories[targetId] : undefined;
      if (terr?.centroid) {
        focusCoords(terr.centroid);
      }
    },
    [actions, territories, focusCoords]
  );

  const handleOpenLegacyModal = useCallback(() => {
    setInspectedNationId(null);
    setShowCouncilModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(false);
    setShowLegacyModal(true);
  }, []);

  const handleOpenTechTreeModal = useCallback(() => {
    setInspectedNationId(null);
    setShowCouncilModal(false);
    setShowLegacyModal(false);
    setShowWorldRankingsModal(false);
    setShowTechTreeModal(true);
  }, []);

  const handleOpenWorldRankings = useCallback(() => {
    setInspectedNationId(null);
    setShowCouncilModal(false);
    setShowLegacyModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(true);
  }, []);

  const handleOpenAdvantages = useCallback(() => {
    setShowCouncilModal(false);
    setOpenAdvantagesSignal((v) => v + 1);
    startTransition(() => {
      actions.setActiveTab('GOVERNMENT');
    });
  }, [actions]);

  useEffect(() => {
    if (screenState !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        handleOpenCouncil();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screenState, handleOpenCouncil]);

  const handleCancelArmyOrder = useCallback(() => {
    actions.setArmyOrderSourceId(null);
    actions.setSeaArmyOrderSourceId(null);
    actions.setNavalFleetOrderSourceId(null);
  }, [actions]);

  const handleDismissToast = useCallback(
    () => actions.showToast(null),
    [actions]
  );

  const handleNoop = useCallback(() => {}, []);

  const handleQuickBuildTerritory = useMemo(() => {
    if (isAnyProvinceInvestTab) {
      return (terrId: string) => {
        const s = useGameStore.getState();
        if (s.isSpectatorMode) return false;
        const terr = s.territories[terrId];
        if (!terr) return false;
        s.setSelectedTerritoryId(terrId);
        if (terr.ownerId !== s.playerNationId || terr.isOccupied) {
          const resMeta = RESOURCE_INFO[terr.resource] || RESOURCE_INFO.TAHIL;
          s.showToast(
            `${cleanProvinceName(terr.name)} · Kaynak: ${resMeta.name} (Değer: ${resMeta.baseValue}A). Yatırım yalnızca kendi şehirlerinize yapılabilir.`
          );
          return true;
        }
        const ui = useEconomyInvestUiStore.getState();
        if (activeTab === 'ECONOMY_INVEST') {
          if (ui.mode === 'EXPLOIT') {
            s.exploitProvinceEconomy(terrId, ui.repeatCount);
          } else {
            s.investInProvinceEconomy(terrId, ui.repeatCount);
          }
        } else if (activeTab === 'POPULATION_GROWTH') {
          s.investInProvincePopGrowth(terrId, ui.repeatCount);
        } else if (activeTab === 'TAX_EFFICIENCY') {
          s.investInProvinceTaxEfficiency(terrId, ui.repeatCount);
        } else if (activeTab === 'MANPOWER_INVEST') {
          s.investInProvinceManpower(terrId, ui.repeatCount);
        }
        return true;
      };
    }
    if (activeTab !== 'CONSTRUCTION' || !activeConstructionSelection) {
      return null;
    }
    return (terrId: string) => {
      const s = useGameStore.getState();
      if (s.isSpectatorMode) return false;
      const terr = s.territories[terrId];
      if (!terr || terr.ownerId !== s.playerNationId) {
        s.showToast(
          'İnşaat yalnızca kendi kontrolünüzdeki eyaletlerde yapılabilir.'
        );
        return true;
      }
      if (activeConstructionSelection.kind === 'BUILDING') {
        s.upgradeBuilding(terrId, activeConstructionSelection.building);
        return true;
      }
      if (activeConstructionSelection.kind === 'SPECIALTY') {
        s.investSpecialtyProduction(
          [terrId],
          activeConstructionSelection.specialtyId
        );
        return true;
      }
      return false;
    };
  }, [activeTab, isAnyProvinceInvestTab, activeConstructionSelection]);

  return {
    openAdvantagesSignal,
    showParchmentHub,
    setShowParchmentHub,
    activeConstructionSelection,
    setActiveConstructionSelection,
    zoomCommand,
    handleZoomIn,
    handleZoomOut,
    focusCapitalSignal,
    setFocusCapitalSignal,
    handleFocusCapital,
    focusCoordsSignal,
    focusCoords,
    inspectedNationId,
    setInspectedNationId,
    inspectedNationInitialTab,
    inspectedNationIdRef,
    showLegacyModal,
    setShowLegacyModal,
    showTechTreeModal,
    setShowTechTreeModal,
    showWorldRankingsModal,
    setShowWorldRankingsModal,
    showCouncilModal,
    setShowCouncilModal,
    councilInitialTab,
    setCouncilInitialTab,
    handleSetActiveTab,
    handleSelectScenarioMode,
    handleOpenSystemModal,
    handleOpenNewsDrawer,
    handleInspectNation,
    handleOpenCouncil,
    handleOpenPlayerInvestments,
    handleOpenFormableCivilizations,
    handleShowFormableOnMap,
    handleOpenLegacyModal,
    handleOpenTechTreeModal,
    handleOpenWorldRankings,
    handleOpenAdvantages,
    handleCancelArmyOrder,
    handleDismissToast,
    handleNoop,
    handleQuickBuildTerritory,
  };
}
