import React, { useEffect, useMemo, useState } from "react";
import { CommandDrawersProps } from "./drawerTypes";
import {
  getArmyGenerationInfo,
  getNationModernizedTier,
} from "../../data/world2026Data";
import {
  computeNationManpowerCap,
  computeNationRegimentStats,
} from "../../engine/simulationEngine";
import { getUnifiedActiveTroops } from "../../engine/core/menuStatsLedger";
import { sound } from "../../utils/soundEngine";
import { cleanProvinceName, formatTroopsShort } from "../../utils/formatters";
import {
  AoH3GlyphName,
  AoH3GlyphSvg,
  AoH3MenuBanner,
} from "../illustrations/AoH3Illustrations";
import { AoH3PaintedEmblem } from "../common/AoH3PaintedEmblem";
import { ForcesFrontSection } from "./military/ForcesFrontSection";
import { RecruitMercenarySection } from "./military/RecruitMercenarySection";
import { CommandersSection } from "./military/CommandersSection";
import { NavalDockyardSection } from "./military/NavalDockyardSection";
import { MilitaryIndustryEquipmentSection } from "./military/MilitaryIndustryEquipmentSection";
import { EquipmentDoctrineSelector } from "./military/EquipmentDoctrineSelector";
import { computeNationNavalUpkeep } from "../../engine/navalFleetEngine";
import { computeNationIndustrialEquipmentProfile } from "../../engine/industrialEquipmentEngine";
import { HOI4_HYBRID_PROFILE_ID, MODERN_UI_PROFILE_ID } from "../../data/modProfiles";
import { useModProfiles } from "../../hooks/useModProfiles";
import { useModernModPrefs } from "../../hooks/useModernModPrefs";
import { Hoi4MilitaryPanel } from "../hud/hoi4/Hoi4MilitaryPanel";
import { useGameStore } from "../../store/useGameStore";
import { Wrench } from "lucide-react";

type MilitaryTab = "RECRUIT" | "INDUSTRY" | "FORCES" | "NAVY" | "COMMANDERS";

