import type {
  BottomDrawerTab,
  CrisisEventDefinition,
  GameScreenState,
  Nation,
  NavalFleet,
  PendingWarMoveRequest,
  SeaArmy,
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
  diplomacyUnreadCount: number;
  inspectedLandArmy: InspectedLandArmy | null;
  selectedTerritory: Territory | null;
  selectedSeaArmy: SeaArmy | null;
  selectedNavalFleet: NavalFleet | null;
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
}

/** Renders the bottom navigation bar, Mehterhane audio dock, onboarding hint, and multiplayer partner HUD. */
export function CampaignBottomDock({
  screenState,
  activeTab,
  macroMode,
  playerNation,
  diplomacyUnreadCount,
  inspectedLandArmy,
  selectedTerritory,
  selectedSeaArmy,
  selectedNavalFleet,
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
}: CampaignBottomDockProps) {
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
          activeTab === 'NONE' &&
          macroMode === 'NONE' &&
          !selectedTerritory &&
          !selectedSeaArmy &&
          !selectedNavalFleet &&
          !showSystemModal &&
          !showTechTreeModal &&
          !showWorldRankingsModal &&
          !showCouncilModal &&
          !activeCrisis &&
          !activeSuccession &&
          !pendingWarMove
        }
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
