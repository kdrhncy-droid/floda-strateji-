import React, { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { CommandDrawersProps } from "./drawerTypes";
import { EconomyLoanCard } from "./EconomyLoanCard";
import { EconomyEnergyCard } from "./EconomyEnergyCard";
import { ProvinceEconomyInvestCard } from "./economy/ProvinceEconomyInvestCard";
import { ProvinceEconomyCitiesList } from "./economy/ProvinceEconomyCitiesList";
import { StraitPolicySection } from "./economy/StraitPolicySection";
import { RESOURCE_INFO } from "../../data/world2026Data";
import {
  calculateProvinceDevelopment,
  computeNationEconomySummary,
} from "../../engine/simulationEngine";
import { estimateProvinceEconomyInvestmentRoi } from "../../engine/core/economyInvestmentRoi";
import {
  computeNationalTaxInfrastructureCost,
  getNationLegacyPoints,
} from "../../engine/civilizationLegacyEngine";
import { evaluateActiveStraits } from "../../engine/straitsAndTradeEngine";
import { sound } from "../../utils/soundEngine";
import { formatTroopsShort } from "../../utils/formatters";
import {
  AoH3GlyphName,
  AoH3GlyphSvg,
  AoH3MenuBanner,
  ResourceIllustratedBadge,
} from "../illustrations/AoH3Illustrations";
import { AoH3PaintedEmblem } from "../common/AoH3PaintedEmblem";

type EconomyTab = "BUDGET" | "RESOURCES" | "CITIES";

export const EconomyDrawer: React.FC<CommandDrawersProps> = ({
  onSetActiveTab,
  playerNation,
  playerEconomy,
  selectedTerritory,
  territories,
  nations,
  relations,
  wars,
  onCentralBankIntervention,
  onIssueWarBonds,
  onTakeLoan,
  onRepayLoan,
  onInvestInProvinceEconomy,
  onOpenPlayerInvestments,
  onSelectTerritory,
  onDiplomaticAction,
  onSetStraitPolicy,
  onSetStraitNationAccess,
  onRequestStraitPassage,
  onRetaliateStraitBlock,
  gameMode = "EMPIRES_1440",
}) => {
  const [activeTab, setActiveTab] = useState<EconomyTab>("BUDGET");
  const is1440 =
    gameMode === "EMPIRES_1440" ||
    gameMode === "EMPIRES_1512" ||
    gameMode === "EMPIRES_1683" ||
    gameMode === "SICK_MAN_1876";
  const tradeDetails = playerEconomy.tradeDetails;
  const domesticTrade = Math.max(
    0,
    playerEconomy.tradeIncome -
      playerEconomy.straitTollIncome -
      playerEconomy.caravanTradeIncome -
      playerEconomy.seizedBlockadeIncome
  );
  const allWorldStraits = useMemo(
    () => evaluateActiveStraits(territories, wars),
    [territories, wars]
  );

  const ownedTerritories = useMemo(
    () =>
      Object.values(territories).filter(
        (t) => t && t.ownerId === playerNation.id
      ),
    [territories, playerNation.id]
  );

  const economySummary = useMemo(
    () => computeNationEconomySummary(playerNation, territories),
    [playerNation, territories]
  );

  const ownedTerritoryDevRows = useMemo(
    () =>
      ownedTerritories
        .map((t) => ({
          territory: t,
          resMeta: RESOURCE_INFO[t.resource] || RESOURCE_INFO.TAHIL,
          dev: calculateProvinceDevelopment(t, playerNation),
          econInvest: estimateProvinceEconomyInvestmentRoi(
            t,
            playerNation,
            ownedTerritories.length
          ),
        }))
        .sort((a, b) => b.dev.developmentScore - a.dev.developmentScore),
    [ownedTerritories, playerNation]
  );


  const bannerConfig =
    activeTab === "BUDGET"
      ? {
          artKey: "TREASURY" as const,
          branch: "ECONOMY" as const,
          title: is1440 ? "Hazine-i Hümâyûn" : "Ulusal Hazine & Bütçe",
          subtitle: `${Math.floor(playerNation.treasury).toLocaleString("tr-TR")} A · Net ${
            playerEconomy.netDailyGold >= 0
              ? `+${playerEconomy.netDailyGold}`
              : playerEconomy.netDailyGold
          } A/g`,
          icon: "gold" as AoH3GlyphName,
        }
      : activeTab === "RESOURCES"
      ? {
          artKey: "TRADE" as const,
          branch: "ECONOMY" as const,
          title: "Stratejik Kaynaklar & Ticaret",
          subtitle: `${economySummary.resourceSources.length} Kaynak Türü · +${playerEconomy.productionIncome + playerEconomy.tradeIncome} A/g`,
          icon: "caravan" as AoH3GlyphName,
        }
      : {
          artKey: "AGRICULTURE" as const,
          branch: "ECONOMY" as const,
          title: "Şehir Ekonomileri & Yatırım",
          subtitle: `${ownedTerritories.length} Eyalet · Toplam Ekonomi ${economySummary.totalEconomy.toLocaleString("tr-TR")}`,
          icon: "gold" as AoH3GlyphName,
        };

  return (
    <div className="space-y-2.5" data-testid="economy-drawer">
      {/* Illustrated Oil-Painting Header Banner */}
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

      {/* Focused 3-Tab Pure Economy Switcher: Bütçe · Kaynaklar · Şehirler */}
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
            aria-selected={activeTab === "RESOURCES"}
            data-testid="eco-tab-resources"
            onClick={() => setActiveTab("RESOURCES")}
            className={`min-h-[38px] px-1.5 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "RESOURCES"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow"
                : "text-[#d8cbb5] hover:text-[#faf3e3]"
            }`}
          >
            <AoH3GlyphSvg name="caravan" className="w-3.5 h-3.5 shrink-0" />
            <span>Kaynaklar</span>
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

      {/* TAB 1: BÜTÇE & HAZİNE (Pure Fiscal Balance, Monetary Policy & Economic Investment) */}
      {activeTab === "BUDGET" && (
        <div className="space-y-3">
          {/* Income & Expense Breakdown */}
          <div className="bg-[#14100c] border border-[#caa15a]/35 rounded-xl p-3 space-y-2">
            <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-2">
              <AoH3PaintedEmblem id="gold" size="xs" />
              <span>Günlük Hazine Bilançosu</span>
            </h3>

            <div className="space-y-1 text-[11.5px]">
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#d8cbb5]">Vergi Geliri</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  +{playerEconomy.taxIncome} A
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#d8cbb5]">Üretim &amp; Kaynak Geliri</span>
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
                  <span>{is1440 ? "Kervan Ticareti" : "Dış Ticaret Hatları"}</span>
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
                <span className="text-[#d8cbb5] flex items-center gap-1.5 flex-wrap">
                  <span>
                    Askerî Maaş &amp; Bakım ({formatTroopsShort(playerEconomy.totalGarrison)})
                  </span>
                  {playerEconomy.nationalSupply &&
                    playerEconomy.nationalSupply.upkeepSurchargePct > 0 && (
                      <span
                        data-testid="economy-supply-surcharge-tag"
                        className={`font-mono-num text-[10px] font-extrabold ${
                          playerEconomy.nationalSupply.status === "CRITICAL"
                            ? "text-rose-400"
                            : "text-amber-300"
                        }`}
                      >
                        (+%{playerEconomy.nationalSupply.upkeepSurchargePct} İkmal Aşımı)
                      </span>
                    )}
                </span>
                <span className="font-mono-num font-bold text-rose-400 shrink-0">
                  -{playerEconomy.militaryUpkeep} A
                </span>
              </div>
              {/* v1.7.0 Gerçekçi Giderler: her bina seviyesi ve her eyalet günlük bakım/yönetim maliyeti çıkarır */}
              <div
                className="flex justify-between py-1 border-b border-[#caa15a]/15"
                data-testid="economy-building-maintenance-row"
                title="Kale, yol, okul, liman, kışla… her bina seviyesi günlük bakım ister; adliye ve başkent sarayı maliyeti düşürür."
              >
                <span className="text-[#d8cbb5]">Bina &amp; Altyapı Bakımı</span>
                <span className="font-mono-num font-bold text-rose-400">
                  -{playerEconomy.buildingMaintenanceUpkeep} A
                </span>
              </div>
              <div
                className="flex justify-between py-1 border-b border-[#caa15a]/15"
                data-testid="economy-governance-row"
                title="Doğrudan yönetilen 12 eyaletin ötesindeki her eyalet için valilik, vergi memuru ve ulak gideri."
              >
                <span className="text-[#d8cbb5]">Eyalet Yönetim Gideri</span>
                <span className="font-mono-num font-bold text-rose-400">
                  -{playerEconomy.governanceUpkeep} A
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
                <span className="text-[#d8cbb5]">
                  Enflasyon Kaybı (%{playerNation.inflation.toFixed(1)})
                </span>
                <span className="font-mono-num font-bold text-rose-400">
                  -{playerEconomy.inflationPenalty} A
                </span>
              </div>

              <div className="flex justify-between pt-1.5 text-xs font-bold">
                <span className="text-[#f3ead7]">Günlük Net Bütçe</span>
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

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button type="button" onClick={onCentralBankIntervention} className="min-h-[42px] px-2 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[11px] font-bold flex flex-col items-center justify-center transition-colors cursor-pointer">
                <span>{is1440 ? "Sikke Tashihi" : "Enflasyon Düşür"}</span>
                <span className="text-[9.5px] font-mono-num text-emerald-400">800A · -%2.5 Enf</span>
              </button>
              <button type="button" onClick={onIssueWarBonds} className="min-h-[42px] px-2 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[11px] font-bold flex flex-col items-center justify-center transition-colors cursor-pointer">
                <span>{is1440 ? "Hazine Tahvili" : "Devlet Tahvili"}</span>
                <span className="text-[9.5px] font-mono-num text-[#e0b86e]">+850A · +%4.5 Enf</span>
              </button>
            </div>
            <EconomyLoanCard
              nation={playerNation}
              dailyGrossIncome={playerEconomy.taxIncome + playerEconomy.productionIncome + playerEconomy.tradeIncome + playerEconomy.vassalIncome}
              onTakeLoan={onTakeLoan}
              onRepayLoan={onRepayLoan}
            />
          </div>
          <EconomyEnergyCard
            energyProfile={playerEconomy.energyProfile}
            playerNation={playerNation}
            ownedTerritories={ownedTerritories}
            gameMode={gameMode}
            onOpenConstruction={onSetActiveTab ? () => onSetActiveTab("CONSTRUCTION") : undefined}
          />

          {/* Province Economy Investment + Permanent Fiscal Infrastructure */}
          {(onInvestInProvinceEconomy || onOpenPlayerInvestments) &&
            (() => {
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
              const taxInfra = computeNationalTaxInfrastructureCost(playerNation);

              return (
                <div
                  data-testid="aoh3-economy-investment-section"
                  className="bg-[#14100c] border border-[#caa15a]/40 rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
                      <AoH3PaintedEmblem id="eco_invest" size="2xs" fallback={<AoH3GlyphSvg name="gold" className="w-3.5 h-3.5 text-[#e0b86e]" />} />
                      <span>Kalkınma &amp; Ekonomi Yatırımı</span>
                    </h3>
                    <span className="font-mono-num text-[10.5px] font-bold text-[#e0b86e]">
                      {availLegacy.toFixed(1)} Miras
                    </span>
                  </div>

                  {focusProvince && onInvestInProvinceEconomy && (
                    <ProvinceEconomyInvestCard
                      territory={focusProvince}
                      playerNation={playerNation}
                      territories={territories}
                      onInvestInProvinceEconomy={onInvestInProvinceEconomy}
                      dataTestId="aoh3-invest-province-economy-btn"
                      compact
                    />
                  )}

                  {onOpenPlayerInvestments && (
                    <button
                      type="button"
                      data-testid="eco-open-permanent-investments-btn"
                      onClick={() => {
                        sound.playClick();
                        onOpenPlayerInvestments();
                      }}
                      className="w-full rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/35 hover:border-[#e0b86e] p-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AoH3PaintedEmblem id="bank_vault" size="xs" />
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[11px] font-bold text-[#f3ead7] flex items-center gap-1.5">
                            <AoH3GlyphSvg name="fortress" className="w-3 h-3 text-[#e0b86e] shrink-0" />
                            <span>Vergi &amp; Ekonomi Yatırım Merkezi</span>
                          </div>
                          <div className="text-[10px] text-[#b8a990] font-mono-num">
                            Vergi Altyapısı ({taxInfra.currentTier}/{taxInfra.maxTier}) · Başkent Kalkınması
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#e0b86e] shrink-0" />
                    </button>
                  )}
                </div>
              );
            })()}
        </div>
      )}

      {/* TAB 2: STRATEJİK KAYNAKLAR & TİCARET HATLARI */}
      {activeTab === "RESOURCES" && (
        <div className="space-y-3" data-testid="eco-resources-panel">
          <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#caa15a]/20 pb-1.5">
              <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
                <AoH3GlyphSvg name="caravan" className="w-3.5 h-3.5 text-[#e0b86e]" />
                <span>Üretilen Doğal Kaynaklar</span>
              </h3>
              <span className="font-mono-num text-[10.5px] font-bold text-[#e0b86e]">
                {economySummary.resourceSources.length} Çeşit
              </span>
            </div>

            {economySummary.resourceSources.length === 0 ? (
              <p className="text-xs text-[#9b8d77] py-2 text-center">
                Henüz aktif kaynak üretimi bulunmuyor.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                {economySummary.resourceSources.map((src) => {
                  const resMeta = RESOURCE_INFO[src.resource] || RESOURCE_INFO.TAHIL;
                  return (
                    <div
                      key={src.resource}
                      data-testid={`eco-resource-row-${src.resource}`}
                      className="rounded-xl bg-[#19140f] border border-[#caa15a]/25 p-2 flex items-center gap-2.5"
                    >
                      <ResourceIllustratedBadge
                        resource={src.resource}
                        color={resMeta.color}
                        sizeClass="w-10 h-10 rounded-lg"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-[#faf3e3] truncate">
                            {resMeta.name}
                          </span>
                          <span className="font-mono-num text-[10.5px] font-extrabold text-[#e0b86e] shrink-0">
                            {src.provinceCount} Şehir · %{src.sharePct}
                          </span>
                        </div>
                        <div className="text-[10px] text-emerald-400/95 truncate">
                          {resMeta.bonusText}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Trade Straits & Commercial Corridors (Pure Economic View) */}
          <div className="bg-[#14100c] border border-[#caa15a]/35 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#caa15a]/20 pb-2">
              <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-2">
                <AoH3PaintedEmblem id="strait_customs" size="sm" />
                <div>
                  <div>Ticaret Boğazları &amp; Gümrükler</div>
                  <div className="text-[9.5px] font-sans font-normal text-[#b8a990]">
                    Geçiş izni, donanma harcı &amp; ticaret hatları
                  </div>
                </div>
              </h3>
              <span className="font-mono-num text-[11px] font-bold text-emerald-400 shrink-0">
                +{playerEconomy.straitTollIncome + playerEconomy.caravanTradeIncome} A/g
              </span>
            </div>

            <StraitPolicySection
              allWorldStraits={allWorldStraits}
              playerNationId={playerNation.id}
              nations={nations}
              relations={relations}
              wars={wars}
              onSelectTerritory={onSelectTerritory}
              onSetStraitPolicy={onSetStraitPolicy}
              onSetStraitNationAccess={onSetStraitNationAccess}
              onRequestStraitPassage={onRequestStraitPassage}
              onRetaliateStraitBlock={onRetaliateStraitBlock}
              onDiplomaticAction={onDiplomaticAction}
            />

            {tradeDetails.activeCorridors.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-[#caa15a]/15">
                <div className="text-[11px] font-bold text-[#d8cbb5] flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <AoH3GlyphSvg name={is1440 ? "caravan" : "globe"} className="w-3.5 h-3.5 text-[#e0b86e]" />
                    <span>{is1440 ? "Kervan Hatları" : "Küresel Ticaret Koridorları"}</span>
                  </span>
                  <span className="font-mono-num text-emerald-400">
                    +{playerEconomy.caravanTradeIncome} A/g
                  </span>
                </div>
                <div className="space-y-1 max-h-[130px] overflow-y-auto pr-0.5">
                  {tradeDetails.activeCorridors.map((corr) => (
                    <div
                      key={corr.corridorId}
                      className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px] ${
                        corr.isBlockadedByEnemy
                          ? "bg-rose-950/25 border-rose-500/50"
                          : "bg-[#1b1510] border-[#caa15a]/25"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AoH3GlyphSvg
                          name={corr.isBlockadedByEnemy ? "ban" : is1440 ? "caravan" : "anchor"}
                          className={`w-3.5 h-3.5 shrink-0 ${
                            corr.isBlockadedByEnemy ? "text-rose-400" : "text-[#e0b86e]"
                          }`}
                        />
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

      {activeTab === "CITIES" && (
        <ProvinceEconomyCitiesList
          rows={ownedTerritoryDevRows}
          playerNation={playerNation}
          onSelectTerritory={onSelectTerritory}
          onInvestInProvinceEconomy={onInvestInProvinceEconomy}
          onSetActiveTab={onSetActiveTab}
        />
      )}
    </div>
  );
};