export const MilitaryDrawer: React.FC<CommandDrawersProps> = (props) => {
  const { onSetActiveTab, playerNation, playerEconomy, selectedTerritory, territories, nations, relations, wars, battles = [], movements, seaArmies = [], selectedSeaArmyId = null, navalFleets = [], selectedNavalFleetId = null, aiCommanderEnabled = false, aiCommanderStance = "BALANCED", aiCommanderScope = "BOTH", onRecruitUnit, onBatchRecruitUnits, onHireMercenary, onHireForeignMercenary, onRecruitOrAssignGeneral, onModernizeNationalArmy, onBuildNavalShip, onModernizeNationalNavy, onSelectTerritory, onSelectSeaArmy, onSelectNavalFleet, onStartArmyOrderMode, onStartSeaArmyOrder, onStartNavalFleetOrder, onStartBatchMarch, onGatherAllArmies, onToggleAiCommander, onSetAiCommanderStance, onSetAiCommanderScope, onOpenPlayerInvestments, onUpdateMilitaryFactoryShare, requestedMilitaryTab, onClose, tick = 0, gameMode = "EMPIRES_1440" } = props;
  const { activeProfile } = useModProfiles();
  const { prefs: modernPrefs } = useModernModPrefs();
  const openUnitDesignerModal = useGameStore((s) => s.openUnitDesignerModal);
  const hideEquipment =
    activeProfile.id === MODERN_UI_PROFILE_ID && modernPrefs.streamlinedMilitary;

  const [militaryTab, setMilitaryTab] = useState<MilitaryTab>(
    requestedMilitaryTab?.tab && !(hideEquipment && requestedMilitaryTab.tab === "INDUSTRY")
      ? requestedMilitaryTab.tab
      : "RECRUIT"
  );

  useEffect(() => {
    if (requestedMilitaryTab?.tab) {
      setMilitaryTab(
        hideEquipment && requestedMilitaryTab.tab === "INDUSTRY"
          ? "RECRUIT"
          : requestedMilitaryTab.tab
      );
    }
  }, [requestedMilitaryTab?.seq, requestedMilitaryTab?.tab, hideEquipment]);

  useEffect(() => {
    if (hideEquipment && militaryTab === "INDUSTRY") {
      setMilitaryTab("RECRUIT");
    }
  }, [hideEquipment, militaryTab]);

  const ownedProvinces = useMemo(
    () =>
      Object.values(territories)
        .filter((t) => t.ownerId === playerNation.id && !t.isOccupied)
        .sort(
          (a, b) =>
            Number(b.isCapital) - Number(a.isCapital) || b.garrison - a.garrison
        ),
    [territories, playerNation.id]
  );

  const preferredCityId =
    selectedTerritory &&
    selectedTerritory.ownerId === playerNation.id &&
    !selectedTerritory.isOccupied
      ? selectedTerritory.id
      : territories[playerNation.capitalTerritoryId]?.ownerId ===
          playerNation.id &&
        !territories[playerNation.capitalTerritoryId]?.isOccupied
      ? playerNation.capitalTerritoryId
      : ownedProvinces[0]?.id || "";

  const [recruitCityId, setRecruitCityId] = useState<string>(preferredCityId);

  // Sync recruitment target city immediately when the player clicks one of their provinces on the open map or unit card
  useEffect(() => {
    const reqTid = requestedMilitaryTab?.territoryId;
    if (reqTid && territories[reqTid]?.ownerId === playerNation.id && !territories[reqTid]?.isOccupied) {
      setRecruitCityId(reqTid);
      return;
    }
    if (
      selectedTerritory &&
      selectedTerritory.ownerId === playerNation.id &&
      !selectedTerritory.isOccupied
    ) {
      setRecruitCityId(selectedTerritory.id);
    }
  }, [selectedTerritory?.id, selectedTerritory?.ownerId, selectedTerritory?.isOccupied, requestedMilitaryTab?.territoryId, requestedMilitaryTab?.seq, playerNation.id, territories]);

  useEffect(() => {
    if (
      !recruitCityId ||
      !territories[recruitCityId] ||
      territories[recruitCityId].ownerId !== playerNation.id
    ) {
      setRecruitCityId(preferredCityId);
    }
  }, [recruitCityId, territories, playerNation.id, preferredCityId]);

  const activeRecruitCity =
    territories[recruitCityId] &&
    territories[recruitCityId].ownerId === playerNation.id
      ? territories[recruitCityId]
      : territories[preferredCityId] || null;

  const modernizedTier = getNationModernizedTier(playerNation);
  const activeArmyGen = getArmyGenerationInfo(gameMode, modernizedTier);
  const manpowerCap = computeNationManpowerCap(playerNation, territories, gameMode);
  const equipmentProfile = useMemo(
    () =>
      computeNationIndustrialEquipmentProfile({
        nation: playerNation,
        territories: ownedProvinces,
        wars,
        energyProductionMult: playerEconomy.energyProfile?.productionMultiplier ?? 1.0,
        gameMode,
      }),
    [playerNation, ownedProvinces, wars, playerEconomy.energyProfile?.productionMultiplier, gameMode]
  );
  const equipmentBonusPct = Math.round((equipmentProfile.combatMultiplier - 1) * 100);

  const relevantBattles = useMemo(
    () =>
      battles.filter(
        (b) =>
          b.attackerId === playerNation.id || b.defenderId === playerNation.id
      ),
    [battles, playerNation.id]
  );

  const relevantMovements = useMemo(
    () =>
      movements.filter((m) => {
        if (m.ownerId === playerNation.id) return true;
        const targetOwner = territories[m.toTerritoryId]?.ownerId;
        return targetOwner === playerNation.id;
      }),
    [movements, playerNation.id, territories]
  );

  const allPlayerArmies = useMemo(
    () =>
      Object.values(territories)
        .filter((t) => t.ownerId === playerNation.id && t.garrison >= 200)
        .sort((a, b) => b.garrison - a.garrison),
    [territories, playerNation.id]
  );

  const playerSeaArmies = useMemo(
    () =>
      seaArmies
        .filter((s) => s.ownerId === playerNation.id && s.troops > 0)
        .sort((a, b) => b.troops - a.troops),
    [seaArmies, playerNation.id]
  );

  const totalStandingArmy = useMemo(() => {
    let ownedGarrisons = 0;
    let stationedTroops = 0;
    for (const t of Object.values(territories)) {
      if (!t) continue;
      if (t.ownerId === playerNation.id) {
        ownedGarrisons += t.garrison || 0;
      }
      if (t.stationedArmies && t.stationedArmies.length > 0) {
        for (const st of t.stationedArmies) {
          if (st && st.ownerId === playerNation.id && st.troops > 0) {
            stationedTroops += st.troops;
          }
        }
      }
    }
    const fallbackStanding =
      ownedGarrisons +
      stationedTroops +
      playerSeaArmies.reduce((sum, s) => sum + (s.troops || 0), 0) +
      relevantMovements
        .filter((m) => m.ownerId === playerNation.id)
        .reduce((sum, m) => sum + (m.troops || 0), 0);
    return getUnifiedActiveTroops(playerEconomy, fallbackStanding);
  }, [territories, playerSeaArmies, relevantMovements, playerNation.id, playerEconomy]);

  const navalUpkeepInfo = useMemo(
    () => computeNationNavalUpkeep(playerNation.id, navalFleets),
    [playerNation.id, navalFleets]
  );

  const playerRegimentStats = useMemo(
    () =>
      computeNationRegimentStats(
        playerNation,
        ownedProvinces,
        totalStandingArmy,
        gameMode
      ),
    [playerNation, ownedProvinces, totalStandingArmy, gameMode]
  );

  const nationalSupply = playerEconomy.nationalSupply;
  const capitalDisplayName = useMemo(() => {
    const capT =
      (playerNation.capitalTerritoryId
        ? territories[playerNation.capitalTerritoryId]
        : undefined) ||
      ownedProvinces.find((p) => p.isCapital);
    return capT ? cleanProvinceName(capT.name) : "Başkent";
  }, [playerNation.capitalTerritoryId, territories, ownedProvinces]);

  if (activeProfile.id === HOI4_HYBRID_PROFILE_ID) {
    return <Hoi4MilitaryPanel {...props} />;
  }

  const bannerCfg =
    militaryTab === "FORCES"
      ? {
          artKey: "FORTRESS" as const,
          branch: "MILITARY" as const,
          title: "Ordularım, Filolar & Cephe",
          subtitle: `${formatTroopsShort(totalStandingArmy)} Toplam Asker · ${
            allPlayerArmies.length
          } Garnizon${
            playerSeaArmies.length > 0 ? ` · ${playerSeaArmies.length} Filo` : ""
          }`,
          icon: "shield" as AoH3GlyphName,
        }
      : militaryTab === "RECRUIT"
      ? {
          artKey: "INFANTRY" as const,
          branch: "MILITARY" as const,
          title: "Asker Toplama",
          subtitle: `Ordu ${formatTroopsShort(
            totalStandingArmy
          )} · İnsan Gücü ${(playerNation.manpower / 1000).toFixed(0)}/${(
            manpowerCap / 1000
          ).toFixed(0)}B`,
          icon: "sword" as AoH3GlyphName,
        }
      : militaryTab === "INDUSTRY"
      ? {
          artKey: "FORTRESS" as const,
          branch: "MILITARY" as const,
          title: "Askerî Sanayi & Teçhizat Depoları",
          subtitle: `Hazırlık %${equipmentProfile.readinessPct} · Sivil %${equipmentProfile.civilianFactoryShare} / Askerî %${equipmentProfile.militaryFactoryShare}`,
          icon: "hammer" as AoH3GlyphName,
        }
      : militaryTab === "NAVY"
      ? {
          artKey: "FORTRESS" as const,
          branch: "MILITARY" as const,
          title: "Kraliyet Tersanesi & Savaş Donanması",
          subtitle: `${navalUpkeepInfo.totalWarships} Savaş Gemisi · Günlük Bakım -${navalUpkeepInfo.dailyUpkeepGold.toLocaleString("tr-TR")} Altın`,
          icon: "anchor" as AoH3GlyphName,
        }
      : {
          artKey: "COURT" as const,
          branch: "MILITARY" as const,
          title:
            gameMode === "EMPIRES_1440" ||
            gameMode === "EMPIRES_1512" ||
            gameMode === "EMPIRES_1683" ||
            gameMode === "SICK_MAN_1876"
              ? "Paşalar & Serdarlar Divanı"
              : "Komutanlar & Kurmay Heyeti",
          subtitle: `${(playerNation.recruitedGeneralIds || []).length} Aktif Komutan · ${
            activeArmyGen.generationLabel
          }`,
          icon: "crown" as AoH3GlyphName,
        };

  return (
    <div className="space-y-3">
      {/* Illustrated Oil-Painting Header Banner */}
      <div className={militaryTab === "RECRUIT" ? "military-recruit-banner" : ""}>
      <AoH3MenuBanner
        artKey={bannerCfg.artKey}
        branch={bannerCfg.branch}
        title={bannerCfg.title}
        subtitle={bannerCfg.subtitle}
        icon={bannerCfg.icon}
        rightSlot={
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#14100c]/85 border border-[#caa15a]/35 font-mono-num text-[11px] text-[#e0b86e]">
            <span>{activeArmyGen.eraTitle}</span>
          </div>
        }
      />

      </div>

      {hideEquipment ? (
        <section
          data-testid="military-status-summary"
          className="rounded-xl border border-white/12 bg-[#14161b] p-2.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#d8dce6]">
              Hızlı Seferberlik Özeti
            </div>
            <span className="text-[10.5px] font-bold text-emerald-300">
              Teçhizatsız Mod Aktif
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num">
            <div className="rounded-lg bg-[#1b1e25] border border-white/10 px-2.5 py-1.5">
              <div className="text-[#989da8] text-[10px]">Toplam Ordu</div>
              <strong className="text-[#f5f6f8]">{formatTroopsShort(totalStandingArmy)}</strong>
            </div>
            <div className="rounded-lg bg-[#1b1e25] border border-white/10 px-2.5 py-1.5">
              <div className="text-[#989da8] text-[10px]">Alay Sınırı</div>
              <strong className={playerRegimentStats.currentRegiments > playerRegimentStats.regimentLimit ? "text-amber-300" : "text-emerald-300"}>
                {playerRegimentStats.currentRegiments}/{playerRegimentStats.regimentLimit}
              </strong>
            </div>
            <div className="rounded-lg bg-[#1b1e25] border border-white/10 px-2.5 py-1.5">
              <div className="text-[#989da8] text-[10px]">İkmal</div>
              <strong className={nationalSupply?.status === "CRITICAL" ? "text-rose-300" : nationalSupply?.status === "WARNING" ? "text-amber-300" : "text-emerald-300"}>
                {nationalSupply ? `${formatTroopsShort(nationalSupply.activeTroops)}/${formatTroopsShort(nationalSupply.totalCapacity)}` : "Hazır"}
              </strong>
            </div>
            <div className="rounded-lg bg-[#1b1e25] border border-white/10 px-2.5 py-1.5">
              <div className="text-[#989da8] text-[10px]">Donanma</div>
              <strong className="text-[var(--floda-mod-accent,#d8b97a)]">{navalUpkeepInfo.totalWarships} Gemi</strong>
            </div>
          </div>
        </section>
      ) : (
        <section data-testid="military-status-summary" className="rounded-2xl border border-[#caa15a]/35 bg-[#14100c] p-2.5 space-y-2 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#cabca2]">Ordu Durum Özeti</div>
            <span className={`text-[11px] font-bold ${equipmentProfile.status === "CRITICAL" ? "text-rose-300" : equipmentProfile.status === "LOW" ? "text-amber-300" : "text-emerald-300"}`}>
              {equipmentProfile.status === "CRITICAL" ? "Teçhizat kritik" : equipmentProfile.status === "LOW" ? "Stok düşük" : "Teçhizat yeterli"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num">
            <div className="rounded-lg bg-[#1b150f] border border-[#caa15a]/20 px-2.5 py-1.5"><div className="text-[#b8a990]">Hazırlık</div><strong className={equipmentProfile.readinessPct < 60 ? "text-rose-300" : "text-emerald-300"}>%{equipmentProfile.readinessPct}</strong></div>
            <div className="rounded-lg bg-[#1b150f] border border-[#caa15a]/20 px-2.5 py-1.5"><div className="text-[#b8a990]">İkmal</div><strong className={nationalSupply?.status === "CRITICAL" ? "text-rose-300" : nationalSupply?.status === "WARNING" ? "text-amber-300" : "text-emerald-300"}>{nationalSupply ? `${formatTroopsShort(nationalSupply.activeTroops)}/${formatTroopsShort(nationalSupply.totalCapacity)}` : "Hazır"}</strong></div>
            <div className="rounded-lg bg-[#1b150f] border border-[#caa15a]/20 px-2.5 py-1.5"><div className="text-[#b8a990]">Hafif Teçhizat</div><strong className="text-[#f3ead7]">{equipmentProfile.currentLight.toLocaleString("tr-TR")}/{equipmentProfile.targetLightReserve.toLocaleString("tr-TR")}</strong></div>
            <div className="rounded-lg bg-[#1b150f] border border-[#caa15a]/20 px-2.5 py-1.5"><div className="text-[#b8a990]">Ağır Teçhizat</div><strong className="text-[#f3ead7]">{equipmentProfile.currentHeavy.toLocaleString("tr-TR")}/{equipmentProfile.targetHeavyReserve.toLocaleString("tr-TR")}</strong></div>
          </div>
          <div className="flex items-start justify-between gap-2 text-[11px] min-w-0">
            <span className="text-[#d6c8b0]">{equipmentProfile.status === "CRITICAL" || equipmentProfile.status === "LOW" ? "Önce üretim payını artır, sonra asker topla." : "Stok yeterli; sıradaki adım asker toplamak."}</span>
            <button type="button" data-testid="military-summary-next-action" onClick={() => { sound.playClick(); setMilitaryTab(equipmentProfile.status === "CRITICAL" || equipmentProfile.status === "LOW" ? "INDUSTRY" : "RECRUIT"); }} className="min-h-[36px] shrink-0 rounded-lg bg-[#caa15a] px-3 py-1 font-bold text-[#14100c] cursor-pointer">{equipmentProfile.status === "CRITICAL" || equipmentProfile.status === "LOW" ? "Üretime git" : "Asker al"}</button>
          </div>
        </section>
      )}

      {/* 5-Tab Switcher + Unit Designer CTA */}
      <div className="landscape-left-sticky-tabs flex flex-col gap-1.5 pb-1.5 border-b border-[#caa15a]/25">
        <button
          type="button"
          data-testid="open-unit-designer-btn"
          onClick={() => {
            sound.playClick();
            openUnitDesignerModal(militaryTab === "NAVY" ? "naval" : "infantry");
          }}
          className="min-h-[44px] w-full px-3 py-2 rounded-xl border border-[#e0b86e]/55 bg-gradient-to-r from-[#241b11] via-[#2f2314] to-[#241b11] hover:brightness-110 text-xs sm:text-sm font-bold text-[#f6ecd7] flex items-center justify-between gap-2 cursor-pointer transition-all"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Wrench className="w-4 h-4 text-[#e0b86e] shrink-0" aria-hidden="true" />
            <span className="truncate">Birim Tasarımcısı (Asker · Tank · Deniz)</span>
          </span>
          <span className="text-[11px] font-extrabold text-[#e0b86e] shrink-0 whitespace-nowrap">
            Tasarla
          </span>
        </button>
        <div
          role="tablist"
          aria-label="Askerî Komuta Sekmeleri"
          className="flex gap-1 overflow-x-auto snap-x snap-mandatory bg-[#120e0a] p-1 rounded-xl border border-[#caa15a]/30 w-full"
        >
          {[
            { id: "RECRUIT" as const, label: "Asker Al", icon: "sword" as AoH3GlyphName, testId: "mil-tab-recruit" },
            ...(!hideEquipment
              ? [{ id: "INDUSTRY" as const, label: "Teçhizat", icon: "hammer" as AoH3GlyphName, testId: "mil-tab-industry" }]
              : []),
            { id: "FORCES" as const, label: "Ordular", icon: "shield" as AoH3GlyphName, testId: "mil-tab-forces" },
            { id: "NAVY" as const, label: "Deniz", icon: "anchor" as AoH3GlyphName, testId: "mil-tab-navy" },
            {
              id: "COMMANDERS" as const,
              label: gameMode === "EMPIRES_1440" || gameMode === "EMPIRES_1512" || gameMode === "EMPIRES_1683" || gameMode === "SICK_MAN_1876" ? "Paşalar" : "Subay",
              icon: "crown" as AoH3GlyphName,
              testId: "mil-tab-commanders",
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={militaryTab === t.id}
              data-testid={t.testId}
              onClick={() => { sound.playClick(); setMilitaryTab(t.id); }}
              className={`min-h-[44px] min-w-[74px] px-2 py-1 rounded-lg text-[11px] font-bold flex-1 snap-start items-center justify-center gap-1 transition-colors whitespace-nowrap truncate cursor-pointer ${
                militaryTab === t.id
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow"
                  : "text-[#e5d9c3] hover:text-[#faf3e3]"
              }`}
            >
              <AoH3GlyphSvg name={t.icon} className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          ))}
        </div>

        {/* Inline National Manpower & Army Strip (hidden on short landscape inside RECRUIT/INDUSTRY where panels already show telemetry) */}
        <div
          className={`flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] font-mono-num text-[#c5b79e] px-0.5 ${
            militaryTab === "RECRUIT" || militaryTab === "INDUSTRY"
              ? "[@media(max-height:540px)]:hidden"
              : ""
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <AoH3PaintedEmblem id="stat_attack" size="2xs" />
            <span>Ordu</span>
            <strong className="text-[#f3ead7]">
              {formatTroopsShort(playerEconomy.totalGarrison)}
            </strong>
          </span>
          <span className="text-[#caa15a]/40">·</span>
          <span
            data-testid="military-strip-regiments"
            className="inline-flex items-center gap-1"
            title={`Alay Sınırı (${formatTroopsShort(playerRegimentStats.limitTroops)}): Toprak (${playerRegimentStats.ownedTerritoryCount}): +${playerRegimentStats.territoryRegiments} · Nüfus: +${playerRegimentStats.populationRegiments} · İnsan Gücü: +${playerRegimentStats.manpowerRegiments} · Altyapı: +${playerRegimentStats.infrastructureRegiments}`}
          >
            <AoH3PaintedEmblem id="stat_defense" size="2xs" />
            <span>Alay</span>
            <strong
              className={
                playerRegimentStats.currentRegiments >
                playerRegimentStats.regimentLimit
                  ? "text-amber-300"
                  : "text-emerald-300"
              }
            >
              {playerRegimentStats.currentRegiments}/
              {playerRegimentStats.regimentLimit}
            </strong>
          </span>
          {nationalSupply && (
            <>
              <span className="text-[#caa15a]/40">·</span>
              <span data-testid="military-strip-supply" className="inline-flex items-center gap-1">
                <AoH3GlyphSvg name="caravan" className="w-3 h-3 text-[#caa15a] shrink-0" />
                <span>İkmal</span>
                <strong
                  className={
                    nationalSupply.status === "CRITICAL"
                      ? "text-rose-400"
                      : nationalSupply.status === "WARNING"
                      ? "text-amber-300"
                      : "text-emerald-300"
                  }
                >
                  {formatTroopsShort(nationalSupply.activeTroops)} /{" "}
                  {formatTroopsShort(nationalSupply.totalCapacity)}
                </strong>
              </span>
            </>
          )}
          <span className="text-[#caa15a]/40">·</span>
          <span className="inline-flex items-center gap-1">
            <AoH3GlyphSvg name="users" className="w-3 h-3 text-[#e0b86e] shrink-0" />
            <span>İnsan Gücü</span>
            <strong className="text-[#e0b86e]">
              {(playerNation.manpower / 1000).toFixed(1)}B /{" "}
              {(manpowerCap / 1000).toFixed(0)}B
            </strong>
          </span>
          <span className="text-[#caa15a]/40">·</span>
          <span>{activeArmyGen.generationLabel}</span>
          {!hideEquipment && (
            <>
              <span className="text-[#caa15a]/40">·</span>
              <button
                type="button"
                data-testid="military-strip-equipment"
                onClick={() => { sound.playClick(); setMilitaryTab("INDUSTRY"); }}
                title={`Hafif Teçhizat: ${equipmentProfile.currentLight.toLocaleString("tr-TR")} (${equipmentProfile.netDailyLight >= 0 ? "+" : ""}${equipmentProfile.netDailyLight}/g) · Ağır Teçhizat: ${equipmentProfile.currentHeavy.toLocaleString("tr-TR")} (${equipmentProfile.netDailyHeavy >= 0 ? "+" : ""}${equipmentProfile.netDailyHeavy}/g) · Savaş Gücü: ${equipmentBonusPct >= 0 ? "+" : ""}%${equipmentBonusPct}`}
                className="inline-flex min-w-0 max-w-full items-center gap-1 hover:underline cursor-pointer overflow-hidden"
              >
                <AoH3GlyphSvg name="hammer" className="w-3 h-3 text-[#e0b86e] shrink-0" />
                <span>Teçhizat</span>
                <strong
                  className={
                    equipmentProfile.status === "CRITICAL"
                      ? "text-rose-400"
                      : equipmentProfile.status === "LOW"
                      ? "text-amber-300"
                      : equipmentProfile.status === "SURPLUS"
                      ? "text-emerald-300"
                      : "text-[#e0b86e]"
                  }
                >
                  %{equipmentProfile.readinessPct} (
                  {equipmentBonusPct >= 0
                    ? `+%${equipmentBonusPct}`
                    : `-%${Math.abs(equipmentBonusPct)}`}
                  )
                </strong>
                <span className="inline min-w-0 max-w-[46vw] truncate text-[10px] text-[#d6c8b0]">
                  Hafif {equipmentProfile.currentLight.toLocaleString("tr-TR")} · Ağır {equipmentProfile.currentHeavy.toLocaleString("tr-TR")}
                </span>
              </button>
            </>
          )}
          <span className="text-[#caa15a]/40">·</span>
          <span className="inline-flex items-center gap-1">
            <AoH3PaintedEmblem id="stat_anchor" size="2xs" />
            <span>Donanma {navalUpkeepInfo.totalWarships}</span>
          </span>
        </div>
      </div>

      {militaryTab === "FORCES" && (
        <div
          className="text-[10.5px] text-[#c5b79e] flex flex-wrap items-center gap-x-3 gap-y-1 px-0.5"
          aria-label="Haritadaki ordu renkleri"
        >
          <span className="inline-flex items-center gap-1">
            <AoH3GlyphSvg name="flag" className="w-3 h-3 text-[#e0b86e]" />
            <span>Ülke Rengi</span>
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300">
            <AoH3GlyphSvg name="shield" className="w-3 h-3" />
            <span>Seçili / Ricat</span>
          </span>
          <span
            className="inline-flex items-center gap-1 text-[#b8a990]"
            title="Sağ çubuk: bağlantı varken dolu sarı; ikmal kesilirse zamanla düşer ve kırmızıya döner."
          >
            <AoH3GlyphSvg name="caravan" className="w-3 h-3 text-emerald-400" />
            <span>Sarı = İkmal Tam · Kırmızı = Kesik</span>
          </span>
        </div>
      )}
      {militaryTab === "FORCES" && (
        <ForcesFrontSection
          playerNation={playerNation}
          territories={territories}
          selectedTerritory={selectedTerritory}
          seaArmies={seaArmies}
          selectedSeaArmyId={selectedSeaArmyId}
          allPlayerArmies={allPlayerArmies}
          playerSeaArmies={playerSeaArmies}
          relevantBattles={relevantBattles}
          relevantMovements={relevantMovements}
          totalStandingArmy={totalStandingArmy}
          nationalSupply={nationalSupply}
          capitalName={capitalDisplayName}
          onOpenLogisticsInvestment={onOpenPlayerInvestments}
          aiCommanderEnabled={aiCommanderEnabled}
          aiCommanderStance={aiCommanderStance}
          aiCommanderScope={aiCommanderScope}
          onSelectTerritory={onSelectTerritory}
          onSelectSeaArmy={onSelectSeaArmy}
          onStartArmyOrderMode={onStartArmyOrderMode}
          onStartSeaArmyOrder={onStartSeaArmyOrder}
          onStartBatchMarch={onStartBatchMarch}
          onGatherAllArmies={onGatherAllArmies}
          onToggleAiCommander={onToggleAiCommander}
          onSetAiCommanderStance={onSetAiCommanderStance}
          onSetAiCommanderScope={onSetAiCommanderScope}
          onOpenRecruitTab={() => setMilitaryTab("RECRUIT")}
          onClose={onClose}
        />
      )}

      {!hideEquipment && militaryTab === "INDUSTRY" && (
        <>
          <EquipmentDoctrineSelector
            playerNation={playerNation}
            gameMode={gameMode}
            profile={equipmentProfile}
          />
          <MilitaryIndustryEquipmentSection
            playerNation={playerNation}
            ownedProvinces={ownedProvinces}
            wars={wars}
            gameMode={gameMode}
            energyProductionMult={playerEconomy.energyProfile?.productionMultiplier ?? 1.0}
            profile={equipmentProfile}
            onUpdateMilitaryFactoryShare={onUpdateMilitaryFactoryShare}
            onOpenRecruitTab={() => setMilitaryTab("RECRUIT")}
            onOpenConstruction={onSetActiveTab ? () => onSetActiveTab("CONSTRUCTION") : undefined}
          />
        </>
      )}

      {militaryTab === "RECRUIT" && (
        <RecruitMercenarySection
          playerNation={playerNation} playerEconomy={playerEconomy} territories={territories}
          nations={nations} relations={relations} wars={wars} tick={tick} gameMode={gameMode}
          ownedProvinces={ownedProvinces} activeRecruitCity={activeRecruitCity} setRecruitCityId={setRecruitCityId}
          modernizedTier={modernizedTier} activeArmyGen={activeArmyGen} capitalName={capitalDisplayName}
          equipmentProfile={equipmentProfile} hideEquipment={hideEquipment} onOpenIndustryTab={() => setMilitaryTab("INDUSTRY")}
          onOpenLogisticsInvestment={onOpenPlayerInvestments} onSelectTerritory={onSelectTerritory}
          onRecruitUnit={onRecruitUnit} onBatchRecruitUnits={onBatchRecruitUnits}
          onHireMercenary={onHireMercenary} onHireForeignMercenary={onHireForeignMercenary}
          onModernizeNationalArmy={onModernizeNationalArmy}
          focusedUnitRequest={requestedMilitaryTab?.tab === "RECRUIT" && requestedMilitaryTab.unitType ? { unitType: requestedMilitaryTab.unitType, seq: requestedMilitaryTab.seq } : null}
        />
      )}

      {militaryTab === "NAVY" && (
        <NavalDockyardSection
          playerNation={playerNation}
          territories={territories}
          navalFleets={navalFleets}
          selectedNavalFleetId={selectedNavalFleetId}
          gameMode={gameMode}
          onBuildNavalShip={onBuildNavalShip}
          onModernizeNationalNavy={onModernizeNationalNavy}
          onSelectNavalFleet={onSelectNavalFleet}
          onStartNavalFleetOrder={onStartNavalFleetOrder}
          onClose={onClose}
        />
      )}

      {militaryTab === "COMMANDERS" && (
        <CommandersSection
          playerNation={playerNation}
          gameMode={gameMode}
          activeArmyGen={activeArmyGen}
          onRecruitOrAssignGeneral={onRecruitOrAssignGeneral}
        />
      )}
    </div>
  );
};
