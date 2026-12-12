import React, { useMemo } from "react";
import { GameModeId, Nation, Territory, UnitType } from "../../../types/game";
import { NationEconomyBreakdown } from "../../../engine/simulationEngine";
import { ArmyModernizationCard } from "../ArmyModernizationCard";
import { ARMY_GENERATIONS_1440 } from "../../../data/world2026Data";
import {
  LAND_UNIT_CATALOG,
  getLandUnitStats,
  isLandUnitUnlocked,
} from "../../../data/landUnitCatalog";
import { calculateRecruitGoldCost } from "../../../engine/empireAndArmyActions";
import { cleanProvinceName, formatTroopsShort } from "../../../utils/formatters";
import { UnitEraArtworkThumb } from "../UnitEraArtworkThumb";
import { AoH3PaintedEmblem } from "../../common/AoH3PaintedEmblem";

export interface UnitTreeSectionProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  gameMode: GameModeId;
  ownedProvinces: Territory[];
  activeRecruitCity: Territory | null;
  setRecruitCityId: (id: string) => void;
  generationList: typeof ARMY_GENERATIONS_1440;
  unlockedMilTier: number;
  modernizedTier: number;
  onModernizeNationalArmy: () => void;
  onRecruitUnit: (
    territoryId: string,
    unitType: UnitType,
    amount: number,
    goldCost: number
  ) => void;
  onOpenRecruitTab: () => void;
}

