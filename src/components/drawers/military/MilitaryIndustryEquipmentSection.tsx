import React, { useMemo, useState } from "react";
import type { ActiveWar, GameModeId, Nation, Territory } from "../../../types/game";
import {
  computeNationIndustrialEquipmentProfile,
  getEquipmentLabelsForMode,
  NationIndustrialEquipmentProfile,
} from "../../../engine/industrialEquipmentEngine";
import { sound } from "../../../utils/soundEngine";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import { EquipmentArsenalVisualCard } from "./EquipmentArsenalVisualCard";
export interface MilitaryIndustryEquipmentSectionProps {
  playerNation: Nation;
  ownedProvinces: Territory[];
  wars: ActiveWar[];
  gameMode: GameModeId;
  energyProductionMult?: number;
  profile?: NationIndustrialEquipmentProfile;
  onUpdateMilitaryFactoryShare?: (share: number) => void;
  onOpenRecruitTab?: () => void;
  onOpenConstruction?: () => void;
}
const STANCE_PRESETS = [
  {
    share: 25,
    title: "Barış Ekonomisi",
    shareTag: "%25 Askerî",
    desc: "Hızlı inşaat & gelir",
    testId: "industry-preset-25",
  },
  {
    share: 50,
    title: "Dengeli Üretim",
    shareTag: "%50 Askerî",
    desc: "Eşit büyüme & stok",
    testId: "industry-preset-50",
  },
  {
    share: 75,
    title: "Savaş Seferberliği",
    shareTag: "%75 Askerî",
    desc: "Azami silah üretimi",
    testId: "industry-preset-75",
  },
] as const;
export const MilitaryIndustryEquipmentSection: React.FC<
  MilitaryIndustryEquipmentSectionProps
