import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Gauge,
  Lock,
  MapPin,
  Shield,
  Swords,
} from "lucide-react";
import {
  ActiveWar,
  GameModeId,
  Nation,
  Territory,
  UnitType,
} from "../../../types/game";
import {
  isAtWar,
  NationEconomyBreakdown,
} from "../../../engine/simulationEngine";
import {
  computeProvinceSupplyContribution,
  getFoodResourceSupplyLabel,
} from "../../../engine/nationalSupplyEngine";
import { AoH3PaintedEmblem } from "../../common/AoH3PaintedEmblem";
import { NationalSupplyPoolCard } from "./NationalSupplyPoolCard";
import { ArmyModernizationCard } from "../ArmyModernizationCard";
import {
  getArmyGenerationInfo,
  getTechTreeForMode,
} from "../../../data/world2026Data";
import {
  LAND_UNIT_CATALOG,
  LAND_UNIT_LINE_LABELS,
  LandUnitLine,
  getLandUnitStats,
  isLandUnitUnlocked,
} from "../../../data/landUnitCatalog";
import {
  BatchRecruitUnitMode,
  calculateMercenaryGoldCostForTroops,
  calculateRecruitGoldCost,
  calculateRecruitmentDurationDays,
  getMercenaryCompanyDisplayName,
  MERCENARY_COMPANIES,
} from "../../../engine/empireAndArmyActions";
import { cleanProvinceName, formatTroopsShort } from "../../../utils/formatters";
import {
  AoH3GlyphName,
  AoH3GlyphSvg,
} from "../../illustrations/AoH3Illustrations";
import { UnitEraArtworkThumb } from "../UnitEraArtworkThumb";

