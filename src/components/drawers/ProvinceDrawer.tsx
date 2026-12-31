import React, { useMemo } from "react";
import { CommandDrawersProps } from "./drawerTypes";
import {
  BUILDINGS,
  RESOURCE_INFO,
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
  isAtWar,
} from "../../engine/simulationEngine";
import { isTerritoryEncircled } from "../../engine/seasonSupplyAndAiProfile";
import { computeProvinceSupplyContribution } from "../../engine/nationalSupplyEngine";
import { getTerritorySupplyGraceDays } from "../../engine/supplyLineEngine";
import { getProvinceWeather } from "../../engine/seasonalWeatherEngine";
import { computeVisibleTerritoryIds } from "../../engine/fogOfWarEngine";
import { TERRAIN_INFO } from "../../engine/core/terrainAndRulerHelpers";
import { getProvinceOwnArmies } from "../../engine/core/separateArmiesHelpers";
import {
  getProvinceCorridorNames,
  getProvinceStraitBadge,
} from "../../engine/straitsAndTradeEngine";
import { formatTroopsShort } from "../../utils/formatters";
import { sound } from "../../utils/soundEngine";
import { AoH3PaintedEmblem } from "../common/AoH3PaintedEmblem";
import {
  AoH3GlyphSvg,
  ReligionSvg,
} from "../illustrations/AoH3Illustrations";
import { BUILDING_GLYPH_MAP } from "./ConstructionDrawerSubparts";
import { CapitalRelocationCard } from "./province/CapitalRelocationCard";
import { ProvinceForeignSection } from "./province/ProvinceForeignSection";
import { ProvinceEconomyInvestCard } from "./economy/ProvinceEconomyInvestCard";
import { ProvinceModernOverviewCard } from "./province/ProvinceModernOverviewCard";
import { FrontierColonizationCard } from "../hud/FrontierColonizationCard";
import { CustomUnitShowcaseStrip } from "../modals/CustomUnitShowcaseStrip";
import { HOI4_HYBRID_PROFILE_ID } from "../../data/modProfiles";
import { useModProfiles } from "../../hooks/useModProfiles";
import { Hoi4ProvincePanel } from "../hud/hoi4/Hoi4ProvincePanel";

