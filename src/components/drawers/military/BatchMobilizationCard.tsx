import React, { useEffect, useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import {
  GameModeId,
  Nation,
  Territory,
  UnitType,
} from "../../../types/game";
import {
  getArmyGenerationInfo,
  getNationUnlockedMilTier,
} from "../../../data/world2026Data";
import {
  BatchCustomUnitCounts,
  BatchRecruitScope,
  BatchRecruitUnitMode,
  calculateRecruitGoldCost,
} from "../../../engine/empireAndArmyActions";
import { cleanProvinceName, formatTroopsShort } from "../../../utils/formatters";
import {
  AoH3GlyphName,
  AoH3GlyphSvg,
} from "../../illustrations/AoH3Illustrations";

export interface BatchUnitOptionRow {
  unitType: UnitType;
  shortName: string;
  title: string;
  line: "FRONTLINE" | "FLANK" | "SUPPORT";
  baseGold: number;
}

export interface BatchMobilizationCardProps {
  playerNation: Nation;
  gameMode: GameModeId;
  modernizedTier: number;
  activeArmyGen: ReturnType<typeof getArmyGenerationInfo>;
  ownedProvinces: Territory[];
  activeRecruitCity: Territory;
  unlockedUnits: BatchUnitOptionRow[];
  onModernizeNationalArmy: () => void;
  onBatchRecruitUnits: (
    scope: BatchRecruitScope,
    unitMode?: BatchRecruitUnitMode,
    territoryId?: string,
    roundsPerCity?: number,
    spawnTerritoryId?: string,
    customUnitCounts?: BatchCustomUnitCounts
  ) => void;
}

function getUnitGlyph(
  unitType: UnitType | "MIXED",
  line?: "FRONTLINE" | "FLANK" | "SUPPORT"
): AoH3GlyphName {
  if (unitType === "MIXED") return "sword";
  if (unitType === "infantry" || line === "FRONTLINE") return "shield";
  if (unitType === "armor" || line === "FLANK") return "cavalry";
  return "artillery";
}

export const BatchMobilizationCard: React.FC<BatchMobilizationCardProps> = ({
  playerNation,
  modernizedTier,
  activeArmyGen,
  ownedProvinces,
  activeRecruitCity,
  unlockedUnits,
  onModernizeNationalArmy,
  onBatchRecruitUnits,
}) => {
  const [panelMode, setPanelMode] = useState<"QUICK" | "CUSTOM">("QUICK");
  const [batchUnitMode, setBatchUnitMode] =
    useState<BatchRecruitUnitMode>("MIXED");
  const [explicitLocalSpawn, setExplicitLocalSpawn] = useState<boolean>(false);
  const [spawnProvinceId, setSpawnProvinceId] = useState<string>(
    () => activeRecruitCity?.id || ""
  );
  const [customMix, setCustomMix] = useState<BatchCustomUnitCounts>({
    infantry: 2000,
  });

  const unlockedMilTier = getNationUnlockedMilTier(playerNation);
  const hasPendingUpgrade = unlockedMilTier > modernizedTier;

  // Keep spawnProvinceId synced with activeRecruitCity unless user chose explicit local per-city spawn
  useEffect(() => {
    if (!explicitLocalSpawn && activeRecruitCity?.id) {
      setSpawnProvinceId(activeRecruitCity.id);
    }
  }, [activeRecruitCity?.id, explicitLocalSpawn]);

  // Keep spawnProvinceId valid if a province is lost or occupied
  useEffect(() => {
    if (
      spawnProvinceId &&
      !ownedProvinces.some((p) => p.id === spawnProvinceId)
    ) {
      setSpawnProvinceId(activeRecruitCity?.id || "");
    }
  }, [spawnProvinceId, ownedProvinces, activeRecruitCity?.id]);

  // Keep selected quick mode valid if unit list changes
  useEffect(() => {
    if (
      batchUnitMode !== "MIXED" &&
      !unlockedUnits.some((u) => u.unitType === batchUnitMode)
    ) {
      setBatchUnitMode("MIXED");
    }
  }, [batchUnitMode, unlockedUnits]);

  const spawnProvince = useMemo(
    () => ownedProvinces.find((p) => p.id === spawnProvinceId) || null,
    [ownedProvinces, spawnProvinceId]
  );

  const quickUnitOptions = useMemo(() => {
    const coreOptions: Array<{
      id: BatchRecruitUnitMode;
      label: string;
      icon: AoH3GlyphName;
    }> = [
      { id: "MIXED", label: "Karma", icon: "sword" },
      {
        id: "infantry",
        label: activeArmyGen.infantryShort,
        icon: "shield",
      },
      {
        id: "armor",
        label: activeArmyGen.armorShort,
        icon: "cavalry",
      },
      {
        id: "airDrone",
        label: activeArmyGen.airArtilleryShort,
        icon: "artillery",
      },
    ];
    const extraOptions = unlockedUnits
      .filter(
        (u) =>
          u.unitType !== "infantry" &&
          u.unitType !== "armor" &&
          u.unitType !== "airDrone"
      )
      .map((u) => ({
        id: u.unitType as BatchRecruitUnitMode,
        label: u.shortName,
        icon: getUnitGlyph(u.unitType, u.line),
      }));
    return [...coreOptions, ...extraOptions];
  }, [activeArmyGen, unlockedUnits]);

  const customTotals = useMemo(() => {
    let troops = 0;
    let gold = 0;
    let activeTypes = 0;
    for (const u of unlockedUnits) {
      const cnt = Math.max(0, Math.floor(customMix[u.unitType] || 0));
      if (cnt <= 0) continue;
      troops += cnt;
      gold += calculateRecruitGoldCost(u.unitType, cnt, playerNation);
      activeTypes += 1;
    }
    return { troops, gold, activeTypes };
  }, [customMix, unlockedUnits, playerNation]);

  const adjustCustomUnit = (unitType: UnitType, delta: number) => {
    setCustomMix((prev) => {
      const current = Math.max(0, Math.floor(prev[unitType] || 0));
      const next = Math.max(0, Math.min(20000, current + delta));
      const updated: BatchCustomUnitCounts = { ...prev };
      if (next <= 0) {
        delete updated[unitType];
      } else {
        updated[unitType] = next;
      }
      return updated;
    });
  };

  const effectiveSpawnId = spawnProvince?.id || undefined;
  const effectiveSpawnLabel = spawnProvince
    ? cleanProvinceName(spawnProvince.name)
    : null;
  const canAffordCustom =
    customTotals.troops >= 1000 &&
    playerNation.treasury >= customTotals.gold &&
    playerNation.manpower >= customTotals.troops;

  return (
    <div
      data-testid="military-batch-recruit-panel"
      className="batch-mobilization-card p-2.5 rounded-2xl bg-[#14100c] border border-[#caa15a]/35 space-y-2"
    >
      {/* Header + Quick / Custom Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
        <span className="text-[11px] font-extrabold text-[#e0b86e] flex items-center gap-1 min-w-0">
          <AoH3GlyphSvg name="bolt" className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Hızlı Toplu Seferberlik</span>
          <span className="px-1.5 py-0.5 rounded bg-[#241c13] border border-[#caa15a]/40 font-mono-num text-[9px] text-[#f3d285] shrink-0">
            {activeArmyGen.generationLabel}
          </span>
        </span>
        <div className="inline-flex rounded-lg bg-[#1b1510] border border-[#caa15a]/30 p-0.5 shrink-0">
          <button
            type="button"
            data-testid="military-batch-quick-tab"
            onClick={() => setPanelMode("QUICK")}
            className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold cursor-pointer transition-colors ${
              panelMode === "QUICK"
                ? "bg-[#c89d54] text-[#14100c]"
                : "text-[#cfc3ae] hover:text-white"
            }`}
          >
            Hızlı
          </button>
          <button
            type="button"
            data-testid="military-batch-custom-tab"
            onClick={() => setPanelMode("CUSTOM")}
            className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold cursor-pointer transition-colors ${
              panelMode === "CUSTOM"
                ? "bg-[#c89d54] text-[#14100c]"
                : "text-[#cfc3ae] hover:text-white"
            }`}
          >
            Özel Paket
          </button>
        </div>
      </div>

      {/* Inline Modernization Reminder if Higher Military Tech is Unlocked */}
      {hasPendingUpgrade && (
        <div className="rounded-xl px-2 py-1.5 bg-[#241b11] border border-[#e0b86e]/55 flex items-center justify-between gap-2">
          <span className="text-[10px] text-[#f3ead7] leading-tight min-w-0">
            Yeni nesil ordular açıldı — güncel birlikleri basmak için ordunuzu yükseltin.
          </span>
          <button
            type="button"
            data-testid="military-batch-modernize-btn"
            onClick={onModernizeNationalArmy}
            className="px-2 py-1 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] text-[10px] font-extrabold shrink-0 cursor-pointer whitespace-nowrap"
          >
            Yükselt
          </button>
        </div>
      )}

      {/* Spawn / Rally Province Selector */}
      <div className="rounded-xl bg-[#1a140f] border border-[#caa15a]/25 p-1.5 space-y-1">
        <div className="flex items-center justify-between gap-1.5 text-[10px]">
          <span className="font-bold text-[#e0b86e] flex items-center gap-1 min-w-0">
            <AoH3GlyphSvg name="pin" className="w-3 h-3 shrink-0" />
            <span className="truncate">Çıkış (Spawn) Eyaleti</span>
          </span>
          <button
            type="button"
            data-testid="military-batch-spawn-current-btn"
            onClick={() =>
              setSpawnProvinceId((cur) => {
                const next =
                  cur === activeRecruitCity.id ? "" : activeRecruitCity.id;
                setExplicitLocalSpawn(next === "");
                return next;
              })
            }
            className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold cursor-pointer truncate max-w-[55%] ${
              spawnProvinceId === activeRecruitCity.id
                ? "bg-[#c89d54] text-[#14100c] border-[#e0b86e]"
                : "bg-[#120e0a] text-[#d8cbb5] border-[#caa15a]/35 hover:border-[#e0b86e]"
            }`}
          >
            {spawnProvinceId === activeRecruitCity.id
              ? `✓ ${cleanProvinceName(activeRecruitCity.name)}`
              : `Seçili: ${cleanProvinceName(activeRecruitCity.name)}`}
          </button>
        </div>
        <select
          aria-label="Asker çıkış eyaleti"
          data-testid="military-batch-spawn-select"
          value={spawnProvinceId}
          onChange={(e) => {
            const val = e.target.value;
            setExplicitLocalSpawn(val === "");
            setSpawnProvinceId(val);
          }}
          className="w-full min-h-[30px] px-2 py-1 rounded-lg bg-[#120e0a] border border-[#caa15a]/35 text-[11px] font-semibold text-[#f3ead7] outline-none focus:border-[#e0b86e] cursor-pointer"
        >
          <option value="">Her eyalet kendi şehrinde çıkarsın</option>
          {ownedProvinces.map((prov) => (
            <option key={prov.id} value={prov.id}>
              {prov.isCapital ? "★ " : ""}
              {cleanProvinceName(prov.name)}
              {prov.id === activeRecruitCity.id ? " (Seçili)" : ""} —{" "}
              {formatTroopsShort(prov.garrison)} garnizon
            </option>
          ))}
        </select>
      </div>

      {panelMode === "QUICK" ? (
        <>
          <div className="batch-unit-grid grid grid-cols-2 sm:grid-cols-4 gap-1">
            {quickUnitOptions.map((u) => (
              <button
                key={u.id}
                type="button"
                data-testid={`military-batch-mode-${u.id}`}
                title={u.label}
                onClick={() => setBatchUnitMode(u.id)}
                className={`min-h-[34px] min-w-0 px-1.5 rounded-lg border text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer transition-colors overflow-hidden ${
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

          <div className="batch-scope-actions grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="military-batch-border-btn"
              onClick={() =>
                onBatchRecruitUnits(
                  "BORDER",
                  batchUnitMode,
                  activeRecruitCity.id,
                  1,
                  effectiveSpawnId
                )
              }
              className="min-h-[36px] min-w-0 px-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-extrabold cursor-pointer flex items-center justify-center gap-1 overflow-hidden"
            >
              <AoH3GlyphSvg
                name="shield"
                className="w-3 h-3 text-[#e0b86e] shrink-0"
              />
              <span className="truncate">Sınırlara</span>
            </button>
            <button
              type="button"
              data-testid="military-batch-all-btn"
              onClick={() =>
                onBatchRecruitUnits(
                  "ALL",
                  batchUnitMode,
                  activeRecruitCity.id,
                  1,
                  effectiveSpawnId
                )
              }
              className="min-h-[36px] min-w-0 px-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-extrabold cursor-pointer flex items-center justify-center gap-1 overflow-hidden"
            >
              <AoH3GlyphSvg
                name="globe"
                className="w-3 h-3 text-[#e0b86e] shrink-0"
              />
              <span className="truncate">Tüm Ülke</span>
            </button>
            <button
              type="button"
              data-testid="military-batch-single-max-btn"
              onClick={() =>
                onBatchRecruitUnits(
                  "SINGLE_MAX",
                  batchUnitMode,
                  activeRecruitCity.id,
                  1,
                  effectiveSpawnId
                )
              }
              className="min-h-[36px] min-w-0 px-1.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] text-[10.5px] font-extrabold cursor-pointer flex items-center justify-center gap-1 overflow-hidden shadow"
            >
              <AoH3GlyphSvg name="bolt" className="w-3 h-3 shrink-0" />
              <span className="truncate">Şehir Maks</span>
            </button>
          </div>
        </>
      ) : (
        <div className="space-y-2" data-testid="military-batch-custom-panel">
          <div className="flex items-center justify-between text-[10px] text-[#c5b79e] px-0.5">
            <span>İstediğin birlikleri seç — tüm eyaletlerde paralel basılır:</span>
            {customTotals.troops > 0 && (
              <button
                type="button"
                onClick={() => setCustomMix({})}
                className="inline-flex items-center gap-0.5 text-[#e0b86e] hover:text-white font-bold cursor-pointer shrink-0 ml-1"
              >
                <AoH3GlyphSvg name="speed" className="w-2.5 h-2.5" />
                <span>Sıfırla</span>
              </button>
            )}
          </div>

          <div className="space-y-1 max-h-[168px] overflow-y-auto pr-0.5">
            {unlockedUnits.map((u) => {
              const qty = Math.max(0, Math.floor(customMix[u.unitType] || 0));
              const rowGold =
                qty > 0
                  ? calculateRecruitGoldCost(u.unitType, qty, playerNation)
                  : 0;
              return (
                <div
                  key={u.unitType}
                  data-testid={`custom-batch-row-${u.unitType}`}
                  className={`rounded-xl px-2 py-1.5 border flex items-center justify-between gap-1.5 ${
                    qty > 0
                      ? "bg-[#221a11] border-[#e0b86e]/65"
                      : "bg-[#18130e] border-[#caa15a]/20"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold text-[#faf3e3] truncate">
                      {u.shortName}
                    </div>
                    <div className="text-[9.5px] font-mono-num text-[#b8a990] truncate">
                      {u.baseGold}A / 1B
                      {qty > 0 ? ` · ${rowGold.toLocaleString("tr-TR")}A` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`${u.shortName} azalt`}
                      data-testid={`custom-batch-dec-${u.unitType}`}
                      disabled={qty <= 0}
                      onClick={() => adjustCustomUnit(u.unitType, -1000)}
                      className="w-7 h-7 rounded-lg bg-[#120e0a] border border-[#caa15a]/35 text-[#f3ead7] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-9 text-center font-mono-num tabular-nums text-[11px] font-extrabold text-[#a7f3d0]">
                      {qty > 0 ? `${qty / 1000}B` : "0"}
                    </span>
                    <button
                      type="button"
                      aria-label={`${u.shortName} ekle`}
                      data-testid={`custom-batch-inc-${u.unitType}`}
                      onClick={() => adjustCustomUnit(u.unitType, 1000)}
                      className="w-7 h-7 rounded-lg bg-[#241c13] hover:bg-[#33271a] border border-[#e0b86e]/55 text-[#f3d285] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl bg-[#120e0a] border border-[#caa15a]/25 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono-num tabular-nums">
            <span className="text-[#f3ead7] font-bold">
              Toplam: {formatTroopsShort(customTotals.troops)} ({ownedProvinces.length} eyalet)
            </span>
            <span
              className={
                canAffordCustom ? "text-[#e0b86e] font-bold" : "text-rose-400 font-bold"
              }
            >
              {customTotals.gold.toLocaleString("tr-TR")} Altın
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="military-batch-custom-all-btn"
              disabled={!canAffordCustom}
              onClick={() =>
                onBatchRecruitUnits(
                  "ALL",
                  "MIXED",
                  activeRecruitCity.id,
                  1,
                  effectiveSpawnId,
                  customMix
                )
              }
              className={`min-h-[36px] min-w-0 px-2 rounded-xl text-[10.5px] font-extrabold flex items-center justify-center gap-1 overflow-hidden cursor-pointer ${
                canAffordCustom
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow"
                  : "bg-[#120e0a] text-[#6e624f] border border-[#caa15a]/20 cursor-not-allowed"
              }`}
            >
              <AoH3GlyphSvg name="globe" className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {effectiveSpawnLabel
                  ? `Tüm Eyaletlerde Bas → ${effectiveSpawnLabel}`
                  : "Tüm Eyaletlerde Bas"}
              </span>
            </button>
            <button
              type="button"
              data-testid="military-batch-custom-border-btn"
              disabled={!canAffordCustom}
              onClick={() =>
                onBatchRecruitUnits(
                  "BORDER",
                  "MIXED",
                  activeRecruitCity.id,
                  1,
                  effectiveSpawnId,
                  customMix
                )
              }
              className={`min-h-[36px] min-w-0 px-2 rounded-xl text-[10.5px] font-extrabold flex items-center justify-center gap-1 overflow-hidden cursor-pointer ${
                canAffordCustom
                  ? "bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7]"
                  : "bg-[#120e0a] text-[#6e624f] border border-[#caa15a]/20 cursor-not-allowed"
              }`}
            >
              <AoH3GlyphSvg
                name="shield"
                className="w-3 h-3 text-[#e0b86e] shrink-0"
              />
              <span className="truncate">
                {effectiveSpawnLabel
                  ? `Sınırlarda Bas → ${effectiveSpawnLabel}`
                  : "Sınır Eyaletlerinde Bas"}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
