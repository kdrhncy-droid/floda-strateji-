import React, { useMemo } from "react";
import type { ActiveWar, GameModeId, Nation, Territory } from "../../types/game";
import {
  computeNationIndustrialEquipmentProfile,
  getEquipmentLabelsForMode,
} from "../../engine/industrialEquipmentEngine";
import { sound } from "../../utils/soundEngine";
import { AoH3GlyphSvg } from "../illustrations/AoH3Illustrations";

interface EconomyIndustryCardProps {
  playerNation: Nation;
  ownedTerritories: Territory[];
  wars: ActiveWar[];
  gameMode: GameModeId;
  energyProductionMult?: number;
  onUpdateMilitaryFactoryShare?: (share: number) => void;
  onOpenConstruction?: () => void;
}

const INDUSTRY_PRESETS = [
  { share: 25, label: "Barış %25", testId: "industry-preset-25" },
  { share: 50, label: "Dengeli %50", testId: "industry-preset-50" },
  { share: 75, label: "Savaş %75", testId: "industry-preset-75" },
] as const;

export const EconomyIndustryCard: React.FC<EconomyIndustryCardProps> = ({
  playerNation,
  ownedTerritories,
  wars,
  gameMode,
  energyProductionMult = 1.0,
  onUpdateMilitaryFactoryShare,
  onOpenConstruction,
}) => {
  const labels = useMemo(() => getEquipmentLabelsForMode(gameMode), [gameMode]);
  const profile = useMemo(
    () =>
      computeNationIndustrialEquipmentProfile({
        nation: playerNation,
        territories: ownedTerritories,
        wars,
        energyProductionMult,
      }),
    [playerNation, ownedTerritories, wars, energyProductionMult]
  );

  const combatBonusPct = Math.round((profile.combatMultiplier - 1) * 100);
  const civIncomePct = Math.round((profile.civilianIncomeMult - 1) * 100);
  const lightFillPct = Math.min(
    100,
    Math.round((profile.currentLight / Math.max(1, profile.maxLightCap)) * 100)
  );
  const heavyFillPct = Math.min(
    100,
    Math.round((profile.currentHeavy / Math.max(1, profile.maxHeavyCap)) * 100)
  );

  const statusTone =
    profile.status === "CRITICAL"
      ? {
          card: "bg-rose-950/20 border-rose-500/45",
          badge: "text-rose-300 border-rose-500/40 bg-rose-950/50",
          label: "Kritik Açık",
        }
      : profile.status === "LOW"
      ? {
          card: "bg-amber-950/15 border-amber-500/40",
          badge: "text-amber-300 border-amber-500/35 bg-amber-950/45",
          label: "Düşük Stok",
        }
      : profile.status === "SURPLUS"
      ? {
          card: "bg-[#14100c] border-[#caa15a]/40",
          badge: "text-emerald-300 border-emerald-500/35 bg-emerald-950/40",
          label: "Tam Donanımlı",
        }
      : {
          card: "bg-[#14100c] border-[#caa15a]/35",
          badge: "text-[#e0b86e] border-[#caa15a]/35 bg-[#1d160f]",
          label: "Yeterli",
        };

  const handleSetShare = (nextShare: number) => {
    if (!onUpdateMilitaryFactoryShare) return;
    onUpdateMilitaryFactoryShare(nextShare);
  };

  return (
    <div
      data-testid="economy-industry-card"
      className={`rounded-xl border p-3 space-y-2.5 ${statusTone.card}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#231a11] border border-[#caa15a]/40 flex items-center justify-center shrink-0">
            <AoH3GlyphSvg name="hammer" className="w-3.5 h-3.5 text-[#e0b86e]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-display font-bold text-[#f3ead7] truncate">
              Sivil / Askerî Sanayi &amp; Teçhizat
            </h3>
            <div
              data-testid="industry-share-summary"
              className="text-[10px] font-mono-num text-[#b8a990] truncate"
            >
              {labels.civilianLabel} %{profile.civilianFactoryShare} ·{" "}
              {labels.militaryLabel} %{profile.militaryFactoryShare}
            </div>
          </div>
        </div>

        <div
          data-testid="industry-readiness-badge"
          className={`px-2 py-1 rounded-lg border text-right shrink-0 ${statusTone.badge}`}
          title="Ordu donanım hazırlığı muharebe kalitesini doğrudan etkiler."
        >
          <div className="font-mono-num text-[10.5px] font-extrabold leading-tight">
            Hazırlık %{profile.readinessPct}
          </div>
          <div className="font-mono-num text-[9.5px] font-bold opacity-90 leading-tight">
            Savaş {combatBonusPct >= 0 ? `+%${combatBonusPct}` : `-%${Math.abs(combatBonusPct)}`}
          </div>
        </div>
      </div>

      {/* Split Bar + Slider */}
      <div className="space-y-1.5">
        <div className="h-2 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden flex">
          <div
            className="h-full bg-gradient-to-r from-[#3b82f6] to-[#60a5fa] transition-all duration-150"
            style={{ width: `${profile.civilianFactoryShare}%` }}
            title={`${labels.civilianLabel}: %${profile.civilianFactoryShare}`}
          />
          <div
            className="h-full bg-gradient-to-r from-[#d97706] to-[#ef4444] transition-all duration-150"
            style={{ width: `${profile.militaryFactoryShare}%` }}
            title={`${labels.militaryLabel}: %${profile.militaryFactoryShare}`}
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[9.5px] font-bold text-sky-300 whitespace-nowrap">
            Sivil %{profile.civilianFactoryShare}
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={profile.militaryFactoryShare}
            data-testid="industry-mil-share-slider"
            aria-label="Askeri Sanayi Payı"
            disabled={!onUpdateMilitaryFactoryShare}
            onChange={(e) => handleSetShare(Number(e.target.value))}
            className="flex-1 h-1.5 accent-[#e0b86e] cursor-pointer"
          />
          <span className="text-[9.5px] font-bold text-amber-300 whitespace-nowrap">
            Askerî %{profile.militaryFactoryShare}
          </span>
        </div>

        {/* Presets */}
        <div className="grid grid-cols-3 gap-1.5">
          {INDUSTRY_PRESETS.map((preset) => {
            const active = profile.militaryFactoryShare === preset.share;
            return (
              <button
                key={preset.share}
                type="button"
                data-testid={preset.testId}
                disabled={!onUpdateMilitaryFactoryShare}
                onClick={() => {
                  sound.playClick();
                  handleSetShare(preset.share);
                }}
                className={`min-h-[28px] px-1.5 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] border-[#e0b86e] shadow"
                    : "bg-[#1a140e] hover:bg-[#241c13] text-[#d8cbb5] border-[#caa15a]/30"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tradeoff Summary: Civilian vs Military */}
      <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num">
        <div className="rounded-lg bg-[#100c09] border border-[#caa15a]/20 p-2 space-y-0.5">
          <div className="text-[9.5px] font-sans font-bold text-sky-300">
            {labels.civilianLabel} Etkisi
          </div>
          <div className="flex justify-between text-[#c5b79e]">
            <span>İnşaat Hızı</span>
            <strong
              data-testid="industry-construction-speed"
              className={
                profile.constructionSpeedMult >= 1
                  ? "text-emerald-400"
                  : "text-amber-300"
              }
            >
              {profile.constructionSpeedMult.toFixed(2)}x
            </strong>
          </div>
          <div className="flex justify-between text-[#c5b79e]">
            <span>Üretim Geliri</span>
            <strong
              className={civIncomePct >= 0 ? "text-emerald-400" : "text-amber-300"}
            >
              {civIncomePct >= 0 ? `+%${civIncomePct}` : `-%${Math.abs(civIncomePct)}`}
            </strong>
          </div>
        </div>

        <div className="rounded-lg bg-[#100c09] border border-[#caa15a]/20 p-2 space-y-0.5">
          <div className="text-[9.5px] font-sans font-bold text-amber-300">
            {labels.militaryLabel} Gücü
          </div>
          <div className="flex justify-between text-[#c5b79e]">
            <span>Sanayi Gücü</span>
            <strong className="text-[#f3ead7]">
              {profile.militaryCapacity.toFixed(1)}/{profile.totalIndustrialCapacity.toFixed(1)}
            </strong>
          </div>
          <div className="flex justify-between text-[#c5b79e]">
            <span>Tesisler</span>
            <strong className="text-[#e0b86e]">
              {profile.factoryLevels + profile.industrialComplexLevels}F ·{" "}
              {profile.artilleryFoundryLevels}T
            </strong>
          </div>
        </div>
      </div>

      {/* Stockpiles */}
      <div className="space-y-1.5 pt-0.5">
        <div data-testid="industry-light-stock" className="space-y-0.5">
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-num">
            <span className="font-sans text-[#d8cbb5] truncate">
              {labels.lightLabel}
            </span>
            <span className="shrink-0 flex items-center gap-1.5">
              <strong className="text-[#f3ead7]">
                {profile.currentLight.toLocaleString("tr-TR")}
              </strong>
              <span
                className={`text-[9.5px] font-bold ${
                  profile.netDailyLight >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {profile.netDailyLight >= 0
                  ? `+${profile.netDailyLight}`
                  : profile.netDailyLight}
                /g
              </span>
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/20 overflow-hidden">
            <div
              className={`h-full ${
                profile.currentLight < profile.targetLightReserve * 0.5
                  ? "bg-rose-500"
                  : "bg-emerald-500"
              }`}
              style={{ width: `${lightFillPct}%` }}
            />
          </div>
        </div>

        <div data-testid="industry-heavy-stock" className="space-y-0.5">
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-num">
            <span className="font-sans text-[#d8cbb5] truncate">
              {labels.heavyLabel}
            </span>
            <span className="shrink-0 flex items-center gap-1.5">
              <strong className="text-[#f3ead7]">
                {profile.currentHeavy.toLocaleString("tr-TR")}
              </strong>
              <span
                className={`text-[9.5px] font-bold ${
                  profile.netDailyHeavy >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {profile.netDailyHeavy >= 0
                  ? `+${profile.netDailyHeavy}`
                  : profile.netDailyHeavy}
                /g
              </span>
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/20 overflow-hidden">
            <div
              className={`h-full ${
                profile.currentHeavy < profile.targetHeavyReserve * 0.5
                  ? "bg-rose-500"
                  : "bg-amber-400"
              }`}
              style={{ width: `${heavyFillPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Low Stock Warning + Quick Build */}
      {(profile.status === "LOW" || profile.status === "CRITICAL") && (
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-rose-500/25 text-[10px]">
          <span className="inline-flex items-center gap-1 text-rose-300 font-bold min-w-0">
            <AoH3GlyphSvg name="alert" className="w-3 h-3 shrink-0" />
            <span className="truncate">
              {statusTone.label}: Askerî payı artırın veya fabrika kurun.
            </span>
          </span>
          {onOpenConstruction && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onOpenConstruction();
              }}
              className="min-h-[26px] px-2 py-0.5 rounded-lg bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/40 text-[9.5px] font-bold text-[#e0b86e] cursor-pointer shrink-0 whitespace-nowrap"
            >
              Fabrika Kur
            </button>
          )}
        </div>
      )}
    </div>
  );
};
