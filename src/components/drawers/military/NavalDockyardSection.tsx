import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';
import React, { useMemo, useState } from 'react';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import {
  GameModeId,
  Nation,
  NavalFleet,
  NavalShipClass,
  Territory,
} from '../../../types/game';
import {
  calculateNavyModernizationCost,
  computeFleetStats,
  computeNationNavalUpkeep,
  getNationModernizedNavalTier,
  getNationUnlockedNavalTier,
  getNavalEraLabel,
  getNavalEraShips,
  getNavalShipDefinition,
  getTotalShipCount,
} from '../../../engine/navalFleetEngine';
import { isTerritoryCoastal } from '../../../engine/worldBuilder';
import { getFleetFlagshipArtworkUrl, getNavalShipArtworkUrl } from '../navalArtwork';
import { sound } from '../../../utils/soundEngine';
import { computeAdmiralFleetBonuses } from '../../../engine/admiralEngine';
import { AdmiralCommandPanel } from './AdmiralCommandPanel';

interface NavalDockyardSectionProps {
  playerNation: Nation;
  territories: Record<string, Territory>;
  navalFleets: NavalFleet[];
  selectedNavalFleetId: string | null;
  gameMode: GameModeId;
  onBuildNavalShip?: (
    territoryId: string,
    shipClass: NavalShipClass,
    count?: number
  ) => void;
  onModernizeNationalNavy?: () => void;
  onSelectNavalFleet?: (fleetId: string) => void;
  onStartNavalFleetOrder?: (fleetId: string) => void;
  onClose: () => void;
}

const CLASS_META: Record<
  NavalShipClass,
  { badge: string; accent: string; roleShort: string }
> = {
  heavy: {
    badge: 'AĞIR SINIF',
    accent: 'text-amber-300 border-amber-500/45 bg-amber-950/55',
    roleShort: 'Yüksek zırh & ateş gücü · Uzun deniz savaşlarının belkemiği',
  },
  ranged: {
    badge: 'MENZİLLİ SINIF',
    accent: 'text-sky-300 border-sky-500/45 bg-sky-950/55',
    roleShort: 'En geniş kıyı ablukası menzili & uzak topçu/füze desteği',
  },
  fast: {
    badge: 'SERİ SINIF',
    accent: 'text-emerald-300 border-emerald-500/45 bg-emerald-950/55',
    roleShort: 'En yüksek seyir hızı · Hızlı devriye ve akın filoları',
  },
};

