import React from 'react';
import {
  AlertTriangle,
  Anchor,
  Bot,
  Coins,
  Compass,
  Crown,
  Flame,
  Handshake,
  MapPin,
  Shield,
  Swords,
  Timer,
  TrendingDown,
  UserMinus,
} from 'lucide-react';
import {
  ActiveWar,
  AiCommanderDomainScope,
  AiCommanderStance,
  DiplomaticRelation,
  GameModeId,
  Nation,
} from '../../../types/game';
import { RulerDynastyCard } from '../../common/RulerDynastyCard';
import { computeNationTechMetrics } from '../../../data/world2026Data';
import { NationDiplomacySummary } from '../../../engine/nationDiplomacySummary';
import { formatRemainingDurationShort } from '../../../engine/diplomaticRealismEngine';
import {
  calculateNationEconomy,
  computeNationEconomySummary,
} from '../../../engine/simulationEngine';
import {
  CIVILIZATION_LEGACIES,
  CIVILIZATION_LEGACY_MAX_TIER,
  computeCivilizationLegacyModifiers,
} from '../../../engine/civilizationLegacyEngine';
import { useLongPress } from '../../common/EconomySourcesPopover';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { sound } from '../../../utils/soundEngine';
import {
  cleanNationName,
  formatNumber,
  formatTroopsShort,
} from '../../../utils/formatters';
import { DiplomaticActionType, PeaceDealType } from '../../drawers/drawerTypes';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';
import {
  AoH3StatEmblemItem,
  AoH3StatEmblemStrip,
} from '../../common/AoH3StatEmblemStrip';

export interface NationOverviewTabProps {
  summary: NationDiplomacySummary;
  isPlayerNation: boolean;
  playerNationId: string;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
  tick: number;
  gameMode: GameModeId;
  econ: ReturnType<typeof calculateNationEconomy>;
  economySummary: ReturnType<typeof computeNationEconomySummary>;
  techMetrics: ReturnType<typeof computeNationTechMetrics>;
  monthlyPopGrowthPct: number;
  capitalName: string;
  techCount: number;
  popLabel: string;
  netGoldLabel: string;
  grossDailyIncome: number;
  totalDailyExpense: number;
  worldRank: number;
  livingNationsCount: number;
  playerRel: DiplomaticRelation | null;
  activePlayerWar: ActiveWar | undefined;
  warBlockReason: string | null;
  vassalAnnexCost: number;
  aiCommanderEnabled: boolean;
  aiCommanderStance: AiCommanderStance;
  aiCommanderScope?: AiCommanderDomainScope;
  isPlayerAtWar: boolean;
  economyLongPress: ReturnType<typeof useLongPress>;
  onToggleAiCommander?: () => void;
  onSetAiCommanderStance?: (stance: AiCommanderStance) => void;
  onSetAiCommanderScope?: (scope: AiCommanderDomainScope) => void;
  onSelectInspectedNation: (nationId: string) => void;
  onFocusCapital: () => void;
  onOpenEconomyTab: () => void;
  onOpenDiplomacyTab: () => void;
  onDiplomaticAction: (
    targetNationId: string,
    action: DiplomaticActionType
  ) => void;
  onOpenMilitaryAidModal?: () => void;
  onPeaceDeal: (warId: string, dealType: PeaceDealType) => void;
  onOpenWarModal?: (warId: string) => void;
  onClose: () => void;
}

