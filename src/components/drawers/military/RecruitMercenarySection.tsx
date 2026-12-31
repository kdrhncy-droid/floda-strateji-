import React, { useEffect, useMemo, useState } from "react";
import {
  ActiveWar, DiplomaticRelation, GameModeId, Nation, Territory, UnitType,
} from "../../../types/game";
import {
  NationEconomyBreakdown,
} from "../../../engine/simulationEngine";
import {
  computeProvinceSupplyContribution,
  getFoodResourceSupplyLabel,
} from "../../../engine/nationalSupplyEngine";
import { AoH3PaintedEmblem } from "../../common/AoH3PaintedEmblem";
import { NationalSupplyPoolCard } from "./NationalSupplyPoolCard";
import { ArmyModernizationCard } from "../ArmyModernizationCard";
import { getArmyGenerationInfo } from "../../../data/world2026Data";
import {
  BatchCustomUnitCounts,
  BatchRecruitScope,
  BatchRecruitUnitMode,
  calculateMercenaryGoldCostForTroops,
  getMercenaryCompanyDisplayName,
  MERCENARY_COMPANIES,
} from "../../../engine/empireAndArmyActions";
import { cleanProvinceName, formatTroopsShort } from "../../../utils/formatters";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import { UnitEraArtworkThumb } from "../UnitEraArtworkThumb";
import { BatchMobilizationCard } from "./BatchMobilizationCard";
import { BulkRecruitAndTemplatesPanel } from "./BulkRecruitAndTemplatesPanel";
import { CustomSingleRecruitList } from "./CustomSingleRecruitList";
import { ForeignMercenaryOffersList } from "./ForeignMercenaryOffersList";
import { NationIndustrialEquipmentProfile } from "../../../engine/industrialEquipmentEngine";
import { RecruitEquipmentSummaryStrip } from "./MilitaryIndustryEquipmentSection";

export interface RecruitMercenarySectionProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  territories?: Record<string, Territory>;
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  tick?: number;
  gameMode: GameModeId;
  ownedProvinces: Territory[];
  activeRecruitCity: Territory | null;
  setRecruitCityId: (id: string) => void;
  modernizedTier: number;
  activeArmyGen: ReturnType<typeof getArmyGenerationInfo>;
  capitalName?: string;
  equipmentProfile?: NationIndustrialEquipmentProfile;
  hideEquipment?: boolean;
  onOpenIndustryTab?: () => void;
  onOpenLogisticsInvestment?: () => void;
  onSelectTerritory: (territoryId: string) => void;
  onRecruitUnit: (
    territoryId: string,
    unitType: UnitType,
    amount: number,
    goldCost: number
  ) => void;
  onBatchRecruitUnits?: (
    scope: BatchRecruitScope,
    unitMode?: BatchRecruitUnitMode,
    targetTerritoryId?: string,
    regimentsPerProvince?: number,
    spawnTerritoryId?: string,
    customUnitCounts?: BatchCustomUnitCounts
  ) => void;
  onHireMercenary?: (territoryId: string, companyId: string, customTroops?: number) => void;
  onHireForeignMercenary?: (territoryId: string, sellerNationId: string, customTroops?: number) => void;
  onModernizeNationalArmy: () => void;
  focusedUnitRequest?: { unitType: UnitType; seq: number } | null;
}

function getMercenaryArtworkUnitType(companyId: string): UnitType {
  if (companyId === "merc_vanguard") return "armor";
  if (companyId === "merc_siege_corps") return "airDrone";
  return "infantry";
}

