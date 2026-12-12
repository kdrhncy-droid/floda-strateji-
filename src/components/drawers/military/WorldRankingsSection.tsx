import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Eye, Search, TrendingUp, X } from "lucide-react";
import { GameModeId, Nation, Territory } from "../../../types/game";
import {
  computeWorldPowerRankings,
  PowerRankingSortKey,
} from "../../../engine/worldRankings";
import { NationFlagCanvasBadge } from "../../../map/nationFlagRenderer";
import { cleanNationName, formatTroopsShort } from "../../../utils/formatters";
import { sound } from "../../../utils/soundEngine";
import { EconomySourcesPopover } from "../../common/EconomySourcesPopover";
import { getScenarioRankingsTitle } from "../../../data/scenarioRegistry";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import {
  AoH3PaintedEmblem,
  AoH3PaintedEmblemId,
} from "../../common/AoH3PaintedEmblem";
import { NationComparisonCard } from "./NationComparisonCard";

export type RankingSortBy = PowerRankingSortKey;

export interface WorldRankingsSectionProps {
  playerNation: Nation;
  territories: Record<string, Territory>;
  gameMode: GameModeId;
  rankedList: ReturnType<typeof computeWorldPowerRankings>;
  playerRankIndex: number;
  rankingSortBy: RankingSortBy;
  onChangeRankingSortBy: (sort: RankingSortBy) => void;
  onInspectNation?: (nationId: string) => void;
  onSelectTerritory: (territoryId: string) => void;
}

const SORT_TABS: ReadonlyArray<{
  id: RankingSortBy;
  label: string;
  emblemId: AoH3PaintedEmblemId;
}> = [
  { id: "SCORE", label: "Toplam", emblemId: "trophy_rank" },
  { id: "GDP", label: "Ekonomi", emblemId: "nav_economy" },
  { id: "ARMY", label: "Ordu", emblemId: "army" },
  { id: "TECH", label: "Teknoloji", emblemId: "tech" },
  { id: "LEGACY", label: "Miras", emblemId: "legacy" },
  { id: "BUILDINGS", label: "İnşaat", emblemId: "nav_construction" },
  { id: "CAPITAL", label: "Toprak", emblemId: "nav_province" },
  { id: "PRESTIGE", label: "Prestij", emblemId: "advantages_crest" },
];