export interface RecruitMercenarySectionProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  territories?: Record<string, Territory>;
  wars?: ActiveWar[];
  tick?: number;
  gameMode: GameModeId;
  ownedProvinces: Territory[];
  activeRecruitCity: Territory | null;
  setRecruitCityId: (id: string) => void;
  modernizedTier: number;
  activeArmyGen: ReturnType<typeof getArmyGenerationInfo>;
  capitalName?: string;
  onOpenLogisticsInvestment?: () => void;
  onSelectTerritory: (territoryId: string) => void;
  onRecruitUnit: (
    territoryId: string,
    unitType: UnitType,
    amount: number,
    goldCost: number
  ) => void;
  onBatchRecruitUnits?: (
    scope: "BORDER" | "ALL" | "SINGLE_MAX",
    unitMode: BatchRecruitUnitMode,
    targetTerritoryId?: string,
    regimentsPerProvince?: number
  ) => void;
  onHireMercenary?: (
    territoryId: string,
    companyId: string,
    customTroops?: number
  ) => void;
  onModernizeNationalArmy: () => void;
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
  wars = [],
  tick: _tick = 0,
  gameMode,
  ownedProvinces,
  activeRecruitCity,
  setRecruitCityId,
  modernizedTier,
  activeArmyGen,
  capitalName = "Başkent",
  onOpenLogisticsInvestment,
  onSelectTerritory,
  onRecruitUnit,
  onBatchRecruitUnits,
  onHireMercenary,
  onModernizeNationalArmy,
}) => {
  const [recruitmentTab, setRecruitmentTab] = useState<"REGULAR" | "MERCENARY">(
    "REGULAR"
  );
  const [unitLineFilter, setUnitLineFilter] = useState<"ALL" | LandUnitLine>(
    "ALL"
  );
  const [batchUnitMode, setBatchUnitMode] =
    useState<BatchRecruitUnitMode>("MIXED");
  const [customMercTroops, setCustomMercTroops] = useState<number>(3000);

  const nationalSupply = playerEconomy.nationalSupply;

  // Compute per-province national supply contribution & adjacent enemy border threat
  const provinceThreatRows = useMemo(() => {
    return ownedProvinces
      .map((prov) => {
        const isCapitalRoot =
          Boolean(nationalSupply) &&
          prov.id === nationalSupply?.capitalTerritoryId &&
          !nationalSupply?.capitalFallen;
        const isBlockaded = Boolean(
          nationalSupply &&
            !nationalSupply.connectedProvinceIds.has(prov.id) &&
            prov.isCoastal
        );
        const supplyContrib = computeProvinceSupplyContribution(prov, {
          isCapitalRoot,
          isBlockaded,
        });
        const isConnectedToCapital = nationalSupply
          ? nationalSupply.connectedProvinceIds.has(prov.id)
          : !prov.rebelHeld && !prov.isOccupied;
        let enemyBorderTroops = 0;
        let warBorderTroops = 0;
        for (const nId of prov.neighbors) {
          const nb = territories[nId];
          if (!nb || nb.ownerId === playerNation.id) continue;
          enemyBorderTroops += nb.garrison || 0;
          if (isAtWar(wars, playerNation.id, nb.ownerId)) {
            warBorderTroops += nb.garrison || 0;
          }
        }
        return {
          prov,
          supplyContribution: supplyContrib.rawTotal,
          isConnectedToCapital,
          warBorderTroops,
          enemyBorderTroops,
          threatTroops:
            warBorderTroops > 0 ? warBorderTroops : enemyBorderTroops,
          isAtWarBorder: warBorderTroops > 0,
        };
      })
      .sort(
        (a, b) =>
          Number(b.isAtWarBorder) - Number(a.isAtWarBorder) ||
          b.threatTroops - a.threatTroops ||
          Number(b.prov.isCapital) - Number(a.prov.isCapital)
      );
  }, [ownedProvinces, playerNation.id, territories, wars, nationalSupply]);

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

  const eraTechTree = useMemo(() => getTechTreeForMode(gameMode), [gameMode]);

  // Strictly hide locked/unresearched land units until their military technology is unlocked
  const unitGroups = useMemo(() => {
    return LAND_UNIT_CATALOG.filter((def) =>
      isLandUnitUnlocked(def.id, playerNation)
    ).map((def) => {
      const stats = getLandUnitStats(def.id, modernizedTier, gameMode);
      const isUnlocked = true;
      const reqTech = def.requiredTechId
        ? eraTechTree.find((tc) => tc.id === def.requiredTechId)
        : undefined;
      const regimentSizes =
        def.line === "FRONTLINE" ? [1000, 3000, 5000] : [1000, 2500, 5000];
      const stationedCount =
        def.id === "infantry"
          ? activeRecruitCity?.units?.infantry ?? activeRecruitCity?.garrison ?? 0
          : activeRecruitCity?.units?.[def.id] ?? 0;

      return {
        line: def.line,
        groupTitle: LAND_UNIT_LINE_LABELS[def.line].title,
        roleDesc: stats.specialtySummary,
        counterBadge: stats.counterBadge,
        unitType: def.id,
        title: stats.name,
        shortName: stats.shortName,
        atk: stats.attack,
        def: stats.defense,
        spd: stats.speed.toFixed(1),
        isUnlocked,
        requiredTechName: reqTech?.shortTitle ?? reqTech?.name ?? def.requiredTechId,
        stationed: stationedCount,
        baseGold: calculateRecruitGoldCost(def.id, 1000, playerNation),
        baseDays: calculateRecruitmentDurationDays(
          1000,
          def.id,
          activeRecruitCity,
          playerNation
        ),
        regiments: regimentSizes.map((amount) => ({
          amount,
          gold: calculateRecruitGoldCost(def.id, amount, playerNation),
          days: calculateRecruitmentDurationDays(
            amount,
            def.id,
            activeRecruitCity,
            playerNation
          ),
          label: `+${formatTroopsShort(amount)}`,
        })),
      };
    });
  }, [
    modernizedTier,
    gameMode,
    playerNation,
    eraTechTree,
    activeRecruitCity,
  ]);

  const visibleUnitGroups =
    unitLineFilter === "ALL"
      ? unitGroups
      : unitGroups.filter((u) => u.line === unitLineFilter);

  const barracksLvl = activeRecruitCity?.buildings?.barracks ?? 0;
  const hearthLvl = activeRecruitCity?.buildings?.armyHearth ?? 0;
  const foundryLvl = activeRecruitCity?.buildings?.artilleryFoundry ?? 0;
  const activeCityConnected =
    Boolean(activeRecruitCity) &&
    (nationalSupply
      ? nationalSupply.connectedProvinceIds.has(activeRecruitCity!.id)
      : true);
  const activeFoodLabel = getFoodResourceSupplyLabel(activeRecruitCity?.resource);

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

            <p className="px-1 text-[10px] leading-tight text-[#cbb999]">
              Fiyat tür ve ordu nesline göre değişir. Nizami askerler insan gücü harcar; günlük toplam askerî gider: {playerEconomy.militaryUpkeep.toLocaleString("tr-TR")} altın.
            </p>

            {/* Regular vs Mercenary Toggle */}
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[#0e0b08] border border-[#caa15a]/30">
              <button
                type="button"
                data-testid="recruit-tab-regular"
                onClick={() => setRecruitmentTab("REGULAR")}
                className={`min-h-[32px] py-1 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  recruitmentTab === "REGULAR"
                    ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                    : "text-[#d8cbb5] hover:text-[#faf3e3]"
                }`}
              >
                <AoH3GlyphSvg name="shield" className="w-3.5 h-3.5 shrink-0" />
                <span>Nizamiye Ordusu</span>
              </button>
              <button
                type="button"
                data-testid="recruit-tab-mercenary"
                onClick={() => setRecruitmentTab("MERCENARY")}
                className={`min-h-[32px] py-1 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  recruitmentTab === "MERCENARY"
                    ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                    : "text-[#d8cbb5] hover:text-[#faf3e3]"
                }`}
              >
                <AoH3GlyphSvg name="gold" className="w-3.5 h-3.5 shrink-0" />
                <span>Paralı Kıtaat (0 İG)</span>
              </button>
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
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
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

          {/* Large Illustrated Unit Cards (9 Land Unit Classes grouped by Tactical Line) */}
          {recruitmentTab === "REGULAR" ? (
            <div className="space-y-2.5">
              {/* Compact Line Filter Strip (keeps 9 units super clean on mobile & desktop) */}
              <div
                role="tablist"
                aria-label="Kara birimi hat filtresi"
                className="recruit-line-filters grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#120e0a] border border-[#caa15a]/30"
              >
                {(
                  [
                    { id: "ALL" as const, label: `Tümü (${unitGroups.length})` },
                    { id: "FRONTLINE" as const, label: "1. Hat (3)" },
                    { id: "FLANK" as const, label: "Kanat (3)" },
                    { id: "SUPPORT" as const, label: "Destek (3)" },
                  ]
                ).map((flt) => {
                  const active = unitLineFilter === flt.id;
                  return (
                    <button
                      key={flt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`recruit-line-filter-${flt.id.toLowerCase()}`}
                      onClick={() => setUnitLineFilter(flt.id)}
                      className={`min-h-[30px] px-1.5 py-1 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-[#c89d54] text-[#14100c] shadow"
                          : "text-[#cfc3ae] hover:text-white hover:bg-[#231b13]"
                      }`}
                    >
                      {flt.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {visibleUnitGroups.map((row) => {
                  const maxByGold =
                    row.baseGold > 0
                      ? Math.floor((playerNation.treasury / row.baseGold) * 1000)
                      : 0;
                  const maxAffordable = Math.max(
                    0,
                    Math.min(
                      25000,
                      Math.floor(Math.min(maxByGold, playerNation.manpower) / 500) *
                        500
                    )
                  );

                  return (
                    <div
                      key={row.unitType}
                      data-testid={`recruit-unit-card-${row.unitType}`}
                      className={`rounded-2xl bg-[#17120d] border overflow-hidden shadow-lg flex flex-col ${
                        row.isUnlocked
                          ? "border-[#caa15a]/40"
                          : "border-[#5a4b38]/40 opacity-85"
                      }`}
                    >
                      <div className="recruit-compact-row" data-testid={`recruit-compact-${row.unitType}`}>
                        <UnitEraArtworkThumb unitType={row.unitType} gameMode={gameMode} tier={modernizedTier} alt={row.title} className="recruit-compact-art" />
                        <div className="recruit-compact-content">
                          <div className="recruit-compact-heading"><strong>{row.title}</strong><span>{row.groupTitle}</span></div>
                          <div className="recruit-compact-stats" title={row.roleDesc}>Saldırı {row.atk} · Savunma {row.def} · Hız {row.spd}</div>
                          <div className="recruit-compact-actions">
                            {row.regiments.map((reg) => {
                              const affordable = !activeRecruitCity.isOccupied && playerNation.treasury >= reg.gold && playerNation.manpower >= reg.amount;
                              return <button key={reg.amount} type="button" disabled={!affordable} aria-label={`${row.title} ${reg.amount} asker al, ${reg.gold} altın, ${reg.days} gün`} onClick={() => onRecruitUnit(activeRecruitCity.id, row.unitType, reg.amount, reg.gold)}><strong>{reg.label}</strong><span>{reg.gold}A · {reg.days}g</span></button>;
                            })}
                            {onBatchRecruitUnits && <button type="button" onClick={() => onBatchRecruitUnits("SINGLE_MAX", row.unitType, activeRecruitCity.id)} aria-label={`${row.title} azami asker al`}><strong>Maks</strong><span>{maxAffordable >= 500 ? `+${formatTroopsShort(maxAffordable)}` : '—'}</span></button>}
                          </div>
                        </div>
                      </div>
                      <div className="recruit-standard-card">
                      {/* Large Full-Width Oil-Painted Unit Artwork Banner */}
                      <div className="relative">
                        <UnitEraArtworkThumb
                          unitType={row.unitType}
                          gameMode={gameMode}
                          tier={modernizedTier}
                          alt={row.title}
                          showEraPill
                          className={`recruit-unit-art w-full h-[112px] sm:h-[124px] rounded-none border-0 border-b border-[#caa15a]/35 ${
                            row.isUnlocked ? "" : "grayscale brightness-75"
                          }`}
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#14100c] via-black/30 to-black/15 pointer-events-none"
                        />
                        {/* Top-Left Unit Role Kicker + Counter Badge */}
                        <div className="absolute top-2 left-2.5 flex items-center gap-1.5 pointer-events-none">
                          <span className="text-[10px] font-bold text-[#f3d285] bg-black/75 px-2 py-0.5 rounded-lg border border-[#caa15a]/40">
                            {row.counterBadge}
                          </span>
                          {!row.isUnlocked && (
                            <span className="text-[9.5px] font-bold text-amber-200 bg-rose-950/85 px-1.5 py-0.5 rounded-lg border border-rose-500/50 inline-flex items-center gap-1">
                              <Lock className="w-2.5 h-2.5" />
                              {row.requiredTechName}
                            </span>
                          )}
                        </div>
                        {/* Top-Right Stationed Count */}
                        <div className="absolute top-2 right-2.5 text-[10px] font-mono-num tabular-nums font-bold text-[#f3ead7] bg-black/70 px-2 py-0.5 rounded-lg border border-[#caa15a]/30 pointer-events-none">
                          Şehirde {formatTroopsShort(row.stationed)}
                        </div>
                        {/* Bottom Title & Role Description over Scrim */}
                        <div className="absolute bottom-2 inset-x-3 pointer-events-none">
                          <h3 className="font-display text-base font-bold text-[#faf3e3] leading-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                            {row.title}
                          </h3>
                          <p className="text-[10.5px] text-[#ded1ba] leading-snug truncate mt-0.5">
                            {row.roleDesc}
                          </p>
                        </div>
                      </div>

                      {/* Card Body: 4-Stat Strip + Upkeep + Regiment Buttons */}
                      <div className="p-2.5 space-y-2">
                        <div className="grid grid-cols-4 gap-1 text-[10px] font-mono-num tabular-nums">
                          <div className="px-1.5 py-1 rounded-lg bg-[#110d09] border border-[#caa15a]/20 flex flex-col items-center">
                            <span className="text-[9px] text-[#a89b84] flex items-center gap-0.5">
                              <Swords className="w-2.5 h-2.5 text-rose-400" />
                              Saldırı
                            </span>
                            <strong className="text-[#f3ead7] text-[11.5px]">
                              {row.atk}
                            </strong>
                          </div>
                          <div className="px-1.5 py-1 rounded-lg bg-[#110d09] border border-[#caa15a]/20 flex flex-col items-center">
                            <span className="text-[9px] text-[#a89b84] flex items-center gap-0.5">
                              <Shield className="w-2.5 h-2.5 text-sky-400" />
                              Savunma
                            </span>
                            <strong className="text-[#f3ead7] text-[11.5px]">
                              {row.def}
                            </strong>
                          </div>
                          <div className="px-1.5 py-1 rounded-lg bg-[#110d09] border border-[#caa15a]/20 flex flex-col items-center">
                            <span className="text-[9px] text-[#a89b84] flex items-center gap-0.5">
                              <Gauge className="w-2.5 h-2.5 text-emerald-400" />
                              Hız
                            </span>
                            <strong className="text-emerald-300 text-[11.5px]">
                              {row.spd}
                            </strong>
                          </div>
                          <div className="px-1.5 py-1 rounded-lg bg-[#110d09] border border-[#caa15a]/20 flex flex-col items-center">
                            <span className="text-[9px] text-[#a89b84] flex items-center gap-0.5">
                              <Clock className="w-2.5 h-2.5 text-amber-300" />
                              Eğitim
                            </span>
                            <strong className="text-amber-200 text-[10.5px]">
                              {row.baseDays}g
                            </strong>
                          </div>
                        </div>

                        {!row.isUnlocked ? (
                          <div className="px-2.5 py-2 rounded-xl bg-[#120e0a] border border-rose-500/30 text-[10.5px] text-amber-200 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              <span>
                                Teknoloji Gerekli: <strong>{row.requiredTechName}</strong>
                              </span>
                            </span>
                            <span className="font-mono-num text-[10px] text-[#b8a990] shrink-0">
                              {row.baseGold}A / 1B
                            </span>
                          </div>
                        ) : (
                          <div className="grid grid-cols-4 gap-1.5">
                            {row.regiments.map((reg) => {
                              const affordable =
                                !activeRecruitCity.isOccupied &&
                                playerNation.treasury >= reg.gold &&
                                playerNation.manpower >= reg.amount;
                              return (
                                <button
                                  key={reg.amount}
                                  type="button"
                                  disabled={!affordable}
                                  onClick={() =>
                                    onRecruitUnit(
                                      activeRecruitCity.id,
                                      row.unitType,
                                      reg.amount,
                                      reg.gold
                                    )
                                  }
                                  className={`min-h-[42px] px-1 py-1 rounded-xl border text-center transition-colors cursor-pointer ${
                                    affordable
                                      ? "bg-[#120e0a] hover:bg-[#282016] border-[#caa15a]/45 hover:border-[#e0b86e] text-[#f3ead7]"
                                      : "bg-[#0d0a07] border-[#caa15a]/15 text-[#6e624f] cursor-not-allowed"
                                  }`}
                                >
                                  <div className="text-[11px] font-extrabold text-emerald-400 leading-tight">
                                    {reg.label}
                                  </div>
                                  <div className="text-[9.5px] font-mono-num tabular-nums text-[#c5b79e] leading-tight">
                                    {reg.gold}A · {reg.days}g
                                  </div>
                                </button>
                              );
                            })}
                            {onBatchRecruitUnits && (
                              <button
                                type="button"
                                data-testid={`military-max-${row.unitType}`}
                                onClick={() =>
                                  onBatchRecruitUnits(
                                    "SINGLE_MAX",
                                    row.unitType,
                                    activeRecruitCity.id
                                  )
                                }
                                className="min-h-[42px] px-1 py-1 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] text-center transition-colors cursor-pointer shadow"
                              >
                                <div className="text-[10.5px] font-extrabold leading-tight">
                                  Maks Bas
                                </div>
                                <div className="text-[9.5px] font-mono-num tabular-nums font-bold opacity-90 leading-tight">
                                  {maxAffordable >= 500
                                    ? `+${formatTroopsShort(maxAffordable)}`
                                    : row.shortName}
                                </div>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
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
            </div>
          )}

          {/* Fast Batch Mobilization Bar (Sınırlara / Tüm Ülke / Şehir Maks) */}
          {onBatchRecruitUnits && (
            <div
              data-testid="military-batch-recruit-panel"
              className="p-2.5 rounded-2xl bg-[#14100c] border border-[#caa15a]/35 space-y-2"
            >
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-extrabold text-[#e0b86e] flex items-center gap-1">
                  <AoH3GlyphSvg name="bolt" className="w-3.5 h-3.5 shrink-0" />
                  <span>Hızlı Toplu Seferberlik</span>
                </span>
                <span className="text-[10px] text-[#b8a990]">
                  Birlik Sınıfı &amp; Kapsam
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {[
                  {
                    id: "MIXED" as const,
                    label: "Karma",
                    icon: "sword" as AoH3GlyphName,
                  },
                  {
                    id: "infantry" as const,
                    label: activeArmyGen.infantryShort,
                    icon: "shield" as AoH3GlyphName,
                  },
                  {
                    id: "armor" as const,
                    label: activeArmyGen.armorShort,
                    icon: "cavalry" as AoH3GlyphName,
                  },
                  {
                    id: "airDrone" as const,
                    label: activeArmyGen.airArtilleryShort,
                    icon: "artillery" as AoH3GlyphName,
                  },
                ].map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    data-testid={`military-batch-mode-${u.id}`}
                    onClick={() => setBatchUnitMode(u.id)}
                    className={`min-h-[34px] px-1 rounded-lg border text-[10px] font-extrabold flex items-center justify-center gap-1 truncate cursor-pointer transition-colors ${
                      batchUnitMode === u.id
                        ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] border-[#e0b86e] shadow"
                        : "bg-[#1b1510] text-[#d8cbb5] border-[#caa15a]/25 hover:border-[#caa15a]/55"
                    }`}
                  >
                    <AoH3GlyphSvg name={u.icon} className="w-3 h-3 shrink-0" />
                    <span className="truncate">{u.label}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="military-batch-border-btn"
                  onClick={() =>
                    onBatchRecruitUnits(
                      "BORDER",
                      batchUnitMode,
                      activeRecruitCity.id,
                      1
                    )
                  }
                  className="min-h-[36px] px-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-extrabold cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <AoH3GlyphSvg
                    name="shield"
                    className="w-3 h-3 text-[#e0b86e] shrink-0"
                  />
                  <span>Sınırlara</span>
                </button>
                <button
                  type="button"
                  data-testid="military-batch-all-btn"
                  onClick={() =>
                    onBatchRecruitUnits(
                      "ALL",
                      batchUnitMode,
                      activeRecruitCity.id,
                      1
                    )
                  }
                  className="min-h-[36px] px-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-extrabold cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <AoH3GlyphSvg
                    name="globe"
                    className="w-3 h-3 text-[#e0b86e] shrink-0"
                  />
                  <span>Tüm Ülke</span>
                </button>
                <button
                  type="button"
                  data-testid="military-batch-single-max-btn"
                  onClick={() =>
                    onBatchRecruitUnits(
                      "SINGLE_MAX",
                      batchUnitMode,
                      activeRecruitCity.id
                    )
                  }
                  className="min-h-[36px] px-1.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] text-[10.5px] font-extrabold cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap shadow"
                >
                  <AoH3GlyphSvg name="bolt" className="w-3 h-3 shrink-0" />
                  <span>Şehir Maks</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Province Garrison, Capital Supply Contribution & Border Threat List */}
      <div className="bg-[#14100c] border border-[#caa15a]/35 rounded-2xl p-2.5 space-y-1.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-bold text-[#e0b86e]">
            Eyaletler &amp; Sınır Tehdidi
          </span>
          <span className="text-[10px] font-mono-num text-[#b8a990]">
            Garnizon / İkmal Katkısı
          </span>
        </div>
        <div className="space-y-1 max-h-[175px] overflow-y-auto pr-0.5">
          {provinceThreatRows.map((row) => {
            const selected = activeRecruitCity?.id === row.prov.id;
            return (
              <button
                key={row.prov.id}
                type="button"
                onClick={() => {
                  setRecruitCityId(row.prov.id);
                  onSelectTerritory(row.prov.id);
                }}
                className={`w-full rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                  selected
                    ? "bg-[#241b12] border-[#e0b86e]"
                    : "bg-[#18130e] border-[#caa15a]/20 hover:border-[#caa15a]/50"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-bold text-[#faf3e3] truncate">
                    {cleanProvinceName(row.prov.name)}
                  </div>
                  {row.threatTroops > 0 && (
                    <div
                      className={`text-[10px] font-mono-num font-bold inline-flex items-center gap-1 ${
                        row.isAtWarBorder ? "text-rose-400" : "text-amber-300"
                      }`}
                    >
                      <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                      <span>
                        Sınır: {row.isAtWarBorder ? "Düşman" : "Komşu"}{" "}
                        {formatTroopsShort(row.threatTroops)}
                      </span>
                    </div>
                  )}
                </div>
                <div className="text-right font-mono-num tabular-nums shrink-0">
                  <div className="text-[11px] font-extrabold text-[#f3ead7]">
                    {formatTroopsShort(row.prov.garrison)}
                  </div>
                  <div
                    className={`text-[9.5px] ${
                      row.isConnectedToCapital
                        ? "text-emerald-400"
                        : "text-rose-400 font-bold"
                    }`}
                  >
                    {row.isConnectedToCapital
                      ? `+${formatTroopsShort(row.supplyContribution)} İkmal`
                      : "Bağ Kesik"}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <ArmyModernizationCard
        playerNation={playerNation}
        totalGarrison={playerEconomy.totalGarrison}
        gameMode={gameMode}
        onModernizeNationalArmy={onModernizeNationalArmy}
      />
    </div>
  );
};