export const RecruitMercenarySection: React.FC<RecruitMercenarySectionProps> = ({
  playerNation,
  playerEconomy,
  territories = {},
  nations = {},
  relations = {},
  wars = [],
  tick = 0,
  gameMode,
  ownedProvinces,
  activeRecruitCity,
  setRecruitCityId,
  modernizedTier,
  activeArmyGen,
  capitalName = "Başkent",
  equipmentProfile,
  hideEquipment = false,
  onOpenIndustryTab,
  onOpenLogisticsInvestment,
  onSelectTerritory,
  onRecruitUnit,
  onHireMercenary,
  onHireForeignMercenary,
  onModernizeNationalArmy,
  focusedUnitRequest = null,
}) => {
  const [recruitmentTab, setRecruitmentTab] = useState<
    "REGULAR" | "BULK" | "TEMPLATES" | "MERCENARY"
  >("REGULAR");
  const [customMercTroops, setCustomMercTroops] = useState<number>(3000);

  const nationalSupply = playerEconomy.nationalSupply;

  const activeCitySupplyContribution = useMemo(() => {
    if (!activeRecruitCity) return 0;
    const isCapitalRoot =
      Boolean(nationalSupply) &&
      activeRecruitCity.id === nationalSupply?.capitalTerritoryId &&
      !nationalSupply?.capitalFallen;
    return computeProvinceSupplyContribution(activeRecruitCity, {
      isCapitalRoot,
    }).rawTotal;
  }, [activeRecruitCity, nationalSupply]);

  const barracksLvl = activeRecruitCity?.buildings?.barracks ?? 0;
  const hearthLvl = activeRecruitCity?.buildings?.armyHearth ?? 0;
  const foundryLvl = activeRecruitCity?.buildings?.artilleryFoundry ?? 0;
  const activeCityConnected =
    Boolean(activeRecruitCity) &&
    (nationalSupply
      ? nationalSupply.connectedProvinceIds.has(activeRecruitCity!.id)
      : true);
  const activeFoodLabel = getFoodResourceSupplyLabel(activeRecruitCity?.resource);

  useEffect(() => {
    if (!focusedUnitRequest) return;
    setRecruitmentTab("REGULAR");
  }, [focusedUnitRequest?.seq, focusedUnitRequest?.unitType]);

  return (
    <div className="space-y-3 recruit-section" data-testid="army-recruit-section">
      {nationalSupply && (
        <div className="recruit-supply-details"><NationalSupplyPoolCard
          supply={nationalSupply}
          logisticsTier={playerNation.logisticsInvestmentTier ?? 0}
          capitalName={capitalName}
          compact
          onOpenLogisticsInvestment={onOpenLogisticsInvestment}
        /></div>
      )}
      {activeRecruitCity && (
        <div className="space-y-2.5 recruit-main">
          {/* Top Treasury, Manpower & Regular/Mercenary Selector */}
          <div className="recruit-header rounded-2xl bg-[#17120d] border border-[#caa15a]/40 p-2 space-y-1.5 shadow-lg">
            <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[#0e0b08] border border-[#caa15a]/25 text-[10.5px] font-mono-num tabular-nums">
              <span className="text-[#e0b86e] font-extrabold inline-flex items-center gap-1">
                <AoH3PaintedEmblem id="gold" size="2xs" />
                <span>
                  {Math.round(playerNation.treasury).toLocaleString("tr-TR")} Altın
                </span>
              </span>
              <span className="text-emerald-400 font-bold inline-flex items-center gap-1">
                <AoH3GlyphSvg name="users" className="w-3.5 h-3.5 shrink-0" />
                <span>
                  İG {(playerNation.manpower / 1000).toFixed(1)}B (+
                  {playerEconomy.dailyManpower}/g)
                </span>
              </span>
            </div>

            <div className="recruit-upkeep-row px-1 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-num text-[#cbb999]">
              <span className="inline-flex items-center gap-1">
                <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
                <span>Günlük Askerî Gider: <strong className="text-rose-300">-{playerEconomy.militaryUpkeep.toLocaleString("tr-TR")} A/g</strong></span>
              </span>
              <span className="text-[#9e907a]">Nesil · {activeArmyGen.generationLabel}</span>
            </div>
            {!hideEquipment && equipmentProfile && (
              <RecruitEquipmentSummaryStrip profile={equipmentProfile} gameMode={gameMode} onOpenIndustryTab={onOpenIndustryTab} />
            )}

            {/* Regular / Bulk (-/+) / Templates / Mercenary Toggle */}
            <div className="grid grid-cols-4 gap-1 p-0.5 rounded-xl bg-[#0e0b08] border border-[#caa15a]/30">
              {([
                { id: "REGULAR" as const, label: "Tekil", testId: "recruit-tab-regular" },
                { id: "BULK" as const, label: "Toplu (-/+)", testId: "recruit-tab-bulk" },
                { id: "TEMPLATES" as const, label: "Şablonlar", testId: "recruit-tab-templates" },
                { id: "MERCENARY" as const, label: "Paralı", testId: "recruit-tab-mercenary" },
              ]).map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  data-testid={tb.testId}
                  onClick={() => setRecruitmentTab(tb.id)}
                  className={`min-h-[32px] py-1 px-1 rounded-lg text-[10.5px] font-bold flex items-center justify-center transition-colors whitespace-nowrap truncate cursor-pointer ${
                    recruitmentTab === tb.id
                      ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                      : "text-[#d8cbb5] hover:text-[#faf3e3]"
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>

            {/* Selected Gathering City & Supply Limit Bar */}
            <div className="recruit-city-panel p-1.5 rounded-xl bg-[#100d09] border border-[#caa15a]/30 space-y-1">
              <div className="flex items-center gap-1.5">
                <label htmlFor="military-recruit-city" className="sr-only">
                  Toplanma Şehri
                </label>
                <select
                  id="military-recruit-city"
                  value={activeRecruitCity.id}
                  onChange={(e) => setRecruitCityId(e.target.value)}
                  className="flex-1 min-w-0 min-h-[32px] px-2 py-0.5 rounded-lg bg-[#1b1510] border border-[#caa15a]/45 text-xs font-bold text-[#f3ead7] focus:outline-none focus:border-[#e0b86e]"
                >
                  {ownedProvinces.map((prov) => (
                    <option key={prov.id} value={prov.id}>
                      {cleanProvinceName(prov.name)} ({formatTroopsShort(prov.garrison)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onSelectTerritory(activeRecruitCity.id)}
                  title="Haritada Odaklan"
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#1d1711] hover:bg-[#292017] border border-[#caa15a]/40 text-[11px] font-bold text-[#e0b86e] flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <AoH3GlyphSvg name="pin" className="w-3.5 h-3.5 shrink-0" />
                  <span>Odak</span>
                </button>
              </div>

              <div className="recruit-city-details flex items-center justify-between gap-2 text-[10px] font-mono-num tabular-nums px-0.5">
                <span className="text-[#c5b79e] truncate">
                  {barracksLvl > 0 || hearthLvl > 0 || foundryLvl > 0
                    ? [
                        barracksLvl > 0 ? `Kışla Sv.${barracksLvl}` : null,
                        hearthLvl > 0 ? `Ocak Sv.${hearthLvl}` : null,
                        foundryLvl > 0 ? `Tophâne Sv.${foundryLvl}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : "Standart Garnizon Eğitimi"}
                  {activeFoodLabel ? ` · ${activeFoodLabel}` : ""}
                </span>
                <span
                  className={`font-extrabold shrink-0 ${
                    activeCityConnected ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {activeCityConnected
                    ? `Ulusal Katkı +${formatTroopsShort(activeCitySupplyContribution)}`
                    : "Başkent Bağı Kesik (0 Katkı)"}
                </span>
              </div>

              {Array.isArray(activeRecruitCity.recruitmentQueue) &&
                activeRecruitCity.recruitmentQueue.length > 0 && (() => {
                  const firstJob = activeRecruitCity.recruitmentQueue[0];
                  const remDays = Math.max(
                    1,
                    (firstJob.totalDays || 1) - (firstJob.progressDays || 0)
                  );
                  const totalQueued = activeRecruitCity.recruitmentQueue.reduce(
                    (acc, j) => acc + (j.troops || 0),
                    0
                  );
                  return (
                    <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[#1b1510] border border-[#caa15a]/35 text-[10px]">
                      <span className="font-bold text-[#f3ead7] truncate flex items-center gap-1">
                        <AoH3GlyphSvg
                          name="sword"
                          className="w-3 h-3 text-[#e0b86e] shrink-0"
                        />
                      <span className="truncate">
                        Eğitimde: {firstJob.label} (+{formatTroopsShort(totalQueued)})
                        {firstJob.spawnTerritoryId &&
                        firstJob.spawnTerritoryId !== activeRecruitCity.id &&
                        territories[firstJob.spawnTerritoryId]
                          ? ` → ${cleanProvinceName(territories[firstJob.spawnTerritoryId].name)}`
                          : ""}
                      </span>
                      </span>
                      <span className="font-mono-num tabular-nums font-bold text-[#e0b86e] shrink-0">
                        {remDays}g kaldı
                      </span>
                    </div>
                  );
                })()}
            </div>
          </div>

          {recruitmentTab === "BULK" || recruitmentTab === "TEMPLATES" ? (
            <BulkRecruitAndTemplatesPanel
              mode={recruitmentTab}
              playerNation={playerNation}
              gameMode={gameMode}
              activeRecruitCity={activeRecruitCity}
              ownedProvinces={ownedProvinces}
              setRecruitCityId={setRecruitCityId}
              onSwitchToBulkMode={() => setRecruitmentTab("BULK")}
              nationalSupply={nationalSupply}
            />
          ) : recruitmentTab === "REGULAR" ? (
            <CustomSingleRecruitList
              playerNation={playerNation}
              territories={territories}
              relations={relations}
              wars={wars}
              activeRecruitCity={activeRecruitCity}
              gameMode={gameMode}
            />
          ) : (
            /* Large Illustrated Mercenary Company Cards */
            <div className="space-y-2.5" data-testid="aoh3-mercenary-panel">
              <div className="p-2.5 rounded-2xl bg-[#14100c] border border-[#caa15a]/35 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#f3ead7]">
                    Paralı Asker Kiralama (Anında · 0 İG)
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCustomMercTroops((prev) => Math.max(500, prev - 500))
                      }
                      className="w-7 h-7 rounded-lg bg-[#1b1510] border border-[#caa15a]/35 text-[#e0b86e] font-bold text-xs cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={500}
                      max={100000}
                      step={500}
                      data-testid="mercenary-custom-count-input"
                      value={customMercTroops}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        if (Number.isFinite(parsed)) {
                          setCustomMercTroops(
                            Math.max(500, Math.min(100000, Math.round(parsed)))
                          );
                        }
                      }}
                      className="w-20 h-7 px-1 rounded-lg bg-[#16110d] border border-[#caa15a]/45 text-center font-mono-num tabular-nums text-[11px] font-extrabold text-[#e0b86e]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCustomMercTroops((prev) =>
                          Math.min(100000, prev + 500)
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-[#1b1510] border border-[#caa15a]/35 text-[#e0b86e] font-bold text-xs cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[1000, 2500, 5000, 10000, 20000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      data-testid={`mercenary-preset-${preset}`}
                      onClick={() => setCustomMercTroops(preset)}
                      className={`px-2 py-1 rounded-lg font-mono-num tabular-nums text-[10.5px] font-bold border cursor-pointer ${
                        customMercTroops === preset
                          ? "bg-[#e0b86e] text-[#14100c] border-[#e0b86e]"
                          : "bg-[#19130e] text-[#d8cbb5] border-[#caa15a]/30 hover:border-[#e0b86e]/60"
                      }`}
                    >
                      {formatTroopsShort(preset)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {MERCENARY_COMPANIES.map((merc) => {
                  const effectiveTroops = Math.max(500, customMercTroops);
                  const scaledGoldCost = calculateMercenaryGoldCostForTroops(
                    merc,
                    effectiveTroops,
                    playerNation.warExhaustion || 0
                  );
                  const canAffordMerc =
                    !activeRecruitCity.isOccupied &&
                    playerNation.treasury >= scaledGoldCost;
                  const title = getMercenaryCompanyDisplayName(merc, gameMode);
                  const artUnitType = getMercenaryArtworkUnitType(merc.id);

                  return (
                    <div
                      key={merc.id}
                      className="rounded-2xl bg-[#17120d] border border-[#caa15a]/35 overflow-hidden shadow-lg"
                    >
                      <div className="relative">
                        <UnitEraArtworkThumb
                          unitType={artUnitType}
                          gameMode={gameMode}
                          tier={modernizedTier}
                          alt={title}
                          className="w-full h-[96px] rounded-none border-0 border-b border-[#caa15a]/30"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#14100c] via-black/35 to-black/15 pointer-events-none"
                        />
                        <div className="absolute bottom-2 inset-x-3 pointer-events-none">
                          <h4 className="font-display text-sm font-bold text-[#faf3e3] leading-tight truncate">
                            {title}
                          </h4>
                          <p className="text-[10px] text-[#d8cbb5] truncate mt-0.5">
                            {merc.tagline}
                          </p>
                        </div>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2">
                        <div className="text-[11px] font-mono-num tabular-nums font-bold text-emerald-400">
                          +{effectiveTroops.toLocaleString("tr-TR")} Asker · Anında · 0 İG
                        </div>
                        <button
                          type="button"
                          disabled={!canAffordMerc}
                          data-testid={`hire-mercenary-${merc.id}`}
                          onClick={() => {
                            if (onHireMercenary) {
                              onHireMercenary(
                                activeRecruitCity.id,
                                merc.id,
                                effectiveTroops
                              );
                            } else {
                              onRecruitUnit(
                                activeRecruitCity.id,
                                "infantry",
                                effectiveTroops,
                                scaledGoldCost
                              );
                            }
                          }}
                          className={`min-h-[38px] px-3.5 rounded-xl text-[11px] font-extrabold font-mono-num tabular-nums shrink-0 whitespace-nowrap cursor-pointer ${
                            canAffordMerc
                              ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow"
                              : "bg-[#120e0a] text-[#6e624f] border border-[#caa15a]/20 cursor-not-allowed"
                          }`}
                        >
                          Kirala · {scaledGoldCost.toLocaleString("tr-TR")}A
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {onHireForeignMercenary && (
                <ForeignMercenaryOffersList
                  playerNation={playerNation} nations={nations} territories={territories} relations={relations}
                  wars={wars} gameMode={gameMode} tick={tick} activeRecruitCity={activeRecruitCity}
                  requestedTroops={Math.max(500, customMercTroops)} onHireForeignMercenary={onHireForeignMercenary}
                />
              )}
            </div>
          )}

          {/* Fast Batch Mobilization & Custom Multi-Unit Spawn Card */}
          <BatchMobilizationCard
            playerNation={playerNation}
            gameMode={gameMode}
            modernizedTier={modernizedTier}
            activeArmyGen={activeArmyGen}
            ownedProvinces={ownedProvinces}
            activeRecruitCity={activeRecruitCity}
            onModernizeNationalArmy={onModernizeNationalArmy}
          />
        </div>
      )}

      <ArmyModernizationCard
        playerNation={playerNation}
        totalGarrison={playerEconomy.totalGarrison}
        gameMode={gameMode}
        onModernizeNationalArmy={onModernizeNationalArmy}
      />
    </div>
  );
};