export const NationOverviewTab: React.FC<NationOverviewTabProps> = ({
  summary,
  isPlayerNation,
  playerNationId,
  nations,
  wars,
  tick,
  gameMode,
  econ,
  economySummary,
  techMetrics,
  monthlyPopGrowthPct,
  capitalName,
  techCount,
  popLabel,
  netGoldLabel,
  grossDailyIncome,
  totalDailyExpense,
  worldRank,
  livingNationsCount,
  playerRel,
  activePlayerWar,
  warBlockReason,
  vassalAnnexCost,
  aiCommanderEnabled,
  aiCommanderStance,
  aiCommanderScope = 'BOTH',
  isPlayerAtWar,
  economyLongPress,
  onToggleAiCommander,
  onSetAiCommanderStance,
  onSetAiCommanderScope,
  onSelectInspectedNation,
  onFocusCapital,
  onOpenEconomyTab,
  onOpenDiplomacyTab,
  onDiplomaticAction,
  onOpenMilitaryAidModal,
  onPeaceDeal,
  onOpenWarModal,
  onClose,
}) => {
  const totalActiveRelationsCount =
    summary.activeWars.length +
    summary.offensiveAllies.length +
    summary.defensivePacts.length +
    summary.tradePartners.length +
    summary.nonAggressionPacts.length +
    summary.activeTruces.length +
    summary.vassals.length;

  const stabilityPct = Math.max(
    0,
    Math.min(100, Math.round(summary.nation.stability))
  );
  const aePct = Math.max(
    0,
    Math.min(100, Math.round(summary.nation.aggressiveExpansion))
  );

  const estRegiments = Math.max(0, Math.round(summary.totalArmy / 1000));
  const estRegimentCap = Math.max(
    15,
    Math.round(
      Math.max(
        50_000,
        summary.provinceCount * 6_500 +
          Math.min(200_000, Math.round((econ.totalPopulation || 0) * 0.65))
      ) / 1000
    )
  );

  const legMods = computeCivilizationLegacyModifiers(summary.nation);
  const maxLegacyTiers =
    CIVILIZATION_LEGACIES.length * CIVILIZATION_LEGACY_MAX_TIER;

  const nationStatEmblems: AoH3StatEmblemItem[] = [
    {
      key: 'provinces',
      emblemId: 'nav_province',
      shortValue: String(summary.provinceCount),
      valueColorClass: 'text-[#fbf4e4]',
      label: 'Eyalet Sayısı ve Başkent',
      detail: `${summary.provinceCount} Toprak · Başkent: ${capitalName}`,
      actionLabel: 'Harita',
      onAction: onFocusCapital,
    },
    {
      key: 'army',
      emblemId: 'army',
      shortValue: `${estRegiments}/${estRegimentCap}`,
      valueColorClass: 'text-[#e0bc78]',
      label: 'Alay Sınırı ve Ordu Gücü',
      detail: `${estRegiments}/${estRegimentCap} Alay (${formatTroopsShort(summary.totalArmy)} Asker · Rez: ${formatTroopsShort(summary.nation.manpower)} · +${econ.dailyManpower}/g)`,
    },
    {
      key: 'economy',
      emblemId: 'nav_economy',
      shortValue: formatNumber(economySummary.totalEconomy),
      valueColorClass: 'text-emerald-300',
      label: isPlayerNation ? 'Devlet Ekonomisi' : 'Mevcut Ekonomi',
      detail: isPlayerNation
        ? `Toplam Ekonomi: ${economySummary.totalEconomy.toLocaleString('tr-TR')} · +${grossDailyIncome.toFixed(1)} / -${totalDailyExpense.toFixed(1)} (Enf %${summary.nation.inflation.toFixed(1)})`
        : `Toplam Ekonomi: ${economySummary.totalEconomy.toLocaleString('tr-TR')} (Kaynaklar için basılı tutun)`,
      actionLabel: 'Detay',
      onAction: onOpenEconomyTab,
      testId: 'modal-economy-tile',
      valueTestId: isPlayerNation ? undefined : 'modal-foreign-economy-value',
      pointerHandlers: economyLongPress,
    },
    {
      key: 'tech',
      emblemId: 'tech',
      shortValue: `Sv.${techMetrics.techLevel} · ${techCount}`,
      valueColorClass: 'text-sky-300',
      label: 'Teknoloji Seviyesi ve Araştırma',
      detail: `Seviye ${techMetrics.techLevel}/${techMetrics.maxTechLevel} (${techCount} Araştırma Açıldı · +${techMetrics.monthlyTechGrowth}/ay)`,
    },
    {
      key: 'legacy',
      emblemId: 'legacy',
      shortValue: `${legMods.totalUnlockedLegacyTiers}/${maxLegacyTiers}`,
      valueColorClass: 'text-amber-300',
      label: 'Açılan Medeniyet Mirası',
      detail: `${legMods.totalUnlockedLegacyTiers}/${maxLegacyTiers} Medeniyet Mirası Kademesi Açıldı`,
    },
    {
      key: 'treasury',
      emblemId: 'gold',
      shortValue: formatNumber(Math.round(summary.nation.treasury)),
      valueColorClass: 'text-[#e0b86e]',
      label: 'Hazine ve Günlük Bilanço',
      detail: `${Math.round(summary.nation.treasury).toLocaleString('tr-TR')} Altın (${netGoldLabel}/gün)`,
    },
    {
      key: 'population',
      emblemId: 'population',
      shortValue: popLabel,
      valueColorClass: 'text-[#f6ecd7]',
      label: 'Toplam Nüfus',
      detail: `${popLabel} Nüfus (+%${monthlyPopGrowthPct}/ay büyüme)`,
    },
    {
      key: 'stability',
      emblemId: 'nav_government',
      shortValue: `%${stabilityPct}`,
      valueColorClass: stabilityPct < 45 ? 'text-rose-300' : 'text-[#f6ecd7]',
      label: 'Devlet İstikrarı',
      detail: `İstikrar: %${stabilityPct}`,
    },
    {
      key: 'ae',
      emblemId: 'war',
      shortValue: `%${aePct}`,
      valueColorClass:
        aePct >= 75
          ? 'text-rose-400'
          : aePct >= 40
          ? 'text-amber-300'
          : 'text-[#f6ecd7]',
      label: 'Agresif Genişleme (Koalisyon Riski)',
      detail: `Agresif Genişleme (AE): %${aePct} / 100 · Savaş Yorgunluğu: %${Math.round(summary.nation.warExhaustion || 0)}`,
    },
    {
      key: 'rank',
      emblemId: 'trophy_rank',
      shortValue: `#${worldRank}`,
      valueColorClass: 'text-[#e0b86e]',
      label: 'Dünya Güç Sıralaması',
      detail: `Dünya #${worldRank} / ${livingNationsCount} Devlet · Prestij: ${techMetrics.prestige}`,
      actionLabel: 'Ekonomi',
      onAction: onOpenEconomyTab,
    },
  ];

  const aeVal = Math.min(
    100,
    Math.max(0, Math.round(summary.nation.aggressiveExpansion || 0))
  );
  const weVal = Math.min(
    100,
    Math.max(0, Math.round(summary.nation.warExhaustion || 0))
  );
  const coalitionActive =
    aeVal >= 100 ||
    wars.some(
      (w) =>
        w.isCoalitionWar &&
        (w.defenderId === summary.nation.id ||
          w.defenders.includes(summary.nation.id))
    );

  return (
    <>
      {/* Live Reigning Ruler, Skills, Heir & Dynasty Chronicle */}
      <RulerDynastyCard
        nation={summary.nation}
        gameMode={gameMode}
        tick={tick}
        compact
      />

      {/* Pure Visual Painted-Emblem National Stat Strip (Only custom visual icons + numbers underneath; tap to reveal name!) */}
      <AoH3StatEmblemStrip
        items={nationStatEmblems}
        testId="nation-overview-emblem-strip"
      />

      {/* Koalisyon / Agresiflik & Savaş Yorgunluğu Göstergesi */}
      <section
        data-testid="nation-coalition-status"
        className="grid grid-cols-1 sm:grid-cols-2 gap-2"
      >
        <div
          className={`rounded-xl border p-2.5 space-y-1.5 ${
            coalitionActive
              ? 'bg-rose-950/50 border-rose-500/60'
              : aeVal >= 75
              ? 'bg-amber-950/35 border-amber-500/45'
              : 'bg-[#120f0c] border-[#342d24]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#e0bc78] inline-flex items-center gap-1.5">
              <AoH3PaintedEmblem
                id="aggressive_threat"
                size="xs"
                fallback={<AoH3GlyphSvg name="flag" className="w-3.5 h-3.5 text-rose-400" />}
              />
              <span>Koalisyon &amp; Agresiflik</span>
            </span>
            <span
              className={`font-mono-num font-extrabold ${
                coalitionActive
                  ? 'text-rose-300'
                  : aeVal >= 75
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
            >
              {aeVal} / 100
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#0a0806] border border-[#3a3126] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                coalitionActive
                  ? 'bg-rose-500'
                  : aeVal >= 75
                  ? 'bg-amber-400'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${aeVal}%` }}
            />
          </div>
          <div className="text-[10px] text-[#b2a58f] leading-snug">
            {coalitionActive
              ? 'DÜNYA KOALİSYONU AKTİF! Agresiflik 100 eşiğine ulaştı.'
              : aeVal >= 75
              ? `Koalisyon tehlikesi yüksek! ${100 - aeVal} puan sonra tüm dünya savaş açar.`
              : "Agresiflik 100'e ulaşırsa bütün dünya koalisyon kurup savaş açar."}
          </div>
        </div>

        <div className="rounded-xl bg-[#120f0c] border border-[#342d24] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#e0bc78] inline-flex items-center gap-1.5">
              <AoH3PaintedEmblem
                id="army"
                size="xs"
                fallback={<AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 text-amber-400" />}
              />
              <span>Savaş Yorgunluğu</span>
            </span>
            <span
              className={`font-mono-num font-extrabold ${
                weVal >= 55
                  ? 'text-rose-300'
                  : weVal >= 25
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
            >
              %{weVal}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#0a0806] border border-[#3a3126] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                weVal >= 55
                  ? 'bg-rose-500'
                  : weVal >= 25
                  ? 'bg-amber-400'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${weVal}%` }}
            />
          </div>
          <div className="text-[10px] text-[#b2a58f] leading-snug">
            {weVal > 0
              ? `Vergi/Üretim -%${Math.round(weVal * 0.45)} · Ordu Morali -%${Math.round(
                  weVal * 0.42
                )} · Bakım +%${Math.round(weVal * 0.7)}`
              : 'Ülke dinç ve seferberliğe hazır. Uzun savaşlar ekonomiyi yıpratır.'}
          </div>
        </div>
      </section>

      {/* Compact Diplomatic Status Summary Strip (Full 11-category Pact Matrix lives exclusively in the İlişki Ağı tab) */}
      <section
        data-testid="overview-diplomacy-summary-strip"
        className="rounded-xl bg-[#120f0c] border border-[#342d24] p-2.5 space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            data-testid="modal-quota-strip"
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono-num tabular-nums font-bold"
          >
            <span className="text-rose-300 inline-flex items-center gap-1">
              <AoH3PaintedEmblem
                id="war"
                size="xs"
                fallback={<AoH3GlyphSvg name="sword" className="w-3 h-3 shrink-0" />}
              />
              <span>Savaş {summary.activeWars.length}</span>
            </span>
            <span className="text-[#5d5243]" aria-hidden="true">·</span>
            <span
              title={`${summary.quotas.tierLabel} İttifak Kontenjanı`}
              className="text-[#e0b86e] inline-flex items-center gap-1"
            >
              <AoH3PaintedEmblem
                id="offensive_pact"
                size="xs"
                fallback={<AoH3GlyphSvg name="handshake" className="w-3 h-3 shrink-0" />}
              />
              <span>
                İttifak {summary.pactCounts.activeAlliances}/
                {summary.quotas.maxAlliances}
              </span>
            </span>
            <span className="text-[#5d5243]" aria-hidden="true">·</span>
            <span
              title="Aktif Savunma Paktları"
              className="text-[#e0b86e] inline-flex items-center gap-1"
            >
              <AoH3PaintedEmblem
                id="defensive_pact"
                size="xs"
                fallback={<AoH3GlyphSvg name="shield" className="w-3 h-3 shrink-0" />}
              />
              <span>Savunma {summary.defensivePacts.length}</span>
            </span>
            <span className="text-[#5d5243]" aria-hidden="true">·</span>
            <span
              title={`${summary.quotas.tierLabel} Ticaret Kontenjanı`}
              className="text-[#e0b86e] inline-flex items-center gap-1"
            >
              <AoH3PaintedEmblem
                id="trade"
                size="xs"
                fallback={<AoH3GlyphSvg name="gold" className="w-3 h-3 shrink-0" />}
              />
              <span>
                Ticaret {summary.pactCounts.activeTradePacts}/
                {summary.quotas.maxTradePacts}
              </span>
            </span>
          </div>

          <button
            type="button"
            data-testid="overview-open-relations-web-btn"
            onClick={() => {
              sound.playClick();
              onOpenDiplomacyTab();
            }}
            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#221a12] hover:bg-[#2e2318] border border-[#caa15a]/45 text-[11px] font-bold text-[#e0b86e] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <AoH3PaintedEmblem
              id="nav_diplomacy"
              size="2xs"
              fallback={<Handshake className="w-3.5 h-3.5 shrink-0" />}
            />
            <span>İlişki Ağı ({totalActiveRelationsCount}) →</span>
          </button>
        </div>

        {/* High-priority active war enemies inline (so war alerts are visible at a glance without repeating all 11 categories) */}
        {summary.activeWars.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#2b241c]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300 mr-1">
              Savaşta:
            </span>
            {summary.activeWars.map((entry) => {
              const entryName = cleanNationName(entry.nation.name);
              const scoreLabel = `${(entry.warScore || 0) > 0 ? '+' : ''}${
                entry.warScore || 0
              }%`;
              return (
                <button
                  key={entry.nation.id}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onSelectInspectedNation(entry.nation.id);
                  }}
                  title={`${entryName} · Savaş Skoru ${scoreLabel}`}
                  className="px-1.5 py-0.5 rounded-lg border border-rose-500/50 bg-rose-950/35 hover:border-rose-400 flex items-center gap-1.5 text-[10.5px] font-bold text-rose-100 cursor-pointer"
                >
                  <NationFlagCanvasBadge
                    nationId={entry.nation.id}
                    flagCode={entry.nation.flagCode}
                    color={entry.nation.color}
                    width={22}
                    height={14}
                  />
                  <span className="truncate max-w-[110px]">{entryName}</span>
                  <span className="font-mono-num text-rose-300">{scoreLabel}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Player Controls OR Grouped Foreign Diplomatic Actions */}
      {isPlayerNation ? (
        <section className="rounded-xl bg-[#120f0c] border border-[#c89d54]/30 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AoH3PaintedEmblem
                id="doctrine_seal"
                size="sm"
                fallback={
                  <Bot
                    className={`w-4 h-4 ${
                      aiCommanderEnabled ? 'text-[#e0b86e]' : 'text-[#c89d54]'
                    }`}
                  />
                }
              />
              <div>
                <div className="text-xs font-bold text-[#f6ecd7]">
                  Otomatik Ordu Komutanı (YZ)
                </div>
                <div className="text-[10px] text-[#9b8e78]">
                  Açıkken ordularınızı otomatik yönetir ve savunur
                </div>
              </div>
            </div>

            {onToggleAiCommander && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onToggleAiCommander();
                }}
                aria-pressed={aiCommanderEnabled}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  aiCommanderEnabled
                    ? 'border-[#e0b86e] bg-[#251d13] text-[#e0b86e]'
                    : 'border-[#c89d54]/45 bg-[#211d18] hover:bg-[#2b251e] text-[#f0e6d2]'
                }`}
              >
                <span>
                  {aiCommanderEnabled
                    ? isPlayerAtWar
                      ? 'Açık · Durdur'
                      : 'Hazır · Kapat'
                    : 'Komutayı Devret'}
                </span>
              </button>
            )}
          </div>

          {onSetAiCommanderScope && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9b8e78] px-0.5">
                Komuta Kapsamı
              </div>
              <div
                className="grid grid-cols-3 gap-1.5 bg-[#1b1611] border border-[#2f2820] rounded-xl p-1"
                data-testid="modal-ai-scope-group"
              >
                {(
                  [
                    { id: 'LAND_ONLY', label: 'Sadece Kara' },
                    { id: 'NAVAL_ONLY', label: 'Sadece Donanma' },
                    { id: 'BOTH', label: 'Her İkisi' },
                  ] as const
                ).map((sc) => {
                  const active = aiCommanderScope === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      data-testid={`modal-ai-scope-${sc.id.toLowerCase()}`}
                      aria-pressed={active}
                      onClick={() => {
                        sound.playClick();
                        onSetAiCommanderScope(sc.id);
                      }}
                      className={`min-h-[36px] px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                        active
                          ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow'
                          : 'text-[#cfc3ae] hover:text-white hover:bg-[#272019]'
                      }`}
                    >
                      {sc.id === 'NAVAL_ONLY' && (
                        <Anchor className="w-3 h-3 shrink-0" />
                      )}
                      {sc.id === 'LAND_ONLY' && (
                        <Swords className="w-3 h-3 shrink-0" />
                      )}
                      <span className="truncate">{sc.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {onSetAiCommanderStance && (
            <div className="grid grid-cols-3 gap-1.5 bg-[#1b1611] border border-[#2f2820] rounded-xl p-1">
              {(
                [
                  { id: 'BALANCED', label: 'Dengeli' },
                  { id: 'AGGRESSIVE', label: 'Taarruz' },
                  { id: 'DEFENSIVE', label: 'Savunma' },
                ] as const
              ).map((st) => {
                const active = aiCommanderStance === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      sound.playClick();
                      onSetAiCommanderStance(st.id);
                    }}
                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow'
                        : 'text-[#cfc3ae] hover:text-white hover:bg-[#272019]'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-xl bg-[#120f0c] border border-[#c89d54]/30 p-3 space-y-2.5">
          {warBlockReason && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#1d1710] border border-[#caa15a]/45 text-[11px] text-[#f3ead7]">
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                <span className="leading-snug">{warBlockReason}</span>
              </div>
              {playerRel && playerRel.score > -30 && (
                <button
                  type="button"
                  onClick={() => onDiplomaticAction(summary.nation.id, 'INSULT')}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-600/35 hover:bg-rose-600/55 border border-rose-400/50 text-rose-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Flame className="w-3 h-3" />
                  <span>Hakaret (-30)</span>
                </button>
              )}
            </div>
          )}

          {/* Icon + Short Label Diplomatic Actions Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            {activePlayerWar ? (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  if (onOpenWarModal) {
                    onClose();
                    onOpenWarModal(activePlayerWar.id);
                  } else {
                    onPeaceDeal(activePlayerWar.id, 'WHITE_PEACE');
                  }
                }}
                className="min-h-[58px] px-2 py-1.5 rounded-xl bg-[#c89d54] hover:bg-[#d8b26e] text-[#110f0d] text-[11px] font-extrabold flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
              >
                <AoH3PaintedEmblem
                  id="non_aggression"
                  size="sm"
                  fallback={<Swords className="w-4 h-4 shrink-0" />}
                />
                <span className="leading-tight truncate max-w-full">
                  Barış Masası
                </span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="modal-declare-war-btn"
                onClick={() =>
                  onDiplomaticAction(summary.nation.id, 'DECLARE_WAR')
                }
                className={`min-h-[58px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer ${
                  warBlockReason
                    ? 'bg-rose-950/75 border border-rose-500/40 text-rose-200 hover:bg-rose-900/80'
                    : 'bg-rose-700 hover:bg-rose-600 text-white shadow'
                }`}
              >
                <AoH3PaintedEmblem
                  id="war"
                  size="sm"
                  fallback={<Swords className="w-4 h-4 shrink-0" />}
                />
                <span className="leading-tight truncate max-w-full">
                  Savaş İlanı
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="modal-improve-relations-btn"
              onClick={() => onDiplomaticAction(summary.nation.id, 'IMPROVE')}
              title="Diplomatik elçi gönder (+3/gün · 10 gün)"
              className="min-h-[58px] px-2 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#271f17] border border-[#caa15a]/40 text-[#f3ead7] text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
            >
              <AoH3PaintedEmblem
                id="non_aggression"
                size="sm"
                fallback={<Handshake className="w-4 h-4 shrink-0 text-[#e0b86e]" />}
              />
              <span className="leading-tight truncate max-w-full">+İlişki</span>
              <span className="text-[9px] text-[#e0b86e] font-mono-num">
                +3/g · 10g
              </span>
            </button>

            <button
              type="button"
              data-testid="modal-damage-relations-btn"
              onClick={() => onDiplomaticAction(summary.nation.id, 'DAMAGE')}
              title="İlişki bozma elçisi gönder (-3/gün · 10 gün)"
              className="min-h-[58px] px-2 py-1.5 rounded-xl bg-rose-950/40 hover:bg-rose-900/55 border border-rose-500/40 text-rose-200 text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
            >
              <AoH3PaintedEmblem
                id="aggressive_threat"
                size="sm"
                fallback={<TrendingDown className="w-4 h-4 shrink-0 text-rose-300" />}
              />
              <span className="leading-tight truncate max-w-full">-İlişki</span>
              <span className="text-[9px] text-rose-300 font-mono-num">
                -3/g · 10g
              </span>
            </button>

            <button
              type="button"
              data-testid="modal-insult-btn"
              onClick={() => onDiplomaticAction(summary.nation.id, 'INSULT')}
              title="Diplomatik hakaret (-30 ilişki · +1 prestij · 5 gün soğuma)"
              className="min-h-[58px] px-2 py-1.5 rounded-xl bg-rose-950/45 hover:bg-rose-900/55 border border-rose-500/40 text-rose-200 text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
            >
              <AoH3PaintedEmblem
                id="war"
                size="sm"
                fallback={<Flame className="w-4 h-4 shrink-0 text-rose-300" />}
              />
              <span className="leading-tight truncate max-w-full">
                Hakaret Et
              </span>
              <span className="text-[9px] text-rose-300 font-mono-num">
                {(() => {
                  const lastTick =
                    nations[playerNationId]?.lastInsultTickByNation?.[
                      summary.nation.id
                    ];
                  const rem =
                    lastTick !== undefined
                      ? Math.max(0, 5 - (tick - lastTick))
                      : 0;
                  return rem > 0 ? `${rem}g soğuma` : '-30 · 5g';
                })()}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onDiplomaticAction(summary.nation.id, 'TRADE')}
              className={`min-h-[58px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer ${
                playerRel?.hasTradeAgreement
                  ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] border-[#e0b86e]'
                  : 'bg-[#1b1510] hover:bg-[#271f17] border-[#caa15a]/40 text-[#f3ead7]'
              }`}
            >
              <AoH3PaintedEmblem
                id="trade"
                size="sm"
                fallback={
                  <Coins
                    className={`w-4 h-4 shrink-0 ${
                      playerRel?.hasTradeAgreement ? 'text-[#14100c]' : 'text-[#e0b86e]'
                    }`}
                  />
                }
              />
              <span className="leading-tight truncate max-w-full inline-flex items-center gap-0.5">
                <span>Ticaret</span>
                {playerRel?.hasTradeAgreement && (
                  <AoH3GlyphSvg name="check" className="w-3 h-3 shrink-0" />
                )}
              </span>
            </button>

            <button
              type="button"
              data-testid="modal-offensive-pact-btn"
              onClick={() =>
                onDiplomaticAction(summary.nation.id, 'OFFENSIVE_PACT')
              }
              className={`min-h-[58px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer ${
                playerRel?.allianceType === 'OFFENSIVE'
                  ? 'bg-[#251d14] border-[#e0b86e] text-[#e0b86e]'
                  : 'bg-[#1b1510] hover:bg-[#271f17] border-[#caa15a]/40 text-[#f3ead7]'
              }`}
            >
              <AoH3PaintedEmblem
                id="offensive_pact"
                size="sm"
                fallback={<Swords className="w-4 h-4 shrink-0 text-[#e0b86e]" />}
              />
              <span className="leading-tight truncate max-w-full">
                {playerRel?.allianceType === 'OFFENSIVE'
                  ? 'İttifak Feshi'
                  : 'Tam İttifak'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onDiplomaticAction(summary.nation.id, 'DEFENSIVE_PACT')
              }
              className={`min-h-[58px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer ${
                playerRel?.allianceType === 'DEFENSIVE'
                  ? 'bg-[#251d14] border-[#e0b86e] text-[#e0b86e]'
                  : 'bg-[#1b1510] hover:bg-[#271f17] border-[#caa15a]/40 text-[#f3ead7]'
              }`}
            >
              <AoH3PaintedEmblem
                id="defensive_pact"
                size="sm"
                fallback={<Shield className="w-4 h-4 shrink-0 text-[#e0b86e]" />}
              />
              <span className="leading-tight truncate max-w-full">
                {playerRel?.allianceType === 'DEFENSIVE'
                  ? 'Savunma Feshi'
                  : 'Savunma'}
              </span>
            </button>

            {(playerRel?.isAllied || playerRel?.allianceType) && (
              <>
                <button
                  type="button"
                  data-testid="modal-renew-alliance-btn"
                  onClick={() =>
                    onDiplomaticAction(summary.nation.id, 'RENEW_ALLIANCE')
                  }
                  title="15 DP · Aktif ittifakı 5 yıl daha uzat (+8 İlişki)"
                  className="min-h-[58px] px-2 py-1.5 rounded-xl bg-[#251d14] hover:bg-[#31261a] border border-[#e0b86e]/65 text-[#e0b86e] text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
                >
                  <AoH3PaintedEmblem
                    id="reforms_edict"
                    size="sm"
                    fallback={<Timer className="w-4 h-4 shrink-0 text-[#e0b86e]" />}
                  />
                  <span className="leading-tight truncate max-w-full">
                    Paktı Uzat
                  </span>
                  <span className="text-[9px] text-[#f3ead7] font-mono-num">
                    {typeof playerRel.allianceExpiresAtTick === 'number' &&
                    playerRel.allianceExpiresAtTick > tick
                      ? `${formatRemainingDurationShort(
                          playerRel.allianceExpiresAtTick - tick
                        )} → +5y`
                      : '+5 Yıl'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="modal-kick-ally-btn"
                  onClick={() =>
                    onDiplomaticAction(summary.nation.id, 'KICK_ALLY')
                  }
                  title="0 DP · Müttefiki tek taraflı olarak ittifaktan kov (-25 İlişki, 180 gün zorunlu ateşkes)"
                  className="min-h-[58px] px-2 py-1.5 rounded-xl bg-[#291414] hover:bg-[#381b1b] border border-red-400/55 text-red-200 text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
                >
                  <UserMinus className="w-4 h-4 shrink-0 text-red-300" />
                  <span className="leading-tight truncate max-w-full">
                    Müttefiki Kov
                  </span>
                  <span className="text-[9px] text-red-300/90 font-mono-num">
                    0 DP · -25 İlişki
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() =>
                onDiplomaticAction(summary.nation.id, 'NON_AGGRESSION')
              }
              className={`min-h-[58px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer ${
                playerRel?.hasNonAggression
                  ? 'bg-[#251d14] border-[#e0b86e] text-[#e0b86e]'
                  : 'bg-[#1b1510] hover:bg-[#271f17] border-[#caa15a]/40 text-[#f3ead7]'
              }`}
            >
              <AoH3PaintedEmblem
                id="non_aggression"
                size="sm"
                fallback={<Timer className="w-4 h-4 shrink-0 text-[#e0b86e]" />}
              />
              <span className="leading-tight truncate max-w-full inline-flex items-center gap-0.5">
                <span>
                  {playerRel?.hasNonAggression ? 'Saldırmaz' : 'Saldırmazlık'}
                </span>
                {playerRel?.hasNonAggression && (
                  <AoH3GlyphSvg name="check" className="w-3 h-3 shrink-0" />
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onDiplomaticAction(summary.nation.id, 'MILITARY_ACCESS')
              }
              title={
                playerRel?.hasMilitaryAccess &&
                playerRel.militaryAccessExpiresAtTick !== undefined
                  ? `Geçici Askerî Geçiş (Kalan: ${formatRemainingDurationShort(
                      playerRel.militaryAccessExpiresAtTick - tick
                    )}) · İptal için tıklayın`
                  : '10 DP · Askerî Geçiş İzni (+5 İlişki)'
              }
              className={`min-h-[58px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer ${
                playerRel?.hasMilitaryAccess
                  ? 'bg-[#251d14] border-[#e0b86e] text-[#e0b86e]'
                  : 'bg-[#1b1510] hover:bg-[#271f17] border-[#caa15a]/40 text-[#f3ead7]'
              }`}
            >
              <AoH3PaintedEmblem
                id="army"
                size="sm"
                fallback={<Compass className="w-4 h-4 shrink-0 text-[#e0b86e]" />}
              />
              <span className="leading-tight truncate max-w-full inline-flex items-center gap-0.5">
                <span>
                  {playerRel?.hasMilitaryAccess
                    ? playerRel.militaryAccessExpiresAtTick !== undefined
                      ? `Geçiş (${formatRemainingDurationShort(
                          playerRel.militaryAccessExpiresAtTick - tick
                        )})`
                      : 'Geçiş'
                    : 'Askerî Geçiş'}
                </span>
                {playerRel?.hasMilitaryAccess && (
                  <AoH3GlyphSvg name="check" className="w-3 h-3 shrink-0" />
                )}
              </span>
            </button>

            {!activePlayerWar && !playerRel?.hasMilitaryAccess && (
              <>
                <button
                  type="button"
                  data-testid={`diplo-offer-access-${summary.nation.id}`}
                  onClick={() =>
                    onDiplomaticAction(
                      summary.nation.id,
                      'OFFER_MILITARY_ACCESS'
                    )
                  }
                  title="10 DP + Altın · İlişki yetersizken altın teklif ederek geçici askerî geçiş koridoru açar"
                  className="min-h-[58px] px-2 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#271f17] border border-[#caa15a]/45 text-[#e0b86e] text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
                >
                  <AoH3PaintedEmblem
                    id="gold"
                    size="sm"
                    fallback={<Coins className="w-4 h-4 shrink-0 text-[#e0b86e]" />}
                  />
                  <span className="leading-tight truncate max-w-full">
                    Altınla Geçiş
                  </span>
                </button>

                {!playerRel?.isAllied &&
                  !playerRel?.allianceType &&
                  !playerRel?.hasNonAggression &&
                  summary.nation.vassalOf !== playerNationId && (
                    <button
                      type="button"
                      data-testid={`diplo-ultimatum-access-${summary.nation.id}`}
                      onClick={() =>
                        onDiplomaticAction(
                          summary.nation.id,
                          'ULTIMATUM_MILITARY_ACCESS'
                        )
                      }
                      title="16 DP · Zayıf devlete askerî geçiş ültimatomu gönderir (kabul ederse koridor açılır)"
                      className="min-h-[58px] px-2 py-1.5 rounded-xl bg-[#221419] hover:bg-[#2f1b22] border border-rose-500/40 text-rose-200 text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
                    >
                      <AoH3PaintedEmblem
                        id="aggressive_threat"
                        size="sm"
                        fallback={<AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />}
                      />
                      <span className="leading-tight truncate max-w-full">
                        Geçiş Ültim.
                      </span>
                    </button>
                  )}
              </>
            )}

            {summary.nation.vassalOf === playerNationId ? (
              <button
                type="button"
                data-testid="modal-annex-vassal-btn"
                onClick={() =>
                  onDiplomaticAction(summary.nation.id, 'ANNEX_VASSAL')
                }
                title="Vasal devleti ilhak et (+20 İlişki gerekir)"
                className="min-h-[58px] px-2 py-1.5 rounded-xl bg-[#241c13] hover:bg-[#31261a] border border-[#e0b86e]/60 text-[#e0b86e] text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
              >
                <AoH3PaintedEmblem
                  id="vassal"
                  size="sm"
                  fallback={<Crown className="w-4 h-4 shrink-0" />}
                />
                <span className="leading-tight truncate max-w-full">
                  İlhak ({vassalAnnexCost}A)
                </span>
              </button>
            ) : !activePlayerWar ? (
              <button
                type="button"
                data-testid="modal-ultimatum-vassal-btn"
                onClick={() =>
                  onDiplomaticAction(summary.nation.id, 'ULTIMATUM_VASSAL')
                }
                title="20 DP · Vasallık ültimatomu gönder"
                className="min-h-[58px] px-2 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#271f17] border border-[#caa15a]/45 text-[#e0b86e] text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
              >
                <AoH3PaintedEmblem
                  id="vassal"
                  size="sm"
                  fallback={<Crown className="w-4 h-4 shrink-0" />}
                />
                <span className="leading-tight truncate max-w-full">
                  Vasallık
                </span>
              </button>
            ) : null}

            {!activePlayerWar && onOpenMilitaryAidModal && (
              <button
                type="button"
                data-testid="modal-send-military-aid-btn"
                onClick={() => {
                  sound.playClick();
                  onOpenMilitaryAidModal();
                }}
                title="Bekleme süresi olmadan mevcut ordularınızdan seçerek askerî destek gönderin (Her 1.000 Asker = +1 İlişki, teknoloji kalitesi korunur)"
                className="min-h-[58px] px-2 py-1.5 rounded-xl bg-gradient-to-b from-[#292015] to-[#1b150e] hover:from-[#352a1b] hover:to-[#241c13] border border-[#e0b86e]/60 text-[#f8f0df] text-[11px] font-extrabold flex flex-col items-center justify-center gap-1 text-center cursor-pointer shadow-sm"
              >
                <AoH3PaintedEmblem
                  id="army"
                  size="sm"
                  fallback={<Swords className="w-4 h-4 text-[#e0b86e] shrink-0" />}
                />
                <span className="leading-tight truncate max-w-full text-[#e0b86e]">
                  Askerî Destek
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onFocusCapital}
              className="min-h-[54px] px-2 py-1.5 rounded-xl bg-[#211c16] hover:bg-[#2c251d] border border-[#42382b] text-[#f0e6d2] text-[11px] font-semibold flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
            >
              <AoH3PaintedEmblem
                id="nav_province"
                size="sm"
                fallback={<MapPin className="w-4 h-4 text-[#e0b86e] shrink-0" />}
              />
              <span className="leading-tight truncate max-w-full">Harita</span>
            </button>
          </div>

          {/* Covert Espionage Action Strip */}
          <div className="pt-2 border-t border-[#c89d54]/20 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid={`diplo-spy-fort-${summary.nation.id}`}
              onClick={() =>
                onDiplomaticAction(summary.nation.id, 'ESPIONAGE_SABOTAGE_FORT')
              }
              title="Kale Sabotajı (25 DP · 220 Altın)"
              className="min-h-[46px] px-2 py-1.5 rounded-xl bg-[#19130e] hover:bg-[#251c14] border border-[#c89d54]/30 text-[10.5px] font-bold text-[#f3ead7] flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
            >
              <span className="inline-flex items-center gap-1 truncate max-w-full">
                <AoH3GlyphSvg
                  name="fortress"
                  className="w-3 h-3 text-[#e0b86e] shrink-0"
                />
                <span>Sur Sabotaj</span>
              </span>
              <span className="font-mono-num text-[9.5px] text-[#e0b86e]">
                220A
              </span>
            </button>
            <button
              type="button"
              data-testid={`diplo-spy-revolt-${summary.nation.id}`}
              onClick={() =>
                onDiplomaticAction(summary.nation.id, 'ESPIONAGE_INCITE_REVOLT')
              }
              title="İsyan Kışkırt (30 DP · 260 Altın)"
              className="min-h-[46px] px-2 py-1.5 rounded-xl bg-[#19130e] hover:bg-[#251c14] border border-[#c89d54]/30 text-[10.5px] font-bold text-[#f3ead7] flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
            >
              <span className="inline-flex items-center gap-1 truncate max-w-full">
                <AoH3GlyphSvg
                  name="revolt"
                  className="w-3 h-3 text-[#e0b86e] shrink-0"
                />
                <span>İsyan Kışkırt</span>
              </span>
              <span className="font-mono-num text-[9.5px] text-[#e0b86e]">
                260A
              </span>
            </button>
            <button
              type="button"
              data-testid={`diplo-spy-siphon-${summary.nation.id}`}
              onClick={() =>
                onDiplomaticAction(
                  summary.nation.id,
                  'ESPIONAGE_SIPHON_TREASURY'
                )
              }
              title="Hazine & Bilim Sızdır (20 DP · 150 Altın)"
              className="min-h-[46px] px-2 py-1.5 rounded-xl bg-[#19130e] hover:bg-[#251c14] border border-[#c89d54]/30 text-[10.5px] font-bold text-[#e0b86e] flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
            >
              <span className="inline-flex items-center gap-1 truncate max-w-full">
                <AoH3GlyphSvg
                  name="scroll"
                  className="w-3 h-3 text-[#e0b86e] shrink-0"
                />
                <span>Hazine Sızdır</span>
              </span>
              <span className="font-mono-num text-[9.5px] text-[#e0b86e]">
                150A
              </span>
            </button>
          </div>
        </section>
      )}
    </>
  );
};
