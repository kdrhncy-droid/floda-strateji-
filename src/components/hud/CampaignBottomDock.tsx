import { Eye, Pause } from 'lucide-react';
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
import { useGameStore } from '../../store/useGameStore';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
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
  supplyActiveTroops: number;
  supplyCapacity: number;
  supplyUpkeepSurchargePct: number;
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

const SPECTATOR_SPEEDS: readonly SpeedLevel[] = [1, 2, 3, 4, 5];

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
  supplyActiveTroops,
  supplyCapacity,
  supplyUpkeepSurchargePct,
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
  const isSpectatorMode = useGameStore((s) => s.isSpectatorMode);
  const isBottomOccupied = Boolean(
    activeTab !== 'NONE' ||
      selectedTerritory ||
      selectedSeaArmy ||
      selectedNavalFleet ||
      inspectedLandArmy
  );
  // The province/army quick bar owns the bottom edge while open; lift the observer
  // controls below the top HUD instead of stacking two panels on the same spot.
  const spectatorBarRaised = isSpectatorMode && isBottomOccupied;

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

      {!isSpectatorMode && (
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
          supplyActiveTroops={supplyActiveTroops}
          supplyCapacity={supplyCapacity}
          supplyUpkeepSurchargePct={supplyUpkeepSurchargePct}
          onSelectTerritory={onSelectTerritory}
          onFocusCapital={onFocusCapital}
          onSetActiveTab={onSetActiveTab}
          onSetSpeed={onSetSpeed}
        />
      )}

      {isSpectatorMode ? (
        <div
          data-testid="spectator-bottom-bar"
          data-raised={spectatorBarRaised ? 'true' : 'false'}
          className={`fixed left-1/2 -translate-x-1/2 z-[45] max-w-[96vw] px-3 py-1.5 rounded-xl bg-[#14100c]/95 border border-sky-400/50 shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-center gap-2 text-[#f0e6d2] ${
            spectatorBarRaised
              ? 'top-[calc(env(safe-area-inset-top,0px)+3.15rem)] sm:top-[calc(env(safe-area-inset-top,0px)+4.15rem)]'
              : 'bottom-[max(0.5rem,env(safe-area-inset-bottom,0px))]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-200">
            <Eye className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span>İzleyici Modu</span>
          </span>
          {playerNation && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#1d1711] border border-[#caa15a]/40 text-[11px] font-semibold text-[#f3ead7] max-w-[180px]">
              <NationFlagCanvasBadge
                nationId={playerNation.id}
                flagCode={playerNation.flagCode}
                color={playerNation.color}
                width={20}
                height={14}
              />
              <span className="truncate">{cleanNationName(playerNation.name)}</span>
            </span>
          )}
          {!spectatorBarRaised && (
            <span className="hidden md:inline text-[10px] text-[#b2a58f]">
              Tüm devletleri YZ yönetir · Bilgi için ülkeye tıklayın
            </span>
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onSetSpeed(speed === 0 ? 1 : 0);
              }}
              aria-label={speed === 0 ? 'Devam Et' : 'Duraklat'}
              className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                speed === 0
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                  : 'bg-[#1c1712] border-[#3d3327] text-[#d6cbb6] hover:border-[#c89d54]'
              }`}
            >
              <Pause className="w-3 h-3" />
            </button>
            {SPECTATOR_SPEEDS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                data-testid={`spectator-speed-${lvl}x`}
                onClick={() => {
                  sound.playClick();
                  onSetSpeed(lvl);
                }}
                className={`min-h-[30px] px-2 rounded-lg border font-mono-num text-[11px] font-bold cursor-pointer ${
                  speed === lvl
                    ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                    : 'bg-[#1c1712] border-[#3d3327] text-[#cfc3ae] hover:border-sky-400/60'
                }`}
              >
                {lvl}x
              </button>
            ))}
          </div>
        </div>
      ) : (
        <BottomNavBar
          activeTab={activeTab}
          activeWarCount={diplomacyUnreadCount}
          techAdvantagePoints={playerNation?.techAdvantagePoints ?? 0}
          onSetActiveTab={onSetActiveTab}
        />
      )}

      <MultiplayerPartnerHud />
    </>
  );
}
