import type {
  ActiveWar,
  ArmyMovement,
  BottomDrawerTab,
  CrisisEventDefinition,
  GameScreenState,
  Nation,
  NavalFleet,
  PendingWarMoveRequest,
  SeaArmy,
  SpeedLevel,
  SuccessionEvent,
  Territory,
} from '../../types/game';
import type { GameSettings } from '../../engine/gameSettings';
import type { InspectedLandArmy } from './SelectedArmyHudBar';
import type { MapMacroMode } from './MapModePillBar';
import { MehterhaneDock } from './MehterhaneDock';
import { QuickOnboardingOverlay } from './QuickOnboardingOverlay';
import { BottomNavBar } from './BottomNavBar';
import { MultiplayerPartnerHud } from './MultiplayerPartnerHud';

export interface CampaignBottomDockProps {
  screenState: GameScreenState;
  activeTab: BottomDrawerTab;
  macroMode: MapMacroMode;
  playerNation: Nation | undefined;
  playerNationId: string;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  speed: SpeedLevel;
  diplomacyUnreadCount: number;
  inspectedLandArmy: InspectedLandArmy | null;
  selectedTerritory: Territory | null;
  selectedSeaArmy: SeaArmy | null;
  selectedNavalFleet: NavalFleet | null;
  inspectedNationId: string | null;
  supplyOveragePct: number;
  isInOnlineMatch: boolean;
  showSystemModal: boolean;
  showTechTreeModal: boolean;
  showWorldRankingsModal: boolean;
  showCouncilModal: boolean;
  activeCrisis: CrisisEventDefinition | null;
  activeSuccession: SuccessionEvent | null;
  pendingWarMove: PendingWarMoveRequest | null;
  dynamicWarMusic: boolean;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onSelectTerritory: (territoryId: string) => void;
  onFocusCapital: () => void;
  onSetSpeed: (speed: SpeedLevel) => void;
}

/** Renders the bottom navigation bar, Mehterhane audio dock, onboarding hint, and multiplayer partner HUD. */
export function CampaignBottomDock({
  screenState,
  activeTab,
  macroMode,
  playerNation,
  playerNationId,
  territories,
  wars,
  movements,
  speed,
  diplomacyUnreadCount,
  inspectedLandArmy,
  selectedTerritory,
  selectedSeaArmy,
  selectedNavalFleet,
  inspectedNationId,
  supplyOveragePct,
  isInOnlineMatch,
  showSystemModal,
  showTechTreeModal,
  showWorldRankingsModal,
  showCouncilModal,
  activeCrisis,
  activeSuccession,
  pendingWarMove,
  dynamicWarMusic,
  onUpdateSettings,
  onSetActiveTab,
  onSelectTerritory,
  onFocusCapital,
  onSetSpeed,
}: CampaignBottomDockProps) {
  const isBottomOccupied = Boolean(
    activeTab !== 'NONE' ||
      selectedTerritory ||
      selectedSeaArmy ||
      selectedNavalFleet ||
      inspectedLandArmy
  );

  return (
    <>
      <MehterhaneDock
        yieldToArmyHud={Boolean(
          inspectedLandArmy && activeTab === 'NONE' && macroMode === 'NONE'
        )}
        hideCompactOnMobile={Boolean(
          activeTab !== 'NONE' ||
            ((selectedTerritory || selectedSeaArmy || selectedNavalFleet) &&
              activeTab === 'NONE' &&
              macroMode === 'NONE') ||
            macroMode !== 'NONE'
        )}
        dynamicWarMusic={dynamicWarMusic}
        onToggleDynamicWarMusic={() => {
          onUpdateSettings({ dynamicWarMusic: !dynamicWarMusic });
        }}
      />

      <QuickOnboardingOverlay
        visible={
          screenState === 'PLAYING' &&
          macroMode === 'NONE' &&
          !showSystemModal &&
          !showWorldRankingsModal &&
          !showCouncilModal &&
          !activeCrisis &&
          !activeSuccession &&
          !pendingWarMove
        }
        isTopDocked={isBottomOccupied}
        isInOnlineMatch={isInOnlineMatch}
        playerNation={playerNation}
        playerNationId={playerNationId}
        territories={territories}
        selectedTerritory={selectedTerritory}
        selectedNavalFleet={selectedNavalFleet}
        activeTab={activeTab}
        speed={speed}
        wars={wars}
        movements={movements}
        inspectedNationId={inspectedNationId}
        showTechTreeModal={showTechTreeModal}
        supplyOveragePct={supplyOveragePct}
        onSelectTerritory={onSelectTerritory}
        onFocusCapital={onFocusCapital}
        onSetActiveTab={onSetActiveTab}
        onSetSpeed={onSetSpeed}
      />

      <BottomNavBar
        activeTab={activeTab}
        activeWarCount={diplomacyUnreadCount}
        techAdvantagePoints={playerNation?.techAdvantagePoints ?? 0}
        onSetActiveTab={onSetActiveTab}
      />

      <MultiplayerPartnerHud />
    </>
  );
}
