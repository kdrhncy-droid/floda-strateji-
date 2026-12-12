import React, { useEffect, useMemo, useState } from 'react';
import { HOI4_HYBRID_PROFILE_ID } from '../../../data/modProfiles';
import type { NationEconomyBreakdown } from '../../../engine/simulationEngine';
import { useModProfiles } from '../../../hooks/useModProfiles';
import type { GameStoreState } from '../../../store/storeTypes';
import type {
  ActiveWar,
  ArmyMovement,
  BottomDrawerTab,
  GameScreenState,
  Nation,
  Territory,
} from '../../../types/game';
import { OPEN_MODERN_SEARCH_EVENT } from '../ModernHudFeaturesLayer';
import { ModernQuickSearchOverlay } from '../ModernQuickSearchOverlay';
import type { MapMacroMode } from '../MapModePillBar';
import type { InspectedLandArmy } from '../SelectedArmyHudBar';
import { Hoi4HybridBottomDeck } from './Hoi4HybridBottomDeck';
import { Hoi4HybridLeftRail } from './Hoi4HybridLeftRail';

export interface Hoi4HybridHudLayerProps {
  screenState: GameScreenState;
  showBootSplash: boolean;
  isTimelapseActive: boolean;
  isSpectatorMode: boolean;
  playerNation: Nation | undefined;
  playerNationId: string;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  activeTab: BottomDrawerTab;
  macroMode: MapMacroMode;
  selectedTerritory: Territory | null;
  inspectedLandArmy: InspectedLandArmy | null;
  armyOrderSourceId: string | null;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onActivateMacroMode: (mode: MapMacroMode) => void;
  onOpenTechTreeModal: () => void;
  onFocusCoords: (coords: [number, number]) => void;
  onInspectNation: (nationId: string) => void;
  actions: GameStoreState;
}

export const Hoi4HybridHudLayer: React.FC<Hoi4HybridHudLayerProps> = ({
  screenState,
  showBootSplash,
  isTimelapseActive,
  isSpectatorMode,
  playerNation,
  playerNationId,
  playerEconomy,
  playerWorldRank,
  nations,
  territories,
  wars,
  movements,
  activeTab,
  macroMode,
  selectedTerritory,
  inspectedLandArmy,
  armyOrderSourceId,
  onSetActiveTab,
  onActivateMacroMode,
  onOpenTechTreeModal,
  onFocusCoords,
  onInspectNation,
  actions,
}) => {
  const { activeProfile } = useModProfiles();
  const [showQuickSearch, setShowQuickSearch] = useState(false);

  const isHoi4Hybrid = activeProfile.id === HOI4_HYBRID_PROFILE_ID;
  const visible = Boolean(
    isHoi4Hybrid &&
      !isSpectatorMode &&
      screenState === 'PLAYING' &&
      !showBootSplash &&
      !isTimelapseActive &&
      playerNation
  );

  useEffect(() => {
    if (!visible) {
      setShowQuickSearch(false);
      return;
    }
    const openSearch = () => setShowQuickSearch(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) {
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setShowQuickSearch((prev) => !prev);
      }
    };
    window.addEventListener(OPEN_MODERN_SEARCH_EVENT, openSearch);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener(OPEN_MODERN_SEARCH_EVENT, openSearch);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible]);

  const armySummary = useMemo(() => {
    let bestTerr: Territory | null = null;
    let totalTroops = 0;
    let stacks = 0;
    for (const tid in territories) {
      const t = territories[tid];
      if (!t || t.ownerId !== playerNationId) continue;
      if (t.garrison > 0) {
        totalTroops += t.garrison;
        stacks += 1;
        if (!bestTerr || t.garrison > bestTerr.garrison) {
          bestTerr = t;
        }
      }
      if (t.stationedArmies) {
        for (const st of t.stationedArmies) {
          if (st.ownerId === playerNationId && st.troops > 0) {
            totalTroops += st.troops;
            stacks += 1;
          }
        }
      }
    }
    for (const mv of movements) {
      if (mv.ownerId === playerNationId) {
        totalTroops += mv.troops;
        stacks += 1;
      }
    }
    const activeWarCount = wars.filter(
      (w) =>
        w.attackers.includes(playerNationId) ||
        w.defenders.includes(playerNationId)
    ).length;
    return {
      bestTerr,
      totalTroops,
      divisionCount: Math.max(1, stacks),
      activeWarCount,
    };
  }, [territories, movements, wars, playerNationId]);

  if (!visible || !playerNation) return null;

  return (
    <>
      <Hoi4HybridLeftRail
        activeTab={activeTab}
        activeWarCount={armySummary.activeWarCount}
        playerNation={playerNation}
        totalTroops={armySummary.totalTroops}
        divisionCount={armySummary.divisionCount}
        onSetActiveTab={onSetActiveTab}
        onOpenTechTreeModal={onOpenTechTreeModal}
        onFocusBestArmy={() => {
          if (armySummary.bestTerr) {
            actions.selectTerritoryOnMap(armySummary.bestTerr.id);
            onFocusCoords(armySummary.bestTerr.centroid);
          } else {
            onSetActiveTab('MILITARY');
          }
        }}
      />

      {activeTab === 'NONE' && (
        <Hoi4HybridBottomDeck
          playerNation={playerNation}
          playerNationId={playerNationId}
          territories={territories}
          selectedTerritory={selectedTerritory}
          inspectedLandArmy={inspectedLandArmy}
          armyOrderSourceId={armyOrderSourceId}
          speed={actions.speed}
          activeTab={activeTab}
          macroMode={macroMode}
          onSetActiveTab={onSetActiveTab}
          onActivateMacroMode={onActivateMacroMode}
          onOpenTechTreeModal={onOpenTechTreeModal}
          actions={actions}
        />
      )}

      <ModernQuickSearchOverlay
        open={showQuickSearch}
        playerNation={playerNation}
        playerEconomy={playerEconomy}
        playerWorldRank={playerWorldRank}
        nations={nations}
        territories={territories}
        onClose={() => setShowQuickSearch(false)}
        onFocusProvince={(tid, coords) => {
          actions.selectTerritoryOnMap(tid);
          if (coords) onFocusCoords(coords);
        }}
        onInspectNation={onInspectNation}
      />
    </>
  );
};
