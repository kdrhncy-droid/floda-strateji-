import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import {
  ActiveNavalBattle,
  Nation,
  NavalFleet,
  NavalShipClass,
  Territory,
} from '../../types/game';
import {
  computeFleetStats,
  getNavalEraLabel,
  getNavalShipDefinition,
} from '../../engine/navalFleetEngine';
import {
  getFleetFlagshipArtworkUrl,
  getNavalShipArtworkUrl,
} from '../drawers/navalArtwork';
import { getNavalFlagCode, NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { computeAdmiralFleetBonuses, findFleetAdmiral } from '../../engine/admiralEngine';
import { getAdmiralPortraitUrl } from '../drawers/admiralArtwork';
import { useGameStore } from '../../store/useGameStore';

interface SelectedNavalFleetBarProps {
  fleet: NavalFleet;
  activeBattle: ActiveNavalBattle | null;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  navalFleetOrderSourceId: string | null;
  onStartNavalFleetOrder: (fleetId: string | null) => void;
  onReturnToHomePort: (fleetId: string) => void;
  onDisbandNavalFleet: (fleetId: string, ratio: 0.5 | 1) => void;
  onClear: () => void;
}

const SHIP_CLASSES_ORDERED: NavalShipClass[] = ['heavy', 'ranged', 'fast'];

export const SelectedNavalFleetBar: React.FC<SelectedNavalFleetBarProps> = ({
  fleet,
  activeBattle,
  playerNationId,
  nations,
  territories,
  navalFleetOrderSourceId,
  onStartNavalFleetOrder,
  onReturnToHomePort,
  onDisbandNavalFleet,
  onClear,
}) => {
  const [disbandOpen, setDisbandOpen] = useState(false);

  useEffect(() => {
    setDisbandOpen(false);
  }, [fleet.id]);

  const owner = nations[fleet.ownerId];
  if (!owner) return null;

  const assignAdmiralToFleet = useGameStore((s) => s.assignAdmiralToFleet);
  const isPlayerOwned = fleet.ownerId === playerNationId;
  const isOrderActive = navalFleetOrderSourceId === fleet.id;
  const assignedAdmiral = findFleetAdmiral(fleet, nations);
  const stats = computeFleetStats(fleet, 1, computeAdmiralFleetBonuses(assignedAdmiral));
  const ownerAdmirals = owner.hiredAdmirals || [];
  const homePortName =
    territories[fleet.homePortTerritoryId]?.name?.replace(/^★\s*/, '') || 'Liman';

  return (
    <div
      data-testid="selected-naval-fleet-bar"
      className="hud-province-quickbar absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto sm:w-[560px] sm:max-w-[calc(100vw-8rem)] z-20 rounded-2xl bg-[#12161d]/96 border border-[#caa15a]/60 shadow-2xl px-2.5 sm:px-3 py-2.5 flex flex-col gap-2"
    >
      {isOrderActive && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-sky-950/90 border border-sky-400/55 text-[11px]">
          <span className="font-bold text-sky-100 truncate">
            Açık denizde, boğazlarda, kendi limanınızda veya düşman kıyısında bir noktaya tıklayın
          </span>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onStartNavalFleetOrder(null);
            }}
            className="px-2 py-0.5 rounded-lg bg-[#14100c] hover:bg-[#241c13] text-[#f3ead7] text-[10px] font-bold border border-[#caa15a]/40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            İptal
          </button>
        </div>
      )}

      {activeBattle && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl bg-orange-950/85 border border-orange-400/55 text-[11px]">
          <span className="font-extrabold text-orange-200 truncate">
            Deniz Muharebesi Devam Ediyor · Raund {Math.max(1, activeBattle.round)} (
            {activeBattle.seaZoneName})
          </span>
        </div>
      )}

      {disbandOpen && isPlayerOwned && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-rose-950/90 border border-rose-500/50 text-[11px]">
          <span className="font-bold text-rose-200 truncate">
            Donanmayı Hizmet Dışı Bırak (%22 Hurda Altın İadesi):
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                onDisbandNavalFleet(fleet.id, 0.5);
                setDisbandOpen(false);
              }}
              className="px-2 py-0.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-[10px] font-bold whitespace-nowrap cursor-pointer"
            >
              %50 Sök
            </button>
            <button
              type="button"
              onClick={() => {
                onDisbandNavalFleet(fleet.id, 1);
                setDisbandOpen(false);
              }}
              className="px-2 py-0.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-[10px] font-bold whitespace-nowrap cursor-pointer"
            >
              Tamamını Sök
            </button>
            <button
              type="button"
              onClick={() => setDisbandOpen(false)}
              className="px-2 py-0.5 rounded-lg bg-[#14100c] text-[#d8cbb5] text-[10px] font-bold border border-[#3a2f22] whitespace-nowrap cursor-pointer"
            >
              Vazgeç
            </button>
          </div>
        </div>
      )}

      {/* Header Row: Flagship Oil Portrait + Flag + Name + Era + Stats */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="relative w-14 h-11 rounded-xl overflow-hidden bg-[#0c141d] border border-[#caa15a]/55 shrink-0">
            <img
              src={getFleetFlagshipArtworkUrl(fleet)}
              alt={fleet.name}
              className="w-full h-full object-cover"
            />
            <div className="absolute -bottom-0.5 -right-0.5">
              <NationFlagCanvasBadge
                nationId={owner.id}
                flagCode={getNavalFlagCode(owner.flagCode)}
                color={owner.color}
                width={20}
                height={13}
              />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs sm:text-sm font-bold text-[#faf3e3] truncate">
                {fleet.name}
              </span>
              <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-[#144a75] text-sky-100 border border-sky-400/45 shrink-0 font-mono-num">
                {stats.totalShips} GEMİ
              </span>
              <span className="hidden sm:inline px-1.5 py-0.2 rounded text-[9px] font-bold bg-[#caa15a]/20 text-[#e0b86e] border border-[#caa15a]/40 shrink-0">
                {getNavalEraLabel(fleet.eraTier)}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[#cbd5e1] mt-1 font-mono-num">
              <span className="text-[#b8a990] font-sans truncate max-w-[115px]">
                {cleanNationName(owner.name)}
              </span>
              <span className="text-sky-300 inline-flex items-center gap-1">
                <AoH3PaintedEmblem id="stat_anchor" size="2xs" />
                {homePortName}
              </span>
              <span className="text-rose-300 inline-flex items-center gap-1">
                <AoH3PaintedEmblem id="stat_attack" size="2xs" />
                {Math.round(stats.attackPower)}
              </span>
              <span className="text-sky-200 inline-flex items-center gap-1">
                <AoH3PaintedEmblem id="stat_defense" size="2xs" />
                {Math.round(stats.defensePower)}
              </span>
              <span className="text-emerald-300 inline-flex items-center gap-1">
                <AoH3PaintedEmblem id="stat_speed" size="2xs" />
                {stats.speedMult}x
              </span>
              <span className="text-amber-300 inline-flex items-center gap-1">
                <AoH3PaintedEmblem id="stat_blockade" size="2xs" />
                Abluka {stats.blockadeRadiusDeg}°
              </span>
              <span className="text-amber-200/90 inline-flex items-center gap-1">
                <AoH3PaintedEmblem id="gold" size="2xs" />
                -{stats.dailyUpkeepGold} A/g
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onClear();
          }}
          aria-label="Donanma seçimini kapat"
          className="w-7 h-9 rounded-xl bg-[#1a2029] hover:bg-[#252f3d] border border-[#3a4556] flex items-center justify-center text-[#b8a990] hover:text-[#faf3e3] shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Ship Composition Cards (Oil-Painted Mini Tiles per Class!) */}
      <div className="grid grid-cols-3 gap-1.5">
        {SHIP_CLASSES_ORDERED.map((shipClass) => {
          const count = fleet.ships[shipClass] || 0;
          const def = getNavalShipDefinition(fleet.eraTier, shipClass);
          const artUrl = getNavalShipArtworkUrl(fleet.eraTier, shipClass);
          return (
            <div
              key={shipClass}
              className={`rounded-xl border overflow-hidden flex items-center gap-1.5 p-1 ${
                count > 0
                  ? 'bg-[#181f29] border-[#caa15a]/40'
                  : 'bg-[#10141b]/70 border-[#27303d]/60 opacity-50'
              }`}
            >
              <img
                src={artUrl}
                alt={def.name}
                className="w-10 h-9 rounded-lg object-cover shrink-0 border border-white/15"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-[#f3ead7] truncate leading-tight">
                  {def.shortName}
                </div>
                <div className="text-[11px] font-mono-num font-extrabold text-sky-300 leading-tight mt-0.5">
                  {count} Adet
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Assigned Naval Admiral Strip */}
      {(assignedAdmiral || (isPlayerOwned && ownerAdmirals.length > 0)) && (
        <div
          data-testid="selected-fleet-admiral-strip"
          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#171d26] border border-[#caa15a]/35"
        >
          <div className="flex items-center gap-2 min-w-0">
            {assignedAdmiral && (
              <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#e0b86e]/65 shrink-0">
                <img
                  src={getAdmiralPortraitUrl(assignedAdmiral.portraitKey)}
                  alt={assignedAdmiral.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top scale-[1.12]"
                />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[10.5px] font-extrabold text-[#faf1de] truncate">
                {assignedAdmiral ? assignedAdmiral.name : 'Amiral Atanmadı'}
              </div>
              <div className="text-[9.5px] font-mono-num text-[#c5b79e] truncate">
                {assignedAdmiral
                  ? `+${assignedAdmiral.attackBonusPct}% Sld · +${assignedAdmiral.defenseBonusPct}% Zrh · +${assignedAdmiral.speedBonusPct}% Hız`
                  : 'Filoya komutan atayın'}
              </div>
            </div>
          </div>
          {isPlayerOwned && ownerAdmirals.length > 0 && (
            <select
              aria-label="Filo amiral seçimi"
              value={assignedAdmiral?.id || ''}
              onChange={(e) => assignAdmiralToFleet(fleet.id, e.target.value || null)}
              className="min-h-[32px] max-w-[140px] rounded-lg bg-[#10141b] border border-[#caa15a]/40 px-2 text-[10px] font-bold text-[#f3ead7] outline-none shrink-0"
            >
              <option value="">Amiral Yok</option>
              {ownerAdmirals.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Player Command Buttons */}
      {isPlayerOwned && (
        <div className="hud-province-actions flex items-center gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
          <button
            type="button"
            data-testid="order-naval-fleet-move-btn"
            onClick={() => {
              sound.playClick();
              setDisbandOpen(false);
              onStartNavalFleetOrder(isOrderActive ? null : fleet.id);
            }}
            className={`min-h-[34px] px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOrderActive
                ? 'bg-[#f3ead7] text-[#14100c] animate-pulse'
                : 'bg-sky-500 hover:bg-sky-400 text-[#07131c]'
            }`}
          >
            <AoH3GlyphSvg name="compass" className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isOrderActive ? 'Denizde Hedef Seç' : 'Denizde Sevk / Abluka Et'}
            </span>
          </button>

          <button
            type="button"
            data-testid="return-naval-fleet-home-btn"
            onClick={() => {
              sound.playClick();
              setDisbandOpen(false);
              onReturnToHomePort(fleet.id);
            }}
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b222c] hover:bg-[#263040] border border-[#caa15a]/40 text-[11px] font-bold text-[#f3ead7] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <AoH3PaintedEmblem id="stat_anchor" size="2xs" />
            <span>Limana Dön</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setDisbandOpen((prev) => !prev);
            }}
            className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              disbandOpen
                ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                : 'bg-[#1b1510] hover:bg-rose-950/60 border-rose-500/40 text-rose-300'
            }`}
          >
            <AoH3GlyphSvg name="ban" className="w-3.5 h-3.5 shrink-0" />
            <span>Sök</span>
          </button>

          <span className="hidden lg:inline text-[10px] text-sky-200/70 ml-auto whitespace-nowrap">
            Sağ tıkla hızlı sevk
          </span>
        </div>
      )}
    </div>
  );
};
