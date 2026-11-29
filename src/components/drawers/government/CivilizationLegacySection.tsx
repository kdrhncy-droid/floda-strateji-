import React, { useMemo } from "react";
import { Check, Landmark, Lock, Sparkles } from "lucide-react";
import {
  CivilizationLegacyBranch,
  CivilizationLegacyId,
  Nation,
  Territory,
} from "../../../types/game";
import {
  CIVILIZATION_LEGACIES,
  computeCivilizationLegacyModifiers,
  computeNationLegacyBreakdown,
  getCivilizationLegacyTier,
  getNationLegacyPoints,
} from "../../../engine/civilizationLegacyEngine";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";

const BRANCH_META: Record<
  CivilizationLegacyBranch,
  { label: string; badgeColor: string }
> = {
  ADMINISTRATION: { label: "İdari Miras", badgeColor: "text-amber-300" },
  ECONOMY: { label: "Ekonomik Miras", badgeColor: "text-emerald-300" },
  MILITARY: { label: "Askerî Miras", badgeColor: "text-rose-300" },
  DIPLOMACY: { label: "Diplomatik Miras", badgeColor: "text-sky-300" },
};

export const CivilizationLegacySection: React.FC<{
  playerNation: Nation;
  territories: Record<string, Territory>;
  onUnlockCivilizationLegacy?: (legacyId: CivilizationLegacyId) => void;
}> = ({ playerNation, territories, onUnlockCivilizationLegacy }) => {
  const availableLegacy = getNationLegacyPoints(playerNation);
  const breakdown = useMemo(
    () => computeNationLegacyBreakdown(playerNation, territories),
    [playerNation, territories]
  );
  const mods = useMemo(
    () => computeCivilizationLegacyModifiers(playerNation),
    [playerNation]
  );

  return (
    <div data-testid="civilization-legacy-section" className="space-y-3">
      {/* Legacy Points Header & Monthly Generation Breakdown */}
      <div className="rounded-xl bg-[#16120e] border border-[#caa15a]/45 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#f3ead7]">
              <Landmark className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
              <span>Medeniyet Mirası &amp; Kültür Birikimi (AoH3)</span>
            </div>
            <div className="text-[11px] text-[#c5b79e]">
              Anıtlar, Milli Müzeler ve Saraylar Miras üretir; güçlü devletler bu sayede binalarını daha hızlı inşa eder.
            </div>
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-[#211910] border border-[#e0b86e]/55 text-right font-mono-num shrink-0">
            <div className="text-sm font-extrabold text-[#e0b86e]">
              {availableLegacy.toFixed(1)} Miras
            </div>
            <div className="text-[10px] font-bold text-emerald-400">
              +{breakdown.monthlyLegacyGain.toFixed(2)} / ay
            </div>
          </div>
        </div>

        {/* Monthly Sources Breakdown */}
        <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono-num">
          <div className="rounded-lg bg-[#110d09] border border-[#caa15a]/20 p-2">
            <div className="text-[#b8a990] font-sans">Egemenlik</div>
            <div className="text-[#f3ead7] font-bold">
              +{breakdown.baseMonthly.toFixed(2)}/ay
            </div>
          </div>
          <div className="rounded-lg bg-[#110d09] border border-[#caa15a]/20 p-2">
            <div className="text-[#b8a990] font-sans">
              Anıt/Müze ({breakdown.monumentLevels + breakdown.museumLevels + breakdown.palaceLevels})
            </div>
            <div className="text-emerald-400 font-bold">
              +{breakdown.buildingsMonthly.toFixed(2)}/ay
            </div>
          </div>
          <div className="rounded-lg bg-[#110d09] border border-[#caa15a]/20 p-2">
            <div className="text-[#b8a990] font-sans">Kaynak &amp; Prestij</div>
            <div className="text-[#e0b86e] font-bold">
              +{(breakdown.resourcesMonthly + breakdown.advantageMonthly).toFixed(2)}/ay
            </div>
          </div>
        </div>

        {/* Active Legacy Effects Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#caa15a]/20 text-[10px] font-mono-num">
          <span className="px-2 py-0.5 rounded bg-[#1d160f] border border-[#caa15a]/30 text-[#f3ead7]">
            İnşa Süresi:{" "}
            <strong className="text-emerald-400">
              -%{Math.round((1 - mods.buildDurationMult) * 100)}
            </strong>
          </span>
          <span className="px-2 py-0.5 rounded bg-[#1d160f] border border-[#caa15a]/30 text-[#f3ead7]">
            Vergi:{" "}
            <strong className="text-emerald-400">
              +%{mods.taxEfficiencyBonusPct.toFixed(1)}
            </strong>
          </span>
          <span className="px-2 py-0.5 rounded bg-[#1d160f] border border-[#caa15a]/30 text-[#f3ead7]">
            Bilim:{" "}
            <strong className="text-emerald-400">
              +{mods.monthlyResearchBonus.toFixed(1)}/ay
            </strong>
          </span>
          <span className="px-2 py-0.5 rounded bg-[#1d160f] border border-[#caa15a]/30 text-[#f3ead7]">
            Barış Bedeli:{" "}
            <strong className="text-amber-300">
              -%{Math.round((1 - mods.peaceWarScoreCostMult) * 100)}
            </strong>
          </span>
        </div>
      </div>

      {/* 8 Civilization Legacies Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {CIVILIZATION_LEGACIES.map((leg) => {
          const currentTier = getCivilizationLegacyTier(playerNation, leg.id);
          const isMaxed = currentTier >= leg.maxTier;
          const nextCost = !isMaxed ? leg.tierCosts[currentTier] : 0;
          const canUnlock =
            !isMaxed &&
            availableLegacy >= nextCost &&
            Boolean(onUnlockCivilizationLegacy);
          const bMeta = BRANCH_META[leg.branch];

          return (
            <div
              key={leg.id}
              data-testid={`legacy-card-${leg.id}`}
              className="rounded-xl bg-[#15110d] border border-[#caa15a]/35 p-2.5 flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-wider ${bMeta.badgeColor}`}
                  >
                    {bMeta.label}
                  </span>
                  <span className="font-mono-num text-[10.5px] font-bold text-[#e0b86e]">
                    Kademe {currentTier}/{leg.maxTier}
                  </span>
                </div>

                <h4 className="text-xs font-display font-bold text-[#f3ead7]">
                  {leg.name}
                </h4>
                <p className="text-[10.5px] text-[#b8a990] leading-snug">
                  {leg.description}
                </p>

                <div className="pt-1 space-y-0.5">
                  {leg.tierSummaries.map((sumText, idx) => {
                    const unlocked = idx < currentTier;
                    const isNext = idx === currentTier;
                    return (
                      <div
                        key={idx}
                        className={`text-[10px] flex items-center gap-1 ${
                          unlocked
                            ? "text-emerald-400 font-bold"
                            : isNext
                            ? "text-[#f3ead7] font-semibold"
                            : "text-[#7c6f5c]"
                        }`}
                      >
                        <AoH3GlyphSvg
                          name={unlocked ? "star" : "bolt"}
                          className="w-2.5 h-2.5 shrink-0"
                        />
                        <span>
                          Sv.{idx + 1}: {sumText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                data-testid={`legacy-unlock-${leg.id}`}
                disabled={!canUnlock}
                onClick={() => onUnlockCivilizationLegacy?.(leg.id)}
                className={`min-h-[36px] w-full px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 border transition-colors ${
                  isMaxed
                    ? "bg-[#1f1912] border-[#e0b86e]/40 text-[#e0b86e] cursor-default"
                    : canUnlock
                    ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] shadow cursor-pointer hover:brightness-105"
                    : "bg-[#110d09] border-[#caa15a]/20 text-[#7c6f5c] cursor-not-allowed"
                }`}
              >
                {isMaxed ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Tamamlandı (3/3)</span>
                  </>
                ) : canUnlock ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      Kademe {currentTier + 1} Aç ({nextCost} Miras)
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" />
                    <span>{nextCost} Miras Gerekli</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
