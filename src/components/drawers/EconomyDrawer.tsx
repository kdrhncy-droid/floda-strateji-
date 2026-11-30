import React, { useState } from "react";
import { MapPin } from "lucide-react";
import { CommandDrawersProps } from "./drawerTypes";
import { BUILDINGS, RESOURCE_INFO } from "../../data/world2026Data";
import { calculateProvinceDevelopment } from "../../engine/simulationEngine";
import { computeBuildingUpgradeCost } from "../../engine/actions/provinceDevelopmentActions";
import {
  computeBuildingLegacyCost,
  computeInvestInProvinceEconomyCost,
  computeNationalTaxInfrastructureCost,
  getNationLegacyPoints,
} from "../../engine/civilizationLegacyEngine";
import {
  evaluateActiveStraits,
  TRADE_RAID_INFLUENCE_COST,
  TRADE_RAID_MANPOWER_COST,
} from "../../engine/straitsAndTradeEngine";
import { BuildingType, Nation, Territory } from "../../types/game";
import { cleanNationName, cleanProvinceName, formatTroopsShort } from "../../utils/formatters";
import {
  AoH3GlyphName,
  AoH3GlyphSvg,
  AoH3MenuBanner,
  ResourceSvg,
} from "../illustrations/AoH3Illustrations";

type EconomyTab = "BUDGET" | "BATCH" | "CITIES";

interface CityQuickInvestOption {
  building: BuildingType;
  label: string;
  cost: number;
  legacyCost: number;
  dailyGain: number;
  isQueued: boolean;
}

const getCityQuickInvestOption = (
  t: Territory,
  playerNation: Nation
): CityQuickInvestOption | null => {
  if (t.isOccupied) return null;
  const unlockedTechs = playerNation.unlockedTechs || [];
  const candidates: BuildingType[] = ["factory", "tradeHub", "granary"];
  for (const bId of candidates) {
    const def = BUILDINGS.find((b) => b.id === bId);
    if (!def) continue;
    if (def.requiredTechId && !unlockedTechs.includes(def.requiredTechId)) {
      continue;
    }
    const curLvl = (t.buildings[bId] as number | undefined) ?? 0;
    const isQueued = Boolean(
      t.constructionQueue?.some((q) => q.building === bId)
    );
    if (curLvl < def.maxLevel) {
      const cost = computeBuildingUpgradeCost(def.baseCost, curLvl, playerNation);
      const legacyCost = computeBuildingLegacyCost(bId, curLvl);
      const dailyGain = bId === "factory" ? 9 : bId === "tradeHub" ? 7 : 5;
      return {
        building: bId,
        label: def.name,
        cost,
        legacyCost,
        dailyGain,
        isQueued,
      };
    }
  }
  return null;
};