export const NavalDockyardSection: React.FC<NavalDockyardSectionProps> = ({
  playerNation,
  territories,
  navalFleets,
  selectedNavalFleetId,
  gameMode,
  onBuildNavalShip,
  onModernizeNationalNavy,
  onSelectNavalFleet,
  onStartNavalFleetOrder,
  onClose,
}) => {
  const coastalPorts = useMemo(
    () =>
      Object.values(territories)
        .filter(
          (t) =>
            t &&
            t.ownerId === playerNation.id &&
            !t.isOccupied &&
            isTerritoryCoastal(t)
        )
        .sort(
          (a, b) =>
            (b.buildings?.shipyard || 0) - (a.buildings?.shipyard || 0) ||
            Number(b.isCapital) - Number(a.isCapital) ||
            b.population - a.population
        ),
    [territories, playerNation.id]
  );

  const [selectedPortId, setSelectedPortId] = useState<string>(
    coastalPorts[0]?.id || ''
  );

  const activePort =
    coastalPorts.find((p) => p.id === selectedPortId) || coastalPorts[0] || null;

  const modernizedNavalTier = getNationModernizedNavalTier(playerNation, gameMode);
  const unlockedNavalTier = getNationUnlockedNavalTier(playerNation, gameMode);
  const eraShips = useMemo(
    () => getNavalEraShips(modernizedNavalTier),
    [modernizedNavalTier]
  );
  const modInfo = useMemo(
    () => calculateNavyModernizationCost(playerNation, navalFleets, gameMode),
    [playerNation, navalFleets, gameMode]
  );

  const playerFleets = useMemo(
    () =>
      navalFleets
        .filter((f) => f.ownerId === playerNation.id && getTotalShipCount(f.ships) > 0)
        .sort((a, b) => getTotalShipCount(b.ships) - getTotalShipCount(a.ships)),
    [navalFleets, playerNation.id]
  );

  const navalSummary = useMemo(
    () => computeNationNavalUpkeep(playerNation.id, navalFleets),
    [playerNation.id, navalFleets]
  );

  const shipyardLvl = activePort?.buildings?.shipyard || 0;
  const discountMult = Math.max(0.85, 1 - shipyardLvl * 0.03);

  return (
    <div data-testid="naval-dockyard-section" className="space-y-3">
      {/* Top Naval Generation & Modernization Bar */}
      <div className="rounded-2xl bg-[#1a140e]/95 border border-[#caa15a]/35 p-3 flex flex-col gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-extrabold text-[#f3ead7]">
              Donanma Nesli: {getNavalEraLabel(modernizedNavalTier)}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-sky-950/75 border border-sky-400/40 text-sky-200 text-[10px] font-mono-num font-bold">
              {navalSummary.totalWarships} Savaş Gemisi
            </span>
            <span className="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-500/40 text-amber-200 text-[10px] font-mono-num font-bold">
              Bakım: -{navalSummary.dailyUpkeepGold.toLocaleString('tr-TR')} Altın/g
            </span>
          </div>
          <p className="text-[10.5px] text-[#c5b79e] mt-1 leading-snug inline-flex items-center gap-1.5">
            <AoH3PaintedEmblem id="stat_anchor" size="2xs" />
            <span>Kıyı tersanesinde inşa edilir · Düşman filosu temizlenmeden çıkarma yapılamaz.</span>
          </p>
        </div>

        <div className="flex items-center">
          {modInfo.canUpgrade ? (
            <button
              type="button"
              data-testid="modernize-navy-btn"
              disabled={playerNation.treasury < modInfo.goldCost}
              onClick={() => {
                sound.playClick();
                onModernizeNationalNavy?.();
              }}
              className={`w-full min-h-[38px] px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                playerNation.treasury >= modInfo.goldCost
                  ? 'bg-gradient-to-r from-sky-500 to-cyan-400 text-[#07131c] hover:from-sky-400 hover:to-cyan-300 shadow'
                  : 'bg-[#1f1913] text-[#8d7f68] border border-[#3a2f22] cursor-not-allowed'
              }`}
            >
              <AoH3GlyphSvg name="star" className="w-4 h-4 shrink-0" />
              <span>
                Donanmayı Yükselt ({getNavalEraLabel(modInfo.targetTier)} ·{' '}
                {modInfo.goldCost.toLocaleString('tr-TR')} A)
              </span>
            </button>
          ) : (
            <div className="w-full px-2.5 py-1.5 rounded-xl bg-[#14100c] border border-[#caa15a]/25 text-[10.5px] text-[#b8a990] font-semibold text-center">
              {unlockedNavalTier < 3
                ? 'Yeni nesil için Deniz Teknolojisi araştırın'
                : 'En yüksek deniz nesline ulaşıldı'}
            </div>
          )}
        </div>
      </div>

      {/* Coastal Port Selector */}
      {coastalPorts.length === 0 ? (
        <div className="rounded-2xl bg-[#18120c] border border-rose-500/35 p-4 text-center">
          <AoH3PaintedEmblem id="stat_anchor" size="md" className="mx-auto mb-1.5" />
          <p className="text-xs font-bold text-[#f3ead7]">
            Kıyı Limanınız Bulunmuyor
          </p>
          <p className="text-[11px] text-[#b8a990] mt-0.5">
            Savaş gemisi inşa etmek için en az bir kıyı eyaletine sahip olmalısınız.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5 px-3 py-2.5 rounded-xl bg-[#14100c] border border-[#caa15a]/25">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="naval-port-select"
                className="text-[11px] font-bold text-[#e0b86e] flex items-center gap-1.5"
              >
                <AoH3PaintedEmblem id="stat_anchor" size="2xs" />
                <span>İnşa Tersanesi (Liman)</span>
              </label>
              {shipyardLvl > 0 && (
                <span className="text-[10px] font-mono-num font-bold text-emerald-300 whitespace-nowrap">
                  Tersane İndirimi -%{Math.round((1 - discountMult) * 100)}
                </span>
              )}
            </div>
            <select
              id="naval-port-select"
              data-testid="naval-port-select"
              value={activePort?.id || ''}
              onChange={(e) => setSelectedPortId(e.target.value)}
              className="w-full min-h-[34px] rounded-lg bg-[#1e1710] border border-[#caa15a]/40 text-xs font-bold text-[#f3ead7] px-2.5 py-1 outline-none"
            >
              {coastalPorts.map((port) => (
                <option key={port.id} value={port.id}>
                  {port.name.replace(/^★\s*/, '')} (Tersane Sv.
                  {port.buildings?.shipyard || 0})
                </option>
              ))}
            </select>
            {activePort && shipyardLvl < 1 && (
              <div
                data-testid="naval-missing-shipyard-warning"
                className="mt-1 px-2.5 py-1.5 rounded-lg bg-rose-950/75 border border-rose-500/45 text-[10.5px] font-bold text-rose-200 leading-snug"
              >
                {activePort.name.replace(/^★\s*/, '')} şehrinde Liman / Tersane yok! Savaş gemisi basmak için önce İnşaat menüsünden Tersane kurun.
              </div>
            )}
          </div>

          {/* 3 Warship Class Cards (Heavy / Ranged / Fast) — Drawer-native single-column horizontal layout */}
          <div className="grid grid-cols-1 gap-2.5">
            {eraShips.map((ship) => {
              const meta = CLASS_META[ship.shipClass];
              const artUrl = getNavalShipArtworkUrl(ship.eraTier, ship.shipClass);
              const cost1 = Math.round(ship.goldCost * discountMult);
              const cost2 = cost1 * 2;
              const canAfford1 = playerNation.treasury >= cost1;
              const canAfford2 = playerNation.treasury >= cost2;

              return (
                <div
                  key={ship.id}
                  data-testid={`naval-ship-card-${ship.shipClass}`}
                  className="rounded-2xl bg-[#17120d] border border-[#caa15a]/35 p-2.5 flex flex-col gap-2 shadow-lg"
                >
                  {/* Top Row: Oil-Painted Portrait + Class Header */}
                  <div className="flex items-start gap-2.5">
                    <div className="relative w-24 h-[74px] rounded-xl overflow-hidden border border-[#caa15a]/45 bg-[#0c141d] shrink-0">
                      <img
                        src={artUrl}
                        alt={ship.name}
                        className="w-full h-full object-cover object-center"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-extrabold tracking-wide ${meta.accent}`}
                        >
                          {meta.badge}
                        </span>
                        <span className="text-[10px] font-mono-num text-rose-300/90 font-semibold whitespace-nowrap">
                          -{ship.dailyUpkeepGold} A/g
                        </span>
                      </div>
                      <h3 className="font-display text-sm font-bold text-[#faf3e3] mt-1 leading-tight">
                        {ship.name}
                      </h3>
                      <p className="text-[10px] text-[#c5b79e] leading-snug mt-0.5">
                        {meta.roleShort}
                      </p>
                    </div>
                  </div>

                  {/* Compact 4-Stat Strip */}
                  <div className="grid grid-cols-4 gap-1 text-[10px] font-mono-num">
                    <div className="px-1.5 py-1 rounded-lg bg-[#110d09] border border-[#caa15a]/20 flex flex-col items-center gap-0.5">
                      <span className="text-[9px] text-[#a89b84] flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_attack" size="2xs" />
                        Saldırı
                      </span>
                      <strong className="text-[#f3ead7] text-[11px]">{ship.attack}</strong>
                    </div>
                    <div className="px-1.5 py-1 rounded-lg bg-[#110d09] border border-[#caa15a]/20 flex flex-col items-center gap-0.5">
                      <span className="text-[9px] text-[#a89b84] flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_defense" size="2xs" />
                        Zırh
                      </span>
                      <strong className="text-[#f3ead7] text-[11px]">{ship.defense}</strong>
                    </div>
                    <div className="px-1.5 py-1 rounded-lg bg-[#110d09] border border-[#caa15a]/20 flex flex-col items-center gap-0.5">
                      <span className="text-[9px] text-[#a89b84] flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_speed" size="2xs" />
                        Hız
                      </span>
                      <strong className="text-emerald-300 text-[11px]">
                        {ship.speedMult.toFixed(2)}x
                      </strong>
                    </div>
                    <div className="px-1.5 py-1 rounded-lg bg-[#110d09] border border-[#caa15a]/20 flex flex-col items-center gap-0.5">
                      <span className="text-[9px] text-[#a89b84] flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_blockade" size="2xs" />
                        Abluka
                      </span>
                      <strong className="text-amber-200 text-[11px]">
                        {ship.blockadeRadiusDeg.toFixed(1)}°
                      </strong>
                    </div>
                  </div>

                  {/* Cost & Build Buttons */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] font-mono-num text-[#e0b86e] font-bold flex items-center gap-1 whitespace-nowrap">
                      <AoH3PaintedEmblem id="gold" size="2xs" />
                      {cost1.toLocaleString('tr-TR')} Altın
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`build-ship-${ship.shipClass}-btn`}
                        disabled={!activePort || shipyardLvl < 1 || !canAfford1}
                        onClick={() => {
                          if (!activePort) return;
                          onBuildNavalShip?.(activePort.id, ship.shipClass, 1);
                        }}
                        className={`min-h-[34px] px-3 rounded-xl text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                          activePort && shipyardLvl >= 1 && canAfford1
                            ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] hover:brightness-105'
                            : 'bg-[#211a13] text-[#7a6d59] border border-[#342a1e] cursor-not-allowed'
                        }`}
                      >
                        +1 İnşa Et
                      </button>
                      <button
                        type="button"
                        disabled={!activePort || shipyardLvl < 1 || !canAfford2}
                        onClick={() => {
                          if (!activePort) return;
                          onBuildNavalShip?.(activePort.id, ship.shipClass, 2);
                        }}
                        className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                          activePort && shipyardLvl >= 1 && canAfford2
                            ? 'bg-[#1d1711] hover:bg-[#2a2117] border-[#caa15a]/45 text-[#e0b86e]'
                            : 'bg-[#1a140f] text-[#6d6150] border-[#2e251a] cursor-not-allowed'
                        }`}
                        title={
                          shipyardLvl < 1
                            ? 'Önce Tersane (Liman) inşa edin'
                            : `2x ${ship.name} (${cost2.toLocaleString('tr-TR')} Altın)`
                        }
                      >
                        +2
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Active National Naval Fleets Roster */}
      <div className="rounded-2xl bg-[#14100c] border border-[#caa15a]/25 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-extrabold text-[#f3ead7] flex items-center gap-1.5">
            <AoH3GlyphSvg name="compass" className="w-3.5 h-3.5 text-sky-400" />
            <span>Mevcut Donanma Filolarım ({playerFleets.length})</span>
          </h4>
          <span className="text-[10.5px] text-[#b8a990] font-mono-num">
            Toplam {navalSummary.totalWarships} gemi
          </span>
        </div>

        {playerFleets.length === 0 ? (
          <p className="text-[11px] text-[#9b8d77] py-2 text-center">
            Henüz aktif savaş donanmanız yok. Yukarıdan bir kıyı tersanesinde gemi inşa edebilirsiniz.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {playerFleets.map((fleet) => {
              const assignedAdmiral = fleet.admiralId
                ? (playerNation.hiredAdmirals || []).find((a) => a.id === fleet.admiralId) || null
                : null;
              const stats = computeFleetStats(fleet, 1, computeAdmiralFleetBonuses(assignedAdmiral));
              const heavyDef = getNavalShipDefinition(fleet.eraTier, 'heavy');
              const rangedDef = getNavalShipDefinition(fleet.eraTier, 'ranged');
              const fastDef = getNavalShipDefinition(fleet.eraTier, 'fast');
              const isSelected = fleet.id === selectedNavalFleetId;

              return (
                <div
                  key={fleet.id}
                  data-testid={`naval-fleet-row-${fleet.id}`}
                  className={`rounded-xl p-2 flex items-center gap-2.5 border transition-colors ${
                    isSelected
                      ? 'bg-[#1f2936]/80 border-sky-400/70'
                      : 'bg-[#1a140e] border-[#caa15a]/25'
                  }`}
                >
                  <img
                    src={getFleetFlagshipArtworkUrl(fleet)}
                    alt={fleet.name}
                    className="w-14 h-12 rounded-lg object-cover border border-[#caa15a]/40 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#faf3e3] truncate">
                        {fleet.name}
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-[#144a75] text-white font-mono-num text-[10px] font-extrabold shrink-0">
                        {stats.totalShips}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#c5b79e] truncate mt-0.5">
                      {fleet.ships.heavy > 0 && `${fleet.ships.heavy} ${heavyDef.shortName}`}
                      {fleet.ships.heavy > 0 && (fleet.ships.ranged > 0 || fleet.ships.fast > 0) ? ' · ' : ''}
                      {fleet.ships.ranged > 0 && `${fleet.ships.ranged} ${rangedDef.shortName}`}
                      {fleet.ships.ranged > 0 && fleet.ships.fast > 0 ? ' · ' : ''}
                      {fleet.ships.fast > 0 && `${fleet.ships.fast} ${fastDef.shortName}`}
                    </div>
                    <div className="text-[10px] font-mono-num text-[#9b8d77] mt-0.5">
                      Hız {stats.speedMult}x · Abluka {stats.blockadeRadiusDeg}° · -{stats.dailyUpkeepGold} A/g
                      {assignedAdmiral ? ` · ★ ${assignedAdmiral.name}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onSelectNavalFleet?.(fleet.id);
                        onClose();
                      }}
                      className="px-2 py-1 rounded-lg bg-[#231b13] hover:bg-[#31261a] border border-[#caa15a]/40 text-[10px] font-bold text-[#f3ead7] cursor-pointer"
                    >
                      Göster
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onStartNavalFleetOrder?.(fleet.id);
                        onClose();
                      }}
                      className="px-2 py-1 rounded-lg bg-sky-600/85 hover:bg-sky-500 text-[10px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <AoH3PaintedEmblem id="stat_speed" size="2xs" />
                      <span>Sevk</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Portraited Naval Admirals */}
      <AdmiralCommandPanel
        playerNation={playerNation}
        playerFleets={playerFleets}
        gameMode={gameMode}
      />
    </div>
  );
};