export const UnitTreeSection: React.FC<UnitTreeSectionProps> = ({
  playerNation,
  playerEconomy,
  gameMode,
  ownedProvinces,
  activeRecruitCity,
  setRecruitCityId,
  generationList,
  unlockedMilTier,
  modernizedTier,
  onModernizeNationalArmy,
  onRecruitUnit,
  onOpenRecruitTab,
}) => {
  // Strictly hide locked future military tiers — show ONLY unlocked generations
  const unlockedGenerations = useMemo(
    () => generationList.filter((gen) => gen.tier <= unlockedMilTier),
    [generationList, unlockedMilTier]
  );

  // Show ONLY unlocked specialized land units (each with its own dedicated oil painting)
  const unlockedSpecializedUnits = useMemo(
    () =>
      LAND_UNIT_CATALOG.filter(
        (u) =>
          u.id !== "infantry" &&
          u.id !== "armor" &&
          u.id !== "airDrone" &&
          isLandUnitUnlocked(u.id, playerNation)
      ).map((u) => ({
        def: u,
        stats: getLandUnitStats(u.id, modernizedTier, gameMode),
        goldCost: calculateRecruitGoldCost(u.id, 1000, playerNation),
      })),
    [playerNation, modernizedTier, gameMode]
  );

  return (
    <div data-testid="military-unit-tree" className="space-y-3">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7">
          <ArmyModernizationCard
            playerNation={playerNation}
            totalGarrison={playerEconomy.totalGarrison}
            gameMode={gameMode}
            onModernizeNationalArmy={onModernizeNationalArmy}
          />
        </div>
        {activeRecruitCity && (
          <div className="lg:col-span-5 rounded-2xl bg-[#14100c] border border-[#caa15a]/35 p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#e0b86e]">
                Hızlı Eğitim Şehri
              </span>
              <span className="font-mono-num text-[11px] text-[#c5b79e]">
                {Math.round(playerNation.treasury).toLocaleString("tr-TR")} A ·{" "}
                {(playerNation.manpower / 1000).toFixed(1)}B İG
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Birlik ağacı hızlı eğitim şehri"
                value={activeRecruitCity.id}
                onChange={(e) => setRecruitCityId(e.target.value)}
                className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1 rounded-xl bg-[#0d0a07] border border-[#caa15a]/40 text-xs font-semibold text-[#f3ead7]"
              >
                {ownedProvinces.map((prov) => (
                  <option key={prov.id} value={prov.id}>
                    {cleanProvinceName(prov.name)} (
                    {formatTroopsShort(prov.garrison)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onOpenRecruitTab}
                className="min-h-[38px] px-3 rounded-xl bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/45 text-xs font-bold text-[#e0b86e] shrink-0 cursor-pointer"
              >
                Toplu Bas →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Horizontal Unlocked Era Unit Progression Grid (Locked Tiers Hidden) */}
      <div className="rounded-2xl bg-[#110d0a] border border-[#caa15a]/35 p-3 overflow-x-auto">
        <div
          className="space-y-2.5"
          style={{
            minWidth: `${110 + unlockedGenerations.length * 145}px`,
          }}
        >
          {/* Tier Headers */}
          <div
            className="grid gap-2 items-center"
            style={{
              gridTemplateColumns: `110px repeat(${unlockedGenerations.length}, minmax(135px, 1fr))`,
            }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9b8e78] px-1">
              Açık Nesiller
            </div>
            {unlockedGenerations.map((gen) => {
              const isCurrent = gen.tier === modernizedTier;
              return (
                <div
                  key={gen.tier}
                  className={`rounded-xl px-2.5 py-1.5 border text-center ${
                    isCurrent
                      ? "bg-[#261d12] border-[#e0b86e]"
                      : "bg-[#1a150f] border-[#caa15a]/45"
                  }`}
                >
                  <div className="flex items-center justify-center gap-1 text-[11px] font-display font-extrabold text-[#f3ead7]">
                    <span>{gen.generationLabel}</span>
                    <span className={`px-1 py-0 rounded text-[8.5px] font-black ${isCurrent ? "bg-[#e0b86e] text-[#14100c]" : gen.tier < modernizedTier ? "bg-[#2d241a] text-[#b8a990]" : "bg-[#17251d] text-emerald-300"}`}>
                      {isCurrent ? "AKTİF" : gen.tier < modernizedTier ? "ESKİ" : gen.tier === modernizedTier + 1 ? "SONRAKİ" : "AÇIK"}
                    </span>
                  </div>
                  <div className="text-[9.5px] text-[#b8a990] truncate">
                    {gen.eraTitle}
                  </div>
                  <div className="text-[9px] font-mono-num text-[#e0b86e] mt-0.5">
                    {gen.tier === 0
                      ? "Başlangıç"
                      : `Açık (+%${gen.combatBonusPct} Güç)`}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3 Core Visual Unit Rows */}
          {[
            {
              unitType: "infantry" as const,
              rowLabel: "1. Hat · Piyade",
              goldCost: calculateRecruitGoldCost("infantry", 1000, playerNation),
              getName: (g: (typeof generationList)[number]) => g.infantryName,
              getClass: (g: (typeof generationList)[number]) =>
                g.infantryClassLabel,
              getAtk: (t: number) => 14 + t * 5,
              getDef: (t: number) => 16 + t * 5,
              getSpd: (t: number) => (4.5 + t * 0.4).toFixed(1),
            },
            {
              unitType: "armor" as const,
              rowLabel: "Kanat · Süvari / Zırhlı",
              goldCost: calculateRecruitGoldCost("armor", 1000, playerNation),
              getName: (g: (typeof generationList)[number]) => g.armorName,
              getClass: (g: (typeof generationList)[number]) =>
                g.armorClassLabel,
              getAtk: (t: number) => 20 + t * 6,
              getDef: (t: number) => 12 + t * 4,
              getSpd: (t: number) => (7.8 + t * 0.6).toFixed(1),
            },
            {
              unitType: "airDrone" as const,
              rowLabel:
                gameMode === "EMPIRES_1440" ||
                gameMode === "EMPIRES_1512" ||
                gameMode === "EMPIRES_1683" ||
                gameMode === "SICK_MAN_1876"
                  ? "2. Hat · Topçu & Kuşatma"
                  : gameMode === "WW2_1934"
                    ? "2. Hat · Topçu & Hava Gücü"
                    : "2. Hat · Topçu / SİHA",
              goldCost: calculateRecruitGoldCost("airDrone", 1000, playerNation),
              getName: (g: (typeof generationList)[number]) =>
                g.airArtilleryName,
              getClass: (g: (typeof generationList)[number]) =>
                g.airArtilleryClassLabel,
              getAtk: (t: number) => 24 + t * 7,
              getDef: (t: number) => 8 + t * 3,
              getSpd: (t: number) => (3.8 + t * 0.7).toFixed(1),
            },
          ].map((line) => (
            <div
              key={line.unitType}
              className="grid gap-2 items-stretch"
              style={{
                gridTemplateColumns: `110px repeat(${unlockedGenerations.length}, minmax(135px, 1fr))`,
              }}
            >
              <div className="rounded-xl bg-[#18130e] border border-[#caa15a]/25 p-2 flex flex-col items-center justify-center text-center gap-1.5">
                <UnitEraArtworkThumb
                  unitType={line.unitType}
                  gameMode={gameMode}
                  tier={modernizedTier}
                  alt={line.rowLabel}
                  className="w-14 h-10 rounded-lg"
                />
                <span className="text-[10px] font-bold text-[#e0b86e] leading-tight">
                  {line.rowLabel}
                </span>
              </div>

              {unlockedGenerations.map((gen) => {
                const isCurrent = gen.tier === modernizedTier;
                const isNext = gen.tier === modernizedTier + 1;
                const isPast = gen.tier < modernizedTier;
                const canQuickRecruit =
                  Boolean(activeRecruitCity) &&
                  playerNation.treasury >= line.goldCost &&
                  playerNation.manpower >= 1000;

                return (
                  <div
                    key={gen.tier}
                    data-testid={`unit-tree-card-${line.unitType}-${gen.tier}`}
                    className={`relative rounded-xl p-2 border flex flex-col justify-between gap-1.5 transition-all group ${
                      isCurrent
                        ? "bg-gradient-to-b from-[#2b2013] to-[#1a140d] border-[#e0b86e] shadow-md"
                        : "bg-[#1a1510] border-[#caa15a]/45"
                    }`}
                  >
                    <div className="relative">
                      <UnitEraArtworkThumb
                        unitType={line.unitType}
                        gameMode={gameMode}
                        tier={gen.tier}
                        alt={line.getName(gen)}
                        showEraPill
                        className="w-full h-14 rounded-lg"
                      />
                      <span className={`absolute top-1 right-1 px-1 py-0.5 rounded bg-black/80 border text-[8px] font-black ${isCurrent ? "border-[#e0b86e] text-[#e0b86e]" : isNext ? "border-emerald-500/60 text-emerald-300" : "border-[#caa15a]/35 text-[#b8a990]"}`}>
                        {isCurrent ? "AKTİF" : isNext ? "SONRAKİ" : isPast ? "ESKİ" : "AÇIK"}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-bold text-[#f3ead7] leading-tight line-clamp-2">
                        {line.getName(gen)}
                      </div>
                      <div className="text-[9px] text-[#b8a990] truncate">
                        {line.getClass(gen)}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[9.5px] font-mono-num text-[#d8cbb5] bg-black/35 rounded-md px-1.5 py-0.5">
                      <span className="inline-flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_attack" size="2xs" />
                        {line.getAtk(gen.tier)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_defense" size="2xs" />
                        {line.getDef(gen.tier)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_speed" size="2xs" />
                        {line.getSpd(gen.tier)}
                      </span>
                    </div>

                    {isCurrent && activeRecruitCity ? (
                      <button
                        type="button"
                        disabled={!canQuickRecruit}
                        onClick={() =>
                          onRecruitUnit(
                            activeRecruitCity.id,
                            line.unitType,
                            1000,
                            line.goldCost
                          )
                        }
                        className={`w-full py-1 px-1.5 rounded-lg text-[10px] font-extrabold transition-colors ${
                          canQuickRecruit
                            ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] hover:brightness-110 cursor-pointer"
                            : "bg-[#120e0a] text-[#6e624f] border border-[#caa15a]/15 cursor-not-allowed"
                        }`}
                      >
                        +1.000 Bas ({line.goldCost}A)
                      </button>
                    ) : (
                      <div className={`text-center text-[9px] font-semibold ${isNext ? "text-emerald-300" : isPast ? "text-[#8f836f]" : "text-[#b8a990]"}`}>
                        {isNext ? "Modernizasyon bekliyor" : isPast ? "Geçmiş nesil" : "Açık"}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Unlocked Specialized Units Showcase (Locked Units Hidden) */}
      {unlockedSpecializedUnits.length > 0 && (
        <div
          data-testid="unlocked-specialized-units-panel"
          className="rounded-2xl bg-[#14100c] border border-[#caa15a]/35 p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-display font-bold text-[#f3ead7]">
              Açık Özel Kara Birlikleri ({unlockedSpecializedUnits.length})
            </h4>
            <span className="text-[10px] text-[#b8a990]">
              Aktif Nesil Sv.{modernizedTier + 1}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {unlockedSpecializedUnits.map(({ def, stats, goldCost }) => {
              const canRecruit =
                Boolean(activeRecruitCity) &&
                !activeRecruitCity?.isOccupied &&
                playerNation.treasury >= goldCost &&
                playerNation.manpower >= 1000;
              return (
                <div
                  key={def.id}
                  data-testid={`specialized-unit-card-${def.id}`}
                  className="rounded-xl bg-[#1a140e] border border-[#caa15a]/35 p-2 flex items-center gap-2.5"
                >
                  <UnitEraArtworkThumb
                    unitType={def.id}
                    gameMode={gameMode}
                    tier={modernizedTier}
                    alt={stats.name}
                    className="w-16 h-14 rounded-lg"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11px] font-bold text-[#faf3e3] truncate">
                      {stats.name}
                    </div>
                    <div className="text-[9.5px] text-[#e0b86e] truncate">
                      {stats.counterBadge}
                    </div>
                    <div className="flex items-center gap-2.5 text-[9.5px] font-mono-num text-[#d8cbb5]">
                      <span className="inline-flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_attack" size="2xs" />
                        {stats.attack}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_defense" size="2xs" />
                        {stats.defense}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <AoH3PaintedEmblem id="stat_speed" size="2xs" />
                        {stats.speed}
                      </span>
                    </div>
                  </div>
                  {activeRecruitCity && (
                    <button
                      type="button"
                      disabled={!canRecruit}
                      onClick={() =>
                        onRecruitUnit(
                          activeRecruitCity.id,
                          def.id,
                          1000,
                          goldCost
                        )
                      }
                      className={`min-h-[34px] px-2.5 rounded-lg text-[10px] font-extrabold font-mono-num shrink-0 transition-colors ${
                        canRecruit
                          ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] cursor-pointer"
                          : "bg-[#120e0a] text-[#6e624f] border border-[#caa15a]/15 cursor-not-allowed"
                      }`}
                    >
                      +1B ({goldCost}A)
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