export const EconomyDrawer: React.FC<CommandDrawersProps> = ({
  playerNation,
  playerEconomy,
  selectedTerritory,
  territories,
  nations,
  wars,
  onUpdateTaxRate,
  onUpdateBudget,
  onCentralBankIntervention,
  onIssueWarBonds,
  onRaidEnemyTradeRoutes,
  onBatchAssimilate,
  onBatchStabilityFestival,
  onBatchBorderMobilization,
  onUpgradeBuilding,
  onInvestInProvinceEconomy,
  onUpgradeNationalTaxInfrastructure,
  onSelectTerritory,
  gameMode = "EMPIRES_1440",
}) => {
  const [activeTab, setActiveTab] = useState<EconomyTab>("BUDGET");
  const is1440 = gameMode === "EMPIRES_1440";
  const tradeDetails = playerEconomy.tradeDetails;
  const domesticTrade = Math.max(
    0,
    playerEconomy.tradeIncome -
      playerEconomy.straitTollIncome -
      playerEconomy.caravanTradeIncome -
      playerEconomy.seizedBlockadeIncome
  );
  const allWorldStraits = evaluateActiveStraits(territories, wars);
  const isPlayerInWar = wars.some(
    (w) =>
      w.attackers.includes(playerNation.id) ||
      w.defenders.includes(playerNation.id)
  );
  const canRaidTrade =
    isPlayerInWar &&
    Boolean(onRaidEnemyTradeRoutes) &&
    (playerNation.clanInfluence ?? 120) >= TRADE_RAID_INFLUENCE_COST &&
    playerNation.manpower >= TRADE_RAID_MANPOWER_COST;

  const ownedTerritories = Object.values(territories).filter(
    (t) => t && t.ownerId === playerNation.id
  );

  const nonCorePendingCount = ownedTerritories.filter(
    (t) =>
      !t.isAssimilating &&
      (t.coreOwnerId !== playerNation.id ||
        t.isOccupied ||
        (t.assimilation ?? 100) < 100)
  ).length;
  const restlessCount = ownedTerritories.filter(
    (t) => (t.unrest || 0) >= 10
  ).length;
  const borderCityCount = ownedTerritories.filter((t) =>
    t.neighbors.some((nbId) => {
      const nb = territories[nbId];
      return Boolean(nb && nb.ownerId !== playerNation.id);
    })
  ).length;

  const borderMobUnitGold = playerNation.enactedReforms.includes(
    "ref_national_defense_industry"
  )
    ? 120
    : 150;

  const ownedTerritoryDevRows = ownedTerritories
    .map((t) => ({
      territory: t,
      resMeta: RESOURCE_INFO[t.resource] || RESOURCE_INFO.TAHIL,
      dev: calculateProvinceDevelopment(t, playerNation),
      quickInvest: getCityQuickInvestOption(t, playerNation),
    }))
    .sort((a, b) => b.dev.developmentScore - a.dev.developmentScore);

  const maxDevScore = Math.max(
    100,
    ownedTerritoryDevRows[0]?.dev.developmentScore ?? 100
  );

  const hasBatchActions = Boolean(
    onBatchAssimilate ||
      onBatchStabilityFestival ||
      onBatchBorderMobilization
  );

  const bannerConfig =
    activeTab === "BUDGET"
      ? {
          artKey: "TREASURY" as const,
          branch: "ECONOMY" as const,
          title: is1440 ? "Hazine-i Hümâyûn" : "Ulusal Hazine",
          subtitle: `${Math.floor(playerNation.treasury).toLocaleString("tr-TR")} A · Net ${
            playerEconomy.netDailyGold >= 0
              ? `+${playerEconomy.netDailyGold}`
              : playerEconomy.netDailyGold
          } A/g`,
          icon: "gold" as AoH3GlyphName,
        }
      : activeTab === "BATCH"
      ? {
          artKey: "ENGINEERING" as const,
          branch: "ADMINISTRATION" as const,
          title: "Toplu Yönetim",
          subtitle: `${ownedTerritories.length} Eyalet · ${nonCorePendingCount} Asimilasyon`,
          icon: "hammer" as AoH3GlyphName,
        }
      : {
          artKey: "TRADE" as const,
          branch: "ECONOMY" as const,
          title: is1440 ? "Şehirler & Ticaret" : "Şehirler & Koridorlar",
          subtitle: `${tradeDetails.controlledStraits.length} Boğaz · +${playerEconomy.caravanTradeIncome} A/g`,
          icon: "anchor" as AoH3GlyphName,
        };

  return (
    <div className="space-y-2.5">
      {/* AoH3 Illustrated Oil-Painting Header Banner */}
      <AoH3MenuBanner
        artKey={bannerConfig.artKey}
        branch={bannerConfig.branch}
        title={bannerConfig.title}
        subtitle={bannerConfig.subtitle}
        icon={bannerConfig.icon}
        rightSlot={
          <div className="px-2 py-0.5 rounded-lg bg-[#14100c]/85 border border-[#caa15a]/35 font-mono-num text-[10.5px] font-bold text-[#e0b86e]">
            Enf %{playerNation.inflation.toFixed(1)}
          </div>
        }
      />

      {/* AoH3 3-Tab Economy Switcher */}
      <div className="landscape-left-sticky-tabs flex flex-col gap-1.5 pb-1.5 border-b border-[#caa15a]/25 bg-[#14100c]/98">
        <div
          role="tablist"
          aria-label="Ekonomi ve Hazine Sekmeleri"
          className="grid grid-cols-3 gap-1 bg-[#120e0a] p-1 rounded-xl border border-[#caa15a]/30 w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "BUDGET"}
            data-testid="eco-tab-budget"
            onClick={() => setActiveTab("BUDGET")}
            className={`min-h-[38px] px-1.5 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "BUDGET"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow"
                : "text-[#d8cbb5] hover:text-[#faf3e3]"
            }`}
          >
            <AoH3GlyphSvg name="gold" className="w-3.5 h-3.5 shrink-0" />
            <span>Bütçe</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "BATCH"}
            data-testid="eco-tab-batch"
            onClick={() => setActiveTab("BATCH")}
            className={`min-h-[38px] px-1.5 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "BATCH"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow"
                : "text-[#d8cbb5] hover:text-[#faf3e3]"
            }`}
          >
            <AoH3GlyphSvg name="hammer" className="w-3.5 h-3.5 shrink-0" />
            <span>Toplu İşlem</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "CITIES"}
            data-testid="eco-tab-cities"
            onClick={() => setActiveTab("CITIES")}
            className={`min-h-[38px] px-1.5 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "CITIES"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow"
                : "text-[#d8cbb5] hover:text-[#faf3e3]"
            }`}
          >
            <AoH3GlyphSvg name="anchor" className="w-3.5 h-3.5 shrink-0" />
            <span>Şehirler</span>
          </button>
        </div>

        {/* Compact Treasury Telemetry */}
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-num text-[#c5b79e]">
          <span>
            Hazine{" "}
            <strong className="text-[#e0b86e]">
              {Math.floor(playerNation.treasury).toLocaleString("tr-TR")} A
            </strong>
          </span>
          <span>
            Net{" "}
            <strong
              className={
                playerEconomy.netDailyGold >= 0
                  ? "text-emerald-400"
                  : "text-rose-400"
              }
            >
              {playerEconomy.netDailyGold >= 0
                ? `+${playerEconomy.netDailyGold}`
                : playerEconomy.netDailyGold}{" "}
              A/g
            </strong>
          </span>
        </div>
      </div>

      {/* TAB 1: BÜTÇE (Single-Column for 396px Left Panel) */}
      {activeTab === "BUDGET" && (
        <div className="space-y-3">
          {/* Income & Expense Breakdown */}
          <div className="bg-[#14100c] border border-[#caa15a]/35 rounded-xl p-3 space-y-2">
            <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
              <AoH3GlyphSvg name="scroll" className="w-3.5 h-3.5 text-[#e0b86e]" />
              <span>Günlük Hazine Bilançosu</span>
            </h3>

            <div className="space-y-1 text-[11.5px]">
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#d8cbb5]">Vergi (%{playerNation.taxRate})</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  +{playerEconomy.taxIncome} A
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#d8cbb5]">Üretim &amp; Kaynak</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  +{playerEconomy.productionIncome} A
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#d8cbb5]">İç Pazar &amp; Ticaret</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  +{domesticTrade} A
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#f3ead7] flex items-center gap-1">
                  <AoH3GlyphSvg name="anchor" className="w-3 h-3 text-[#e0b86e]" />
                  <span>Boğaz Gümrükleri</span>
                </span>
                <span className="font-mono-num font-bold text-emerald-400">
                  +{playerEconomy.straitTollIncome + playerEconomy.seizedBlockadeIncome} A
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#f3ead7] flex items-center gap-1">
                  <AoH3GlyphSvg
                    name={is1440 ? "caravan" : "anchor"}
                    className="w-3 h-3 text-[#e0b86e]"
                  />
                  <span>{is1440 ? "Kervan Geliri" : "Deniz Lojistiği"}</span>
                </span>
                <span className="font-mono-num font-bold text-emerald-400">
                  +{playerEconomy.caravanTradeIncome} A
                </span>
              </div>
              {playerEconomy.vassalIncome > 0 && (
                <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                  <span className="text-[#d8cbb5]">Vasal Haracı</span>
                  <span className="font-mono-num font-bold text-emerald-400">
                    +{playerEconomy.vassalIncome} A
                  </span>
                </div>
              )}
              {playerEconomy.vassalTributeOut > 0 && (
                <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                  <span className="text-[#d8cbb5]">Üst Devlet Haracı</span>
                  <span className="font-mono-num font-bold text-rose-400">
                    -{playerEconomy.vassalTributeOut} A
                  </span>
                </div>
              )}
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#d8cbb5]">
                  Ordu Bakımı ({formatTroopsShort(playerEconomy.totalGarrison)})
                </span>
                <span className="font-mono-num font-bold text-rose-400">
                  -{playerEconomy.militaryUpkeep} A
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#d8cbb5]">
                  Enflasyon (%{playerNation.inflation.toFixed(1)})
                </span>
                <span className="font-mono-num font-bold text-rose-400">
                  -{playerEconomy.inflationPenalty} A
                </span>
              </div>

              <div className="flex justify-between pt-1.5 text-xs font-bold">
                <span className="text-[#f3ead7]">Net Bütçe</span>
                <span
                  className={`font-mono-num ${
                    playerEconomy.netDailyGold >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {playerEconomy.netDailyGold >= 0
                    ? `+${playerEconomy.netDailyGold}`
                    : playerEconomy.netDailyGold}{" "}
                  A/g
                </span>
              </div>
            </div>

            {/* Monetary Actions */}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={onCentralBankIntervention}
                className="min-h-[42px] px-2 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[11px] font-bold flex flex-col items-center justify-center transition-colors cursor-pointer"
              >
                <span>{is1440 ? "Sikke Tashihi" : "Enflasyon Düşür"}</span>
                <span className="text-[9.5px] font-mono-num text-emerald-400">
                  800A · -%2.5 Enf
                </span>
              </button>
              <button
                type="button"
                onClick={onIssueWarBonds}
                className="min-h-[42px] px-2 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[11px] font-bold flex flex-col items-center justify-center transition-colors cursor-pointer"
              >
                <span>{is1440 ? "Sefer Akçesi" : "Devlet Tahvili"}</span>
                <span className="text-[9.5px] font-mono-num text-[#e0b86e]">
                  +850A · +%4.5 Enf
                </span>
              </button>
            </div>
          </div>

          {/* AoH3 Economy & Tax Efficiency Investment Section */}
          {(onInvestInProvinceEconomy || onUpgradeNationalTaxInfrastructure) && (() => {
            const availLegacy = getNationLegacyPoints(playerNation);
            const focusProvince =
              selectedTerritory &&
              selectedTerritory.ownerId === playerNation.id &&
              !selectedTerritory.isOccupied
                ? selectedTerritory
                : ownedTerritories
                    .filter((t) => !t.isOccupied)
                    .sort(
                      (a, b) =>
                        Number(b.isCapital) - Number(a.isCapital) ||
                        b.baseGdp - a.baseGdp
                    )[0];
            const provInvest = focusProvince
              ? computeInvestInProvinceEconomyCost(focusProvince, playerNation)
              : null;
            const canInvestProv = Boolean(
              onInvestInProvinceEconomy &&
                provInvest &&
                provInvest.currentInvested < provInvest.maxCap &&
                playerNation.treasury >= provInvest.goldCost &&
                availLegacy >= provInvest.legacyCost
            );
            const taxInfra = computeNationalTaxInfrastructureCost(playerNation);
            const canInvestTax = Boolean(
              onUpgradeNationalTaxInfrastructure &&
                taxInfra.currentTier < taxInfra.maxTier &&
                playerNation.treasury >= taxInfra.goldCost &&
                availLegacy >= taxInfra.legacyCost
            );

            return (
              <div
                data-testid="aoh3-economy-investment-section"
                className="bg-[#14100c] border border-[#caa15a]/40 rounded-xl p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
                    <AoH3GlyphSvg
                      name="gold"
                      className="w-3.5 h-3.5 text-[#e0b86e]"
                    />
                    <span>Kalkınma &amp; Ekonomi Yatırımı (AoH3)</span>
                  </h3>
                  <span className="font-mono-num text-[10.5px] font-bold text-[#e0b86e]">
                    {availLegacy.toFixed(1)} Miras
                  </span>
                </div>

                {focusProvince && provInvest && onInvestInProvinceEconomy && (
                  <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#f3ead7] truncate">
                        Ekonomiye Yatırım: {cleanProvinceName(focusProvince.name)}
                      </span>
                      <span className="font-mono-num text-[10px] text-[#e0b86e] shrink-0">
                        Tavan {provInvest.currentInvested}/{provInvest.maxCap}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (provInvest.currentInvested /
                                Math.max(1, provInvest.maxCap)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-[#b8a990]">
                        Nüfusa bağlı üretim artışı:{" "}
                        <strong className="text-emerald-400">
                          +{provInvest.gainGdp} GSYİH
                        </strong>
                      </span>
                      <button
                        type="button"
                        data-testid="aoh3-invest-province-economy-btn"
                        disabled={!canInvestProv}
                        onClick={() => onInvestInProvinceEconomy(focusProvince.id)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[10.5px] font-bold font-mono-num border transition-colors shrink-0 ${
                          provInvest.currentInvested >= provInvest.maxCap
                            ? "bg-[#1a140e] border-[#e0b86e]/35 text-[#e0b86e] cursor-default"
                            : canInvestProv
                            ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] shadow cursor-pointer hover:brightness-105"
                            : "bg-[#120e0a] border-[#caa15a]/20 text-[#7c6f5c] cursor-not-allowed"
                        }`}
                      >
                        {provInvest.currentInvested >= provInvest.maxCap
                          ? "Tavan Doldu"
                          : `${provInvest.goldCost}A · ${provInvest.legacyCost}M`}
                      </button>
                    </div>
                  </div>
                )}

                {onUpgradeNationalTaxInfrastructure && (
                  <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[11px] font-bold text-[#f3ead7]">
                        Vergi Verimini Artır ({taxInfra.currentTier}/{taxInfra.maxTier})
                      </div>
                      <div className="text-[10px] text-[#b8a990] font-mono-num">
                        Kalıcı <span className="text-emerald-400 font-bold">+%2,5 Vergi</span> &amp;{" "}
                        <span className="text-[#e0b86e] font-bold">+%2 Üretim</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="aoh3-invest-tax-efficiency-btn"
                      disabled={!canInvestTax}
                      onClick={onUpgradeNationalTaxInfrastructure}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[10.5px] font-bold font-mono-num border transition-colors shrink-0 ${
                        taxInfra.currentTier >= taxInfra.maxTier
                          ? "bg-[#1a140e] border-[#e0b86e]/35 text-[#e0b86e] cursor-default"
                          : canInvestTax
                          ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] shadow cursor-pointer hover:brightness-105"
                          : "bg-[#120e0a] border-[#caa15a]/20 text-[#7c6f5c] cursor-not-allowed"
                      }`}
                    >
                      {taxInfra.currentTier >= taxInfra.maxTier
                        ? "Azami (10/10)"
                        : `${taxInfra.goldCost}A · ${taxInfra.legacyCost}M`}
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Tax & Budget Sliders */}
          <div className="bg-[#14100c] border border-[#caa15a]/35 rounded-xl p-3 space-y-2.5">
            <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
              <AoH3GlyphSvg name="scale" className="w-3.5 h-3.5 text-[#e0b86e]" />
              <span>Vergi &amp; Harcama Oranları</span>
            </h3>

            <div className="p-2 rounded-xl bg-[#1b1510] border border-[#caa15a]/30 space-y-1">
              <div className="flex justify-between text-[11.5px]">
                <span className="text-[#f3ead7] font-semibold">
                  Ulusal Vergi Oranı
                </span>
                <span className="font-mono-num font-bold text-[#e0b86e]">
                  %{playerNation.taxRate}
                </span>
              </div>
              <input
                type="range"
                aria-label="Ulusal Vergi Oranı"
                min={10}
                max={60}
                value={playerNation.taxRate}
                onChange={(e) => onUpdateTaxRate(Number(e.target.value))}
                className="w-full h-5 accent-[#e0b86e] cursor-pointer"
              />
            </div>

            {(
              [
                {
                  key: "military",
                  label: "Askerî Harcama",
                  icon: "sword" as AoH3GlyphName,
                },
                {
                  key: "economy",
                  label: "Sanayi Yatırımı",
                  icon: "hammer" as AoH3GlyphName,
                },
                {
                  key: "research",
                  label: "Bilim & Araştırma",
                  icon: "science" as AoH3GlyphName,
                },
                {
                  key: "welfare",
                  label: "Sosyal Refah",
                  icon: "scale" as AoH3GlyphName,
                },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="p-2 rounded-xl bg-[#1b1510] border border-[#caa15a]/25 space-y-1"
              >
                <div className="flex justify-between text-[11.5px]">
                  <span className="text-[#d8cbb5] font-semibold flex items-center gap-1.5">
                    <AoH3GlyphSvg
                      name={item.icon}
                      className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
                    />
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono-num font-bold text-[#e0b86e]">
                    %{playerNation.budget[item.key]}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={item.label}
                  min={10}
                  max={80}
                  value={playerNation.budget[item.key]}
                  onChange={(e) =>
                    onUpdateBudget(item.key, Number(e.target.value))
                  }
                  className="w-full h-5 accent-[#e0b86e] cursor-pointer"
                />
                {item.key === "research" && (
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-[#b8a990]">
                    <span>Aylık Araştırma:</span>
                    <span
                      className={
                        playerEconomy.researchProfile?.isCapped
                          ? "text-amber-300 font-bold"
                          : "text-emerald-400 font-bold"
                      }
                    >
                      +{playerEconomy.effectiveMonthlyResearch.toFixed(1)} / Maks{" "}
                      {playerEconomy.maxMonthlyResearchCap.toFixed(1)}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: TOPLU İŞLEM */}
      {activeTab === "BATCH" && (
        <div
          data-testid="batch-empire-management-card"
          className="bg-[#14100c] border border-[#caa15a]/40 rounded-xl p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#caa15a]/20 pb-1.5">
            <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
              <AoH3GlyphSvg name="hammer" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
              <span>Tek Tık Toplu Yönetim</span>
            </h3>
            <span className="font-mono-num text-[11px] text-[#e0b86e] font-bold shrink-0">
              {Math.floor(playerNation.treasury).toLocaleString("tr-TR")} A
            </span>
          </div>

          {hasBatchActions ? (
            <div className="space-y-2">
              {onBatchAssimilate && (
                <button
                  type="button"
                  data-testid="batch-assimilate-btn"
                  disabled={
                    nonCorePendingCount === 0 || playerNation.treasury < 180
                  }
                  onClick={onBatchAssimilate}
                  className="w-full min-h-[56px] p-2.5 rounded-xl bg-[#1b1510] hover:bg-[#241c13] border border-[#caa15a]/35 hover:border-[#e0b86e] text-left flex items-center justify-between gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#f3ead7] flex items-center gap-1.5">
                      <AoH3GlyphSvg name="globe" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                      <span>Toplu Asimilasyon</span>
                    </div>
                    <div className="text-[10.5px] font-mono-num font-bold text-emerald-400">
                      {nonCorePendingCount > 0
                        ? `${nonCorePendingCount} Şehir · 180A/Ş`
                        : "Tümü Öz Vatan"}
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-[#14100c] border border-[#caa15a]/35 font-mono-num text-[11px] font-extrabold text-[#e0b86e] shrink-0">
                    {nonCorePendingCount > 0
                      ? `${(nonCorePendingCount * 180).toLocaleString("tr-TR")}A`
                      : "Tamam"}
                  </span>
                </button>
              )}

              {onBatchStabilityFestival && (
                <button
                  type="button"
                  data-testid="batch-festival-btn"
                  disabled={restlessCount === 0 || playerNation.treasury < 140}
                  onClick={onBatchStabilityFestival}
                  className="w-full min-h-[56px] p-2.5 rounded-xl bg-[#1b1510] hover:bg-[#241c13] border border-[#caa15a]/35 hover:border-[#e0b86e] text-left flex items-center justify-between gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#f3ead7] flex items-center gap-1.5">
                      <AoH3GlyphSvg name="festival" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                      <span>Toplu Şenlik</span>
                    </div>
                    <div className="text-[10.5px] font-mono-num font-bold text-emerald-400">
                      {restlessCount > 0
                        ? `${restlessCount} Huzursuz · -%15 İsyan`
                        : "Asayiş Yerinde"}
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-[#14100c] border border-[#caa15a]/35 font-mono-num text-[11px] font-extrabold text-[#e0b86e] shrink-0">
                    {restlessCount > 0
                      ? `${(restlessCount * 140).toLocaleString("tr-TR")}A`
                      : "Tamam"}
                  </span>
                </button>
              )}

              {onBatchBorderMobilization && (
                <button
                  type="button"
                  data-testid="batch-border-mob-btn"
                  disabled={
                    borderCityCount === 0 ||
                    playerNation.treasury < borderMobUnitGold ||
                    playerNation.manpower < 1000
                  }
                  onClick={onBatchBorderMobilization}
                  className="w-full min-h-[56px] p-2.5 rounded-xl bg-[#1b1510] hover:bg-[#241c13] border border-[#caa15a]/35 hover:border-[#e0b86e] text-left flex items-center justify-between gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#f3ead7] flex items-center gap-1.5">
                      <AoH3GlyphSvg name="shield" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                      <span>Sınır Seferberliği</span>
                    </div>
                    <div className="text-[10.5px] font-mono-num font-bold text-emerald-400">
                      {borderCityCount > 0
                        ? `${borderCityCount} Sınır · +1B Garnizon/Ş`
                        : "Sınır Yok"}
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-[#14100c] border border-[#caa15a]/35 font-mono-num text-[11px] font-extrabold text-[#e0b86e] shrink-0">
                    {borderMobUnitGold}A/Ş
                  </span>
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* TAB 3: ŞEHİRLER & BOĞAZLAR (One-Click Gold Invest Button per City) */}
      {activeTab === "CITIES" && (
        <div className="space-y-3">
          {/* City Economy & One-Click Investment List */}
          <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-xl overflow-hidden">
            <div className="px-3 py-2 border-b border-[#caa15a]/25 flex items-center justify-between gap-2 bg-[#1a140f]">
              <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
                <AoH3GlyphSvg name="gold" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                <span>Eyalet Ekonomi Yatırımı</span>
              </h3>
              <span className="font-mono-num text-[11px] text-[#e0b86e] font-bold">
                {ownedTerritoryDevRows.length} Şehir
              </span>
            </div>

            <div className="divide-y divide-[#caa15a]/15 lg:max-h-[300px] lg:overflow-y-auto">
              {ownedTerritoryDevRows.map(
                ({ territory: t, resMeta, dev, quickInvest }) => {
                  const fillPct = Math.max(
                    8,
                    Math.min(
                      100,
                      Math.round((dev.developmentScore / maxDevScore) * 100)
                    )
                  );
                  const canAffordInvest = Boolean(
                    quickInvest &&
                      !quickInvest.isQueued &&
                      playerNation.treasury >= quickInvest.cost &&
                      getNationLegacyPoints(playerNation) >= quickInvest.legacyCost
                  );

                  return (
                    <div
                      key={t.id}
                      className="px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-[#1e1812] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTerritory(t.id)}
                        className="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="min-w-0 flex items-center gap-1">
                            {t.isCapital && (
                              <AoH3GlyphSvg
                                name="star"
                                className="w-3 h-3 text-[#e0b86e] shrink-0"
                              />
                            )}
                            <span className="text-xs font-bold text-[#f3ead7] truncate">
                              {cleanProvinceName(t.name)}
                            </span>
                          </div>
                          <span className="font-mono-num text-[11px] font-bold text-emerald-400 shrink-0">
                            +{dev.effectiveDailyGdp}A/g
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 text-[10px] text-[#b8a990] shrink-0">
                            <ResourceSvg
                              resource={t.resource}
                              className="w-3 h-3 text-[#e0b86e]"
                            />
                            <span className="truncate max-w-[66px]">
                              {resMeta.name}
                            </span>
                          </div>
                          <div className="relative flex-1 h-3.5 rounded bg-[#0d0a07] border border-[#caa15a]/30 overflow-hidden flex items-center px-1">
                            <div
                              className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]"
                              style={{ width: `${fillPct}%` }}
                            />
                            <span className="relative z-10 font-mono-num text-[9px] font-extrabold text-[#faf3e3] drop-shadow">
                              Gelişim {dev.developmentScore}
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Right-side One-Click Gold Investment CTA */}
                      {quickInvest ? (
                        <button
                          type="button"
                          data-testid={`eco-city-invest-${t.id}`}
                          disabled={!canAffordInvest}
                          onClick={() =>
                            onUpgradeBuilding(t.id, quickInvest.building)
                          }
                          title={`${quickInvest.label} inşa et (+${quickInvest.dailyGain}A/g)`}
                          className={`min-h-[38px] min-w-[74px] px-2 py-1 rounded-lg border font-mono-num text-center flex flex-col items-center justify-center shrink-0 transition-colors ${
                            quickInvest.isQueued
                              ? "bg-[#1a150f] border-amber-400/40 text-amber-300 cursor-default"
                              : canAffordInvest
                              ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] font-black shadow cursor-pointer hover:brightness-105"
                              : "bg-[#16120e] border-[#caa15a]/25 text-[#8a7d68] cursor-not-allowed"
                          }`}
                        >
                          <span className="text-[11px] font-extrabold leading-tight">
                            {quickInvest.isQueued
                              ? "İnşa"
                              : quickInvest.legacyCost > 0
                              ? `${quickInvest.cost}A·${quickInvest.legacyCost}M`
                              : `${quickInvest.cost}A`}
                          </span>
                          <span
                            className={`text-[9px] font-bold leading-tight ${
                              quickInvest.isQueued
                                ? "text-amber-300"
                                : canAffordInvest
                                ? "text-[#14100c]/85"
                                : "text-emerald-400/70"
                            }`}
                          >
                            +{quickInvest.dailyGain}A/g
                          </span>
                        </button>
                      ) : (
                        <span className="px-2 py-1 rounded-lg bg-[#16120e] border border-emerald-500/35 text-[10px] font-bold text-emerald-400 shrink-0">
                          Maks
                        </span>
                      )}
                    </div>
                  );
                }
              )}
            </div>
          </div>

          {/* Strategic Straits & Trade Corridors */}
          <div className="bg-[#14100c] border border-[#caa15a]/35 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#caa15a]/20 pb-2">
              <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
                <AoH3GlyphSvg name="anchor" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                <span>Boğazlar &amp; Hatlar</span>
              </h3>

              {onRaidEnemyTradeRoutes && (
                <button
                  type="button"
                  disabled={!canRaidTrade}
                  onClick={onRaidEnemyTradeRoutes}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 border transition-colors cursor-pointer ${
                    canRaidTrade
                      ? "bg-rose-950/60 hover:bg-rose-900/70 border-rose-500/60 text-rose-100"
                      : "bg-[#120e0a] border-[#caa15a]/20 text-[#6e624f] cursor-not-allowed"
                  }`}
                >
                  <AoH3GlyphSvg name="sword" className="w-3 h-3 text-rose-400 shrink-0" />
                  <span>{is1440 ? "Kervan Akını" : "Konvoy Vur"}</span>
                </button>
              )}
            </div>

            {/* Straits */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#d8cbb5] flex items-center justify-between">
                <span>Boğaz Gümrükleri</span>
                <span className="font-mono-num text-emerald-400">
                  {tradeDetails.controlledStraits.length} Hakimiyet
                </span>
              </div>
              <div className="space-y-1 max-h-[160px] overflow-y-auto pr-0.5">
                {allWorldStraits.map((st) => {
                  const myShare = st.ownerTollShares[playerNation.id] || 0;
                  const domNation = st.dominantOwnerId
                    ? nations[st.dominantOwnerId]
                    : null;
                  const firstShoreId = st.activeShoreIds[0];

                  return (
                    <div
                      key={st.def.id}
                      className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px] ${
                        myShare > 0
                          ? "bg-[#211910] border-[#e0b86e]/65"
                          : st.isContestedByWar
                          ? "bg-rose-950/25 border-rose-500/45"
                          : "bg-[#1b1510] border-[#caa15a]/25"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[#f3ead7] truncate">
                          {st.def.name}
                        </div>
                        <div className="text-[10px] font-mono-num text-[#b8a990] truncate">
                          {domNation ? cleanNationName(domNation.name) : "Paylaşımlı"} ·{" "}
                          <span className="text-emerald-400 font-bold">
                            +{myShare > 0 ? myShare : st.totalDailyToll}A/g
                          </span>
                        </div>
                      </div>

                      {firstShoreId && (
                        <button
                          type="button"
                          onClick={() => onSelectTerritory(firstShoreId)}
                          aria-label={`${st.def.name} boğazına odaklan`}
                          className="min-h-[32px] px-2 py-1 rounded-lg bg-[#241c14] hover:bg-[#31261b] border border-[#caa15a]/35 text-[10.5px] font-semibold text-[#e0b86e] flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <MapPin className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Corridors */}
            {tradeDetails.activeCorridors.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-[#caa15a]/15">
                <div className="text-[11px] font-bold text-[#d8cbb5] flex items-center justify-between">
                  <span>{is1440 ? "Kervan Hatları" : "Küresel Koridorlar"}</span>
                  <span className="font-mono-num text-emerald-400">
                    +{playerEconomy.caravanTradeIncome} A/g
                  </span>
                </div>
                <div className="space-y-1 max-h-[140px] overflow-y-auto pr-0.5">
                  {tradeDetails.activeCorridors.map((corr) => (
                    <div
                      key={corr.corridorId}
                      className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px] ${
                        corr.isBlockadedByEnemy
                          ? "bg-rose-950/25 border-rose-500/50"
                          : "bg-[#1b1510] border-[#caa15a]/25"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#f3ead7] truncate">
                          {corr.name}
                        </div>
                        <div className="text-[10px] font-mono-num text-[#b8a990]">
                          Kavşak {corr.ownedHubCount}/{corr.totalHubCount} ·{" "}
                          {corr.isBlockadedByEnemy ? (
                            <span className="text-rose-300 font-semibold">
                              Ablukada
                            </span>
                          ) : (
                            <span className="text-emerald-400 font-semibold">
                              Açık
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="font-mono-num font-bold text-emerald-400 shrink-0">
                        +{corr.dailyIncome}A/g
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
