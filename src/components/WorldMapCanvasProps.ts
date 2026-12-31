import type React from 'react';
import type { BorderThicknessOption, GraphicsQualityOption, MapLabelDensityOption, MapLabelScaleOption, MapZoomThresholdsSetting } from '../engine/gameSettings';
import type { GeoCountryFeature } from '../engine/worldBuilder';
import type { ActiveBattle, ActiveNavalBattle, ActiveWar, ArmyMovement, DiplomaticRelation, GameModeId, MapMode, Nation, NavalFleet, PendingWarMoveRequest, SeaArmy, SpeedLevel, Territory } from '../types/game';

export interface WorldMapCanvasProps {
  features: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  pendingWarMove?: PendingWarMoveRequest | null;
  seaArmies?: SeaArmy[];
  navalFleets?: NavalFleet[];
  navalBattles?: ActiveNavalBattle[];
  playerNationId: string;
  selectedTerritoryId: string | null;
  selectedArmyStackId?: string | null;
  selectedMovementId?: string | null;
  selectedSeaArmyId?: string | null;
  selectedNavalFleetId?: string | null;
  multiSelectedTerritoryIds?: string[];
  highlightTerritoryIds?: string[];
  armyOrderSourceId: string | null;
  seaArmyOrderSourceId?: string | null;
  navalFleetOrderSourceId?: string | null;
  mapMode: MapMode;
  mapLabelDensity?: MapLabelDensityOption;
  mapLabelScale?: MapLabelScaleOption;
  mapZoomVisibility?: MapZoomThresholdsSetting;
  borderThickness?: BorderThicknessOption;
  graphicsQuality?: GraphicsQualityOption;
  autoQualityBalanceEnabled?: boolean;
  spatialCombatAudioEnabled?: boolean;
  smoothArmyAnimations?: boolean;
  seasonalSnowEnabled?: boolean;
  borderGlowEnabled?: boolean;
  oceanSunGlintEnabled?: boolean;
  map25DSoldiersEnabled?: boolean;
  map25DCapitalsEnabled?: boolean;
  fortificationChainsEnabled?: boolean;
  highlightPlayerGoldBorder?: boolean;
  fogOfWarEnabled?: boolean;
  speed?: SpeedLevel;
  tick?: number;
  gameMode?: GameModeId;
  focusCapitalSignal?: number;
  /** When false, changing playerNationId (e.g. observing another country) leaves the camera where it is. */
  centerOnNationChange?: boolean;
  focusCoordsSignal?: { coords: [number, number]; seq: number } | null;
  /** Imperative zoom from the AoH3 top-bar `-` / `+` plaque. */
  zoomCommand?: { factor: number; seq: number } | null;
  /** Bottom-right AoH3 world plate (visible on all viewports with minimize button). */
  showMinimap?: boolean;
  /** True when SelectedProvinceBar or SeaArmyBar is visible on mobile portrait so Minimap avoids overlapping it. */
  hasBottomSelection?: boolean;
  /** Optional HUD stack (notifications / chronicle) pinned directly above the bottom-right minimap. */
  minimapTopSlot?: React.ReactNode;
  timelapseMode?: boolean;
  onSetMapMode?: (mode: MapMode) => void;
  onSelectTerritory: (territoryId: string | null) => void;
  /** Optional direct-build map click handler when Construction drawer has an active building/specialty selected. Returns true if consumed. */
  onQuickBuildTerritory?: ((territoryId: string) => boolean) | null;
  /** True when the player has the Construction Menu open so city construction badges render on the map and disappear when closed. */
  showConstructionBadgesOnMap?: boolean;
  /** True when the player has the Military/Recruitment mode open so city recruitment badges render on the map and disappear when closed. */
  showRecruitmentBadgesOnMap?: boolean;
  redirectMovementId?: string | null;
  onRedirectMarchingArmy?: (movementId: string, targetId: string) => void;
  onSelectMarchingArmy?: (movementId: string | null) => void;
  onSelectProvinceArmy?: (territoryId: string, stackId: string | null) => void;
  onSelectSeaArmy?: (seaArmyId: string | null) => void;
  onSelectNavalFleet?: (fleetId: string | null) => void;
  onOrderNavalFleetMove?: (
    fleetId: string,
    targetCoords: [number, number],
    isTargetLand?: boolean,
    targetTerritoryId?: string | null
  ) => void;
  onExecuteArmyMove: (fromId: string, toId: string) => void;
  onEmbarkToSea?: (
    coords: [number, number],
    targetSeaArmyId?: string | null
  ) => void;
  onDisembarkFromSea?: (
    sourceSeaArmyId: string,
    toTerritoryId: string
  ) => void;
  onCancelArmyOrder: () => void;
}