export const WorldRankingsSection: React.FC<WorldRankingsSectionProps> = ({
  playerNation,
  territories,
  gameMode,
  rankedList,
  playerRankIndex,
  rankingSortBy,
  onChangeRankingSortBy,
  onInspectNation,
  onSelectTerritory,
}) => {
  const [rankingSearch, setRankingSearch] = useState("");
  const [expandedNationId, setExpandedNationId] = useState<string | null>(
    playerNation.id
  );
  const [inspectedEconomyNation, setInspectedEconomyNation] =
    useState<Nation | null>(null);
  const rankHoldTimerRef = useRef<number | null>(null);
  const rankHoldTriggeredRef = useRef(false);

  useEffect(() => {
    return () => {
      if (rankHoldTimerRef.current !== null) {
        window.clearTimeout(rankHoldTimerRef.current);
      }
    };
  }, []);

  const playerEntry = rankedList.find((r) => r.nation.id === playerNation.id);
  const comparisonTarget =
    expandedNationId && expandedNationId !== playerNation.id
      ? rankedList.find((r) => r.nation.id === expandedNationId)
      : undefined;
  const normQuery = rankingSearch.trim().toLocaleLowerCase("tr-TR");
  const indexedList = rankedList.map((entry, idx) => ({
    entry,
    rank: idx + 1,
  }));
  const visibleRows = normQuery
    ? indexedList.filter(({ entry }) =>
        cleanNationName(entry.nation.name)
          .toLocaleLowerCase("tr-TR")
          .includes(normQuery)
      )
    : indexedList;

  return (
    <>
      <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-2xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-bold text-[#f3ead7] flex items-center gap-2">
              <AoH3PaintedEmblem
                id="trophy_rank"
                size="xs"
                fallback={<AoH3GlyphSvg name="trophy" className="w-4 h-4 text-[#e0b86e]" />}
              />
              <span>{getScenarioRankingsTitle(gameMode)}</span>
            </h3>
            <p className="text-[11px] text-[#b8a990] mt-0.5">
              Miras, teknoloji avantajı, bina inşası, kurum yatırımları, alay sınırı ve aylık bilim dahil tam güç dökümü — detay için satıra dokunun.
            </p>
          </div>
          {playerRankIndex >= 0 && (
            <span className="font-mono-num text-xs font-bold text-[#e0b86e]">
              Sıranız: #{playerRankIndex + 1} / {rankedList.length}
            </span>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#b8a990] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={rankingSearch}
            onChange={(e) => setRankingSearch(e.target.value)}
            placeholder="Sıralamada devlet ara..."
            aria-label="Güç sıralamasında devlet ara"
            data-testid="power-rank-search-input"
            className="w-full min-h-[38px] pl-8 pr-8 py-1.5 rounded-xl bg-[#0f0c09] border border-[#caa15a]/30 focus:border-[#e0b86e] focus:outline-none text-xs text-[#faf3e3] placeholder:text-[#8e806a]"
          />
          {rankingSearch && (
            <button
              type="button"
              onClick={() => setRankingSearch("")}
              aria-label="Aramayı temizle"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-[#b8a990] hover:text-[#faf3e3] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1 bg-[#0f0c09] p-1 rounded-xl border border-[#caa15a]/30">
          {SORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-testid={`power-rank-sort-${tab.id}`}
              onClick={() => {
                sound.playClick();
                onChangeRankingSortBy(tab.id);
              }}
              className={`min-h-[38px] py-1 px-1 rounded-lg text-[10.5px] font-bold transition-colors flex items-center justify-center gap-1 truncate cursor-pointer ${
                rankingSortBy === tab.id
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c]"
                  : "text-[#b8a990] hover:text-[#faf3e3]"
              }`}
            >
              <AoH3PaintedEmblem
                id={tab.emblemId}
                size="2xs"
                className="w-3.5 h-3.5"
              />
              <span className="truncate">{tab.label}</span>
            </button>
          ))}
        </div>

        {playerEntry && comparisonTarget && (
          <NationComparisonCard
            playerEntry={playerEntry}
            targetEntry={comparisonTarget}
            territories={territories}
          />
        )}

        <div className="space-y-2 max-h-[470px] overflow-y-auto pr-1">
          {visibleRows.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-[#18130e] border border-[#caa15a]/25 text-xs text-[#b8a990]">
              Aramaya uygun devlet bulunamadı.
            </div>
          ) : (
            visibleRows.map(({ entry, rank }) => {
              const isPlayer = entry.nation.id === playerNation.id;
              const isExpanded = expandedNationId === entry.nation.id;
              const reasons: { label: string; tone: "rose" | "gold" | "sky" }[] =
                [];
              if (!isPlayer && playerEntry) {
                if (entry.army > playerEntry.army * 1.05) {
                  reasons.push({
                    label: `Ordu +${formatTroopsShort(
                      entry.army - playerEntry.army
                    )}`,
                    tone: "rose",
                  });
                }
                if (entry.totalEconomy > playerEntry.totalEconomy * 1.05) {
                  reasons.push({
                    label: `Ekonomi +${(
                      entry.totalEconomy - playerEntry.totalEconomy
                    ).toLocaleString("tr-TR")}`,
                    tone: "gold",
                  });
                }
                if (entry.unlockedLegacyTiers > playerEntry.unlockedLegacyTiers) {
                  reasons.push({
                    label: `Miras +${
                      entry.unlockedLegacyTiers - playerEntry.unlockedLegacyTiers
                    }`,
                    tone: "gold",
                  });
                }
                if (entry.techAdvantageTiers > playerEntry.techAdvantageTiers) {
                  reasons.push({
                    label: `Avantaj +${
                      entry.techAdvantageTiers - playerEntry.techAdvantageTiers
                    }`,
                    tone: "sky",
                  });
                }
                if (
                  entry.techLevel > playerEntry.techLevel + 0.1 ||
                  entry.monthlyResearch > playerEntry.monthlyResearch + 6
                ) {
                  reasons.push({
                    label:
                      entry.techLevel > playerEntry.techLevel + 0.1
                        ? `Tek. +${(
                            entry.techLevel - playerEntry.techLevel
                          ).toFixed(1)}`
                        : `Bilim +${(
                            entry.monthlyResearch - playerEntry.monthlyResearch
                          ).toFixed(0)}/ay`,
                    tone: "sky",
                  });
                }
                if (entry.totalBuildings > playerEntry.totalBuildings + 2) {
                  reasons.push({
                    label: `İnşaat +${
                      entry.totalBuildings - playerEntry.totalBuildings
                    }`,
                    tone: "gold",
                  });
                }
                if (entry.ownedCount > playerEntry.ownedCount) {
                  reasons.push({
                    label: `+${entry.ownedCount - playerEntry.ownedCount} Eyalet`,
                    tone: "gold",
                  });
                }
              }

              return (
                <div
                  key={entry.nation.id}
                  data-testid={`power-rank-row-${entry.nation.id}`}
                  className={`rounded-xl border px-2.5 py-2 transition-colors space-y-2 ${
                    isPlayer
                      ? "bg-[#211a12] border-[#e0b86e] shadow"
                      : "bg-[#18130e] border-[#caa15a]/25 hover:border-[#caa15a]/55"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid={`power-rank-expand-${entry.nation.id}`}
                      aria-expanded={isExpanded}
                      onClick={() => {
                        sound.playClick();
                        setExpandedNationId((cur) =>
                          cur === entry.nation.id ? null : entry.nation.id
                        );
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="font-mono-num text-xs font-bold text-[#e0b86e] w-6 shrink-0">
                        #{rank}
                      </span>
                      <NationFlagCanvasBadge
                        nationId={entry.nation.id}
                        flagCode={entry.nation.flagCode}
                        color={entry.nation.color}
                        width={34}
                        height={24}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#f3ead7] truncate">
                            {cleanNationName(entry.nation.name)}
                          </span>
                          {entry.nation.vassalOf && (
                            <span className="text-[10px] text-[#e0b86e]">
                              (Vasal)
                            </span>
                          )}
                          {isPlayer && (
                            <span className="px-1.5 py-0 rounded bg-[#e0b86e] text-[#14100c] text-[9px] font-black">
                              SİZ
                            </span>
                          )}
                          <span className="text-[10px] text-[#a79982] inline-flex items-center gap-0.5 ml-auto sm:ml-1">
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 text-[#e0b86e]" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-[#9b8e78]" />
                            )}
                          </span>
                        </div>

                        {/* Rich Multi-Pillar Inline Metrics Strip */}
                        <div className="text-[10.5px] text-[#c5b79e] font-mono-num flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
                          <span
                            className="inline-flex items-center gap-1 font-semibold text-[#f3ead7]"
                            title="Mevcut Ordu ve Alay Sınırı (Toprak Sayısı + Nüfus + İnsan Gücü)"
                          >
                            <AoH3PaintedEmblem
                              id="army"
                              size="2xs"
                              className="w-3.5 h-3.5"
                              fallback={
                                <AoH3GlyphSvg
                                  name="sword"
                                  className="w-2.5 h-2.5 text-[#e0b86e]"
                                />
                              }
                            />
                            <span>
                              {formatTroopsShort(entry.army)} ({entry.currentRegiments}/{entry.regimentLimit})
                            </span>
                          </span>
                          <span
                            className="inline-flex items-center gap-1 text-sky-200"
                            title="Teknoloji Seviyesi ve Aylık Bilim"
                          >
                            <AoH3PaintedEmblem
                              id="tech"
                              size="2xs"
                              className="w-3.5 h-3.5"
                            />
                            <span>
                              Tek.{entry.techLevel.toFixed(1)} (+{entry.monthlyResearch.toFixed(0)}/ay)
                            </span>
                          </span>
                          <span
                            className="inline-flex items-center gap-1"
                            title="Medeniyet Mirası Kademesi"
                          >
                            <AoH3PaintedEmblem
                              id="legacy"
                              size="2xs"
                              className="w-3.5 h-3.5"
                            />
                            <span>
                              {entry.unlockedLegacyTiers}/{entry.maxLegacyTiers}
                            </span>
                          </span>
                          <span
                            className="inline-flex items-center gap-1 text-amber-200"
                            title="Teknoloji Avantaj Puanı Kademesi"
                          >
                            <AoH3PaintedEmblem
                              id="advantages_crest"
                              size="2xs"
                              className="w-3.5 h-3.5"
                            />
                            <span>
                              {entry.techAdvantageTiers}/{entry.maxTechAdvantageTiers}
                            </span>
                          </span>
                          <span
                            className="inline-flex items-center gap-1"
                            title="İnşa Edilen Binalar"
                          >
                            <AoH3PaintedEmblem
                              id="nav_construction"
                              size="2xs"
                              className="w-3.5 h-3.5"
                            />
                            <span>{entry.totalBuildings} Yapı</span>
                          </span>
                          <span
                            className="inline-flex items-center gap-1"
                            title="Eyalet Sayısı"
                          >
                            <AoH3PaintedEmblem
                              id="nav_province"
                              size="2xs"
                              className="w-3.5 h-3.5"
                            />
                            <span>{entry.ownedCount} Ey.</span>
                          </span>
                        </div>

                        {/* Why stronger / weaker comparison chips */}
                        {!isPlayer && (
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {reasons.length > 0 ? (
                              <>
                                <span className="text-[9.5px] font-bold text-[#9b8e78]">
                                  Neden güçlü:
                                </span>
                                {reasons.slice(0, 5).map((r) => (
                                  <span
                                    key={r.label}
                                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono-num font-bold border ${
                                      r.tone === "rose"
                                        ? "bg-rose-950/60 border-rose-500/40 text-rose-200"
                                        : r.tone === "sky"
                                        ? "bg-sky-950/50 border-sky-400/40 text-sky-200"
                                        : "bg-[#251d13] border-[#caa15a]/45 text-[#e0b86e]"
                                    }`}
                                  >
                                    {r.label}
                                  </span>
                                ))}
                              </>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-emerald-950/50 border border-emerald-500/35 text-emerald-300">
                                Siz bu devletten öndesiniz
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </button>

                    {/* Right: Mevcut Ekonomi Hold Pill + Power Score */}
                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <button
                        type="button"
                        data-testid={`rank-economy-hold-${entry.nation.id}`}
                        onPointerDown={(e) => {
                          if (e.button !== 0 && e.pointerType === "mouse") return;
                          rankHoldTriggeredRef.current = false;
                          if (rankHoldTimerRef.current !== null) {
                            window.clearTimeout(rankHoldTimerRef.current);
                          }
                          rankHoldTimerRef.current = window.setTimeout(() => {
                            rankHoldTriggeredRef.current = true;
                            sound.playClick();
                            setInspectedEconomyNation(entry.nation);
                          }, 260);
                        }}
                        onPointerUp={() => {
                          if (rankHoldTimerRef.current !== null) {
                            window.clearTimeout(rankHoldTimerRef.current);
                            rankHoldTimerRef.current = null;
                          }
                        }}
                        onPointerLeave={() => {
                          if (rankHoldTimerRef.current !== null) {
                            window.clearTimeout(rankHoldTimerRef.current);
                            rankHoldTimerRef.current = null;
                          }
                        }}
                        onPointerCancel={() => {
                          if (rankHoldTimerRef.current !== null) {
                            window.clearTimeout(rankHoldTimerRef.current);
                            rankHoldTimerRef.current = null;
                          }
                        }}
                        onClick={() => {
                          if (rankHoldTriggeredRef.current) {
                            rankHoldTriggeredRef.current = false;
                            return;
                          }
                          sound.playClick();
                          setInspectedEconomyNation(entry.nation);
                        }}
                        title="Mevcut Ekonomi kaynakları için basılı tutun"
                        className="px-2 py-1 rounded-lg bg-[#120e0a] hover:bg-[#241c13] border border-[#caa15a]/40 text-right cursor-pointer select-none"
                      >
                        <div className="text-[9px] text-[#b8a990] flex items-center justify-end gap-1">
                          <TrendingUp className="w-2.5 h-2.5 text-[#e0b86e]" />
                          <span>Ekonomi</span>
                        </div>
                        <div className="font-mono-num text-[11px] font-extrabold text-[#e0b86e]">
                          {entry.totalEconomy.toLocaleString("tr-TR")}
                        </div>
                      </button>

                      <div className="text-right font-mono-num min-w-[52px]">
                        <div className="text-xs font-extrabold text-[#faf3e3]">
                          {entry.score.toLocaleString("tr-TR")}
                        </div>
                        <div className="text-[9.5px] text-[#9b8e78]">Güç</div>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Multi-Factor National Power Breakdown */}
                  {isExpanded && (
                    <div
                      data-testid={`power-rank-details-${entry.nation.id}`}
                      className="pt-2 border-t border-[#caa15a]/25 space-y-2"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[10.5px]">
                        {/* 1. Medeniyet Mirası */}
                        <div className="rounded-lg bg-[#120e0a] border border-[#caa15a]/25 p-2 space-y-1">
                          <div className="flex items-center justify-between font-bold text-[#e0b86e]">
                            <span className="inline-flex items-center gap-1.5">
                              <AoH3PaintedEmblem id="legacy" size="2xs" />
                              <span>Medeniyet Mirası</span>
                            </span>
                            <span className="font-mono-num">
                              {entry.unlockedLegacyTiers}/{entry.maxLegacyTiers} · +{entry.monthlyLegacyGain.toFixed(1)}/ay
                            </span>
                          </div>
                          {entry.unlockedLegacies.length === 0 ? (
                            <div className="text-[10px] text-[#8d7f6a]">
                              Henüz açılmış medeniyet mirası yok.
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {entry.unlockedLegacies.map((leg) => (
                                <span
                                  key={leg.id}
                                  className="px-1.5 py-0.5 rounded bg-[#1d160f] border border-[#caa15a]/30 text-[9.5px] font-mono-num text-[#f3ead7]"
                                >
                                  {leg.name} Sv.{leg.tier}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* 2. Teknoloji & Avantajlar */}
                        <div className="rounded-lg bg-[#120e0a] border border-[#caa15a]/25 p-2 space-y-1">
                          <div className="flex items-center justify-between font-bold text-sky-300">
                            <span className="inline-flex items-center gap-1.5">
                              <AoH3PaintedEmblem id="advantages_crest" size="2xs" />
                              <span>Teknoloji &amp; Avantaj Puanı</span>
                            </span>
                            <span className="font-mono-num">
                              {entry.techAdvantageTiers}/{entry.maxTechAdvantageTiers} Sv.
                            </span>
                          </div>
                          <div className="text-[10px] font-mono-num text-[#d8cbb5] flex flex-wrap gap-x-2">
                            <span>
                              Teknoloji: <strong className="text-[#faf3e3]">{entry.techLevel.toFixed(2)}/{entry.maxTechLevel.toFixed(1)}</strong>
                            </span>
                            <span>
                              Araştırma: <strong className="text-[#faf3e3]">{entry.unlockedTechCount}/{entry.totalTechCount}</strong>
                            </span>
                            <span>
                              Aylık Bilim: <strong className="text-emerald-300">+{entry.monthlyResearch.toFixed(1)}/{entry.maxMonthlyResearchCap.toFixed(0)}</strong>
                            </span>
                          </div>
                          {entry.unlockedAdvantages.length === 0 ? (
                            <div className="text-[10px] text-[#8d7f6a]">
                              Henüz harcanmış teknoloji avantajı yok ({entry.techAdvantagePoints} hazır puan).
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {entry.unlockedAdvantages.map((adv) => (
                                <span
                                  key={adv.id}
                                  className="px-1.5 py-0.5 rounded bg-sky-950/35 border border-sky-400/30 text-[9.5px] font-mono-num text-sky-200"
                                >
                                  {adv.shortLabel} Sv.{adv.tier}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* 3. Ekonomi, Yatırımlar & İnşa */}
                        <div className="rounded-lg bg-[#120e0a] border border-[#caa15a]/25 p-2 space-y-1">
                          <div className="flex items-center justify-between font-bold text-[#e0b86e]">
                            <span className="inline-flex items-center gap-1.5">
                              <AoH3PaintedEmblem id="nav_construction" size="2xs" />
                              <span>Yatırımlar &amp; İnşaat</span>
                            </span>
                            <span className="font-mono-num">
                              {entry.totalBuildings} Bina · {entry.totalNationalInvestmentTiers} Kurum Sv.
                            </span>
                          </div>
                          <div className="text-[10px] font-mono-num text-[#d8cbb5] flex flex-wrap gap-x-2 gap-y-0.5">
                            <span>Ekonomi: <strong className="text-emerald-300">{entry.totalEconomy.toLocaleString("tr-TR")}</strong></span>
                            <span>Eyalet Yatırımı: <strong className="text-[#e0b86e]">+{entry.totalProvinceEconomyInvested}</strong></span>
                            <span>Bilim/Eko/Ask Bina: <strong className="text-[#faf3e3]">{entry.scienceBuildingLevels}/{entry.economyBuildingLevels}/{entry.militaryBuildingLevels}</strong></span>
                          </div>
                          <div className="text-[9.5px] font-mono-num text-[#b8a990] flex flex-wrap gap-x-2">
                            <span>Başkent Sv.{entry.investmentBreakdown.capitalInvestmentTier}</span>
                            <span>Adalet Sv.{entry.investmentBreakdown.justicePalaceTier}</span>
                            <span>Maliye Sv.{entry.investmentBreakdown.economyInvestmentTier}</span>
                            <span>Akademi Sv.{entry.investmentBreakdown.researchInvestmentTier}</span>
                            <span>Harbiye Sv.{entry.investmentBreakdown.militaryAcademyTier}</span>
                            <span>Lojistik Sv.{entry.investmentBreakdown.logisticsInvestmentTier}</span>
                          </div>
                        </div>

                        {/* 4. Ordu, Alay Sınırı, Toprak & Reform */}
                        <div className="rounded-lg bg-[#120e0a] border border-[#caa15a]/25 p-2 space-y-1">
                          <div className="flex items-center justify-between font-bold text-rose-200">
                            <span className="inline-flex items-center gap-1.5">
                              <AoH3PaintedEmblem id="army" size="2xs" />
                              <span>Ordu, Alay Sınırı &amp; Toprak</span>
                            </span>
                            <span className="font-mono-num text-[#e0b86e]">
                              ★ {entry.prestige} Prestij
                            </span>
                          </div>
                          <div className="text-[10px] font-mono-num text-[#d8cbb5] flex flex-wrap gap-x-2 gap-y-0.5">
                            <span>Ordu: <strong className="text-[#faf3e3]">{entry.army.toLocaleString("tr-TR")}</strong></span>
                            <span>Alay: <strong className={entry.currentRegiments > entry.regimentLimit ? "text-amber-300" : "text-emerald-300"}>{entry.currentRegiments}/{entry.regimentLimit}</strong></span>
                            <span>İnsan Gücü: <strong className="text-[#faf3e3]">{formatTroopsShort(entry.manpower)}</strong></span>
                            <span>Toprak: <strong className="text-[#faf3e3]">{entry.ownedCount} Eyalet (Bşk.Sv.{entry.capitalLevel})</strong></span>
                            <span>Reform: <strong className="text-[#e0b86e]">{entry.enactedReformsCount}/6</strong></span>
                          </div>
                          <div className="flex justify-end pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                sound.playClick();
                                if (onInspectNation) {
                                  onInspectNation(entry.nation.id);
                                } else {
                                  onSelectTerritory(entry.nation.capitalTerritoryId);
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-[#241b12] hover:bg-[#322519] border border-[#caa15a]/45 text-[10px] font-bold text-[#e0b86e] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{onInspectNation ? "Ülke Detayı" : "Haritada Gör"}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <EconomySourcesPopover
        nation={inspectedEconomyNation}
        territories={territories}
        onClose={() => setInspectedEconomyNation(null)}
      />
    </>
  );
};
