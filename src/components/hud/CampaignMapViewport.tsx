import { useEffect, type ReactNode } from 'react';
import type {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  GameScreenState,
  MapMode,
  Nation,
  NavalFleet,
  PendingWarMoveRequest,
  SeaArmy,
  SpeedLevel,
  Territory,
} from '../../types/game';
import type { GeoCountryFeature } from '../../engine/worldBuilder';
import type { GameSettings } from '../../engine/gameSettings';
import type { GameStoreState } from '../../store/storeTypes';
import type { TimelapsePlaybackSpeed } from './TimelapsePlayerOverlay';
import type { ActiveTimelapsePlayback, useTimelapsePlayback } from '../../hooks/useTimelapsePlayback';
import type { FocusCoordsSignal, ZoomCommandSignal } from '../../hooks/useGameHudNavigation';

type TimelapsePlaybackSlice = ReturnType<typeof useTimelapsePlayback>;
import { setActiveMapColorTheme, setMountainReliefEnabled } from '../../map/terrainCartographyRenderer';
import { useGameStore } from '../../store/useGameStore';
import { WorldMapCanvas } from '../WorldMapCanvas';
import { TimelapsePlayerOverlay } from './TimelapsePlayerOverlay';

export interface CampaignMapViewportProps {
  showBootSplash: boolean;
  isTimelapseActive: boolean;
  screenState: GameScreenState;
  isLobbyModalOpen: boolean;
  gameMode: GameModeId;
  speed: SpeedLevel;
  tick: number;
  settings: GameSettings;
  features: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  pendingWarMove: PendingWarMoveRequest | null;
  seaArmies: SeaArmy[];
  navalFleets: NavalFleet[];
  navalBattles: ActiveNavalBattle[];
  playerNationId: string;
  selectedTerritoryId: string | null;
  selectedArmyStackId: string | null;
  selectedMovementId: string | null;
  selectedSeaArmyId: string | null;
  selectedNavalFleetId: string | null;
  multiSelectedTerritoryIds?: string[];
  highlightTerritoryIds: string[];
  armyOrderSourceId: string | null;
  seaArmyOrderSourceId: string | null;
  navalFleetOrderSourceId: string | null;
  mapMode: MapMode;
  zoomCommand: ZoomCommandSignal | null;
  focusCapitalSignal: number;
  focusCoordsSignal: FocusCoordsSignal | null;
  hasBottomSelection: boolean;
  minimapTopSlot: ReactNode;
  showConstructionBadgesOnMap: boolean;
  showRecruitmentBadgesOnMap: boolean;
  redirectMovementId: string | null;
  activeTimelapsePlayback: ActiveTimelapsePlayback | null;
  timelapseBaselineBundle: TimelapsePlaybackSlice['timelapseBaselineBundle'];
  projectedTimelapseState: TimelapsePlaybackSlice['projectedTimelapseState'];
  timelapsePlaying: boolean;
  timelapseSpeed: TimelapsePlaybackSpeed;
  onToggleTimelapsePlay: () => void;
  onRestartTimelapsePlayback: () => void;
  onSetTimelapseSpeed: (speed: TimelapsePlaybackSpeed) => void;
  onSeekTimelapseFrame: (index: number) => void;
  onCloseTimelapsePlayback: () => void;
  onQuickBuildTerritory: ((territoryId: string) => boolean) | null;
  onSelectTerritory: (territoryId: string | null) => void;
  onClearRedirectMovement: () => void;
  onSelectMarchingArmy: (movementId: string | null) => void;
  onSelectProvinceArmy: (territoryId: string, stackId: string | null) => void;
  onSelectSeaArmy: (seaArmyId: string | null) => void;
  onSelectNavalFleet: (fleetId: string | null) => void;
  onCancelArmyOrder: () => void;
  onNoop: () => void;
  actions: Pick<
    GameStoreState,
    | 'setMapMode'
    | 'redirectMarchingArmy'
    | 'orderNavalFleetMove'
    | 'executeArmyMove'
    | 'executeEmbarkToSea'
    | 'executeDisembarkFromSea'
  >;
  children?: ReactNode;
}

