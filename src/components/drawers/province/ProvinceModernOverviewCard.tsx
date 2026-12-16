import React from 'react';
import {
  ActiveWar,
  GameModeId,
  Nation,
  Territory,
} from '../../../types/game';
import { IDEOLOGIES, RESOURCE_INFO } from '../../../data/world2026Data';
import { CULTURES, RELIGIONS } from '../../../data/religionAndCultureData';
import { cleanNationName, cleanProvinceName, formatPopulation, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';
import {
  AoH3GlyphSvg,
  ReligionSvg,
  ResourceSvg,
  TerrainPanoramaSvg,
} from '../../illustrations/AoH3Illustrations';
import { TerrainMetadata } from '../../../engine/core/terrainAndRulerHelpers';
import { ProvinceWeatherEffect } from '../../../engine/seasonalWeatherEngine';

export interface ProvinceModernOverviewCardProps {
  territory: Territory;
  owner: Nation;
  gameMode: GameModeId;
  isPlayerOwned: boolean;
  hasIntel: boolean;
  activeWar?: ActiveWar;
  provRel: string;
  provCul: string;
  relDef?: (typeof RELIGIONS)[keyof typeof RELIGIONS];
  culDef?: (typeof CULTURES)[keyof typeof CULTURES];
  resMeta: (typeof RESOURCE_INFO)[keyof typeof RESOURCE_INFO];
  tMeta: TerrainMetadata;
  provDev: {
    developmentScore: number;
    effectiveResourceValue: number;
    totalInvestmentMult: number;
    tierLabel: string;
  };
  provinceWeather: ProvinceWeatherEffect;
  provSupplyContrib: number;
  isCapitalSupplyConnected: boolean;
  isEncircled: boolean;
  supplyGraceDays: number;
  unsuppliedDays: number;
  stBadge: { straitName: string; dailyTollShare: number } | null;
  corridors: string[];
  isCore: boolean;
  onInspectNation?: (nationId: string) => void;
}

export const ProvinceModernOverviewCard: React.FC<
  ProvinceModernOverviewCardProps
> = ({
  territory,
  owner,
  gameMode,
  isPlayerOwned,
  hasIntel,
  activeWar,
  provRel,
  relDef,
  culDef,
  resMeta,
  tMeta,
  provDev,
  provinceWeather,
  provSupplyContrib,
  isCapitalSupplyConnected,
  isEncircled,
  supplyGraceDays,
  unsuppliedDays,
  stBadge,
  corridors,
  isCore,
  onInspectNation,
}) => {
  const wallHp = territory.castleWallHp ?? 100;
  const infTroops = territory.units?.infantry ?? territory.garrison;
  const armTroops = territory.units?.armor ?? 0;
  const airTroops = territory.units?.airDrone ?? 0;
  const popGrowthAnnualPct = Math.max(
    0.2,
    Number(
      (
        (0.00035 * Math.max(0.25, 1 - (territory.unrest || 0) / 140) +
          (territory.buildings?.granary || 0) * 0.00018 +
          (territory.buildings?.supplyDepot || 0) * 0.00008) *
        30 *
        100
      ).toFixed(2)
    )
  );
  const dailyPopEstimate = Math.max(
    1,
    Math.round((territory.population || 0) * (popGrowthAnnualPct / 100))
  );
  const isWinterScene =
    provinceWeather.condition === 'MILD_WINTER' ||
    provinceWeather.condition === 'SEVERE_WINTER';
  const totalBuildings = Object.values(territory.buildings || {}).reduce(
    (s, v) => s + (Number(v) || 0),
    0
  );

  return (
    <div className="bg-[#14100c] border border-[#caa15a]/45 rounded-2xl overflow-hidden shadow-lg">
      {/* Painted Classical Oil-Painting Terrain Hero */}
      <div className="relative h-28 sm:h-32 w-full overflow-hidden border-b border-[#caa15a]/35">
        <TerrainPanoramaSvg
          terrain={territory.terrain || 'OVA'}
          fortLevel={territory.buildings.fortress}
          isCapital={territory.isCapital}
          isCoastal={Boolean(territory.isCoastal)}
          winterFrozen={isWinterScene}
          className="w-full h-full"
        />

        {/* Top-left subtle season/terrain tag pill */}
        <div
          data-testid="province-drawer-weather"
          title={provinceWeather.summary}
          className="absolute top-2 left-2.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-[#100c09]/85 border border-[#caa15a]/35 text-[10px] backdrop-blur-sm"
        >
          <AoH3PaintedEmblem
            id="map_weather"
            size="2xs"
            fallback={
              <AoH3GlyphSvg name="compass" className="w-3 h-3 text-[#e0b86e]" />
            }
          />
          <span className="font-bold" style={{ color: provinceWeather.accentHex }}>
            {provinceWeather.shortLabel}
          </span>
          <span className="text-[#8e806b]">·</span>
          <span className="text-[#e8dcc4] font-semibold">
            {tMeta.name}
          </span>
        </div>

        {/* Bottom hero bar: Flag + Province Title + Status */}
        <div className="absolute inset-x-0 bottom-0 p-3 flex items-end justify-between gap-2 bg-gradient-to-t from-[#14100c] via-[#14100c]/75 to-transparent">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              data-testid="province-drawer-flag-btn"
              onClick={() => {
                if (onInspectNation) {
                  sound.playClick();
                  onInspectNation(owner.id);
                }
              }}
              title={`${cleanNationName(owner.name)} — Diplomasi & Ülke Kartını Aç`}
              aria-label={`${cleanNationName(owner.name)} ülke diplomasi ekranını aç`}
              className="rounded-xl p-0.5 bg-[#14100c]/90 hover:bg-[#261e15] border border-[#caa15a]/60 hover:border-[#e0b86e] transition-colors shrink-0 cursor-pointer shadow-md"
            >
              <NationFlagCanvasBadge
                nationId={owner.id}
                flagCode={owner.flagCode}
                color={owner.color}
                width={42}
                height={28}
              />
            </button>
            <div className="min-w-0">
              <div className="text-base sm:text-lg font-display font-bold text-[#faf3e3] drop-shadow flex items-center gap-1.5 truncate leading-tight">
                {territory.isCapital && (
                  <AoH3GlyphSvg
                    name="star"
                    className="w-4 h-4 text-[#f0cb75] shrink-0"
                  />
                )}
                <span className="truncate">
                  {cleanProvinceName(territory.name)}
                </span>
              </div>
              <div className="text-[11px] text-[#e0b86e] truncate flex items-center gap-1.5">
                <span className="truncate font-semibold">
                  {cleanNationName(owner.name)}
                </span>
                <span className="text-[#7e6d54]">·</span>
                <span className="text-[#cfc3ae] truncate">
                  {IDEOLOGIES[owner.ideology]?.name ?? 'Monarşi'}
                </span>
                {territory.isDistrict && (
                  <span className="rounded border border-[#cbd5e1]/40 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-[#cbd5e1]">
                    {gameMode === 'EMPIRES_1440' ||
                    gameMode === 'EMPIRES_1512' ||
                    gameMode === 'EMPIRES_1683' ||
                    gameMode === 'SICK_MAN_1876'
                      ? 'Sancak'
                      : 'İlçe'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <span
            className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-extrabold inline-flex items-center gap-1 shrink-0 ${
              isPlayerOwned
                ? 'bg-[#caa15a]/15 border-[#caa15a]/45 text-[#f0cb75]'
                : activeWar
                ? 'bg-rose-950/80 border-rose-500/55 text-rose-200'
                : 'bg-[#1c1610]/90 border-[#caa15a]/30 text-[#d8cbb5]'
            }`}
          >
            {isPlayerOwned ? (
              <>
                <AoH3GlyphSvg name="shield" className="w-3 h-3 shrink-0" />
                <span>Sizde</span>
              </>
            ) : activeWar ? (
              <>
                <AoH3GlyphSvg name="sword" className="w-3 h-3 shrink-0" />
                <span>Savaşta</span>
              </>
            ) : (
              <>
                <AoH3GlyphSvg name="flag" className="w-3 h-3 shrink-0" />
                <span>Yabancı</span>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Crisp 2-Column Gameplay-Linked Metrics Grid (zero cluttered truncation) */}
      <div className="p-3 sm:p-3.5 space-y-2.5">
        <div
          data-testid="aoh3-province-stat-grid"
          className="grid grid-cols-2 gap-2"
        >
          {/* 1. Garrison & Forces */}
          <div className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2.5 min-w-0">
            <div className="text-[10.5px] font-semibold text-[#c5b79e] flex items-center gap-1">
              <AoH3GlyphSvg name="users" className="w-3 h-3 text-[#e0b86e] shrink-0" />
              <span>Garnizon Gücü</span>
            </div>
            <div
              className={`font-mono-num text-sm font-extrabold mt-0.5 ${
                isPlayerOwned ? 'text-[#faf3e3]' : 'text-rose-300'
              }`}
            >
              {hasIntel
                ? territory.garrison > 0
                  ? formatTroopsShort(territory.garrison)
                  : 'Asker Yok'
                : 'Gizli (?)'}
            </div>
            <div className="text-[10px] font-mono-num text-[#c7b9a1] mt-0.5 truncate">
              {hasIntel && territory.garrison > 0
                ? `${formatTroopsShort(infTroops)} Piyade · ${formatTroopsShort(armTroops)} Zırh · ${formatTroopsShort(airTroops)} Top`
                : hasIntel
                ? 'Savunmasız şehir'
                : 'Savaş sisi aktif'}
            </div>
          </div>

          {/* 2. Economy, Resource & Buildings */}
          <div
            className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2.5 min-w-0"
            title={`${resMeta.name} · Gelişim ${provDev.developmentScore} · ${totalBuildings} Yapı`}
          >
            <div className="text-[10.5px] font-semibold text-[#c5b79e] flex items-center gap-1 min-w-0">
              <ResourceSvg
                resource={territory.resource}
                className="w-3 h-3 text-[#e0b86e] shrink-0"
              />
              <span className="truncate">{resMeta.name}</span>
            </div>
            <div className="font-mono-num text-sm font-extrabold text-[#f0cb75] mt-0.5">
              +{provDev.effectiveResourceValue} Altın/gün
            </div>
            <div className="text-[10px] font-mono-num text-[#c7b9a1] mt-0.5 truncate">
              ×{provDev.totalInvestmentMult} Verim · Gelişim {provDev.developmentScore} ({totalBuildings} yapı)
            </div>
          </div>

          {/* 3. Population & Monthly Growth */}
          <div className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2.5 min-w-0">
            <div className="text-[10.5px] font-semibold text-[#c5b79e] flex items-center gap-1">
              <AoH3GlyphSvg name="users" className="w-3 h-3 text-[#e0b86e] shrink-0" />
              <span>Şehir Nüfusu</span>
            </div>
            <div className="font-mono-num text-sm font-extrabold text-[#faf3e3] mt-0.5">
              {formatPopulation(territory.population || 0)}
            </div>
            <div className="text-[10px] font-mono-num text-emerald-300 mt-0.5 truncate">
              +{formatPopulation(dailyPopEstimate)}/ay (+%{popGrowthAnnualPct})
            </div>
          </div>

          {/* 4. Tactical Terrain & Fortress Defense */}
          <div className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2.5 min-w-0">
            <div className="text-[10.5px] font-semibold text-[#c5b79e] flex items-center gap-1">
              <AoH3GlyphSvg name="fortress" className="w-3 h-3 text-[#e0b86e] shrink-0" />
              <span>Tahkimat &amp; Arazi</span>
            </div>
            <div className="font-mono-num text-sm font-extrabold text-[#f3ead7] mt-0.5 flex items-center gap-1.5">
              <span>Savunma +%{tMeta.defenseBonusPct}</span>
              <span className="text-[10.5px] font-semibold text-[#e0b86e]">
                Sur %{wallHp}
              </span>
            </div>
            <div className="text-[10px] text-[#c7b9a1] mt-0.5 truncate">
              Yürüyüş %{Math.round(provinceWeather.movementSpeedMultiplier * 100)} · Yıpranma ×{provinceWeather.attritionMultiplier.toFixed(2)}
            </div>
          </div>

          {/* 5. Supply Line Status */}
          <div className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2.5 min-w-0">
            <div className="text-[10.5px] font-semibold text-[#c5b79e] flex items-center gap-1">
              <AoH3GlyphSvg name="caravan" className="w-3 h-3 text-[#e0b86e] shrink-0" />
              <span>İkmal &amp; Lojistik</span>
            </div>
            <div
              className={`font-mono-num text-sm font-extrabold mt-0.5 ${
                unsuppliedDays > 0 || (isPlayerOwned && !isCapitalSupplyConnected)
                  ? 'text-rose-400'
                  : 'text-emerald-300'
              }`}
            >
              {unsuppliedDays > 0
                ? `Kesik (${unsuppliedDays}/${supplyGraceDays} gün)`
                : isPlayerOwned && !isCapitalSupplyConnected
                ? 'Başkent Bağı Kesik'
                : `+${formatTroopsShort(provSupplyContrib)} Havuz`}
            </div>
            <div className="text-[10px] text-[#c7b9a1] mt-0.5 truncate">
              {isEncircled
                ? 'Kuşatma altında (-%25 Savunma)'
                : stBadge
                ? `${stBadge.straitName} (+${stBadge.dailyTollShare} Altın)`
                : corridors[0] || 'İkmal hattı açık'}
            </div>
          </div>

          {/* 6. Culture, Religion & Public Order */}
          <div className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2.5 min-w-0">
            <div className="text-[10.5px] font-semibold text-[#c5b79e] flex items-center gap-1">
              <ReligionSvg
                religionId={provRel}
                className="w-3 h-3 text-[#e0b86e] shrink-0"
              />
              <span>Asayiş &amp; Kimlik</span>
            </div>
            <div className="text-xs font-bold text-[#f3ead7] mt-0.5 truncate">
              {culDef?.name || 'Yerel'} · {relDef?.name || '—'}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono-num mt-0.5">
              <span
                className={
                  territory.unrest >= 15
                    ? 'text-rose-400 font-bold'
                    : territory.unrest >= 5
                    ? 'text-[#e0b86e] font-bold'
                    : 'text-[#c7b9a1]'
                }
              >
                Huzursuzluk %{territory.unrest}
              </span>
              {!isCore && (
                <span className="text-amber-300 font-semibold">
                  · Asimile %{Math.round(territory.assimilation ?? 30)}
                </span>
              )}
            </div>
            {!isCore && !territory.isOccupied && territory.unrest >= 70 && (
              <div
                className="text-[10px] text-amber-300 leading-tight mt-0.5"
                data-testid="province-unrest-warning"
              >
                {territory.unrest >= 85
                  ? territory.garrison > 0
                    ? 'Eşik aşıldı · garnizon var'
                    : 'İsyan eşiği aşıldı'
                  : 'İsyan eşiği yaklaşıyor: %85'}
              </div>
            )}
          </div>
        </div>

        {/* Visual Flow Strip: Production Chain & Rebellion Risk Meter */}
        <div
          data-testid="province-visual-flow-strip"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5"
        >
          <div className="rounded-xl bg-[#100d0a] border border-[#caa15a]/25 px-2.5 py-2 space-y-1">
            <div className="flex items-center justify-between gap-1 text-[10.5px]">
              <span className="font-bold text-[#f3ead7]">Şehir Katkı Zinciri</span>
              <span className="font-mono-num font-bold text-[#e0b86e]">
                {provDev.tierLabel}
              </span>
            </div>
            <div className="text-[10px] text-[#c7b9a1] leading-snug">
              {resMeta.name} + {totalBuildings} Yapı → <strong className="text-[#f0cb75]">+{provDev.effectiveResourceValue} Altın/gün</strong> ve <strong className="text-emerald-300">+{formatPopulation(dailyPopEstimate)} Nüfus/ay</strong>
            </div>
          </div>

          <div className="rounded-xl bg-[#100d0a] border border-[#caa15a]/25 px-2.5 py-2 space-y-1">
            <div className="flex items-center justify-between gap-1 text-[10.5px]">
              <span className="font-bold text-[#f3ead7]">İsyan &amp; Asimilasyon Eşiği</span>
              <span
                className={`font-mono-num font-bold ${
                  territory.unrest >= 65
                    ? 'text-rose-300'
                    : !isCore
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
              >
                {territory.unrest >= 85
                  ? 'İsyan Tehlikesi'
                  : territory.unrest >= 50
                  ? 'Gergin'
                  : !isCore
                  ? `Öz Vatan %${Math.round(territory.assimilation ?? 30)}`
                  : 'İstikrarlı'}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#1c1610] overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  territory.unrest >= 70
                    ? 'bg-rose-500'
                    : territory.unrest >= 30
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(6, territory.unrest))}%` }}
              />
            </div>
            <div className="text-[10px] text-[#c7b9a1] leading-snug">
              {isCore
                ? 'Öz vatan toprağı · İsyan riski en düşük seviyede.'
                : 'Asimilasyon %100 olunca vergi tam gelir ve isyan riski düşer.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
