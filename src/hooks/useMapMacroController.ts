import { useCallback, useMemo, useState } from 'react';
import { BatchRecruitUnitMode } from '../engine/empireAndArmyActions';
import { MIN_MARCH_TROOPS } from '../engine/actions/armyMovementActions';
import { useGameStore } from '../store/useGameStore';
import { MapMacroMode } from '../components/hud/MapModePillBar';

/**
 * Manages map-level macro interaction tools (Batch March multi-city selection and
 * 1-click Macro Recruitment) cleanly outside App.tsx, using getState() for handlers
 * so callback references remain stable for React.memo(WorldMapCanvas).
 */
export function useMapMacroController() {
  const [macroMode, setMacroMode] = useState<MapMacroMode>('NONE');
  const [macroRecruitUnitMode, setMacroRecruitUnitMode] =
    useState<BatchRecruitUnitMode>('infantry');
  const [batchMarchSourceIds, setBatchMarchSourceIds] = useState<string[]>([]);
  const [batchMarchTargetPicking, setBatchMarchTargetPicking] =
    useState<boolean>(false);
  const [batchMarchRatio, setBatchMarchRatio] = useState<number>(1);

  const toggleBatchCity = useCallback((territoryId: string) => {
    setBatchMarchSourceIds((prev) =>
      prev.includes(territoryId)
        ? prev.filter((id) => id !== territoryId)
        : [...prev, territoryId]
    );
  }, []);

  const selectReadyBatchCities = useCallback(() => {
    const { territories, playerNationId } = useGameStore.getState();
    const ids = Object.values(territories)
      .filter((t) => t.ownerId === playerNationId && t.garrison >= 1500)
      .map((t) => t.id);
    setBatchMarchSourceIds(ids);
  }, []);

  const selectAllBatchCities = useCallback(() => {
    const { territories, battles, playerNationId } = useGameStore.getState();
    const battleIds = new Set(battles.map((b) => b.territoryId));
    const ids = Object.values(territories)
      .filter((t) => {
        if (!t || t.siege || battleIds.has(t.id)) return false;
        if (t.ownerId === playerNationId) return t.garrison >= MIN_MARCH_TROOPS;
        return Boolean(
          t.stationedArmies?.some(
            (st) => st.ownerId === playerNationId && st.troops >= MIN_MARCH_TROOPS
          )
        );
      })
      .map((t) => t.id);
    setBatchMarchSourceIds(ids);
    if (ids.length > 0) {
      setBatchMarchTargetPicking(true);
    }
  }, []);

  const selectBorderBatchCities = useCallback(() => {
    const { territories, playerNationId } = useGameStore.getState();
    const ids = Object.values(territories)
      .filter((t) => {
        if (t.ownerId !== playerNationId || t.garrison < 1500) return false;
        return t.neighbors.some((nId) => {
          const nb = territories[nId];
          return Boolean(nb && nb.ownerId !== playerNationId);
        });
      })
      .map((t) => t.id);
    setBatchMarchSourceIds(ids);
  }, []);

  const clearBatchCities = useCallback(() => {
    setBatchMarchSourceIds([]);
    setBatchMarchTargetPicking(false);
  }, []);

  const activateMacroMode = useCallback((nextMode: MapMacroMode) => {
    setMacroMode(nextMode);
    if (nextMode !== 'BATCH_MARCH') {
      setBatchMarchTargetPicking(false);
    }
    if (nextMode !== 'NONE') {
      const s = useGameStore.getState();
      const selected = s.selectedTerritoryId
        ? s.territories[s.selectedTerritoryId]
        : null;
      if (
        nextMode === 'BATCH_MARCH' &&
        selected &&
        selected.ownerId === s.playerNationId
      ) {
        setBatchMarchSourceIds((prev) =>
          prev.length === 0 ? [selected.id] : prev
        );
      }
      s.selectTerritoryOnMap(null);
    }
  }, []);

  const startBatchMarchFromDrawer = useCallback(() => {
    activateMacroMode('BATCH_MARCH');
  }, [activateMacroMode]);

  const multiSelectedIds = useMemo(() => {
    if (macroMode === 'BATCH_MARCH') return batchMarchSourceIds;
    return undefined;
  }, [macroMode, batchMarchSourceIds]);

  const handleMapSelectTerritory = useCallback(
    (terrId: string | null) => {
      const s = useGameStore.getState();
      if (!terrId) {
        s.selectTerritoryOnMap(null);
        return;
      }
      const terr = s.territories[terrId];
      if (s.screenState === 'TITLE_MENU') {
        if (s.isCustomNationPickerActive) {
          s.selectTerritoryOnMap(terrId);
          return;
        }
        if (terr && s.nations[terr.ownerId]) {
          s.selectPlayerNation(terr.ownerId);
          s.selectTerritory(terrId);
        }
        return;
      }
      if (macroMode !== 'NONE' && terr) {
        if (macroMode === 'BATCH_MARCH') {
          if (batchMarchTargetPicking && batchMarchSourceIds.length > 0) {
            const prevMovementsCount = s.movements.length;
            s.executeBatchArmyMove(
              batchMarchSourceIds,
              terrId,
              batchMarchRatio
            );
            const nextState = useGameStore.getState();
            if (
              nextState.movements.length > prevMovementsCount ||
              Boolean(nextState.pendingWarMove)
            ) {
              setBatchMarchTargetPicking(false);
              setBatchMarchSourceIds([]);
              setMacroMode('NONE');
            }
            return;
          }
          const hasStationed = Boolean(
            terr.stationedArmies?.some(
              (st) => st.ownerId === s.playerNationId && st.troops >= MIN_MARCH_TROOPS
            )
          );
          if (terr.ownerId !== s.playerNationId && !hasStationed) {
            s.showToast(
              'Kaynak ordu olarak yalnızca kendi şehirlerinizi veya konuşlu birliklerinizi seçebilirsiniz.'
            );
            return;
          }
          s.selectTerritoryOnMap(null);
          toggleBatchCity(terrId);
          return;
        }

        if (terr.ownerId !== s.playerNationId) {
          s.showToast('Makro işlem yalnızca kendi şehirlerimizde kullanılabilir.');
          return;
        }
        if (macroMode === 'RECRUIT_INFANTRY') {
          s.selectTerritoryOnMap(null);
          if (macroRecruitUnitMode === 'MIXED') {
            s.batchRecruitUnits('SINGLE_MAX', 'MIXED', terrId, 1);
          } else if (macroRecruitUnitMode === 'armor') {
            s.recruitUnit(terrId, 'armor', 1000, 440);
          } else if (macroRecruitUnitMode === 'airDrone') {
            s.recruitUnit(terrId, 'airDrone', 1000, 760);
          } else {
            s.recruitUnit(terrId, 'infantry', 1000, 280);
          }
        }
        return;
      }
      s.selectTerritoryOnMap(terrId);
    },
    [
      macroMode,
      macroRecruitUnitMode,
      batchMarchTargetPicking,
      batchMarchSourceIds,
      batchMarchRatio,
      toggleBatchCity,
    ]
  );

  return {
    macroMode,
    setMacroMode,
    activateMacroMode,
    startBatchMarchFromDrawer,
    macroRecruitUnitMode,
    setMacroRecruitUnitMode,
    batchMarchSourceIds,
    setBatchMarchSourceIds,
    batchMarchTargetPicking,
    setBatchMarchTargetPicking,
    batchMarchRatio,
    setBatchMarchRatio,
    multiSelectedIds,
    toggleBatchCity,
    selectAllBatchCities,
    selectReadyBatchCities,
    selectBorderBatchCities,
    clearBatchCities,
    handleMapSelectTerritory,
  };
}
