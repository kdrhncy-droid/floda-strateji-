import React from "react";
import { GameModeId, Nation, Territory } from "../../../types/game";
import { NationEconomyBreakdown } from "../../../engine/simulationEngine";
import { getTechArtwork } from "../techArtwork";
import { BUILDINGS, computeNationTechMetrics } from "../../../data/world2026Data";
import { cleanProvinceName, formatTroopsShort } from "../../../utils/formatters";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import { AoH3PaintedEmblem } from "../../common/AoH3PaintedEmblem";
import { RulerDynastyCard } from "../../common/RulerDynastyCard";
import { VisualEffectStrip } from "../../common/VisualEffectChips";

export type NationTechMetrics = ReturnType<typeof computeNationTechMetrics>;

export interface DivanCapitalSectionProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  capitalTerritory: Territory | null;
  techMetrics: NationTechMetrics;
  modernizedMilTier: number;
  gameMode: GameModeId;
  tick: number;
  playerWorldRank?: number;
  onSelectTerritory?: (territoryId: string) => void;
}

export const DivanCapitalSection: React.FC<DivanCapitalSectionProps> = ({
  playerNation,
  playerEconomy,
  capitalTerritory,
  techMetrics,
  modernizedMilTier,
  gameMode,
  tick,
  playerWorldRank = 1,
  onSelectTerritory,
}) => {
  const navalDoctrineCount = playerNation.unlockedTechs.filter((id) =>
    id.endsWith("b")
  ).length;
  const totalEduCount =
    techMetrics.schoolCount +
    techMetrics.highSchoolCount +
    techMetrics.universityCount;
  const palaceDef = BUILDINGS.find((b) => b.id === "capitalPalace");
  const palaceCurLvl = capitalTerritory?.buildings.capitalPalace ?? 0;
  const palaceMaxLvl = palaceDef?.maxLevel ?? 5;
  const palaceQueued = capitalTerritory?.constructionQueue?.find(
    (q) => q.building === "capitalPalace"
  );

  const isImperialDivan =
    gameMode === "EMPIRES_1440" ||
    gameMode === "EMPIRES_1512" ||
    gameMode === "EMPIRES_1683" ||
    gameMode === "SICK_MAN_1876";

  const ministers = [
    {
      role: isImperialDivan ? "Sadrazam" : "Başbakan",
      artKey: "COURT" as const,
      branch: "ADMINISTRATION" as const,
      bonus1: playerNation.unlockedTechs.includes("adm_6")
        ? "Vergi Verimi: +%18"
        : "Vergi Verimi: +%10",
      bonus2: playerNation.unlockedTechs.includes("adm_6")
        ? "Günlük İstikrar: +0.70"
        : "Günlük İstikrar: +0.35",
    },
    {
      role:
        gameMode === "SICK_MAN_1876"
          ? "Maliye Nazırı"
          : isImperialDivan
          ? "Başdefterdar"
          : "Maliye Bakanı",
      artKey: "TREASURY" as const,
      branch: "ECONOMY" as const,
      bonus1: `Net Hazine: ${playerEconomy.netDailyGold >= 0 ? "+" : ""}${Math.round(playerEconomy.netDailyGold)} A/g`,
      bonus2: `Enf: %${playerNation.inflation.toFixed(1)} · İstikrar: %${Math.round(playerNation.stability)}`,
    },
    {
      role:
        gameMode === "SICK_MAN_1876"
          ? "Maarif Nazırı"
          : isImperialDivan
          ? "Kazasker"
          : "Bilim Bakanı",
      artKey: "OBSERVATORY" as const,
      branch: "SCIENCE" as const,
      bonus1: `Günlük Bilim: +${playerEconomy.dailyResearch.toFixed(1)} araştırma puanı`,
      bonus2: `Teknoloji Tavanı: ${techMetrics.maxTechLevel.toFixed(1)}`,
    },
    {
      role: isImperialDivan ? "Serasker" : "Genelkurmay",
      artKey: "INFANTRY" as const,
      branch: "MILITARY" as const,
      bonus1: `Askerî Seviye: Sv.${modernizedMilTier}`,
      bonus2: `İnsan Gücü: +${playerEconomy.dailyManpower}/g`,
    },
    {
      role:
        gameMode === "SICK_MAN_1876"
          ? "Bahriye Nazırı"
          : isImperialDivan
          ? "Kaptan-ı Derya"
          : "Deniz Komutanı",
      artKey: "NAVAL" as const,
      branch: "MILITARY" as const,
      bonus1: `Amfibi Koruma: +%${20 + navalDoctrineCount * 5}`,
      bonus2: `Deniz Hızı: +%${12 + navalDoctrineCount * 4}`,
    },
    {
      role:
        gameMode === "SICK_MAN_1876"
          ? "Hariciye Nazırı"
          : isImperialDivan
          ? "Reisülküttab"
          : "Dışişleri",
      artKey: "TRADE" as const,
      branch: "ADMINISTRATION" as const,
      bonus1: `Diplomasi: ${Math.round(playerNation.diplomacyPoints ?? 100)}/100 DP`,
      bonus2: `Prestij: +${techMetrics.prestige}`,
    },
  ] as const;

  return (
    <div data-testid="aoh3-divan-screen" className="space-y-3">
      {/* Ruler Portrait + World Rank Badge */}
      <div className="relative">
        <div
          data-testid="divan-world-rank-badge"
          className="mb-1.5 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#261c10] to-[#16110c] border border-[#e0b86e]/55"
        >
          <span className="inline-flex items-center gap-2 text-[11px] font-bold text-[#f3ead7]">
            <AoH3PaintedEmblem id="trophy_rank" size="xs" />
            <span>Dünya Sıralaması</span>
          </span>
          <span className="font-mono-num text-xs font-black text-emerald-400">
            #{playerWorldRank} Büyük Güç
          </span>
        </div>

        <RulerDynastyCard
          nation={playerNation}
          gameMode={gameMode}
          tick={tick}
          compact
        />
      </div>

      {/* 4 Compact Empire Summary KPIs */}
      <div
        data-testid="divan-empire-kpi-grid"
        className="grid grid-cols-4 gap-1.5 text-center"
      >
        <div className="rounded-xl bg-[#18130e] border border-[#caa15a]/30 px-1.5 py-2">
          <div className="text-[9.5px] text-[#b8a990] truncate inline-flex items-center justify-center gap-1">
            <AoH3GlyphSvg name="pin" className="w-2.5 h-2.5 text-[#caa15a] shrink-0" />
            <span>Eyalet</span>
          </div>
          <div className="font-mono-num text-xs font-extrabold text-[#f3ead7]">
            {playerEconomy.territoryCount}
          </div>
        </div>
        <div className="rounded-xl bg-[#18130e] border border-[#caa15a]/30 px-1.5 py-2">
          <div className="text-[9.5px] text-[#b8a990] truncate inline-flex items-center justify-center gap-1">
            <AoH3GlyphSvg name="sword" className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
            <span>Ordu</span>
          </div>
          <div className="font-mono-num text-xs font-extrabold text-[#e0b86e]">
            {formatTroopsShort(playerEconomy.totalGarrison)}
          </div>
        </div>
        <div className="rounded-xl bg-[#18130e] border border-[#caa15a]/30 px-1.5 py-2">
          <div className="text-[9.5px] text-[#b8a990] truncate inline-flex items-center justify-center gap-1">
            <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
            <span>Günlük Net</span>
          </div>
          <div
            className={`font-mono-num text-xs font-extrabold ${
              playerEconomy.netDailyGold >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {playerEconomy.netDailyGold >= 0 ? "+" : ""}
            {Math.round(playerEconomy.netDailyGold)}A
          </div>
        </div>
        <div className="rounded-xl bg-[#18130e] border border-[#caa15a]/30 px-1.5 py-2">
          <div className="text-[9.5px] text-[#b8a990] truncate inline-flex items-center justify-center gap-1">
            <AoH3GlyphSvg name="science" className="w-2.5 h-2.5 text-sky-300 shrink-0" />
            <span>Teknoloji</span>
          </div>
          <div className="font-mono-num text-xs font-extrabold text-emerald-400">
            {techMetrics.techLevel.toFixed(1)}/{techMetrics.maxTechLevel.toFixed(0)}
          </div>
        </div>
      </div>

      {/* Capital Palace Oil-Painting Card */}
      <div className="rounded-xl bg-[#15110d] border border-[#caa15a]/45 overflow-hidden shadow">
        <div
          className="relative h-22 w-full overflow-hidden border-b border-[#caa15a]/25"
          style={{
            background: getTechArtwork("COURT", "ADMINISTRATION").fallbackGradient,
          }}
        >
          <img
            src={getTechArtwork("COURT", "ADMINISTRATION").src}
            alt="Başkent Külliyesi"
            loading="eager"
            decoding="sync"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover brightness-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#15110d] via-[#15110d]/50 to-black/25" />

          <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between gap-2">
            <span className="px-1.5 py-0.5 rounded bg-black/75 border border-[#caa15a]/45 text-[9.5px] font-bold text-[#f3ead7]">
              {techMetrics.eraLabel}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#1e1710]/90 border border-[#caa15a]/50 font-mono-num text-[10px] font-extrabold text-[#e0b86e]">
              Başkent Sv.{techMetrics.capitalLevel}/10
            </span>
          </div>

          <div className="absolute bottom-1.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-xs font-display font-bold text-[#faf3e3] truncate drop-shadow">
                {isImperialDivan
                  ? "Saray-ı Hümayun"
                  : "Başkent Devlet Külliyesi"}
              </h3>
              <div className="text-[10px] text-[#e0b86e] font-semibold flex items-center gap-1 truncate">
                <AoH3GlyphSvg name="star" className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {capitalTerritory ? cleanProvinceName(capitalTerritory.name) : "Payitaht"} · Saray Sv.{palaceCurLvl}/{palaceMaxLvl}
                </span>
              </div>
            </div>
            {capitalTerritory && onSelectTerritory && (
              <button
                type="button"
                onClick={() => onSelectTerritory(capitalTerritory.id)}
                className="px-2 py-1 rounded-lg bg-[#14100c]/85 hover:bg-[#241c13] border border-[#caa15a]/45 text-[10px] font-bold text-[#f3ead7] cursor-pointer shrink-0 inline-flex items-center gap-1"
              >
                <AoH3GlyphSvg name="pin" className="w-3 h-3 text-[#e0b86e]" />
                <span>Odaklan</span>
              </button>
            )}
          </div>
        </div>

        <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[10.5px] font-mono-num">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-bold text-emerald-400">
            <span className="inline-flex items-center gap-1">
              <AoH3GlyphSvg name="science" className="w-3 h-3 shrink-0" />
              <span>Bilim: +3.5/Sv</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <AoH3GlyphSvg name="gold" className="w-3 h-3 shrink-0" />
              <span>Vergi: +%8/Sv</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <AoH3GlyphSvg name="users" className="w-3 h-3 shrink-0" />
              <span>İG: +300/Sv</span>
            </span>
          </div>
          {palaceQueued && (
            <span className="text-[10px] font-bold text-amber-300 shrink-0">
              {palaceQueued.totalDays - palaceQueued.progressDays}g
            </span>
          )}
        </div>
      </div>

      {/* Divan-ı Hümayun / Bakanlar Kurulu (2-Col Compact Oil-Painting Pasha Cards, Strictly 2 Emerald Bonus Lines) */}
      <div className="rounded-xl bg-[#15110d] border border-[#caa15a]/35 p-2.5 space-y-2">
        <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
          <AoH3GlyphSvg name="crown" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
          <span>
            {gameMode === "SICK_MAN_1876"
              ? "Heyet-i Vükelâ & Bâb-ı Âli"
              : isImperialDivan
              ? "Divan-ı Hümayun Erkânı"
              : "Bakanlar Kurulu"}
          </span>
        </h3>

        <div className="grid grid-cols-2 gap-2">
          {ministers.map((vizier) => {
            const art = getTechArtwork(vizier.artKey, vizier.branch);
            return (
              <div
                key={vizier.role}
                className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 overflow-hidden flex flex-col"
              >
                <div
                  className="relative h-14 w-full overflow-hidden border-b border-[#caa15a]/20"
                  style={{ background: art.fallbackGradient }}
                >
                  <img
                    src={art.src}
                    alt={vizier.role}
                    loading="eager"
                    decoding="sync"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover brightness-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1b1510] via-[#1b1510]/45 to-black/20" />
                  <div className="absolute bottom-1 left-2 right-2">
                    <div className="text-[11px] font-display font-bold text-[#faf3e3] truncate drop-shadow">
                      {vizier.role}
                    </div>
                  </div>
                </div>
                <div className="px-2 py-1.5 space-y-0.5">
                  <VisualEffectStrip summary={vizier.bonus1} />
                  <VisualEffectStrip summary={vizier.bonus2} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact Educational Network Cards (Zero Prose, Oil-Painting Thumbnails + Emerald Bonuses) */}
      <div className="rounded-xl bg-[#15110d] border border-[#caa15a]/35 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
            <AoH3PaintedEmblem id="tech" size="xs" />
            <AoH3GlyphSvg name="science" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>
              {isImperialDivan
                ? "Maarif & Medrese Ağı"
                : "Eğitim & Üniversite Ağı"}
            </span>
          </h3>
          <span className="text-[10px] font-mono-num font-bold text-[#e0b86e]">
            {totalEduCount} Kurum
          </span>
        </div>

        <div className="space-y-1.5">
          {(
            [
              {
                id: "school" as const,
                title:
                  gameMode === "SICK_MAN_1876"
                    ? "Mekteb-i İbtidaî"
                    : isImperialDivan
                    ? "Sıbyan Mektebi"
                    : "İlkokul",
                count: techMetrics.schoolCount,
                reqTechId: "sci_1",
                bonus: "+1.4 Bilim/g · +0.25 Tavan",
                artKey: "OBSERVATORY" as const,
              },
              {
                id: "highSchool" as const,
                title:
                  gameMode === "SICK_MAN_1876"
                    ? "Mekteb-i Sultânî & Rüşdiye"
                    : isImperialDivan
                    ? "Medrese-i Âliye"
                    : "Teknik Lise",
                count: techMetrics.highSchoolCount,
                reqTechId: "sci_2",
                bonus: "+2.6 Bilim/g · +%4 Üretim",
                artKey: "COURT" as const,
              },
              {
                id: "university" as const,
                title:
                  isImperialDivan ? "Darülfünun" : "Üniversite",
                count: techMetrics.universityCount,
                reqTechId: null,
                bonus: "+4.5 Bilim/g · +0.85 Tavan",
                artKey: "OBSERVATORY" as const,
              },
            ] as const
          ).map((edu) => {
            const unlocked =
              !edu.reqTechId ||
              playerNation.unlockedTechs.includes(edu.reqTechId);
            const art = getTechArtwork(edu.artKey, "SCIENCE");

            return (
              <div
                key={edu.id}
                data-testid={`edu-network-card-${edu.id}`}
                className="rounded-lg bg-[#1b1510] border border-[#caa15a]/25 p-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={art.src}
                    alt={edu.title}
                    loading="eager"
                    decoding="sync"
                    referrerPolicy="no-referrer"
                    className={`w-10 h-8 rounded-md object-cover border border-[#caa15a]/35 shrink-0 ${
                      unlocked ? "" : "grayscale opacity-60"
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#f3ead7] truncate">
                      {edu.title}
                    </div>
                    <VisualEffectStrip summary={edu.bonus} className="mt-0.5" />
                  </div>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-[#14100c] border border-[#caa15a]/40 font-mono-num text-[10px] font-bold text-[#e0b86e] shrink-0">
                  Sv.{edu.count}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
