import React, { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { CommandDrawersProps } from '../../drawers/drawerTypes';
import {
  BUILDINGS,
  RESOURCE_INFO,
  getArmyGenerationInfo,
  getBuildingDisplayName,
  getNationModernizedTier,
} from '../../../data/world2026Data';
import { RELIGIONS, resolveTerritoryReligion } from '../../../data/religionAndCultureData';
import {
  calculateProvinceDevelopment,
  isAtWar,
} from '../../../engine/simulationEngine';
import { isTerritoryEncircled } from '../../../engine/seasonSupplyAndAiProfile';
import { getProvinceWeather } from '../../../engine/seasonalWeatherEngine';
import { computeVisibleTerritoryIds } from '../../../engine/fogOfWarEngine';
import { TERRAIN_INFO } from '../../../engine/core/terrainAndRulerHelpers';
import { getProvinceOwnArmies } from '../../../engine/core/separateArmiesHelpers';
import { computeProvinceBuildingSlots } from '../../../engine/energyAndConstructionEngine';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { cleanProvinceName, formatPopulation, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { FrontierColonizationCard } from '../FrontierColonizationCard';
import { ProvinceForeignSection } from '../../drawers/province/ProvinceForeignSection';
import { CapitalRelocationCard } from '../../drawers/province/CapitalRelocationCard';
import {
  ArmorUnitBadgeSvg,
  ArtilleryUnitBadgeSvg,
  InfantryUnitBadgeSvg,
  ProductionAnvilEmblem,
  RecruitTroopEmblem,
  SupplyCrateEmblem,
  WarCrosshairsEmblem,
} from './Hoi4TacticalIcons';

export const Hoi4ProvincePanel: React.FC<CommandDrawersProps> = ({
  onClose,
  onSetActiveTab,
  playerNation,
  selectedTerritory,
  territories,
  nations,
  relations,
  wars,
  onAssimilateTerritory,
  onStartMissionary,
  onInvestInProvinceEconomy,
  onOfferLandPurchase,
  onIssueProvinceUltimatum,
  selectedArmyStackId = null,
  onSelectArmyStack,
  onMergeProvinceArmies,
  onSplitProvinceArmy,
  battles = [],
  onStartArmyOrderMode,
  onSetMoveRatio,
  onUpgradeBuilding,
  onInspectNation,
  onOpenWarModal,
  onSiegeBombardment,
  onRelocateCapital,
  tick = 0,
  gameMode = 'EMPIRES_1440',
  fogOfWarEnabled = true,
}) => {
  const visibleTerritoryIds = useMemo(
    () => computeVisibleTerritoryIds(territories, nations, relations, [], [], playerNation.id),
    [territories, nations, relations, playerNation.id]
  );

  const isEncircled = useMemo(
    () =>
      selectedTerritory
        ? isTerritoryEncircled(selectedTerritory.id, territories, nations)
        : false,
    [selectedTerritory, territories, nations]
  );

  if (!selectedTerritory) {
    return (
      <div className="p-5 text-center text-xs text-slate-300 bg-[#121720] rounded-lg border border-slate-700/70">
        Harita üzerinden incelemek istediğiniz eyalete dokunun.
      </div>
    );
  }

  const isUnclaimed = Boolean(
    selectedTerritory.isUnclaimed || selectedTerritory.ownerId === 'UNCLAIMED'
  );
  const owner =
    nations[selectedTerritory.ownerId] ||
    (isUnclaimed
      ? {
          ...playerNation,
          id: 'UNCLAIMED',
          name: selectedTerritory.isUnexplored ? 'Keşfedilmemiş' : 'Sahipsiz Toprak',
          color: '#475569',
        }
      : undefined);

  if (!owner) return null;

  const isOwned = selectedTerritory.ownerId === playerNation.id;
  const hasIntel = !fogOfWarEnabled || visibleTerritoryIds.has(selectedTerritory.id);
  const tMeta = TERRAIN_INFO[selectedTerritory.terrain || 'OVA'] || TERRAIN_INFO.OVA;
  const resMeta = RESOURCE_INFO[selectedTerritory.resource] || RESOURCE_INFO.TAHIL;
  const weather = getProvinceWeather(selectedTerritory, tick, gameMode);
  const provDev = calculateProvinceDevelopment(selectedTerritory, owner);
  const provRel = resolveTerritoryReligion(selectedTerritory, owner);
  const stateRel = playerNation.stateReligion || 'ISLAM_SUNNI';
  const diffRel = provRel !== stateRel;
  const activeGen = getArmyGenerationInfo(gameMode, getNationModernizedTier(playerNation));
  const activeWar = !isOwned ? isAtWar(wars, playerNation.id, owner.id) : undefined;
  const stacks = isOwned ? getProvinceOwnArmies(selectedTerritory) : [];
  const underCombat = Boolean(
    selectedTerritory.siege || battles.some((b) => b.territoryId === selectedTerritory.id)
  );
  const assimilation = Math.round(selectedTerritory.assimilation ?? 100);
  const isCore = selectedTerritory.coreOwnerId === selectedTerritory.ownerId;
  const unrestPct = Math.max(
    0,
    Math.min(100, Math.round((100 - assimilation) * 0.45 + (selectedTerritory.isOccupied ? 22 : 0)))
  );
  const cQueue = selectedTerritory.constructionQueue || [];
  const provinceIncome = Math.max(
    1,
    Math.round(provDev.developmentScore * 1.4 + (selectedTerritory.buildings?.tradeHub || 0) * 8)
  );
  const manpowerGain = Math.max(10, Math.round((selectedTerritory.population || 50000) * 0.0025));

  return (
    <div
      data-testid="hoi4-province-panel"
      className="space-y-2.5 text-slate-100 text-xs select-none"
    >
      {/* Top Province Identity Header */}
      <div className="rounded-md bg-[#131922] border border-slate-700/80 p-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <NationFlagCanvasBadge
            nationId={owner.id}
            flagCode={owner.flagCode}
            color={owner.color}
            className="w-11 h-7 rounded border border-slate-500/70 shrink-0 block"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-extrabold tracking-wide text-slate-50 truncate">
                {cleanProvinceName(selectedTerritory.name)}
              </h3>
              {isCore ? (
                <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/50 text-[9px] font-bold text-emerald-300">
                  ÖZ TOPRAK
                </span>
              ) : (
                <span className="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-500/50 text-[9px] font-bold text-amber-300">
                  {selectedTerritory.isOccupied ? 'İŞGAL' : 'EYALET'}
                </span>
              )}
            </div>
            <div className="text-[10.5px] text-slate-400 flex flex-wrap items-center gap-1.5">
              <span>{tMeta.name}</span>
              <span>•</span>
              <span>{resMeta.name}</span>
              <span>•</span>
              <span className="text-sky-300">{weather.label}</span>
              {isEncircled && (
                <span className="text-rose-400 font-bold">• KUŞATMA ALTINDA</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 5-Column KPI Strip */}
      <div className="grid grid-cols-5 gap-1 rounded-md bg-[#11161f] border border-slate-700/75 p-2 text-center font-mono-num">
        <div>
          <div className="text-[9px] uppercase text-slate-400">Nüfus</div>
          <div className="font-bold text-slate-100">
            {formatPopulation(selectedTerritory.population || 0)}
          </div>
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-400">Gelişim</div>
          <div className="font-bold text-sky-300">{Math.round(provDev.developmentScore)}</div>
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-400">İnsan Gücü</div>
          <div className="font-bold text-emerald-300">+{formatTroopsShort(manpowerGain)}</div>
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-400">Vergi</div>
          <div className="font-bold text-amber-300">+{provinceIncome}</div>
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-400">Asayiş</div>
          <div className={`font-bold ${unrestPct > 25 ? 'text-rose-400' : 'text-emerald-300'}`}>
            %{100 - unrestPct}
          </div>
        </div>
      </div>

      {/* Assimilation & Compliance (Owned) */}
      {isOwned && (
        <div className="rounded-md bg-[#131922] border border-slate-700/80 p-2.5 space-y-2">
          <div className="flex items-center justify-between text-[10.5px] font-bold tracking-wider uppercase text-slate-300">
            <span>ASİMİLASYON &amp; UYUM</span>
            <span className="font-mono-num text-sky-300">%{assimilation}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-900 border border-slate-700 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-emerald-400 transition-all"
              style={{ width: `${Math.max(4, assimilation)}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="text-rose-300 font-mono-num font-bold">
                Direniş: %{unrestPct}
              </span>
              <span className="text-slate-500">•</span>
              <span className="text-slate-300">
                Din: {RELIGIONS[provRel]?.name || 'Bilinmiyor'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {(!isCore || assimilation < 100) &&
                !selectedTerritory.isOccupied &&
                !selectedTerritory.isAssimilating && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTreaty();
                      onAssimilateTerritory(selectedTerritory.id);
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-800/85 hover:bg-emerald-700 border border-emerald-400/60 text-emerald-50 text-[10.5px] font-bold cursor-pointer"
                  >
                    Asimilasyonu Hızlandır (180A)
                  </button>
                )}
              {diffRel && !selectedTerritory.missionary && onStartMissionary && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playTreaty();
                    onStartMissionary(selectedTerritory.id);
                  }}
                  className="px-2 py-1 rounded bg-sky-900/80 hover:bg-sky-800 border border-sky-400/50 text-sky-100 text-[10.5px] font-bold cursor-pointer"
                >
                  Tebliğ (120A)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Garrison & Security (Owned) OR Frontier/Foreign Controls */}
      {isOwned ? (
        <div className="rounded-md bg-[#131922] border border-slate-700/80 p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <SupplyCrateEmblem className="w-3.5 h-3.5" />
              <span>GARNİZON &amp; BİRLİKLER</span>
            </span>
            <span className="font-mono-num text-xs font-extrabold text-sky-300">
              {formatTroopsShort(selectedTerritory.garrison)} Asker
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num">
            <div className="p-1.5 rounded bg-[#0e131b] border border-slate-700/70 flex flex-col items-center gap-0.5">
              <InfantryUnitBadgeSvg className="w-6 h-4" />
              <span className="text-[9.5px] text-slate-400 truncate max-w-full">{activeGen.infantryShort}</span>
              <span className="font-bold text-slate-100">{formatTroopsShort(selectedTerritory.units?.infantry || 0)}</span>
            </div>
            <div className="p-1.5 rounded bg-[#0e131b] border border-slate-700/70 flex flex-col items-center gap-0.5">
              <ArmorUnitBadgeSvg className="w-6 h-4" />
              <span className="text-[9.5px] text-slate-400 truncate max-w-full">{activeGen.armorShort}</span>
              <span className="font-bold text-amber-300">{formatTroopsShort(selectedTerritory.units?.armor || 0)}</span>
            </div>
            <div className="p-1.5 rounded bg-[#0e131b] border border-slate-700/70 flex flex-col items-center gap-0.5">
              <ArtilleryUnitBadgeSvg className="w-6 h-4" />
              <span className="text-[9.5px] text-slate-400 truncate max-w-full">{activeGen.airArtilleryShort}</span>
              <span className="font-bold text-rose-300">{formatTroopsShort(selectedTerritory.units?.airDrone || 0)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectedTerritory.garrison > 0 && (
              <button
                type="button"
                onClick={() => {
                  sound.playMarch();
                  onSetMoveRatio?.(1);
                  onSetActiveTab?.('NONE');
                  onStartArmyOrderMode(selectedTerritory.id);
                }}
                className="flex-1 min-h-[32px] px-2.5 rounded bg-sky-700/85 hover:bg-sky-600 border border-sky-400/60 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <WarCrosshairsEmblem className="w-3.5 h-3.5" />
                <span>Sevk / Taarruz</span>
              </button>
            )}
            {!underCombat && selectedTerritory.garrison >= 2 && onSplitProvinceArmy && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSplitProvinceArmy(selectedTerritory.id, selectedArmyStackId);
                }}
                className="min-h-[32px] px-2.5 rounded bg-[#1d2531] hover:bg-slate-700 border border-slate-600 text-slate-200 text-[11px] font-bold cursor-pointer"
              >
                İkiye Böl
              </button>
            )}
            {!underCombat && stacks.length >= 2 && onMergeProvinceArmies && (
              <button
                type="button"
                onClick={() => {
                  sound.playMarch();
                  onMergeProvinceArmies(selectedTerritory.id);
                }}
                className="min-h-[32px] px-2.5 rounded bg-amber-900/75 hover:bg-amber-800 border border-amber-400/60 text-amber-100 text-[11px] font-bold cursor-pointer"
              >
                Birleştir ({stacks.length})
              </button>
            )}
          </div>

          {stacks.length >= 2 && (
            <div className="space-y-1 pt-1 border-t border-slate-800">
              {stacks.map((st, idx) => {
                const isSel = selectedArmyStackId === st.id;
                return (
                  <div
                    key={st.id}
                    className={`px-2 py-1 rounded border flex items-center justify-between text-[11px] ${
                      isSel ? 'bg-sky-950/60 border-sky-400' : 'bg-[#0e131b] border-slate-700/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectArmyStack?.(isSel ? null : st.id)}
                      className="text-left font-bold text-slate-100 truncate cursor-pointer"
                    >
                      {st.name || `${idx + 1}. Tümen`} · {formatTroopsShort(st.troops)}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <CapitalRelocationCard
            playerNation={playerNation}
            territory={selectedTerritory}
            territories={territories}
            currentTick={tick}
            onRelocateCapital={onRelocateCapital}
          />
        </div>
      ) : isUnclaimed || selectedTerritory.isUnexplored ? (
        <FrontierColonizationCard
          territory={selectedTerritory}
          playerNation={playerNation}
          nations={nations}
          territories={territories}
        />
      ) : (
        <ProvinceForeignSection
          selectedTerritory={selectedTerritory}
          selectedOwner={owner}
          playerNation={playerNation}
          territories={territories}
          relations={relations}
          activeWar={activeWar}
          hasSelectedIntel={hasIntel}
          wallHp={selectedTerritory.castleWallHp ?? 100}
          gameMode={gameMode}
          onInspectNation={onInspectNation}
          onOpenWarModal={onOpenWarModal}
          onSiegeBombardment={onSiegeBombardment}
          onOfferLandPurchase={onOfferLandPurchase}
          onIssueProvinceUltimatum={onIssueProvinceUltimatum}
        />
      )}

      {/* Buildings & Infrastructure 2-Column Grid + Building Slots (Owned) */}
      {isOwned && (() => {
        const slotInfo = computeProvinceBuildingSlots(selectedTerritory, playerNation);
        return (
          <div className="rounded-md bg-[#131922] border border-slate-700/80 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-300">
                  BİNALAR &amp; YUVALAR
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#0d1219] border border-sky-500/40 font-mono-num text-[10px] font-bold text-sky-300">
                  {slotInfo.usedSlots}/{slotInfo.maxSlots}
                </span>
              </div>
              {onInvestInProvinceEconomy && (
                <button
                  type="button"
                  data-testid="province-invest-economy-btn"
                  onClick={() => {
                    sound.playCoin();
                    onInvestInProvinceEconomy(selectedTerritory.id);
                  }}
                  className="px-2 py-0.5 rounded bg-amber-900/70 hover:bg-amber-800 border border-amber-400/50 text-amber-200 text-[10px] font-bold cursor-pointer shrink-0"
                >
                  + Ekonomik Yatırım
                </button>
              )}
            </div>

            {/* Visual Building Slot Pips Strip */}
            <div className="flex items-center gap-1" aria-label={`Bina yuvaları: ${slotInfo.usedSlots} dolu, ${slotInfo.maxSlots} toplam`}>
              {Array.from({ length: Math.min(12, slotInfo.maxSlots) }).map((_, i) => (
                <div
                  key={i}
                  className={`h-1.5 flex-1 rounded-sm border ${
                    i < slotInfo.usedSlots
                      ? 'bg-sky-400 border-sky-300/70'
                      : 'bg-[#0b0f16] border-slate-700/75'
                  }`}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {BUILDINGS.map((b) => {
                const lvl = selectedTerritory.buildings[b.id] || 0;
                const maxLvl = b.maxLevel || 10;
                const isQueued = cQueue.some((q) => q.building === b.id);
                const canBuild = lvl < maxLvl && playerNation.treasury >= b.baseCost && !isQueued;
                return (
                  <div
                    key={b.id}
                    className="px-2 py-1.5 rounded bg-[#0e131b] border border-slate-700/75 flex items-center justify-between gap-1.5"
                  >
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-bold text-slate-100 truncate">
                        {getBuildingDisplayName(b, gameMode)}
                      </div>
                      <div className="text-[9.5px] font-mono-num text-slate-400">
                        Seviye {lvl}/{maxLvl}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canBuild}
                      onClick={() => {
                        sound.playBuild();
                        onUpgradeBuilding(selectedTerritory.id, b.id);
                      }}
                      aria-label={`${getBuildingDisplayName(b, gameMode)} geliştir (${b.baseCost} altın)`}
                      className="w-6 h-6 rounded bg-emerald-800/80 hover:bg-emerald-700 disabled:opacity-35 disabled:cursor-not-allowed border border-emerald-400/55 text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {cQueue.length > 0 && (
              <div className="p-2 rounded bg-[#0c1118] border border-sky-500/40 space-y-1">
                {cQueue.map((item, i) => (
                  <div key={`${item.building}-${i}`} className="flex items-center justify-between text-[10.5px]">
                    <span className="text-sky-200 font-semibold">
                      İnşa ediliyor: {getBuildingDisplayName(BUILDINGS.find((x) => x.id === item.building) || BUILDINGS[0], gameMode)}
                    </span>
                    <span className="font-mono-num text-amber-300">
                      {Math.max(1, item.totalDays - item.progressDays)} Gün
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Bottom 3 Action Buttons */}
      <div className="grid grid-cols-3 gap-1.5 pt-0.5">
        <button
          type="button"
          data-testid="province-open-construction-btn"
          onClick={() => {
            sound.playClick();
            onSetActiveTab?.('CONSTRUCTION');
          }}
          className="min-h-[38px] rounded-md bg-emerald-900/80 hover:bg-emerald-800 border border-emerald-400/55 text-emerald-50 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
        >
          <ProductionAnvilEmblem className="w-4 h-4" />
          <span>İnşa Et</span>
        </button>
        <button
          type="button"
          data-testid="province-open-military-btn"
          onClick={() => {
            sound.playClick();
            onSetActiveTab?.('MILITARY');
          }}
          className="min-h-[38px] rounded-md bg-sky-900/80 hover:bg-sky-800 border border-sky-400/55 text-sky-50 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
        >
          <RecruitTroopEmblem className="w-4 h-4" />
          <span>Asker Topla</span>
        </button>
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onClose();
          }}
          className="min-h-[38px] rounded-md bg-rose-950/85 hover:bg-rose-900 border border-rose-500/55 text-rose-100 text-[11px] font-extrabold flex items-center justify-center cursor-pointer"
        >
          Haritaya Dön
        </button>
      </div>
    </div>
  );
};
