import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import type { ArmyMovement, BottomDrawerTab, Territory } from '../types/game';
import type { GameStoreState } from '../store/storeTypes';
import type { MapMacroMode } from '../components/hud/MapModePillBar';
import type { InspectedLandArmy } from '../components/hud/SelectedArmyHudBar';

export type ArmyInspectionSelection =
  | { kind: 'MARCHING'; movementId: string }
  | { kind: 'PROVINCE_STACK'; territoryId: string; stackId: string | null }
  | null;

/** Resolve against current world state so vanished armies never leave a stale HUD. */
export function resolveInspectedLandArmy(
  selectedArmyInspect: ArmyInspectionSelection,
  movements: ArmyMovement[],
  territories: Record<string, Territory>
): InspectedLandArmy | null {
  if (!selectedArmyInspect) return null;
  if (selectedArmyInspect.kind === 'MARCHING') {
    const mv = movements.find((m) => m.id === selectedArmyInspect.movementId);
    if (!mv || mv.troops <= 0) return null;
    return { kind: 'MARCHING', movement: mv };
  }
  const terr = territories[selectedArmyInspect.territoryId];
  if (!terr) return null;
  const hasStationed = Boolean(
    selectedArmyInspect.stackId &&
      (terr.stationedArmies || []).some(
        (s) => s.id === selectedArmyInspect.stackId && s.troops > 0
      )
  );
  if ((terr.garrison || 0) <= 0 && !hasStationed) return null;
  return {
    kind: 'PROVINCE_STACK',
    territory: terr,
    stackId: selectedArmyInspect.stackId,
  };
}

/** Owns map army inspection and its selection/redirect UI state. */
export function useArmyInspection({
  movements,
  territories,
  activeTab,
  macroMode,
  setMacroMode,
  handleMapSelectTerritory,
  actions,
}: {
  movements: ArmyMovement[];
  territories: Record<string, Territory>;
  activeTab: BottomDrawerTab;
  macroMode: MapMacroMode;
  setMacroMode: Dispatch<SetStateAction<MapMacroMode>>;
  handleMapSelectTerritory: (territoryId: string | null) => void;
  actions: Pick<
    GameStoreState,
    'setActiveTab' | 'setSelectedSeaArmyId' | 'setSelectedNavalFleetId' |
    'selectTerritoryOnMap' | 'setSelectedArmyStackId'
  >;
}) {
  const [redirectMovementId, setRedirectMovementId] = useState<string | null>(null);
  const [selectedArmyInspect, setSelectedArmyInspect] = useState<ArmyInspectionSelection>(null);
  const inspectedLandArmy = useMemo(
    () => resolveInspectedLandArmy(selectedArmyInspect, movements, territories),
    [selectedArmyInspect, movements, territories]
  );

  const handleMapSelectTerritoryWithArmyClear = useCallback(
    (territoryId: string | null) => {
      setSelectedArmyInspect(null);
      handleMapSelectTerritory(territoryId);
    },
    [handleMapSelectTerritory]
  );

  const handleSelectMarchingArmy = useCallback(
    (movementId: string | null) => {
      setRedirectMovementId(null);
      if (!movementId) {
        setSelectedArmyInspect(null);
        return;
      }
      if (activeTab !== 'NONE' || macroMode !== 'NONE') {
        actions.setActiveTab('NONE');
        setMacroMode('NONE');
      }
      actions.setSelectedSeaArmyId(null);
      actions.setSelectedNavalFleetId(null);
      actions.selectTerritoryOnMap(null);
      setSelectedArmyInspect({ kind: 'MARCHING', movementId });
    },
    [activeTab, macroMode, actions, setMacroMode]
  );

  const handleSelectProvinceArmy = useCallback(
    (territoryId: string, stackId: string | null) => {
      // Keep macro recruit/build/batch-march map taps working normally over cities with armies
      if (activeTab !== 'NONE' || macroMode !== 'NONE') {
        handleMapSelectTerritory(territoryId);
        return;
      }
      actions.setSelectedSeaArmyId(null);
      actions.setSelectedNavalFleetId(null);
      actions.selectTerritoryOnMap(territoryId);
      actions.setSelectedArmyStackId(stackId);
      setSelectedArmyInspect({
        kind: 'PROVINCE_STACK',
        territoryId,
        stackId,
      });
    },
    [activeTab, macroMode, actions, handleMapSelectTerritory]
  );

  const handleSelectSeaArmyWithArmyClear = useCallback(
    (seaArmyId: string | null) => {
      setSelectedArmyInspect(null);
      actions.setSelectedSeaArmyId(seaArmyId);
    },
    [actions]
  );

  const handleSelectNavalFleetWithArmyClear = useCallback(
    (fleetId: string | null) => {
      setSelectedArmyInspect(null);
      actions.setSelectedNavalFleetId(fleetId);
    },
    [actions]
  );

  return {
    redirectMovementId, setRedirectMovementId, setSelectedArmyInspect,
    inspectedLandArmy, handleMapSelectTerritoryWithArmyClear,
    handleSelectMarchingArmy, handleSelectProvinceArmy,
    handleSelectSeaArmyWithArmyClear, handleSelectNavalFleetWithArmyClear,
  };
}