export const ProvinceDrawer: React.FC<CommandDrawersProps> = (props) => {
  const { onSetActiveTab, playerNation, playerEconomy, selectedTerritory, territories, nations, relations, wars, onAssimilateTerritory, onStartMissionary, onInvestInProvinceEconomy, onOfferLandPurchase, onIssueProvinceUltimatum, selectedArmyStackId = null, onSelectArmyStack, onMergeProvinceArmies, onSplitProvinceArmy, battles = [], onStartArmyOrderMode, onSetMoveRatio, onInspectNation, onOpenWarModal, onSiegeBombardment, onRelocateCapital, tick = 0, gameMode = "EMPIRES_1440", fogOfWarEnabled = true } = props;
  const { activeProfile } = useModProfiles();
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

  if (activeProfile.id === HOI4_HYBRID_PROFILE_ID) {
    return <Hoi4ProvincePanel {...props} />;
  }

  if (!selectedTerritory) {
    return (
      <div className="p-6 text-center text-xs text-[#b8a990] bg-[#14100c] rounded-2xl border border-[#caa15a]/35">
        Harita üzerinden incelemek veya yönetmek istediğiniz eyalete dokunun.
      </div>
    );
  }

  const isUnclaimedFrontier = Boolean(
    selectedTerritory.isUnclaimed || selectedTerritory.ownerId === "UNCLAIMED"
  );
  const selectedOwner =
    nations[selectedTerritory.ownerId] ||
    (isUnclaimedFrontier
      ? {
          ...playerNation,
          id: "UNCLAIMED",
          name: selectedTerritory.isUnexplored
            ? "Keşfedilmemiş Topraklar"
            : "Sahipsiz Topraklar",
          color: selectedTerritory.isUnexplored ? "#3a3022" : "#635847",
        }
      : undefined);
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
        <ProvinceModernOverviewCard
          territory={selectedTerritory}
          owner={selectedOwner}
          gameMode={gameMode}
          isPlayerOwned={isSelectedPlayerOwned}
          hasIntel={hasSelectedIntel}
          activeWar={activeWar}
          provRel={provRel}
          provCul={provCul}
          relDef={relDef}
          culDef={culDef}
          resMeta={resMeta}
          tMeta={tMeta}
          provDev={provDev}
          provinceWeather={provinceWeather}
          provSupplyContrib={provSupplyContrib}
          isCapitalSupplyConnected={isCapitalSupplyConnected}
          isEncircled={isEncircled}
          supplyGraceDays={supplyGraceDays}
          unsuppliedDays={unsuppliedDays}
          stBadge={stBadge}
          corridors={corridors}
          isCore={isCore}
          onInspectNation={onInspectNation}
        />

        <div className="space-y-2.5">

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
                        <AoH3PaintedEmblem
                          id="army"
                          size="2xs"
                          fallback={<AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 text-[#e0b86e]" />}
                        />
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
                              <AoH3GlyphSvg name="flag" className="w-3 h-3 text-[#e0b86e]" />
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
                              <AoH3GlyphSvg name="shield" className="w-3 h-3 text-amber-300" />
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
                    <CustomUnitShowcaseStrip
                      nation={playerNation}
                      units={selectedTerritory.units}
                      totalTroops={selectedTerritory.garrison}
                      gameMode={gameMode}
                      testId="province-stationed-custom-units"
                      compact
                    />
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
                      <AoH3GlyphSvg name="globe" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                      <span>Geçici işgal: Barış anlaşmasında ilhak edilmedikçe kalıcı toprağınız sayılmaz.</span>
                    </div>
                  ) : selectedTerritory.isAssimilating ? (
                    <div className="w-full p-2.5 rounded-xl bg-[#1b1510] border border-[#caa15a]/45 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-[#f3ead7]">
                        <span className="flex items-center gap-1.5">
                          <AoH3GlyphSvg name="globe" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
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
                        <AoH3GlyphSvg name="globe" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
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
                        180 Altın · ~60 gün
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
                            selectedTerritory.missionary.progressDays}{" "}
                          gün)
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
                        120 Altın · 60 gün
                      </span>
                    </button>
                  )}
                </div>
              )}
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

            return (
              <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-2xl p-4 space-y-3.5">
                <CapitalRelocationCard playerNation={playerNation} territory={selectedTerritory} territories={territories} currentTick={tick} onRelocateCapital={onRelocateCapital} />
                {/* AoH3-Style Illustrated Per-Province Economy Investment HUD */}
                {onInvestInProvinceEconomy && (
                  <ProvinceEconomyInvestCard
                    territory={selectedTerritory}
                    playerNation={playerNation}
                    territories={territories}
                    onInvestInProvinceEconomy={onInvestInProvinceEconomy}
                    dataTestId="province-invest-economy-btn"
                    compact
                  />
                )}

                {/* Read-Only Built Structures Summary + Direct Link to Construction Drawer */}
                <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#f3ead7] flex items-center gap-1.5">
                      <AoH3PaintedEmblem
                        id="nav_construction"
                        size="2xs"
                        fallback={<AoH3GlyphSvg name="hammer" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
                      />
                      <span>Kurulu Yapılar ({totalBuildingLevels} Kademe)</span>
                    </span>
                    {cQueue.length > 0 && (
                      <span className="text-[10.5px] font-mono-num text-amber-300 inline-flex items-center gap-1">
                        <AoH3GlyphSvg name="hammer" className="w-3 h-3 shrink-0" />
                        <span>{cQueue.length} inşaat sürüyor</span>
                      </span>
                    )}
                  </div>

                  {builtStructures.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {builtStructures.map((b) => (
                        <span
                          key={b.id}
                          className="px-2 py-1 rounded-lg bg-[#14100c] border border-[#caa15a]/30 text-[11px] text-[#e6dac4] font-medium inline-flex items-center gap-1.5"
                        >
                          <AoH3GlyphSvg
                            name={BUILDING_GLYPH_MAP[b.id] || "hammer"}
                            className="w-3 h-3 text-[#e0b86e] shrink-0"
                          />
                          <span>{getBuildingDisplayName(b, gameMode)}</span>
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
                        <AoH3GlyphSvg name="hammer" className="w-3.5 h-3.5 text-[#e0b86e]" />
                        <span>İnşaat Menüsünde Bina Kur / Geliştir</span>
                      </span>
                      <AoH3GlyphSvg name="speed" className="w-3.5 h-3.5 text-[#e0b86e]" />
                    </button>
                  )}
                </div>

                {/* Read-Only Garrison Breakdown + Direct Link to Military Drawer */}
                <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#f3ead7] flex items-center gap-1.5">
                      <AoH3PaintedEmblem
                        id="army"
                        size="2xs"
                        fallback={<AoH3GlyphSvg name="shield" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
                      />
                      <span>Garnizon &amp; Birlik Dağılımı</span>
                    </span>
                    <span className="font-mono-num text-[11px] text-[#e0b86e] inline-flex items-center gap-1">
                      <AoH3GlyphSvg name="caravan" className="w-3 h-3 shrink-0" />
                      <span>{supplyGraceDays} gün</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num text-[11px]">
                    <div className="p-2 rounded-lg bg-[#14100c] border border-[#caa15a]/25">
                      <div className="text-[10px] text-[#a79880] font-sans flex items-center justify-center gap-1 truncate">
                        <AoH3GlyphSvg name="shield" className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
                        <span className="truncate">{activeArmyGen.infantryShort}</span>
                      </div>
                      <div className="font-bold text-[#f3ead7] mt-0.5">
                        {formatTroopsShort(selectedTerritory.units?.infantry || 0)}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#14100c] border border-[#caa15a]/25">
                      <div className="text-[10px] text-[#a79880] font-sans flex items-center justify-center gap-1 truncate">
                        <AoH3GlyphSvg name="cavalry" className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
                        <span className="truncate">{activeArmyGen.armorShort}</span>
                      </div>
                      <div className="font-bold text-[#e0b86e] mt-0.5">
                        {formatTroopsShort(selectedTerritory.units?.armor || 0)}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#14100c] border border-[#caa15a]/25">
                      <div className="text-[10px] text-[#a79880] font-sans flex items-center justify-center gap-1 truncate">
                        <AoH3GlyphSvg name="artillery" className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
                        <span className="truncate">{activeArmyGen.airArtilleryShort}</span>
                      </div>
                      <div className="font-bold text-[#d8cbb5] mt-0.5">
                        {formatTroopsShort(selectedTerritory.units?.airDrone || 0)}
                      </div>
                    </div>
                  </div>

                  {rQueue.length > 0 && (
                    <div className="text-[11px] font-mono-num text-amber-300 flex items-center gap-1.5">
                      <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 shrink-0" />
                      <span>{rQueue.length} birlik eğitimi devam ediyor</span>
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
                        <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 text-[#e0b86e]" />
                        <span>Ordugâh&apos;ta Asker Topla &amp; Yönet</span>
                      </span>
                      <AoH3GlyphSvg name="speed" className="w-3.5 h-3.5 text-[#e0b86e]" />
                    </button>
                  )}
                </div>
              </div>
            );
          })()
        ) : isUnclaimedFrontier || selectedTerritory.isUnexplored ? (
          <FrontierColonizationCard
            territory={selectedTerritory}
            playerNation={playerNation}
            nations={nations}
            territories={territories}
          />
        ) : (
          <ProvinceForeignSection
            selectedTerritory={selectedTerritory}
            selectedOwner={selectedOwner}
            playerNation={playerNation}
            territories={territories}
            relations={relations}
            activeWar={activeWar}
            hasSelectedIntel={hasSelectedIntel}
            wallHp={wallHp}
            gameMode={gameMode}
            onInspectNation={onInspectNation}
            onOpenWarModal={onOpenWarModal}
            onSiegeBombardment={onSiegeBombardment}
            onOfferLandPurchase={onOfferLandPurchase}
            onIssueProvinceUltimatum={onIssueProvinceUltimatum}
          />
        )}
      </div>
    </div>
  );
};
