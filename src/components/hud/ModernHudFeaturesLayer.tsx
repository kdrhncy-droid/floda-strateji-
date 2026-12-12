import React, { useEffect, useState } from 'react';
import type {
  ActiveWar,
  ArmyMovement,
  BottomDrawerTab,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { MODERN_UI_PROFILE_ID } from '../../data/modProfiles';
import { useModProfiles } from '../../hooks/useModProfiles';
import { useModernModPrefs } from '../../hooks/useModernModPrefs';
import { ModernTacticalOutliner } from './ModernTacticalOutliner';
import { ModernQuickSearchOverlay } from './ModernQuickSearchOverlay';

export const OPEN_MODERN_SEARCH_EVENT = 'floda:open-modern-search';

export interface ModernHudFeaturesLayerProps {
  visible: boolean;
  canShowOutliner: boolean;
  gameMode: GameModeId;
  playerNation: Nation | undefined;
  playerNationId: string;
  playerEconomy: NationEconomyBreakdown | null;
  playerWorldRank: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  onFocusTerritory: (territoryId: string, coords?: [number, number]) => void;
  onInspectNation: (nationId: string) => void;
  onOpenWarModal: (warId: string) => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

/**
 * Isolated Modern-Mod-only HUD feature layer hosting:
 * 1) Collapsible Right Tactical Outliner (Imperial Milestones, War Room, Active Ops)
 * 2) Quick Command Search & Live Campaign Scorecard (hotkey `F` or Top HUD button)
 * Renders nothing when FLODA Original is active.
 */
export const ModernHudFeaturesLayer: React.FC<ModernHudFeaturesLayerProps> = ({
  visible,
  canShowOutliner,
  gameMode,
  playerNation,
  playerNationId,
  playerEconomy,
  playerWorldRank,
  nations,
  territories,
  wars,
  movements,
  onFocusTerritory,
  onInspectNation,
  onOpenWarModal,
  onSetActiveTab,
}) => {
  const { activeProfile } = useModProfiles();
  const { prefs } = useModernModPrefs();
  const [showQuickSearch, setShowQuickSearch] = useState(false);

  const isModernMod = activeProfile.id === MODERN_UI_PROFILE_ID;

  useEffect(() => {
    if (!isModernMod || !visible) {
      setShowQuickSearch(false);
      return;
    }

    const handleOpenSearch = () => setShowQuickSearch(true);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setShowQuickSearch((prev) => !prev);
      }
    };

    window.addEventListener(OPEN_MODERN_SEARCH_EVENT, handleOpenSearch);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener(OPEN_MODERN_SEARCH_EVENT, handleOpenSearch);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModernMod, visible]);

  if (!isModernMod || !visible || !playerNation || !playerEconomy) {
    return null;
  }

  return (
    <>
      {prefs.showOutliner && (
        <ModernTacticalOutliner
          visible={canShowOutliner && !showQuickSearch}
          gameMode={gameMode}
          playerNation={playerNation}
          playerNationId={playerNationId}
          playerEconomy={playerEconomy}
          playerWorldRank={playerWorldRank}
          nations={nations}
          territories={territories}
          wars={wars}
          movements={movements}
          onFocusTerritory={onFocusTerritory}
          onOpenWarModal={onOpenWarModal}
          onSetActiveTab={onSetActiveTab}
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
        onFocusProvince={onFocusTerritory}
        onInspectNation={onInspectNation}
      />
    </>
  );
};
