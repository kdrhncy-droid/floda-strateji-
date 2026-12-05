import React, { useMemo, useState } from "react";
import {
  Castle,
  ChevronRight,
  Clock,
  Flag,
  Flame,
  Globe,
  Hammer,
  Landmark,
  Layers,
  Scissors,
  ScrollText,
  Shield,
  Swords,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import { CommandDrawersProps } from "./drawerTypes";
import {
  BUILDINGS,
  IDEOLOGIES,
  RESOURCE_INFO,
  computeNationTechMetrics,
  getArmyGenerationInfo,
  getBuildingDisplayName,
  getNationModernizedTier,
} from "../../data/world2026Data";
import {
  CULTURES,
  RELIGIONS,
  resolveTerritoryCulture,
  resolveTerritoryReligion,
} from "../../data/religionAndCultureData";
import {
  calculateProvinceDevelopment,
  computeNationEconomySummary,
  getOrCreateRelation,
  isAtWar,
} from "../../engine/simulationEngine";
import {
  AI_PERSONALITY_META,
  isTerritoryEncircled,
  resolveNationAiPersonality,
} from "../../engine/seasonSupplyAndAiProfile";
import { computeProvinceSupplyContribution } from "../../engine/nationalSupplyEngine";
import {
  calculateProvincePurchasePrice,
  calculateWarPeaceBudget,
  canAcceptLandPurchase,
} from "../../engine/diplomacyAndWarActions";
import {
  computeInvestInProvinceEconomyCost,
  getNationLegacyPoints,
} from "../../engine/civilizationLegacyEngine";
import { getTerritorySupplyGraceDays } from "../../engine/supplyLineEngine";
import { getProvinceWeather } from "../../engine/seasonalWeatherEngine";
import { computeVisibleTerritoryIds } from "../../engine/fogOfWarEngine";
import { TERRAIN_INFO } from "../../engine/core/terrainAndRulerHelpers";
import { getProvinceOwnArmies } from "../../engine/core/separateArmiesHelpers";
import {
  getProvinceCorridorNames,
  getProvinceStraitBadge,
} from "../../engine/straitsAndTradeEngine";
import { NationFlagCanvasBadge } from "../../map/nationFlagRenderer";
import {
  cleanNationName,
  cleanProvinceName,
  formatTroopsShort,
} from "../../utils/formatters";
import { sound } from "../../utils/soundEngine";
import {
  AoH3GlyphSvg,
  AoH3MenuBanner,
  ReligionSvg,
  ResourceSvg,
  TerrainPanoramaSvg,
} from "../illustrations/AoH3Illustrations";
import {
  EconomySourcesPopover,
  useLongPress,
} from "../common/EconomySourcesPopover";

export const ProvinceDrawer: React.FC<CommandDrawersProps> = ({
  onSetActiveTab,
  playerNation,
  playerEconomy,
  selectedTerritory,
  territories,
  nations,
  relations,
  wars,
  onAssimilateTerritory,
  onStartMissionary,
  onInvestInProvinceEconomy,
  onOfferLandPurchase,
  onIssueProvinceUltimatum,
  selectedArmyStackId = null,
  onSelectArmyStack,
  onMergeProvinceArmies,
  onSplitProvinceArmy,
  battles = [],
  onStartArmyOrderMode,
  onSetMoveRatio,
  onInspectNation,
  onOpenWarModal,
  onSiegeBombardment,
  tick = 0,
  gameMode = "EMPIRES_1440",
  fogOfWarEnabled = true,
}) => {
  const [showForeignEconPopover, setShowForeignEconPopover] = useState(false);
  const foreignEconomyLongPress = useLongPress(() => {
    sound.playClick();
    setShowForeignEconPopover(true);
  });

  const visibleTerritoryIds = useMemo(
    () =>
      computeVisibleTerritoryIds(
        territories,
        nations,
        relations,
        [],
        [],
        playerNation.id
      ),
    [territories, nations, relations, playerNation.id]
  );

  const isEncircled = useMemo(
    () =>
      selectedTerritory
        ? isTerritoryEncircled(selectedTerritory.id, territories, nations)
        : false,
    [selectedTerritory, territories, nations]
  );

  if (!selectedTerritory) {
    return (
      <div className="p-6 text-center text-xs text-[#b8a990] bg-[#14100c] rounded-2xl border border-[#caa15a]/35">
        Harita üzerinden incelemek veya yönetmek istediğiniz eyalete dokunun.
      </div>
    );
  }

  const selectedOwner = nations[selectedTerritory.ownerId];
  if (!selectedOwner) return null;

  const modernizedTier = getNationModernizedTier(playerNation);
  const activeArmyGen = getArmyGenerationInfo(gameMode, modernizedTier);
  const isSelectedPlayerOwned = selectedTerritory.ownerId === playerNation.id;
  const hasSelectedIntel =
    !fogOfWarEnabled || visibleTerritoryIds.has(selectedTerritory.id);

  const provRel = resolveTerritoryReligion(selectedTerritory, selectedOwner);
  const provCul = resolveTerritoryCulture(selectedTerritory, selectedOwner);
  const relDef = RELIGIONS[provRel];
  const culDef = CULTURES[provCul];
  const playerStateRel = playerNation.stateReligion || "ISLAM_SUNNI";
  const isDifferentReligion = provRel !== playerStateRel;
  const resMeta =
    RESOURCE_INFO[selectedTerritory.resource] || RESOURCE_INFO.TAHIL;
  const provDev = calculateProvinceDevelopment(
    selectedTerritory,
    selectedOwner
  );
  const provinceWeather = getProvinceWeather(selectedTerritory, tick, gameMode);
  const provSupplyContrib = computeProvinceSupplyContribution(
    selectedTerritory,
    {
      isCapitalRoot:
        Boolean(selectedTerritory.isCapital) &&
        !selectedTerritory.isOccupied &&
        !selectedTerritory.rebelHeld,
    }
  ).rawTotal;
  const isCapitalSupplyConnected = isSelectedPlayerOwned && playerEconomy?.nationalSupply
    ? playerEconomy.nationalSupply.connectedProvinceIds.has(selectedTerritory.id)
    : !isEncircled && !selectedTerritory.rebelHeld;
  const supplyGraceDays = getTerritorySupplyGraceDays(selectedTerritory);
  const unsuppliedDays = Math.max(0, selectedTerritory.unsuppliedDays ?? 0);

  const tMeta = TERRAIN_INFO[selectedTerritory.terrain || "OVA"];
  const wallHp = selectedTerritory.castleWallHp ?? 100;
  const totalBuildingLevels = Object.values(
    selectedTerritory.buildings || {}
  ).reduce((sum, v) => sum + (Number(v) || 0), 0);
  const stBadge = getProvinceStraitBadge(
    selectedTerritory.id,
    territories,
    wars
  );
  const corridors = getProvinceCorridorNames(selectedTerritory.id, gameMode);
  const isCore = selectedTerritory.coreOwnerId === selectedTerritory.ownerId;
  const activeWar = !isSelectedPlayerOwned
    ? isAtWar(wars, playerNation.id, selectedOwner.id)
    : undefined;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left 6 Cols: Province Identity, Demographics, Weather, Supply & Cultural Administration */}
      <div className="lg:col-span-6 space-y-3">
        <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-2xl overflow-hidden space-y-3">
          {/* AoH3-Style Illustrated Terrain Panorama Header */}
          <div className="relative h-20 w-full overflow-hidden border-b border-[#caa15a]/30">
            <TerrainPanoramaSvg
              terrain={selectedTerritory.terrain || "OVA"}
              fortLevel={selectedTerritory.buildings.fortress}
              isCapital={selectedTerritory.isCapital}
              className="w-full h-full"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#14100c] via-[#14100c]/45 to-transparent p-3 flex items-end justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  data-testid="province-drawer-flag-btn"
                  onClick={() => {
                    if (onInspectNation) {
                      sound.playClick();
                      onInspectNation(selectedOwner.id);
                    }
                  }}
                  title={`${cleanNationName(selectedOwner.name)} — Diplomasi & Ülke Kartını Aç`}
                  aria-label={`${cleanNationName(selectedOwner.name)} ülke diplomasi ekranını aç`}
                  className="rounded-lg p-0.5 bg-[#14100c]/85 hover:bg-[#261e15] border border-[#caa15a]/55 hover:border-[#e0b86e] transition-colors shrink-0 cursor-pointer"
                >
                  <NationFlagCanvasBadge
                    nationId={selectedOwner.id}
                    flagCode={selectedOwner.flagCode}
                    color={selectedOwner.color}
                    width={38}
                    height={26}
                  />
                </button>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-display font-bold text-[#faf3e3] drop-shadow flex items-center gap-1 truncate">
                    {selectedTerritory.isCapital && (
                      <AoH3GlyphSvg
                        name="star"
                        className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
                      />
                    )}
                    <span className="truncate">
                      {cleanProvinceName(selectedTerritory.name)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#e0b86e] truncate">
                    {cleanNationName(selectedOwner.name)} ·{" "}
                    {IDEOLOGIES[selectedOwner.ideology]?.name ?? "Monarşi"}
                    {selectedTerritory.isDistrict && (
                      <span className="ml-1.5 rounded border border-[#cbd5e1]/40 px-1 py-px text-[9.5px] font-semibold uppercase tracking-wide text-[#cbd5e1]">
                        {gameMode === "EMPIRES_1440" ||
                        gameMode === "EMPIRES_1512" ||
                        gameMode === "EMPIRES_1683" ||
                        gameMode === "SICK_MAN_1876"
                          ? "Sancak"
                          : "İlçe"}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <span
                className={`text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 ${
                  isSelectedPlayerOwned
                    ? "text-[#e0b86e]"
                    : activeWar
                    ? "text-rose-300"
                    : "text-[#d8cbb5]"
                }`}
              >
                {isSelectedPlayerOwned ? (
                  <>
                    <Shield className="w-3.5 h-3.5 shrink-0" />
                    <span>Sizde</span>
                  </>
                ) : activeWar ? (
                  <>
                    <Swords className="w-3.5 h-3.5 shrink-0" />
                    <span>Düşman</span>
                  </>
                ) : (
                  <>
                    <Flag className="w-3.5 h-3.5 shrink-0" />
                    <span>Yabancı</span>
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="px-3.5 pb-3.5 space-y-2.5">
            {/* AoH3 2x4 Compact Icon + Number Grid */}
            <div
              data-testid="aoh3-province-stat-grid"
              className="grid grid-cols-4 gap-1.5"
            >
              <div className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2 min-w-0">
                <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 truncate">
                  <Users className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  <span>Garnizon</span>
                </div>
                <div
                  className={`font-mono-num text-xs font-bold mt-0.5 truncate ${
                    isSelectedPlayerOwned ? "text-[#f3ead7]" : "text-rose-300"
                  }`}
                >
                  {hasSelectedIntel
                    ? selectedTerritory.garrison > 0 ? formatTroopsShort(selectedTerritory.garrison) : "Yok"
                    : "?"}
                </div>
              </div>

              <div
                className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2 min-w-0"
                title={relDef?.name}
              >
                <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 truncate">
                  <ReligionSvg
                    religionId={provRel}
                    className="w-3 h-3 text-[#e0b86e] shrink-0"
                  />
                  <span>Din</span>
                </div>
                <div className="text-[11px] font-bold text-[#f3ead7] mt-0.5 truncate">
                  {relDef?.name ?? "—"}
                </div>
              </div>

              <div
                className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2 min-w-0"
                title={`${culDef?.name} (${isCore ? "Öz Vatan" : "Asim. Gerekli"})`}
              >
                <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 truncate">
                  <Globe className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  <span>{isCore ? "Öz Vatan" : "Fetih"}</span>
                </div>
                <div className="text-[11px] font-bold text-[#f3ead7] mt-0.5 truncate">
                  {culDef?.name ?? "—"}
                </div>
              </div>

              <div className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2 min-w-0">
                <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 truncate">
                  <Flame className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  <span>Huzursuzluk</span>
                </div>
                <div
                  className={`font-mono-num text-xs font-bold mt-0.5 truncate ${
                    selectedTerritory.unrest >= 15
                      ? "text-rose-400"
                      : selectedTerritory.unrest >= 5
                      ? "text-[#e0b86e]"
                      : "text-[#d8cbb5]"
                  }`}
                >
                  %{selectedTerritory.unrest}
                </div>
                {!isCore && !selectedTerritory.isOccupied && selectedTerritory.unrest >= 70 && (
                  <div className="text-[9px] text-amber-300 leading-tight mt-1" data-testid="province-unrest-warning"
                    title="Çekirdek dışı eyaletlerde huzursuzluk %85’e ulaşınca en fazla haftalık %0,5 olasılıkla girişim olabilir. Birlikler, kuşatma ve ülke çapındaki bekleme süresi riski sınırlar.">
                    {selectedTerritory.unrest >= 85 ? (selectedTerritory.garrison > 0 ? "Eşik aşıldı · garnizon var" : "İsyan eşiği aşıldı") : "İsyan eşiği yaklaşıyor: %85"}
                  </div>
                )}
              </div>

              <div
                className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2 min-w-0"
                title={`${resMeta.name} (×${provDev.totalInvestmentMult})`}
              >
                <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 truncate">
                  <ResourceSvg
                    resource={selectedTerritory.resource}
                    className="w-3 h-3 text-[#e0b86e] shrink-0"
                  />
                  <span className="truncate">{resMeta.name}</span>
                </div>
                <div className="font-mono-num text-xs font-bold text-[#e0b86e] mt-0.5 truncate">
                  +{provDev.effectiveResourceValue}A
                </div>
              </div>

              <div className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2 min-w-0">
                <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 truncate">
                  <Hammer className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  <span>Gelişim</span>
                </div>
                <div className="font-mono-num text-xs font-bold text-[#f3ead7] mt-0.5 truncate">
                  {provDev.developmentScore}P · {totalBuildingLevels}B
                </div>
              </div>

              <div
                className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2 min-w-0"
                title={tMeta.name}
              >
                <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 truncate">
                  <Castle className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  <span className="truncate">{tMeta.name}</span>
                </div>
                <div className="font-mono-num text-xs font-bold text-[#f3ead7] mt-0.5 truncate">
                  %{wallHp}
                </div>
              </div>

              <div
                className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl p-2 min-w-0"
                title={
                  unsuppliedDays > 0
                    ? `Cephe hattı kesik (${unsuppliedDays}/${supplyGraceDays} gün erzak)`
                    : isSelectedPlayerOwned && !isCapitalSupplyConnected
                    ? `Başkent ikmal bağı kesik · Havuza katkı yok (Potansiyel +${provSupplyContrib.toLocaleString("tr-TR")})`
                    : `Başkent Ulusal İkmal Katkısı: +${provSupplyContrib.toLocaleString("tr-TR")} · Erzak Toleransı: ${supplyGraceDays} gün`
                }
              >
                <div className="text-[9.5px] text-[#a79880] flex items-center gap-1 truncate">
                  <Truck className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  <span>İkmal Katkısı</span>
                </div>
                <div
                  className={`font-mono-num text-xs font-bold mt-0.5 truncate ${
                    unsuppliedDays > 0 || (isSelectedPlayerOwned && !isCapitalSupplyConnected)
                      ? "text-rose-400"
                      : "text-emerald-300"
                  }`}
                >
                  {isSelectedPlayerOwned && !isCapitalSupplyConnected
                    ? "Bağ Kesik"
                    : `+${formatTroopsShort(provSupplyContrib)}`}
                </div>
              </div>
            </div>

            {/* Seasonal Weather & Terrain Telemetry Strip */}
            <div
              data-testid="province-drawer-weather"
              className="bg-[#1b1510] border border-[#caa15a]/25 rounded-xl px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              title={provinceWeather.summary}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: provinceWeather.accentHex }}
                  aria-hidden="true"
                />
                <span
                  className="font-bold truncate"
                  style={{ color: provinceWeather.accentHex }}
                >
                  {provinceWeather.label}
                </span>
                <span className="text-[#8e806b] text-[10px] truncate">
                  · {tMeta.name}
                </span>
              </div>
              <div className="flex items-center gap-2.5 font-mono-num text-[10.5px] text-[#d8cbb5] shrink-0">
                <span>
                  Hız %{Math.round(provinceWeather.movementSpeedMultiplier * 100)}
                </span>
                <span className="text-[#caa15a]/35">·</span>
                <span>
                  Verim %{Math.round(provinceWeather.troopEfficiencyMultiplier * 100)}
                </span>
                <span className="text-[#caa15a]/35">·</span>
                <span
                  className={
                    provinceWeather.attritionMultiplier >= 1.5
                      ? "text-rose-300 font-bold"
                      : "text-[#d8cbb5]"
                  }
                >
                  Yıpranma ×{provinceWeather.attritionMultiplier.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Supply Line / Corridor / Strait Status */}
            {(isEncircled || unsuppliedDays > 0 || stBadge || corridors.length > 0) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1.5 rounded-xl bg-[#1a140e] border border-[#caa15a]/25 text-[11px]">
                {unsuppliedDays > 0 ? (
                  <span className="text-rose-300 font-bold inline-flex items-center gap-1">
                    <AoH3GlyphSvg name="alert" className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      İkmal Kesik ({unsuppliedDays}/{supplyGraceDays}g)
                    </span>
                  </span>
                ) : isEncircled ? (
                  <span className="text-rose-300 font-bold inline-flex items-center gap-1">
                    <AoH3GlyphSvg name="alert" className="w-3.5 h-3.5 shrink-0" />
                    <span>Kuşatılmış (−%25 Sav)</span>
                  </span>
                ) : null}
                {stBadge && (
                  <span className="text-[#e0b86e] font-mono-num font-semibold inline-flex items-center gap-1">
                    <AoH3GlyphSvg name="anchor" className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {stBadge.straitName} (+{stBadge.dailyTollShare}A)
                    </span>
                  </span>
                )}
                {corridors.length > 0 && (
                  <span className="text-[#d8cbb5] truncate">{corridors[0]}</span>
                )}
              </div>
            )}

            {/* Separate Province Armies Card (Birleştir / İkiye Böl / Ordu Seç) */}
            {isSelectedPlayerOwned &&
              selectedTerritory.garrison > 0 &&
              (() => {
                const drawerStacks = getProvinceOwnArmies(selectedTerritory);
                const drawerUnderCombat = Boolean(
                  selectedTerritory.siege ||
                    battles.some((b) => b.territoryId === selectedTerritory.id)
                );
                return (
                  <div
                    data-testid="province-drawer-armies-card"
                    className="p-2.5 rounded-xl bg-[#1b1510] border border-[#caa15a]/35 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#f3ead7] inline-flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5 text-[#e0b86e]" />
                        <span>Şehirdeki Ordular</span>
                        {drawerStacks.length >= 2 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-900/75 border border-amber-400/70 text-[10px] font-mono-num text-amber-200">
                            ×{drawerStacks.length}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {!drawerUnderCombat &&
                          selectedTerritory.garrison >= 2 &&
                          onSplitProvinceArmy && (
                            <button
                              type="button"
                              data-testid="province-drawer-split-half-btn"
                              onClick={() =>
                                onSplitProvinceArmy(
                                  selectedTerritory.id,
                                  selectedArmyStackId
                                )
                              }
                              className="px-2 py-1 rounded-lg bg-[#241c14] hover:bg-[#31261b] border border-[#e0b86e]/45 text-[10.5px] font-bold text-[#f3ead7] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Scissors className="w-3 h-3 text-[#e0b86e]" />
                              <span>İkiye Böl</span>
                            </button>
                          )}
                        {!drawerUnderCombat &&
                          drawerStacks.length >= 2 &&
                          onMergeProvinceArmies && (
                            <button
                              type="button"
                              data-testid="province-drawer-merge-local-btn"
                              onClick={() =>
                                onMergeProvinceArmies(selectedTerritory.id)
                              }
                              className="px-2 py-1 rounded-lg bg-amber-950/75 hover:bg-amber-900/75 border border-amber-400/70 text-[10.5px] font-extrabold text-amber-100 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Layers className="w-3 h-3 text-amber-300" />
                              <span>Birleştir</span>
                            </button>
                          )}
                      </div>
                    </div>
                    {drawerStacks.length >= 2 && (
                      <div className="grid grid-cols-1 gap-1.5">
                        {drawerStacks.map((st, idx) => {
                          const isSel = selectedArmyStackId === st.id;
                          return (
                            <div
                              key={st.id}
                              className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px] ${
                                isSel
                                  ? "bg-[#2a2014] border-[#e0b86e]"
                                  : "bg-[#14100c] border-[#caa15a]/25"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  sound.playClick();
                                  onSelectArmyStack?.(isSel ? null : st.id);
                                }}
                                className="flex-1 text-left font-bold text-[#f3ead7] truncate cursor-pointer"
                              >
                                {st.name || `${idx + 1}. Ordu`} ·{" "}
                                <span className="font-mono-num text-[#e0b86e]">
                                  {st.troops.toLocaleString("tr-TR")}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  sound.playClick();
                                  onSelectArmyStack?.(st.id);
                                  onSetMoveRatio?.(1);
                                  onSetActiveTab?.("NONE");
                                  onStartArmyOrderMode?.(selectedTerritory.id);
                                }}
                                className="px-2 py-0.5 rounded bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c] text-[10px] font-extrabold cursor-pointer shrink-0"
                              >
                                Sevk Et
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

            {/* Assimilate Non-Core Province Card */}
            {isSelectedPlayerOwned &&
              (selectedTerritory.coreOwnerId !== playerNation.id ||
                (selectedTerritory.assimilation ?? 100) < 100 ||
                selectedTerritory.isAssimilating) && (
                <div>
                  {selectedTerritory.isOccupied ? (
                    <div className="w-full px-3 py-2 rounded-xl bg-[#1b1510] border border-[#caa15a]/30 text-[#e0b86e] text-[11px] flex items-center gap-1.5 font-semibold">
                      <Globe className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                      <span>Geçici işgal: Barış anlaşmasında ilhak edilmedikçe kalıcı toprağınız sayılmaz.</span>
                    </div>
                  ) : selectedTerritory.isAssimilating ? (
                    <div className="w-full p-2.5 rounded-xl bg-[#1b1510] border border-[#caa15a]/45 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-[#f3ead7]">
                        <span className="flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                          <span>Asimilasyon</span>
                        </span>
                        <span className="font-mono-num text-[#e0b86e]">
                          %{Math.round(selectedTerritory.assimilation ?? 25)} (
                          {Math.max(
                            1,
                            Math.ceil(
                              (100 - (selectedTerritory.assimilation ?? 25)) / 1.25
                            )
                          )}
                          g)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#0d0a07] rounded-full overflow-hidden border border-[#caa15a]/25">
                        <div
                          className="h-full bg-gradient-to-r from-[#8f6a34] to-[#e0b86e] rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(
                              5,
                              selectedTerritory.assimilation ?? 25
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAssimilateTerritory(selectedTerritory.id)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/50 text-[#f3ead7] text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                        <span>
                          Asimile Et (%
                          {Math.round(
                            selectedTerritory.assimilation ??
                              (selectedTerritory.coreOwnerId === playerNation.id
                                ? 75
                                : 25)
                          )}
                          )
                        </span>
                      </span>
                      <span className="font-mono-num text-[#e0b86e] shrink-0 ml-2">
                        180A · ~60g
                      </span>
                    </button>
                  )}
                </div>
              )}

            {/* Religious Missionary Conversion Card */}
            {isSelectedPlayerOwned &&
              (isDifferentReligion || selectedTerritory.missionary) && (
                <div>
                  {selectedTerritory.missionary ? (
                    <div className="w-full p-2.5 rounded-xl bg-[#1b1510] border border-[#caa15a]/45 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-[#f3ead7]">
                        <span>
                          Tebliğ →{" "}
                          {
                            RELIGIONS[selectedTerritory.missionary.targetReligion]
                              ?.name
                          }
                        </span>
                        <span className="font-mono-num text-[#e0b86e]">
                          %
                          {Math.round(
                            (selectedTerritory.missionary.progressDays /
                              selectedTerritory.missionary.totalDays) *
                              100
                          )}{" "}
                          (
                          {selectedTerritory.missionary.totalDays -
                            selectedTerritory.missionary.progressDays}
                          g)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#0d0a07] rounded-full overflow-hidden border border-[#caa15a]/25">
                        <div
                          className="h-full bg-gradient-to-r from-[#8f6a34] to-[#e0b86e] rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(
                              5,
                              Math.round(
                                (selectedTerritory.missionary.progressDays /
                                  selectedTerritory.missionary.totalDays) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onStartMissionary &&
                        onStartMissionary(selectedTerritory.id)
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/50 text-[#f3ead7] text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <ReligionSvg
                          religionId={playerStateRel}
                          className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
                        />
                        <span>
                          Tebliğ (
                          {RELIGIONS[playerStateRel]?.name || "Devlet Dini"})
                        </span>
                      </span>
                      <span className="font-mono-num text-[#e0b86e] shrink-0 ml-2">
                        120A · 60g
                      </span>
                    </button>
                  )}
                </div>
              )}
          </div>
        </div>
      </div>

      {/* Right 6 Cols: Clean Owned Infrastructure Summary OR Focused Foreign Border Operations */}
      <div className="lg:col-span-6 space-y-3">
        {isSelectedPlayerOwned ? (
          (() => {
            const builtStructures = BUILDINGS.filter(
              (b) => (selectedTerritory.buildings[b.id] || 0) > 0
            );
            const cQueue = selectedTerritory.constructionQueue || [];
            const rQueue = selectedTerritory.recruitmentQueue || [];
            const provInvest = computeInvestInProvinceEconomyCost(
              selectedTerritory,
              playerNation
            );
            const availLegacy = getNationLegacyPoints(playerNation);
            const canInvestProv = Boolean(
              onInvestInProvinceEconomy &&
                !selectedTerritory.isOccupied &&
                provInvest.currentInvested < provInvest.maxCap &&
                playerNation.treasury >= provInvest.goldCost &&
                availLegacy >= provInvest.legacyCost
            );

            return (
              <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-2xl p-4 space-y-3.5">
                {/* Per-Province Economy Investment */}
                {onInvestInProvinceEconomy && (
                  <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#f3ead7] flex items-center gap-1.5">
                        <AoH3GlyphSvg
                          name="gold"
                          className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
                        />
                        <span>Eyalet Ekonomisine Yatırım</span>
                      </span>
                      <span className="font-mono-num text-[11px] text-[#e0b86e]">
                        {provInvest.currentInvested}/{provInvest.maxCap}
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
                      <span className="text-[11px] text-[#b8a990]">
                        Günlük Üretim:{" "}
                        <strong className="text-emerald-400 font-mono-num">
                          +{provDev.effectiveDailyGdp}A/g
                        </strong>{" "}
                        (+{provInvest.gainGdp} GSYİH)
                      </span>
                      <button
                        type="button"
                        data-testid="province-invest-economy-btn"
                        disabled={!canInvestProv}
                        onClick={() =>
                          onInvestInProvinceEconomy(selectedTerritory.id)
                        }
                        className={`min-h-[36px] px-3 py-1 rounded-lg text-[11px] font-bold font-mono-num border transition-colors shrink-0 ${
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

                {/* Read-Only Built Structures Summary + Direct Link to Construction Drawer */}
                <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#f3ead7] flex items-center gap-1.5">
                      <Hammer className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                      <span>Kurulu Yapılar ({totalBuildingLevels} Kademe)</span>
                    </span>
                    {cQueue.length > 0 && (
                      <span className="text-[10.5px] font-mono-num text-amber-300 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{cQueue.length} inşaat sürüyor</span>
                      </span>
                    )}
                  </div>

                  {builtStructures.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {builtStructures.map((b) => (
                        <span
                          key={b.id}
                          className="px-2 py-1 rounded-lg bg-[#14100c] border border-[#caa15a]/30 text-[11px] text-[#e6dac4] font-medium"
                        >
                          {getBuildingDisplayName(b, gameMode)}{" "}
                          <strong className="font-mono-num text-[#e0b86e]">
                            Sv.{selectedTerritory.buildings[b.id]}
                          </strong>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#9b8e78]">
                      Bu eyalette henüz kurulmuş yapı bulunmuyor.
                    </p>
                  )}

                  {onSetActiveTab && (
                    <button
                      type="button"
                      data-testid="province-open-construction-btn"
                      onClick={() => {
                        sound.playClick();
                        onSetActiveTab("CONSTRUCTION");
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/50 text-[#f3ead7] text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Hammer className="w-3.5 h-3.5 text-[#e0b86e]" />
                        <span>İnşaat Menüsünde Bina Kur / Geliştir</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#e0b86e]" />
                    </button>
                  )}
                </div>

                {/* Read-Only Garrison Breakdown + Direct Link to Military Drawer */}
                <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#f3ead7] flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                      <span>Garnizon &amp; Birlik Dağılımı</span>
                    </span>
                    <span className="font-mono-num text-[11px] text-[#e0b86e]">
                      İkmal Toleransı: {supplyGraceDays} gün
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num text-[11px]">
                    <div className="p-2 rounded-lg bg-[#14100c] border border-[#caa15a]/25">
                      <div className="text-[10px] text-[#a79880] font-sans truncate">
                        {activeArmyGen.infantryShort}
                      </div>
                      <div className="font-bold text-[#f3ead7]">
                        {formatTroopsShort(
                          selectedTerritory.units?.infantry || 0
                        )}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#14100c] border border-[#caa15a]/25">
                      <div className="text-[10px] text-[#a79880] font-sans truncate">
                        {activeArmyGen.armorShort}
                      </div>
                      <div className="font-bold text-[#e0b86e]">
                        {formatTroopsShort(selectedTerritory.units?.armor || 0)}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#14100c] border border-[#caa15a]/25">
                      <div className="text-[10px] text-[#a79880] font-sans truncate">
                        {activeArmyGen.airArtilleryShort}
                      </div>
                      <div className="font-bold text-[#d8cbb5]">
                        {formatTroopsShort(
                          selectedTerritory.units?.airDrone || 0
                        )}
                      </div>
                    </div>
                  </div>

                  {rQueue.length > 0 && (
                    <div className="text-[11px] font-mono-num text-amber-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {rQueue.length} birlik eğitimi devam ediyor
                      </span>
                    </div>
                  )}

                  {onSetActiveTab && (
                    <button
                      type="button"
                      data-testid="province-open-military-btn"
                      onClick={() => {
                        sound.playClick();
                        onSetActiveTab("MILITARY");
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/50 text-[#f3ead7] text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5 text-[#e0b86e]" />
                        <span>Ordugâh&apos;ta Asker Topla &amp; Yönet</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#e0b86e]" />
                    </button>
                  )}
                </div>
              </div>
            );
          })()
        ) : (
          (() => {
            const rel = getOrCreateRelation(
              relations,
              playerNation.id,
              selectedOwner.id
            );
            const playerWarScore = activeWar
              ? calculateWarPeaceBudget(activeWar, playerNation.id, territories)
                  .warBalanceScore
              : null;
            const ownerPersonality = resolveNationAiPersonality(
              selectedOwner,
              territories
            );
            const personalityMeta = AI_PERSONALITY_META[ownerPersonality];
            const ownerProvs = Object.values(territories).filter(
              (t) => t && t.ownerId === selectedOwner.id
            );
            const ownerTotalArmy = ownerProvs.reduce(
              (sum, t) => sum + (t.garrison || 0),
              0
            );
            const ownerTech = computeNationTechMetrics(
              selectedOwner,
              territories,
              gameMode
            );
            const ownerEconomySummary = computeNationEconomySummary(
              selectedOwner,
              territories
            );
            const bordersPlayer = selectedTerritory.neighbors.some(
              (nId) => territories[nId]?.ownerId === playerNation.id
            );
            const purchasePrice = calculateProvincePurchasePrice(
              selectedTerritory,
              selectedOwner,
              rel.score
            );
            const purchaseCheck = canAcceptLandPurchase({
              territory: selectedTerritory,
              sellerNation: selectedOwner,
              sellerPersonality: ownerPersonality,
              relationScore: rel.score,
              sellerProvCount: ownerProvs.length,
            });

            return (
              <>
                <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-2xl p-4 space-y-3.5">
                  <AoH3MenuBanner
                    artKey={activeWar ? "FORTRESS" : "COURT"}
                    branch={activeWar ? "MILITARY" : "ADMINISTRATION"}
                    icon={activeWar ? "sword" : "crown"}
                    title={cleanNationName(selectedOwner.name)}
                    subtitle={
                      activeWar
                        ? `Savaşta · Savaş Skoru ${
                            playerWarScore !== null && playerWarScore > 0
                              ? `+${playerWarScore}`
                              : playerWarScore ?? activeWar.attackerWarScore
                          }%`
                        : `${personalityMeta.name} · İlişki ${
                            rel.score > 0 ? `+${rel.score}` : rel.score
                          }`
                    }
                  />

                  {/* Foreign Nation Quick Intel */}
                  <div
                    data-testid="foreign-nation-intel-strip"
                    className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center"
                  >
                    <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/25 p-2">
                      <div className="text-[10px] text-[#b8a990]">Hazine</div>
                      <div className="font-mono-num text-xs font-bold text-[#e0b86e]">
                        {Math.floor(selectedOwner.treasury).toLocaleString(
                          "tr-TR"
                        )}{" "}
                        A
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="foreign-economy-hold-btn"
                      onPointerDown={foreignEconomyLongPress.onPointerDown}
                      onPointerUp={foreignEconomyLongPress.onPointerUp}
                      onPointerLeave={foreignEconomyLongPress.onPointerLeave}
                      onPointerCancel={foreignEconomyLongPress.onPointerCancel}
                      onClick={() => {
                        if (foreignEconomyLongPress.consumeLongPressFlag())
                          return;
                        if (onInspectNation) {
                          sound.playClick();
                          onInspectNation(selectedOwner.id);
                        }
                      }}
                      className="rounded-xl bg-[#1b1510] hover:bg-[#241c13] border border-[#caa15a]/35 p-2 text-center transition-colors cursor-pointer select-none"
                    >
                      <div className="text-[10px] text-[#b8a990] flex items-center justify-center gap-1">
                        <TrendingUp className="w-3 h-3 text-[#e0b86e]" />
                        <span>Ekonomi</span>
                      </div>
                      <div className="font-mono-num text-xs font-bold text-[#e0b86e]">
                        {ownerEconomySummary.totalEconomy.toLocaleString(
                          "tr-TR"
                        )}
                      </div>
                    </button>
                    <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/25 p-2">
                      <div className="text-[10px] text-[#b8a990]">Ordu</div>
                      <div className="font-mono-num text-xs font-bold text-[#f3ead7]">
                        {hasSelectedIntel
                          ? formatTroopsShort(ownerTotalArmy)
                          : "??? (Sis)"}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/25 p-2">
                      <div className="text-[10px] text-[#b8a990]">
                        Teknoloji &amp; Toprak
                      </div>
                      <div className="font-mono-num text-xs font-bold text-[#f3ead7]">
                        Sv.{ownerTech.techLevel.toFixed(1)} · {ownerProvs.length}Ş
                      </div>
                    </div>
                  </div>

                  {/* Primary Unified Diplomacy Launcher (Replaces Duplicate Country Diplomacy Grid) */}
                  {onInspectNation && (
                    <button
                      type="button"
                      data-testid="province-open-nation-diplomacy-btn"
                      onClick={() => {
                        sound.playClick();
                        onInspectNation(selectedOwner.id);
                      }}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] text-xs sm:text-sm font-extrabold flex items-center justify-between shadow cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Globe className="w-4 h-4 shrink-0" />
                        <span>
                          {cleanNationName(selectedOwner.name)} Diplomasi
                          Penceresini Aç
                        </span>
                      </span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}

                  {/* Province-Specific Wartime Siege Bombardment */}
                  {activeWar && (
                    <div className="bg-rose-950/40 border border-rose-500/40 rounded-xl p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-rose-200 inline-flex items-center gap-1.5">
                          <AoH3GlyphSvg
                            name="fortress"
                            className="w-3.5 h-3.5 text-rose-300 shrink-0"
                          />
                          <span>
                            {cleanProvinceName(selectedTerritory.name)} Kuşatma
                            Harekatı
                          </span>
                        </span>
                        <span className="font-mono-num text-xs font-bold text-[#e0b86e]">
                          Sur: %{wallHp}
                        </span>
                      </div>

                      {selectedTerritory.siege && (() => {
                        const siegePct = Math.max(
                          0,
                          Math.min(
                            100,
                            Math.round(selectedTerritory.siege.progress)
                          )
                        );
                        return (
                          <div className="p-2 rounded-lg bg-[#14100c]/90 border border-[#caa15a]/40 space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-[#f3ead7]">
                                Kuşatma (
                                {selectedTerritory.siege.attackerTroops.toLocaleString(
                                  "tr-TR"
                                )}{" "}
                                Asker)
                              </span>
                              <span className="font-mono-num text-[#e0b86e]">
                                {siegePct}/100
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#b8862d] to-[#facc15]"
                                style={{
                                  width: `${Math.max(siegePct > 0 ? 3 : 0, siegePct)}%`,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onSiegeBombardment(selectedTerritory.id, "ARTILLERY")
                          }
                          className="min-h-[42px] px-3 py-2 rounded-xl bg-[#221a12] hover:bg-[#2c2217] border border-[#caa15a]/45 text-left transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-bold text-[#f3ead7]">
                            {gameMode === "EMPIRES_1440" ||
                            gameMode === "EMPIRES_1512" ||
                            gameMode === "EMPIRES_1683"
                              ? "Darbzen Topçu Ateşi"
                              : "Topçu Bombardımanı"}
                          </div>
                          <div className="font-mono-num text-[10px] text-[#e0b86e]">
                            180A · Sur -%35 &amp; Garnizon -%10
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSiegeBombardment(
                              selectedTerritory.id,
                              "DRONE_RAID"
                            )
                          }
                          className="min-h-[42px] px-3 py-2 rounded-xl bg-[#221a12] hover:bg-[#2c2217] border border-[#caa15a]/45 text-left transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-bold text-[#f3ead7]">
                            {gameMode === "EMPIRES_1440" ||
                            gameMode === "EMPIRES_1512" ||
                            gameMode === "EMPIRES_1683"
                              ? "Şahi Topu & Lağımcı"
                              : gameMode === "WW2_1934"
                              ? "Ağır Obüs & Hava Akını"
                              : "SİHA & Nokta Baskını"}
                          </div>
                          <div className="font-mono-num text-[10px] text-[#e0b86e]">
                            220A · 20 Nüfuz · Sur -%45
                          </div>
                        </button>
                      </div>

                      {onOpenWarModal && (
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onOpenWarModal(activeWar.id);
                          }}
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-rose-900/60 hover:bg-rose-800/70 border border-rose-400/50 text-rose-100 text-xs font-bold flex items-center justify-between cursor-pointer"
                        >
                          <span>Savaş &amp; Barış Konferansı Masasını Aç</span>
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Province-Specific Peacetime Border Actions (Land Purchase & Province Ultimatum) */}
                  {!activeWar &&
                    bordersPlayer &&
                    (onOfferLandPurchase || onIssueProvinceUltimatum) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {onOfferLandPurchase && (
                          <button
                            type="button"
                            data-testid="btn-land-purchase"
                            onClick={() =>
                              onOfferLandPurchase(selectedTerritory.id)
                            }
                            title={purchaseCheck.reason}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/35 text-left flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="text-xs font-bold text-[#f3ead7] truncate">
                                Eyaleti Satın Al
                              </div>
                              <div className="text-[10.5px] font-mono-num flex items-center gap-1 flex-wrap">
                                <span className="text-amber-300">
                                  {purchasePrice.toLocaleString("tr-TR")}A
                                </span>
                                <span className="text-[#8e806a]">·</span>
                                <span
                                  className={
                                    purchaseCheck.willAccept
                                      ? "text-emerald-300 font-semibold"
                                      : "text-rose-300 font-semibold"
                                  }
                                >
                                  {purchaseCheck.willAccept ? "Kabul" : "Red"}
                                </span>
                              </div>
                            </div>
                            <Landmark className="w-4 h-4 text-[#e0b86e] shrink-0" />
                          </button>
                        )}

                        {onIssueProvinceUltimatum && (
                          <button
                            type="button"
                            data-testid="btn-province-ultimatum"
                            onClick={() =>
                              onIssueProvinceUltimatum(selectedTerritory.id)
                            }
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-rose-950/55 hover:bg-rose-900/65 border border-rose-500/45 text-left flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="text-xs font-bold text-rose-100 truncate">
                                Eyalet Ültimatomu
                              </div>
                              <div className="text-[10.5px] text-rose-300">
                                25 DP · Savaşsız İlhak Talebi
                              </div>
                            </div>
                            <ScrollText className="w-4 h-4 text-rose-300 shrink-0" />
                          </button>
                        )}
                      </div>
                    )}
                </div>

                <EconomySourcesPopover
                  nation={showForeignEconPopover ? selectedOwner : null}
                  territories={territories}
                  onClose={() => setShowForeignEconPopover(false)}
                />
              </>
            );
          })()
        )}
      </div>
    </div>
  );
};