> = ({
  playerNation,
  ownedProvinces,
  wars,
  gameMode,
  energyProductionMult = 1.0,
  profile: providedProfile,
  onUpdateMilitaryFactoryShare,
  onOpenRecruitTab,
  onOpenConstruction,
}) => {
  const labels = useMemo(() => getEquipmentLabelsForMode(gameMode), [gameMode]);
  const profile = useMemo(
    () =>
      providedProfile ??
      computeNationIndustrialEquipmentProfile({
        nation: playerNation,
        territories: ownedProvinces,
        wars,
        energyProductionMult,
        gameMode,
      }),
    [providedProfile, playerNation, ownedProvinces, wars, energyProductionMult, gameMode]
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
  const lightTargetPct = Math.min(
    100,
    Math.round((profile.targetLightReserve / Math.max(1, profile.maxLightCap)) * 100)
  );
  const heavyTargetPct = Math.min(
    100,
    Math.round((profile.targetHeavyReserve / Math.max(1, profile.maxHeavyCap)) * 100)
  );
  const daysToTarget = (current: number, target: number, netDaily: number) =>
    current >= target
      ? 0
      : netDaily > 0
      ? Math.ceil((target - current) / netDaily)
      : null;
  const lightDaysToTarget = daysToTarget(
    profile.currentLight,
    profile.targetLightReserve,
    profile.netDailyLight
  );
  const heavyDaysToTarget = daysToTarget(
    profile.currentHeavy,
    profile.targetHeavyReserve,
    profile.netDailyHeavy
  );
  const [sharePreview, setSharePreview] = useState<{ from: number; to: number; lightDelta: number; heavyDelta: number; civilianDelta: number } | null>(null);
  const applyShare = (nextShare: number) => {
    const projected = computeNationIndustrialEquipmentProfile({
      nation: { ...playerNation, militaryFactoryShare: nextShare },
      territories: ownedProvinces, wars, energyProductionMult, gameMode,
    });
    setSharePreview({
      from: profile.militaryFactoryShare,
      to: nextShare,
      lightDelta: projected.netDailyLight - profile.netDailyLight,
      heavyDelta: projected.netDailyHeavy - profile.netDailyHeavy,
      civilianDelta: Math.round((projected.constructionSpeedMult - profile.constructionSpeedMult) * 100),
    });
    onUpdateMilitaryFactoryShare?.(nextShare);
  };
  const statusMeta =
    profile.status === "CRITICAL"
      ? {
          tone: "border-rose-500/45 bg-rose-950/20",
          accent: "text-rose-300",
          bar: "bg-rose-500",
          label: "Kritik Açık",
          summary:
            "Birlikler eksik donanımla sahaya çıkıyor; muharebe gücü düşüyor. Askerî üretim payını artırın veya fabrika kurun.",
        }
      : profile.status === "LOW"
      ? {
          tone: "border-amber-500/40 bg-amber-950/15",
          accent: "text-amber-300",
          bar: "bg-amber-400",
          label: "Düşük Stok",
          summary:
            "Depolar hedef rezervin altında. Yeni asker basmadan önce askerî üretim payını yükseltmeniz önerilir.",
        }
      : profile.status === "SURPLUS"
      ? {
          tone: "border-emerald-500/35 bg-[#15110c]",
          accent: "text-emerald-300",
          bar: "bg-emerald-500",
          label: "Tam Donanımlı",
          summary:
            "Depolar dolu. Tüm birlikler tam teçhizatlı savaşır ve taarruz/savunma bonusu kazanır.",
        }
      : {
          tone: "border-[#caa15a]/40 bg-[#15110c]",
          accent: "text-[#e0b86e]",
          bar: "bg-[#e0b86e]",
          label: "Yeterli Stok",
          summary:
            "Mevcut ordunun ihtiyacı karşılanıyor. Büyük seferberlik öncesi yedek teçhizat biriktirebilirsiniz.",
        };
  return (
    <div
      data-testid="military-industry-panel"
      className="space-y-2.5 text-[#f3ead7]"
    >
      <EquipmentArsenalVisualCard
        profile={profile}
        labels={labels}
        gameMode={gameMode}
      />

      <section className={`rounded-2xl border p-3 space-y-2 ${statusMeta.tone}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#cabca2]">
              Ordu Donanım Hazırlığı
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span
                data-testid="industry-readiness-badge"
                className={`font-mono-num tabular-nums text-lg font-extrabold leading-none ${statusMeta.accent}`}
              >
                %{profile.readinessPct}
              </span>
              <span className={`text-xs font-bold ${statusMeta.accent}`}>
                {statusMeta.label}
              </span>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[10px] text-[#b8a990]">Savaş Gücü Etkisi</div>
            <div
              className={`font-mono-num tabular-nums text-sm font-extrabold ${
                combatBonusPct >= 0 ? "text-emerald-300" : "text-rose-300"
              }`}
            >
              {combatBonusPct >= 0
                ? `+%${combatBonusPct}`
                : `-%${Math.abs(combatBonusPct)}`}
            </div>
          </div>
        </div>
        <div className="h-1.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
          <div
            className={`h-full transition-all duration-200 ${statusMeta.bar}`}
            style={{ width: `${Math.min(100, Math.max(4, profile.readinessPct))}%` }}
          />
        </div>
        <p className="text-[11px] text-[#cfc2ab] leading-relaxed">
          {statusMeta.summary}
        </p>
      </section>
      <section
        data-testid="industry-next-action"
        className="rounded-2xl border border-[#caa15a]/35 bg-[#1a140e] p-3 flex items-center justify-between gap-3"
      >
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#b8a990]">
            Önerilen sonraki adım
          </div>
          <div className="text-xs font-bold text-[#f3ead7] mt-0.5">
            {profile.status === "CRITICAL" || profile.status === "LOW"
              ? "Stok açığını kapatmadan yeni asker toplama."
              : "Teçhizat yeterli; asker toplamaya geçebilirsin."}
          </div>
          <div className="text-[10px] text-[#b8a990] mt-0.5">
            Hafif hedef: {lightDaysToTarget === null ? "net üretim yetersiz" : lightDaysToTarget === 0 ? "hazır" : `${lightDaysToTarget} gün`} · Ağır hedef: {heavyDaysToTarget === null ? "net üretim yetersiz" : heavyDaysToTarget === 0 ? "hazır" : `${heavyDaysToTarget} gün`}
          </div>
        </div>
        {(profile.status === "CRITICAL" || profile.status === "LOW") && onUpdateMilitaryFactoryShare ? (
          <button type="button" data-testid="industry-recommended-action" onClick={() => { sound.playClick(); applyShare(75); }} className="min-h-[42px] shrink-0 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] px-3 py-1.5 text-[10px] font-extrabold text-[#14100c]">
            Askerî payı %75 yap
          </button>
        ) : onOpenRecruitTab ? (
          <button type="button" data-testid="industry-recommended-action" onClick={() => { sound.playClick(); onOpenRecruitTab(); }} className="min-h-[42px] shrink-0 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] px-3 py-1.5 text-[10px] font-extrabold text-[#14100c]">
            Asker toplamaya geç
          </button>
        ) : null}
      </section>
      <section className="rounded-2xl bg-[#14100c] border border-[#caa15a]/35 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-xs font-display font-bold text-[#f3ead7] truncate">
              Sanayi Üretim Dağılımı
            </h3>
            <p
              data-testid="industry-share-summary"
              className="text-[10.5px] font-mono-num text-[#b8a990]"
            >
              {labels.civilianLabel} %{profile.civilianFactoryShare} ·{" "}
              {labels.militaryLabel} %{profile.militaryFactoryShare}
            </p>
          </div>
          <span className="text-[10px] font-mono-num text-[#e0b86e] shrink-0">
            {profile.factoryLevels + profile.industrialComplexLevels} Fabrika ·{" "}
            {profile.artilleryFoundryLevels} Tophâne
          </span>
        </div>
        <div className="space-y-1.5">
          <div className="h-2.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden flex">
            <div
              className="h-full bg-gradient-to-r from-[#2563eb] to-[#60a5fa] transition-all duration-150"
              style={{ width: `${profile.civilianFactoryShare}%` }}
            />
            <div
              className="h-full bg-gradient-to-r from-[#d97706] to-[#dc2626] transition-all duration-150"
              style={{ width: `${profile.militaryFactoryShare}%` }}
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-sky-300 font-mono-num whitespace-nowrap">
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
              onChange={(e) => applyShare(Number(e.target.value))}
              className="flex-1 h-1.5 accent-[#e0b86e] cursor-pointer"
            />
            <span className="text-[10px] font-bold text-amber-300 font-mono-num whitespace-nowrap">
              Askerî %{profile.militaryFactoryShare}
            </span>
          </div>
          {sharePreview && sharePreview.from !== sharePreview.to && (
            <div data-testid="industry-share-preview" className="rounded-lg border border-[#caa15a]/25 bg-[#1c150e] px-2 py-1.5 text-[10px] text-[#d8cbb5]">
              <strong className="text-[#e0b86e]">Önce %{sharePreview.from} → şimdi %{sharePreview.to}</strong>
              <span className="ml-2">Hafif net {sharePreview.lightDelta >= 0 ? "+" : ""}{sharePreview.lightDelta}/g · Ağır net {sharePreview.heavyDelta >= 0 ? "+" : ""}{sharePreview.heavyDelta}/g · İnşaat {sharePreview.civilianDelta >= 0 ? "+" : ""}{sharePreview.civilianDelta}%</span>
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {STANCE_PRESETS.map((preset) => {
            const active = profile.militaryFactoryShare === preset.share;
            return (
              <button
                key={preset.share}
                type="button"
                data-testid={preset.testId}
                disabled={!onUpdateMilitaryFactoryShare}
                onClick={() => {
                  sound.playClick();
                  applyShare(preset.share);
                }}
                className={`px-2 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? "bg-gradient-to-b from-[#d8b164] to-[#b8893c] text-[#14100c] border-[#f0cc80] shadow"
                    : "bg-[#1a140e] hover:bg-[#241c13] text-[#e5d9c3] border-[#caa15a]/30"
                }`}
              >
                <div className="text-[10.5px] font-extrabold leading-tight truncate">
                  {preset.title}
                </div>
                <div
                  className={`text-[9.5px] font-mono-num font-bold leading-tight mt-0.5 ${
                    active ? "text-[#1e160d]/90" : "text-[#e0b86e]"
                  }`}
                >
                  {preset.shareTag}
                </div>
                <div
                  className={`text-[9px] leading-tight mt-0.5 truncate ${
                    active ? "text-[#1e160d]/80" : "text-[#a89a82]"
                  }`}
                >
                  {preset.desc}
                </div>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#caa15a]/20 text-[10.5px] font-mono-num">
          <div className="space-y-1">
            <div className="text-[10px] font-sans font-bold text-sky-300">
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
                className={
                  civIncomePct >= 0 ? "text-emerald-400" : "text-amber-300"
                }
              >
                {civIncomePct >= 0
                  ? `+%${civIncomePct}`
                  : `-%${Math.abs(civIncomePct)}`}
              </strong>
            </div>
          </div>
          <div className="space-y-1 border-l border-[#caa15a]/20 pl-3">
            <div className="text-[10px] font-sans font-bold text-amber-300">
              {labels.militaryLabel} Gücü
            </div>
            <div className="flex justify-between text-[#c5b79e]">
              <span>Aktif Kapasite</span>
              <strong className="text-[#f3ead7]">
                {profile.militaryCapacity.toFixed(1)}/
                {profile.totalIndustrialCapacity.toFixed(1)}
              </strong>
            </div>
            <div className="flex justify-between text-[#c5b79e]">
              <span>Savaş Durumu</span>
              <strong
                className={profile.isAtWar ? "text-rose-300" : "text-emerald-300"}
              >
                {profile.isAtWar ? "Cephe Tüketimi" : "Barış Stoğu"}
              </strong>
            </div>
          </div>
        </div>
      </section>
      <section className="rounded-2xl bg-[#14100c] border border-[#caa15a]/35 divide-y divide-[#caa15a]/20 overflow-hidden">
        <div className="px-3 py-2 text-[10px] text-[#b8a990] flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#caa15a]/20">
          <span><i className="inline-block w-2 h-2 rounded-full bg-emerald-500 mr-1" /> Mevcut stok</span>
          <span><i className="inline-block w-0.5 h-3 bg-[#f3ead7]/80 mr-1 align-middle" /> Hedef çizgisi</span>
          <span className="text-[#e0b86e]">Net = üretim − yıpranma</span>
        </div>
        <div data-testid="industry-light-stock" className="p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#faf3e3] truncate">
                {labels.lightLabel}
              </div>
              <div className="text-[11px] text-[#c7b9a2]">
                Piyade, Muhafız, Komando ve destek birlikleri için (1.000 asker ≈ 10 birim)
              </div>
            </div>
            <div className="text-right font-mono-num tabular-nums shrink-0">
              <div className="text-xs font-extrabold text-[#faf3e3]">
                {profile.currentLight.toLocaleString("tr-TR")}{" "}
                <span className="text-[10.5px] font-normal text-[#b8a990]">
                  / {profile.maxLightCap.toLocaleString("tr-TR")}
                </span>
              </div>
              <div
                className={`text-[10.5px] font-bold ${
                  profile.netDailyLight >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {profile.netDailyLight >= 0
                  ? `+${profile.netDailyLight}`
                  : profile.netDailyLight}
                /g net
              </div>
            </div>
          </div>
          <div className="relative h-2 rounded-full bg-[#0d0a07] border border-[#caa15a]/20 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                profile.currentLight < profile.targetLightReserve * 0.5
                  ? "bg-rose-500"
                  : "bg-emerald-500"
              }`}
              style={{ width: `${lightFillPct}%` }}
            />
            <div
              title={`Hedef Ordu Rezervi: ${profile.targetLightReserve}`}
              className="absolute top-0 bottom-0 w-0.5 bg-[#f3ead7]/80"
              style={{ left: `${lightTargetPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10.5px] font-mono-num text-[#cabca2]">
            <span>
              Üretim <strong className="text-emerald-300">+{profile.dailyLightProduction}</strong> · Yıpranma{" "}
              <strong className="text-rose-300">-{profile.dailyLightUpkeep}</strong>
            </span>
            <span>Hedef: {profile.targetLightReserve.toLocaleString("tr-TR")} · {lightDaysToTarget === null ? "net üretim yetersiz" : lightDaysToTarget === 0 ? "hazır" : `${lightDaysToTarget} gün`}</span>
          </div>
        </div>
        <div data-testid="industry-heavy-stock" className="p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#faf3e3] truncate">
                {labels.heavyLabel}
              </div>
              <div className="text-[11px] text-[#c7b9a2]">
                Tank, Süvari, Topçu, Kuşatma ve Hava Savunma için (1.000 asker ≈ 8–12 birim)
              </div>
            </div>
            <div className="text-right font-mono-num tabular-nums shrink-0">
              <div className="text-xs font-extrabold text-[#faf3e3]">
                {profile.currentHeavy.toLocaleString("tr-TR")}{" "}
                <span className="text-[10.5px] font-normal text-[#b8a990]">
                  / {profile.maxHeavyCap.toLocaleString("tr-TR")}
                </span>
              </div>
              <div
                className={`text-[10.5px] font-bold ${
                  profile.netDailyHeavy >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {profile.netDailyHeavy >= 0
                  ? `+${profile.netDailyHeavy}`
                  : profile.netDailyHeavy}
                /g net
              </div>
            </div>
          </div>
          <div className="relative h-2 rounded-full bg-[#0d0a07] border border-[#caa15a]/20 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                profile.currentHeavy < profile.targetHeavyReserve * 0.5
                  ? "bg-rose-500"
                  : "bg-amber-400"
              }`}
              style={{ width: `${heavyFillPct}%` }}
            />
            <div
              title={`Hedef Ordu Rezervi: ${profile.targetHeavyReserve}`}
              className="absolute top-0 bottom-0 w-0.5 bg-[#f3ead7]/80"
              style={{ left: `${heavyTargetPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10.5px] font-mono-num text-[#cabca2]">
            <span>
              Üretim <strong className="text-emerald-300">+{profile.dailyHeavyProduction}</strong> · Yıpranma{" "}
              <strong className="text-rose-300">-{profile.dailyHeavyUpkeep}</strong>
            </span>
            <span>Hedef: {profile.targetHeavyReserve.toLocaleString("tr-TR")} · {heavyDaysToTarget === null ? "net üretim yetersiz" : heavyDaysToTarget === 0 ? "hazır" : `${heavyDaysToTarget} gün`}</span>
          </div>
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2">
        {onOpenRecruitTab && (
          <button
            type="button"
            data-testid="industry-back-to-recruit-btn"
            onClick={() => {
              sound.playClick();
              onOpenRecruitTab();
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow"
          >
            <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 shrink-0" />
            <span>Asker Al&apos;a Geç</span>
          </button>
        )}
        {onOpenConstruction && (
          <button
            type="button"
            data-testid="industry-open-construction-btn"
            onClick={() => {
              sound.playClick();
              onOpenConstruction();
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#e0b86e] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <AoH3GlyphSvg name="hammer" className="w-3.5 h-3.5 shrink-0" />
            <span>Fabrika / Tophâne Kur</span>
          </button>
        )}
      </div>
    </div>
  );
};
interface RecruitEquipmentStripProps {
  profile: NationIndustrialEquipmentProfile;
  gameMode: GameModeId;
  onOpenIndustryTab?: () => void;
}
export const RecruitEquipmentSummaryStrip: React.FC<RecruitEquipmentStripProps> = ({
  profile,
  gameMode,
  onOpenIndustryTab,
}) => {
  const labels = useMemo(() => getEquipmentLabelsForMode(gameMode), [gameMode]);
  const isLow = profile.status === "LOW" || profile.status === "CRITICAL";
  return (
    <div
      data-testid="recruit-equipment-banner"
      className={`recruit-equipment-banner min-w-0 overflow-hidden flex items-center justify-between gap-2 px-2 py-1 rounded-lg border text-[10px] font-mono-num tabular-nums ${
        isLow
          ? "bg-amber-950/30 border-amber-500/40 text-amber-100"
          : "bg-[#110d09] border-[#caa15a]/25 text-[#d8cbb5]"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0 truncate">
        <AoH3GlyphSvg
          name="hammer"
          className={`w-3 h-3 shrink-0 ${isLow ? "text-amber-300" : "text-[#e0b86e]"}`}
        />
        <span className="truncate">
          <span className="text-[#a89b84] font-sans">{labels.lightShort}: </span>
          <strong className="text-[#faf3e3]">{profile.currentLight}</strong>
          <span
            className={
              profile.netDailyLight >= 0 ? " text-emerald-400" : " text-rose-400"
            }
          >
            {" "}
            ({profile.netDailyLight >= 0 ? `+${profile.netDailyLight}` : profile.netDailyLight})
          </span>
          <span className="text-[#caa15a]/40 mx-1">·</span>
          <span className="text-[#a89b84] font-sans">{labels.heavyShort}: </span>
          <strong className="text-[#faf3e3]">{profile.currentHeavy}</strong>
          <span
            className={
              profile.netDailyHeavy >= 0 ? " text-emerald-400" : " text-rose-400"
            }
          >
            {" "}
            ({profile.netDailyHeavy >= 0 ? `+${profile.netDailyHeavy}` : profile.netDailyHeavy})
          </span>
        </span>
      </div>
      {onOpenIndustryTab && (
        <button
          type="button"
          data-testid="recruit-manage-equipment-btn"
          onClick={() => {
            sound.playClick();
            onOpenIndustryTab();
          }}
          className="px-2 py-0.5 rounded-md bg-[#231b12] hover:bg-[#312518] border border-[#caa15a]/45 text-[9.5px] font-sans font-bold text-[#e0b86e] shrink-0 whitespace-nowrap cursor-pointer"
        >
          Teçhizat %{profile.readinessPct} →
        </button>
      )}
    </div>
  );
};
interface RecruitUnitEquipmentCostRowProps {
  lightCost: number;
  heavyCost: number;
  profile?: NationIndustrialEquipmentProfile;
  gameMode: GameModeId;
}
export const RecruitUnitEquipmentCostRow: React.FC<
  RecruitUnitEquipmentCostRowProps
> = ({ lightCost, heavyCost, profile, gameMode }) => {
  const labels = useMemo(() => getEquipmentLabelsForMode(gameMode), [gameMode]);
  const lowLight = profile ? profile.currentLight < lightCost : false;
  const lowHeavy =
    profile && heavyCost > 0 ? profile.currentHeavy < heavyCost : false;
  const isShort = lowLight || lowHeavy;
  return (
    <div
      className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg border text-[10px] font-mono-num tabular-nums ${
        isShort
          ? "bg-amber-950/25 border-amber-500/35 text-amber-200"
          : "bg-[#100c09] border-[#caa15a]/20 text-[#b8a990]"
      }`}
    >
      <span className="inline-flex items-center gap-1 min-w-0 truncate">
        <AoH3GlyphSvg
          name="hammer"
          className={`w-2.5 h-2.5 shrink-0 ${isShort ? "text-amber-300" : "text-[#e0b86e]"}`}
        />
        <span className="font-sans text-[#9e907a]">Teçhizat (1B):</span>
        <strong className={lowLight ? "text-amber-300" : "text-[#f3ead7]"}>
          {lightCost} {labels.lightShort}
        </strong>
        {heavyCost > 0 && (
          <>
            <span className="text-[#caa15a]/40">·</span>
            <strong className={lowHeavy ? "text-amber-300" : "text-[#e0b86e]"}>
              {heavyCost} {labels.heavyShort}
            </strong>
          </>
        )}
      </span>
      <span
        className={`text-[9.5px] font-sans font-bold shrink-0 ${
          isShort ? "text-amber-300" : "text-emerald-400"
        }`}
      >
        {isShort ? "Stok Az" : "Depo Hazır"}
      </span>
    </div>
  );
};
