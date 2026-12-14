import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ActiveWar, GameModeId, Nation, Territory } from '../types/game';
import { calculateWarPeaceBudget } from '../engine/diplomacyAndWarActions';
import { sound } from '../utils/soundEngine';

export interface UseLiveMapPeaceSelectionParams {
  activeWarModalId: string | null;
  wars: ActiveWar[];
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  gameMode: GameModeId;
  /** Mirrors the "Düşman ittifakından toprak al" setting so map clicks match the peace board. */
  allowEnemyAllianceLand?: boolean;
  showToast: (msg: string) => void;
}

export function useLiveMapPeaceSelection({
  activeWarModalId,
  wars,
  playerNationId,
  nations,
  territories,
  gameMode,
  allowEnemyAllianceLand = true,
  showToast,
}: UseLiveMapPeaceSelectionParams) {
  const [liveMapMode, setLiveMapMode] = useState<boolean>(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedIds([]);
    if (activeWarModalId) {
      setLiveMapMode(true);
    }
  }, [activeWarModalId]);

  const activeWar = useMemo(
    () => (activeWarModalId ? wars.find((w) => w.id === activeWarModalId) ?? null : null),
    [activeWarModalId, wars]
  );

  const isPeaceMapActive = Boolean(activeWar && liveMapMode);

  const claimableIdSet = useMemo(() => {
    if (!activeWar) return new Set<string>();
    const info = calculateWarPeaceBudget(activeWar, playerNationId, territories, undefined, {
      nations,
      gameMode,
      allowEnemyAllianceLand,
    });
    return new Set(info.claimableEnemyProvinces.map((t) => t.id));
  }, [activeWar, playerNationId, territories, nations, gameMode, allowEnemyAllianceLand]);

  const handleToggleMapProvince = useCallback(
    (territoryId: string): boolean => {
      if (!isPeaceMapActive) return false;
      if (!claimableIdSet.has(territoryId)) {
        const terr = territories[territoryId];
        showToast(
          terr
            ? `${terr.name} bu savaşta talep edilebilir bir düşman eyaleti değil.`
            : 'Barış seçimi için düşman eyaletlerine tıklayın.'
        );
        return true;
      }
      sound.playClick();
      setSelectedIds((prev) =>
        prev.includes(territoryId)
          ? prev.filter((id) => id !== territoryId)
          : [...prev, territoryId]
      );
      return true;
    },
    [isPeaceMapActive, claimableIdSet, territories, showToast]
  );

  return {
    peaceLiveMapMode: liveMapMode,
    setPeaceLiveMapMode: setLiveMapMode,
    peaceMapSelectedIds: selectedIds,
    setPeaceMapSelectedIds: setSelectedIds,
    isPeaceMapActive,
    handleTogglePeaceMapProvince: handleToggleMapProvince,
  };
}
