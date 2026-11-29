import React from 'react';
import { Hammer, Clock } from 'lucide-react';
import { BuildingType, GameModeId, Nation, Territory } from '../../types/game';
import { BUILDINGS, getBuildingDisplayName } from '../../data/world2026Data';
import { isTerritoryCoastal } from '../../engine/worldBuilder';
import { computeBuildingUpgradeCost } from '../../engine/actions/provinceDevelopmentActions';
import {
  computeBuildingLegacyCost,
  getNationLegacyPoints,
} from '../../engine/civilizationLegacyEngine';
import { getBuildingArtwork } from './buildingArtwork';

interface ProvinceBuildingsOverviewPanelProps {
  playerNation: Nation;
  selectedTerritory: Territory;
  gameMode: GameModeId;
  onUpgradeBuilding: (territoryId: string, building: BuildingType) => void;
}

export const ProvinceBuildingsOverviewPanel: React.FC<
  ProvinceBuildingsOverviewPanelProps
> = ({ playerNation, selectedTerritory, gameMode, onUpgradeBuilding }) => {
  const coastal = isTerritoryCoastal(selectedTerritory);
  const unlockedTechs = playerNation.unlockedTechs || [];
  const queue = selectedTerritory.constructionQueue || [];
  const queuedTypes = new Set(queue.map((q) => q.building));
  const playerLegacy = getNationLegacyPoints(playerNation);

  const visibleBuildings = BUILDINGS.filter((b) => {
    if (b.requiresCoastal && !coastal) return false;
    if (b.requiresCapital && !selectedTerritory.isCapital) return false;
    if (b.requiredTechId && !unlockedTechs.includes(b.requiredTechId)) {
      return false;
    }
    return true;
  });

  return (
    <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-[#caa15a]/20 pb-2.5">
        <div className="flex items-center gap-2">
          <Hammer className="w-4 h-4 text-[#e0b86e] shrink-0" />
          <h3 className="text-sm font-display font-bold text-[#f3ead7]">
            Eyalet Yapıları &amp; Kalkınma
          </h3>
        </div>
        {queue.length > 0 && (
          <span className="text-[11px] font-mono-num text-[#e0b86e] inline-flex items-center gap-1">
            <Clock className="w-3 h-3 shrink-0" />
            <span>{queue.length} aktif inşaat</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[440px] overflow-y-auto pr-1">
        {visibleBuildings.map((b) => {
          const currentLvl = selectedTerritory.buildings[b.id] || 0;
          const isQueued = queuedTypes.has(b.id);
          const isMaxed = currentLvl >= b.maxLevel;
          const cost = computeBuildingUpgradeCost(
            b.baseCost,
            currentLvl,
            playerNation
          );
          const legacyCost = computeBuildingLegacyCost(b.id, currentLvl);
          const canAfford =
            playerNation.treasury >= cost &&
            playerLegacy >= legacyCost &&
            !isQueued &&
            !isMaxed;
          const artwork = getBuildingArtwork(b.id);
          const displayName = getBuildingDisplayName(b, gameMode);

          return (
            <div
              key={b.id}
              className="p-2.5 rounded-xl bg-[#1b1510] border border-[#caa15a]/28 flex flex-col justify-between gap-2"
            >
              <div className="flex items-start gap-2.5">
                <img
                  src={artwork.src}
                  alt={displayName}
                  loading="lazy"
                  className="w-11 h-11 rounded-lg object-cover border border-[#caa15a]/35 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#f3ead7] truncate">
                      {displayName}
                    </span>
                    <span className="text-[10.5px] font-mono-num font-bold text-[#e0b86e] shrink-0">
                      Sv.{currentLvl}/{b.maxLevel}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#c7b9a2] mt-0.5 line-clamp-2 leading-snug">
                    {b.effectSummary}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={!canAfford}
                onClick={() => onUpgradeBuilding(selectedTerritory.id, b.id)}
                className={`min-h-[40px] w-full px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                  isMaxed
                    ? 'bg-[#120e0a] text-emerald-400 border border-emerald-500/30 cursor-default'
                    : isQueued
                    ? 'bg-[#120e0a] text-[#e0b86e] border border-[#caa15a]/35 cursor-default'
                    : canAfford
                    ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c]'
                    : 'bg-[#120e0a] text-[#6e624f] border border-[#caa15a]/15 cursor-not-allowed'
                }`}
              >
                <span>
                  {isMaxed
                    ? 'Azami Seviye'
                    : isQueued
                    ? 'İnşa Ediliyor...'
                    : 'Yükselt'}
                </span>
                {!isMaxed && !isQueued && (
                  <span className="font-mono-num">
                    {cost}A{legacyCost > 0 ? ` · ${legacyCost}M` : ''}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