/** Renders the world map viewport (live or timelapse mode) plus overlaid HUD children. */
export function CampaignMapViewport({
  showBootSplash,
  isTimelapseActive,
  screenState,
  isLobbyModalOpen,
  gameMode,
  speed,
  tick,
  settings,
  features,
  territories,
  nations,
  relations,
  wars,
  battles,
  movements,
  pendingWarMove,
  seaArmies,
  navalFleets,
  navalBattles,
  playerNationId,
  selectedTerritoryId,
  selectedArmyStackId,
  selectedMovementId,
  selectedSeaArmyId,
  selectedNavalFleetId,
  multiSelectedTerritoryIds,
  highlightTerritoryIds,
  armyOrderSourceId,
  seaArmyOrderSourceId,
  navalFleetOrderSourceId,
  mapMode,
  zoomCommand,
  focusCapitalSignal,
  focusCoordsSignal,
  hasBottomSelection,
  minimapTopSlot,
  showConstructionBadgesOnMap,
  showRecruitmentBadgesOnMap,
  redirectMovementId,
  activeTimelapsePlayback,
  timelapseBaselineBundle,
  projectedTimelapseState,
  timelapsePlaying,
  timelapseSpeed,
  onToggleTimelapsePlay,
  onRestartTimelapsePlayback,
  onSetTimelapseSpeed,
  onSeekTimelapseFrame,
  onCloseTimelapsePlayback,
  onQuickBuildTerritory,
  onSelectTerritory,
  onClearRedirectMovement,
  onSelectMarchingArmy,
  onSelectProvinceArmy,
  onSelectSeaArmy,
  onSelectNavalFleet,
  onCancelArmyOrder,
  onNoop,
  actions,
  children,
}: CampaignMapViewportProps) {
  const isSpectatorMode = useGameStore((s) => s.isSpectatorMode);
  useEffect(() => {
    setActiveMapColorTheme(settings.mapColorTheme || 'CLASSIC_AOH3');
  }, [settings.mapColorTheme]);
  useEffect(() => {
    setMountainReliefEnabled(settings.mountainReliefEnabled ?? true);
  }, [settings.mountainReliefEnabled]);
  return (
    <div className="relative flex-1 w-full overflow-hidden">
      {!showBootSplash &&
        (isTimelapseActive &&
        projectedTimelapseState &&
        timelapseBaselineBundle &&
        activeTimelapsePlayback ? (
          <WorldMapCanvas
            features={timelapseBaselineBundle.features}
            territories={projectedTimelapseState.territories}
            nations={projectedTimelapseState.nations}
            relations={{}}
            wars={[]}
            battles={[]}
            movements={[]}
            seaArmies={[]}
            playerNationId={activeTimelapsePlayback.timelapse.playerNationId}
            selectedTerritoryId={null}
            selectedSeaArmyId={null}
            armyOrderSourceId={null}
            seaArmyOrderSourceId={null}
            mapMode="POLITICAL"
            mapLabelDensity={settings.mapLabelDensity}
            zoomCommand={zoomCommand}
            fogOfWarEnabled={false}
            graphicsQuality={settings.graphicsQuality}
            autoQualityBalanceEnabled={settings.autoQualityBalanceEnabled ?? true}
            smoothArmyAnimations={false}
            seasonalSnowEnabled={settings.seasonalSnowEnabled}
            borderGlowEnabled={settings.borderGlowEnabled}
            oceanSunGlintEnabled={settings.oceanSunGlintEnabled ?? true}
            borderThickness={settings.borderThickness}
            mapLabelScale={settings.mapLabelScale}
            mapZoomVisibility={settings.mapZoomVisibility}
            speed={0}
            tick={projectedTimelapseState.frame.tick}
            gameMode={activeTimelapsePlayback.timelapse.gameMode}
            focusCapitalSignal={focusCapitalSignal}
            focusCoordsSignal={focusCoordsSignal}
            showMinimap={false}
            timelapseMode={true}
            onSelectTerritory={onNoop}
            onExecuteArmyMove={onNoop}
            onCancelArmyOrder={onNoop}
          />
        ) : (
          <WorldMapCanvas
            features={features}
            territories={territories}
            nations={nations}
            relations={relations}
            wars={wars}
            battles={battles}
            movements={movements}
            pendingWarMove={pendingWarMove}
            seaArmies={seaArmies}
            navalFleets={navalFleets}
            navalBattles={navalBattles}
            playerNationId={playerNationId}
            selectedTerritoryId={selectedTerritoryId}
            selectedArmyStackId={selectedArmyStackId}
            selectedMovementId={selectedMovementId}
            selectedSeaArmyId={selectedSeaArmyId}
            selectedNavalFleetId={selectedNavalFleetId}
            multiSelectedTerritoryIds={multiSelectedTerritoryIds}
            highlightTerritoryIds={highlightTerritoryIds}
            armyOrderSourceId={armyOrderSourceId}
            seaArmyOrderSourceId={seaArmyOrderSourceId}
            navalFleetOrderSourceId={navalFleetOrderSourceId}
            mapMode={mapMode}
            mapLabelDensity={settings.mapLabelDensity}
            zoomCommand={zoomCommand}
            fogOfWarEnabled={
              settings.fogOfWarEnabled &&
              screenState === 'PLAYING' &&
              !isSpectatorMode
            }
            graphicsQuality={settings.graphicsQuality}
            autoQualityBalanceEnabled={settings.autoQualityBalanceEnabled ?? true}
            spatialCombatAudioEnabled={settings.spatialCombatAudioEnabled ?? true}
            smoothArmyAnimations={settings.smoothArmyAnimations}
            seasonalSnowEnabled={
              settings.seasonalSnowEnabled &&
              screenState === 'PLAYING' &&
              !isLobbyModalOpen
            }
            borderGlowEnabled={settings.borderGlowEnabled}
            oceanSunGlintEnabled={settings.oceanSunGlintEnabled ?? true}
            map25DSoldiersEnabled={
              (settings.map25DSoldiersEnabled ?? true) && screenState === 'PLAYING'
            }
            map25DCapitalsEnabled={
              (settings.map25DCapitalsEnabled ?? true) && screenState === 'PLAYING'
            }
            fortificationChainsEnabled={settings.fortificationChainsEnabled ?? true}
            highlightPlayerGoldBorder={screenState !== 'PLAYING' && !isLobbyModalOpen}
            borderThickness={settings.borderThickness}
            mapLabelScale={settings.mapLabelScale}
            mapZoomVisibility={settings.mapZoomVisibility}
            speed={speed}
            tick={tick}
            gameMode={gameMode}
            focusCapitalSignal={focusCapitalSignal}
            focusCoordsSignal={focusCoordsSignal}
            centerOnNationChange={
              !isSpectatorMode && screenState !== 'TITLE_MENU'
            }
            onSetMapMode={actions.setMapMode}
            showMinimap={screenState !== 'TITLE_MENU'}
            hasBottomSelection={hasBottomSelection}
            minimapTopSlot={minimapTopSlot}
            onQuickBuildTerritory={onQuickBuildTerritory}
            showConstructionBadgesOnMap={showConstructionBadgesOnMap}
            showRecruitmentBadgesOnMap={showRecruitmentBadgesOnMap}
            onSelectTerritory={onSelectTerritory}
            redirectMovementId={redirectMovementId}
            onRedirectMarchingArmy={(movementId, targetId) => {
              actions.redirectMarchingArmy(movementId, targetId);
              onClearRedirectMovement();
            }}
            onSelectMarchingArmy={onSelectMarchingArmy}
            onSelectProvinceArmy={onSelectProvinceArmy}
            onSelectSeaArmy={onSelectSeaArmy}
            onSelectNavalFleet={onSelectNavalFleet}
            onOrderNavalFleetMove={actions.orderNavalFleetMove}
            onExecuteArmyMove={actions.executeArmyMove}
            onEmbarkToSea={actions.executeEmbarkToSea}
            onDisembarkFromSea={actions.executeDisembarkFromSea}
            onCancelArmyOrder={onCancelArmyOrder}
          />
        ))}

      {isTimelapseActive && projectedTimelapseState && activeTimelapsePlayback && (
        <TimelapsePlayerOverlay
          timelapse={activeTimelapsePlayback.timelapse}
          title={activeTimelapsePlayback.title}
          frameIndex={projectedTimelapseState.frameIndex}
          currentFrame={projectedTimelapseState.frame}
          latestMilestone={projectedTimelapseState.latestMilestone}
          activeMilestones={projectedTimelapseState.activeMilestones}
          isPlaying={timelapsePlaying}
          playbackSpeed={timelapseSpeed}
          exitLabel={
            activeTimelapsePlayback.source === 'TITLE_MENU'
              ? 'Ana Menüye Dön'
              : 'Oyuna Dön'
          }
          onTogglePlay={onToggleTimelapsePlay}
          onRestart={onRestartTimelapsePlayback}
          onSetSpeed={onSetTimelapseSpeed}
          onSeekFrame={onSeekTimelapseFrame}
          onClose={onCloseTimelapsePlayback}
        />
      )}

      {children}
    </div>
  );
}
