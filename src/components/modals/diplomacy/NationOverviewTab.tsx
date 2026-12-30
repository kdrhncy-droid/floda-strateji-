import { useGameStore } from '../../../store/useGameStore';
import { AiLeaderNegotiationPanel } from './AiLeaderNegotiationPanel';
import { NationEmbargoActionButton } from './NationEmbargoActionButton';
import { NationSpyIntelSection } from './NationSpyIntelSection';
import React from 'react';
import {
  AlertTriangle,
  Anchor,
  Flame,
  Swords,
  TrendingDown,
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
import { getNationOverviewSupplementalEmblems } from './nationOverviewSupplementalEmblems';
import { formatRemainingDurationShort } from '../../../engine/diplomaticRealismEngine';
import {
  MILITARY_BASE_DAILY_RENT_GOLD,
  calculateMilitaryBaseLeaseCost,
  hasActiveMilitaryBase,
} from '../../../engine/militaryBaseEngine';
import {
  calculateNationEconomy,
  computeNationEconomySummary,
  computeNationRegimentStats,
} from '../../../engine/simulationEngine';
import { computeMonthlyManpowerGrowth } from '../../../engine/core/menuStatsLedger';
import {
  CIVILIZATION_LEGACIES,
  CIVILIZATION_LEGACY_MAX_TIER,
  computeCivilizationLegacyModifiers,
} from '../../../engine/civilizationLegacyEngine';
import { useLongPress } from '../../common/EconomySourcesPopover';
import { sound } from '../../../utils/soundEngine';
import {
  formatNumber,
  formatTroopsShort,
} from '../../../utils/formatters';
import { DiplomaticActionType, PeaceDealType } from '../../drawers/drawerTypes';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { CrispHudBadge } from '../../common/CrispHudBadge';
import {
  AoH3StatEmblemItem,
  AoH3StatEmblemStrip,
} from '../../common/AoH3StatEmblemStrip';

export interface NationOverviewTabProps {
  summary: NationDiplomacySummary;
  isPlayerNation: boolean;
  playerNationId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  tick: number;
  gameMode: GameModeId;
  econ: ReturnType<typeof calculateNationEconomy>;
  economySummary: ReturnType<typeof computeNationEconomySummary>;
  regimentStats?: ReturnType<typeof computeNationRegimentStats>;
  techMetrics: ReturnType<typeof computeNationTechMetrics>;
  monthlyPopGrowthPct: number;
  capitalName: string;
  techCount: number;
  popLabel: string;
  netGoldLabel: string;
  grossDailyIncome: number;
  totalDailyExpense: number;
  worldRank: number;
  playerWorldRank?: number;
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
  relations,
  wars,
  tick,
  gameMode,
  econ,
  economySummary,
  regimentStats,
  techMetrics,
  monthlyPopGrowthPct,
  capitalName,
  techCount,
  popLabel,
  netGoldLabel,
  grossDailyIncome,
  totalDailyExpense,
  worldRank,
  playerWorldRank,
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
  onSelectInspectedNation: _onSelectInspectedNation,
  onFocusCapital,
  onOpenEconomyTab,
  onOpenDiplomacyTab: _onOpenDiplomacyTab,
  onDiplomaticAction,
  onOpenMilitaryAidModal,
  onPeaceDeal,
  onOpenWarModal,
  onClose,
}) => {
  const stabilityPct = Math.max(
    0,
    Math.min(100, Math.round(summary.nation.stability))
  );
  const aePct = Math.max(
    0,
    Math.min(100, Math.round(summary.nation.aggressiveExpansion))
  );

  const setPlayerNationColor = useGameStore((s) => s.setPlayerNationColor);
  const estRegiments = regimentStats
    ? regimentStats.currentRegiments
    : Math.max(0, Math.round(summary.totalArmy / 1000));
  const estRegimentCap = regimentStats
    ? regimentStats.regimentLimit
    : Math.max(15, Math.round(Math.max(50_000, summary.provinceCount * 6_500) / 1000));
  const monthlyManpowerGain = computeMonthlyManpowerGrowth(econ.dailyManpower);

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
      valueColorClass:
        estRegiments > estRegimentCap ? 'text-amber-300' : 'text-[#e0bc78]',
      label: 'Alay Sınırı ve Ordu Gücü',
      detail: `${estRegiments}/${estRegimentCap} Alay (${formatTroopsShort(summary.totalArmy)} Asker · Rez: ${formatTroopsShort(summary.nation.manpower)} · +${monthlyManpowerGain.toLocaleString('tr-TR')}/ay)`,
    },
    {
      key: 'economy',
      emblemId: 'nav_economy',
      shortValue: formatNumber(economySummary.totalEconomy),
      valueColorClass: 'text-emerald-300',
      label: isPlayerNation ? 'Devlet Ekonomisi' : 'Mevcut Ekonomi',
      detail: isPlayerNation
        ? `Toplam Ekonomi: ${economySummary.totalEconomy.toLocaleString('tr-TR')} · +${Math.round(grossDailyIncome).toLocaleString('tr-TR')}/ay / -${Math.round(totalDailyExpense).toLocaleString('tr-TR')}/ay (Enf %${summary.nation.inflation.toFixed(1)})`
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
      shortValue: `Sv.${Math.floor(techMetrics.techLevel)}`,
      valueColorClass: 'text-sky-300',
      label: 'Teknoloji Seviyesi ve Araştırma',
      detail: `Seviye ${techMetrics.techLevel}/${techMetrics.maxTechLevel} (${techCount} Araştırma Açıldı · +${econ.effectiveMonthlyResearch.toFixed(1)}/ay)`,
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
      label: 'Hazine ve Aylık Bilanço',
      detail: `${Math.round(summary.nation.treasury).toLocaleString('tr-TR')} Altın (${netGoldLabel}/ay)`,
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
    ...getNationOverviewSupplementalEmblems(summary.nation, gameMode),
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
    <div data-testid="nation-overview-tab" className="space-y-3">
      {isPlayerNation && (
        <section className="flex flex-wrap items-center gap-3 rounded-xl border border-[#483a29] bg-[#17120e] p-2.5 text-xs text-[#e8d7b5]">
          <label className="flex items-center gap-2 font-bold">Ülke harita rengi
            <input aria-label="Ülke harita rengi" type="color" value={/^#[0-9a-f]{6}$/i.test(summary.nation.color) ? summary.nation.color : '#777777'} onChange={(event) => setPlayerNationColor(event.target.value)} className="h-8 w-12 cursor-pointer rounded border border-[#caa15a] bg-transparent" />
          </label>
          <button type="button" onClick={() => setPlayerNationColor(null)} className="min-h-[34px] rounded-lg border border-[#705b3c] px-3 font-bold hover:bg-[#30251a]">Varsayılana dön</button>
        </section>
      )}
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
              <CrispHudBadge id="ae" size="xs" />
              <span>Koalisyon &amp; Agresiflik</span>
            </span>
            <span
              className={`font-mono-num font-extrabold whitespace-nowrap shrink-0 ${
                coalitionActive
                  ? 'text-rose-300'
                  : aeVal >= 75
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
            >
              {aeVal}/100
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
              ? 'Agresiflik 100 eşiğinde: uygun yakın devletler koalisyon kurabilir.'
              : aeVal >= 75
              ? `Koalisyon tehlikesi yüksek! ${100 - aeVal} puan sonra tüm dünya savaş açar.`
              : "Agresiflik 100'e ulaşırsa uygun yakın devletler koalisyon kurabilir; ateşkesler korunur."}
          </div>
        </div>

        <div className="rounded-xl bg-[#120f0c] border border-[#342d24] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#e0bc78] inline-flex items-center gap-1.5">
              <CrispHudBadge id="army" size="xs" />
              <span>Savaş Yorgunluğu</span>
            </span>
            <span
              className={`font-mono-num font-extrabold whitespace-nowrap shrink-0 ${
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

      {/* Slim Treaty Quota Indicator (Full treaty & war network lives exclusively in the İlişki tab) */}
      <div
        data-testid="modal-quota-strip"
        className="rounded-xl bg-[#120f0c] border border-[#342d24] px-3 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11px] font-mono-num tabular-nums font-bold"
      >
        <span className="text-rose-300 inline-flex items-center gap-1.5">
          <CrispHudBadge id="war" size="2xs" />
          <span>Savaş {summary.activeWars.length}</span>
        </span>
        <span
          title={`${summary.quotas.tierLabel} İttifak Kontenjanı`}
          className="text-[#e0b86e] inline-flex items-center gap-1.5"
        >
          <CrispHudBadge id="offensive_pact" size="2xs" />
          <span>
            İttifak {summary.pactCounts.activeAlliances}/
            {summary.quotas.maxAlliances}
          </span>
        </span>
        <span
          title="Aktif Savunma Paktları"
          className="text-sky-300 inline-flex items-center gap-1.5"
        >
          <CrispHudBadge id="defensive_pact" size="2xs" />
          <span>Savunma {summary.defensivePacts.length}</span>
        </span>
        <span
          title={`${summary.quotas.tierLabel} Ticaret Kontenjanı`}
          className="text-amber-300 inline-flex items-center gap-1.5"
        >
          <CrispHudBadge id="trade" size="2xs" />
          <span>
            Ticaret {summary.pactCounts.activeTradePacts}/
            {summary.quotas.maxTradePacts}
          </span>
        </span>
      </div>

      {/* Player Controls OR Grouped Foreign Diplomatic Actions */}
      {isPlayerNation ? (onToggleAiCommander ? (
        <section className="rounded-xl bg-[#120f0c] border border-[#c89d54]/30 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CrispHudBadge id="army" size="sm" active={aiCommanderEnabled} />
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
      ) : null) : (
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

          <AiLeaderNegotiationPanel speakerNationId={summary.nation.id} />

          {/* Active AI Damage Relations Status Notice */}
          {(() => {
            const aiDamageRemDays =
              playerRel?.aiDamageRelationsUntilTick &&
              playerRel.aiDamageRelationsUntilTick > tick
                ? Math.max(1, playerRel.aiDamageRelationsUntilTick - tick)
                : 0;
            if (aiDamageRemDays <= 0) return null;
            return (
              <div
                data-testid="modal-ai-damage-relations-banner"
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-950/45 border border-rose-500/45 text-[11px] text-rose-100"
              >
                <TrendingDown className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                <span className="leading-snug">
                  <strong className="text-rose-200">İlişki Düşürme Aktif</strong> · Kalan{' '}
                  <span className="font-mono-num font-bold">{aiDamageRemDays}g</span> (-1 / 2g).{' '}
                  <span className="text-emerald-200/95">+İlişki elçisiyle dengeleyebilirsiniz.</span>
                </span>
              </div>
            );
          })()}

          {/* 3 Clean Airy Diplomatic Action Groups */}
          <div className="space-y-3">
            {/* Group 1: İlişki & Elçi */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#b4a487] px-0.5">
                İlişki &amp; Elçi
              </div>
              <div className="grid grid-cols-3 lg:grid-cols-4 gap-2">
                {(() => {
                  const lockUntil = playerRel?.improveLockedUntilTick ?? 0;
                  const lockedByTarget =
                    !playerRel?.improveLockedByNationId ||
                    playerRel.improveLockedByNationId === summary.nation.id;
                  const improveLockRemDays =
                    lockedByTarget && lockUntil > tick
                      ? Math.max(1, lockUntil - tick)
                      : 0;
                  return (
                    <button
                      type="button"
                      data-testid="modal-improve-relations-btn"
                      data-improve-locked={improveLockRemDays > 0 ? 'true' : 'false'}
                      onClick={() => onDiplomaticAction(summary.nation.id, 'IMPROVE')}
                      title={
                        improveLockRemDays > 0
                          ? `${improveLockRemDays} gün boyunca kapalı (Hakaret soğuması)`
                          : 'Diplomatik elçi gönder (+1–2/gün · 30 gün)'
                      }
                      className={`min-h-[60px] px-2 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${
                        improveLockRemDays > 0
                          ? 'bg-[#201414]/85 border-rose-500/45 text-rose-200/85'
                          : 'bg-[#17130f] hover:bg-[#231c15] border-[#c89d54]/35 text-[#f6ecd7]'
                      }`}
                    >
                      <CrispHudBadge id="improve_relations" size="sm" />
                      <span className="leading-tight truncate max-w-full">
                        {improveLockRemDays > 0 ? 'Kilitli' : '+İlişki'}
                      </span>
                      <span
                        className={`text-[9px] font-mono-num leading-none ${
                          improveLockRemDays > 0 ? 'text-rose-300' : 'text-emerald-300'
                        }`}
                      >
                        {improveLockRemDays > 0 ? `${improveLockRemDays}g` : '+1-2/g · 30g'}
                      </span>
                    </button>
                  );
                })()}

                <button
                  type="button"
                  data-testid="modal-damage-relations-btn"
                  onClick={() => onDiplomaticAction(summary.nation.id, 'DAMAGE')}
                  title="İlişki bozma elçisi gönder (-1/gün · 30 gün)"
                  className="min-h-[60px] px-2 py-2 rounded-xl bg-[#1d1213] hover:bg-[#2a1719] border border-rose-500/35 text-rose-100 text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                >
                  <CrispHudBadge id="damage_relations" size="sm" />
                  <span className="leading-tight truncate max-w-full">-İlişki</span>
                  <span className="text-[9px] text-rose-300 font-mono-num leading-none">
                    -1/g · 30g
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="modal-insult-btn"
                  onClick={() => onDiplomaticAction(summary.nation.id, 'INSULT')}
                  title="Diplomatik hakaret (-30 ilişki · +1 prestij · 5 gün soğuma)"
                  className="min-h-[60px] px-2 py-2 rounded-xl bg-[#1f1312] hover:bg-[#2d1a17] border border-orange-500/35 text-orange-100 text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                >
                  <CrispHudBadge id="insult" size="sm" />
                  <span className="leading-tight truncate max-w-full">
                    Hakaret Et
                  </span>
                  <span className="text-[9px] text-orange-300 font-mono-num leading-none">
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
                  onClick={onFocusCapital}
                  className="min-h-[60px] px-2 py-2 rounded-xl bg-[#17130f] hover:bg-[#231c15] border border-[#3e3427] text-[#f0e6d2] text-[11px] font-semibold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                >
                  <CrispHudBadge id="province" size="sm" />
                  <span className="leading-tight truncate max-w-full">Harita</span>
                </button>
              </div>
            </div>

            {/* Group 2: İttifak & Ticaret */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#b4a487] px-0.5">
                İttifak &amp; Ticaret
              </div>
              <div className="grid grid-cols-3 lg:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => onDiplomaticAction(summary.nation.id, 'TRADE')}
                  className={`min-h-[60px] px-2 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${
                    playerRel?.hasTradeAgreement
                      ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] border-[#e0b86e]'
                      : 'bg-[#17130f] hover:bg-[#231c15] border-[#c89d54]/35 text-[#f6ecd7]'
                  }`}
                >
                  <CrispHudBadge
                    id="trade"
                    size="sm"
                    inverted={Boolean(playerRel?.hasTradeAgreement)}
                  />
                  <span className="leading-tight truncate max-w-full inline-flex items-center gap-0.5">
                    <span>Ticaret</span>
                    {playerRel?.hasTradeAgreement && (
                      <AoH3GlyphSvg name="check" className="w-3 h-3 shrink-0" />
                    )}
                  </span>
                </button>

                <NationEmbargoActionButton
                  targetNationId={summary.nation.id}
                  playerNationId={playerNationId}
                  playerRel={playerRel}
                  playerWorldRank={playerWorldRank}
                  onDiplomaticAction={onDiplomaticAction}
                />

                <button
                  type="button"
                  data-testid="modal-offensive-pact-btn"
                  onClick={() =>
                    onDiplomaticAction(summary.nation.id, 'OFFENSIVE_PACT')
                  }
                  className={`min-h-[60px] px-2 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${
                    playerRel?.allianceType === 'OFFENSIVE'
                      ? 'bg-[#251d14] border-[#e0b86e] text-[#e0b86e]'
                      : 'bg-[#17130f] hover:bg-[#231c15] border-[#c89d54]/35 text-[#f6ecd7]'
                  }`}
                >
                  <CrispHudBadge
                    id="offensive_pact"
                    size="sm"
                    active={playerRel?.allianceType === 'OFFENSIVE'}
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
                  className={`min-h-[60px] px-2 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${
                    playerRel?.allianceType === 'DEFENSIVE'
                      ? 'bg-[#15202b] border-sky-400/70 text-sky-200'
                      : 'bg-[#17130f] hover:bg-[#231c15] border-[#c89d54]/35 text-[#f6ecd7]'
                  }`}
                >
                  <CrispHudBadge
                    id="defensive_pact"
                    size="sm"
                    active={playerRel?.allianceType === 'DEFENSIVE'}
                  />
                  <span className="leading-tight truncate max-w-full">
                    {playerRel?.allianceType === 'DEFENSIVE'
                      ? 'Savunma Feshi'
                      : 'Savunma'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onDiplomaticAction(summary.nation.id, 'NON_AGGRESSION')
                  }
                  className={`min-h-[60px] px-2 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${
                    playerRel?.hasNonAggression
                      ? 'bg-[#142322] border-teal-400/65 text-teal-200'
                      : 'bg-[#17130f] hover:bg-[#231c15] border-[#c89d54]/35 text-[#f6ecd7]'
                  }`}
                >
                  <CrispHudBadge
                    id="non_aggression"
                    size="sm"
                    active={Boolean(playerRel?.hasNonAggression)}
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
                      ? `Geçici Kara Geçişi (Kalan: ${formatRemainingDurationShort(
                          playerRel.militaryAccessExpiresAtTick - tick
                        )}) · İptal için tıklayın`
                      : '10 DP · Kara Geçiş İzni (+5 İlişki)'
                  }
                  className={`min-h-[60px] px-2 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${
                    playerRel?.hasMilitaryAccess
                      ? 'bg-[#15202b] border-sky-400/65 text-sky-200'
                      : 'bg-[#17130f] hover:bg-[#231c15] border-[#c89d54]/35 text-[#f6ecd7]'
                  }`}
                >
                  <CrispHudBadge
                    id="military_access"
                    size="sm"
                    active={Boolean(playerRel?.hasMilitaryAccess)}
                  />
                  <span className="leading-tight truncate max-w-full inline-flex items-center gap-0.5">
                    <span>
                      {playerRel?.hasMilitaryAccess &&
                      playerRel.militaryAccessExpiresAtTick !== undefined
                        ? `Geçiş (${formatRemainingDurationShort(
                            playerRel.militaryAccessExpiresAtTick - tick
                          )})`
                        : 'Kara Geçişi'}
                    </span>
                    {playerRel?.hasMilitaryAccess && (
                      <AoH3GlyphSvg name="check" className="w-3 h-3 shrink-0" />
                    )}
                  </span>
                </button>

                {!activePlayerWar && !playerRel?.hasMilitaryAccess && (
                  <button
                    type="button"
                    data-testid={`diplo-offer-access-${summary.nation.id}`}
                    onClick={() =>
                      onDiplomaticAction(
                        summary.nation.id,
                        'OFFER_MILITARY_ACCESS'
                      )
                    }
                    title="10 DP + Altın · İlişki yetersizken altın teklif ederek geçici kara geçiş koridoru açar"
                    className="min-h-[60px] px-2 py-2 rounded-xl bg-[#17130f] hover:bg-[#231c15] border border-[#c89d54]/40 text-[#e8c67c] text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                  >
                    <CrispHudBadge id="gold" size="sm" />
                    <span className="leading-tight truncate max-w-full">
                      Altınla Geçiş
                    </span>
                  </button>
                )}

                {!activePlayerWar && (() => {
                  const baseActive = hasActiveMilitaryBase(playerRel, tick);
                  const allTerrs = useGameStore.getState().territories;
                  const baseProvName = playerRel?.militaryBaseTerritoryId
                    ? allTerrs[playerRel.militaryBaseTerritoryId]?.name
                    : undefined;
                  const baseLeaseCost = calculateMilitaryBaseLeaseCost(
                    summary.nation.id,
                    allTerrs,
                    playerRel?.score ?? 0
                  );
                  const baseRem =
                    baseActive &&
                    typeof playerRel?.militaryBaseExpiresAtTick === 'number' &&
                    playerRel.militaryBaseExpiresAtTick > tick
                      ? formatRemainingDurationShort(
                          playerRel.militaryBaseExpiresAtTick - tick
                        )
                      : null;
                  return (
                    <button
                      type="button"
                      data-testid={`diplo-military-base-${summary.nation.id}`}
                      onClick={() =>
                        onDiplomaticAction(summary.nation.id, 'MILITARY_BASE')
                      }
                      title={
                        baseActive
                          ? `Aktif Askerî Üs${baseProvName ? ` (${baseProvName})` : ''} · Günlük ${MILITARY_BASE_DAILY_RENT_GOLD}A kira · İptal etmek için tıklayın (-15 İlişki)`
                          : `25 DP + ${baseLeaseCost}A peşin · Günlük ${MILITARY_BASE_DAILY_RENT_GOLD}A kira · 5 yıllık askerî üs, ikmal ve keşif koridoru açar (+12 İlişki)`
                      }
                      className={`min-h-[60px] px-2 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${
                        baseActive
                          ? 'bg-[#17211d] border-emerald-400/65 text-emerald-200'
                          : 'bg-[#17130f] hover:bg-[#231c15] border-[#c89d54]/40 text-[#f6ecd7]'
                      }`}
                    >
                      <CrispHudBadge
                        id="military_base"
                        size="sm"
                        active={baseActive}
                      />
                      <span className="leading-tight truncate max-w-full">
                        {baseActive
                          ? baseRem
                            ? `Üs (${baseRem})`
                            : 'Askerî Üs'
                          : 'Askerî Üs'}
                      </span>
                      <span className="text-[9px] text-[#cbbd9f] font-mono-num leading-none truncate max-w-full">
                        {baseActive
                          ? baseProvName || 'Aktif'
                          : `${baseLeaseCost}A`}
                      </span>
                    </button>
                  );
                })()}

                {(playerRel?.isAllied || playerRel?.allianceType) && (
                  <button
                    type="button"
                    data-testid="modal-renew-alliance-btn"
                    onClick={() =>
                      onDiplomaticAction(summary.nation.id, 'RENEW_ALLIANCE')
                    }
                    title="15 DP · Aktif ittifakı 5 yıl daha uzat (+8 İlişki)"
                    className="min-h-[60px] px-2 py-2 rounded-xl bg-[#241c13] hover:bg-[#31261a] border border-[#e0b86e]/60 text-[#e0b86e] text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                  >
                    <CrispHudBadge id="renew" size="sm" />
                    <span className="leading-tight truncate max-w-full">
                      Paktı Uzat
                    </span>
                    <span className="text-[9px] text-[#f3ead7] font-mono-num leading-none">
                      {typeof playerRel.allianceExpiresAtTick === 'number' &&
                      playerRel.allianceExpiresAtTick > tick
                        ? `${formatRemainingDurationShort(
                            playerRel.allianceExpiresAtTick - tick
                          )} → +5y`
                        : '+5 Yıl'}
                    </span>
                  </button>
                )}

                {!activePlayerWar && onOpenMilitaryAidModal && (
                  <button
                    type="button"
                    data-testid="modal-send-military-aid-btn"
                    onClick={() => {
                      sound.playClick();
                      onOpenMilitaryAidModal();
                    }}
                    title="Bekleme süresi olmadan mevcut ordularınızdan seçerek askerî destek gönderin (Her 1.000 Asker = +1 İlişki, teknoloji kalitesi korunur)"
                    className="min-h-[60px] px-2 py-2 rounded-xl bg-[#1f1911] hover:bg-[#2b2217] border border-[#e0b86e]/50 text-[#f8f0df] text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                  >
                    <CrispHudBadge id="army" size="sm" />
                    <span className="leading-tight text-[10px] sm:text-[11px] text-[#e8c67c]">
                      Askerî Destek
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Group 3: Savaş & Baskı */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-rose-300/80 px-0.5">
                Savaş &amp; Baskı
              </div>
              <div className="grid grid-cols-3 lg:grid-cols-4 gap-2">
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
                    className="min-h-[60px] px-2 py-2 rounded-xl bg-[#c89d54] hover:bg-[#d8b26e] text-[#110f0d] text-[11px] font-extrabold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                  >
                    <CrispHudBadge id="non_aggression" size="sm" inverted />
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
                    className={`min-h-[60px] px-2 py-2 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${
                      warBlockReason
                        ? 'bg-rose-950/75 border border-rose-500/40 text-rose-200 hover:bg-rose-900/80'
                        : 'bg-rose-700 hover:bg-rose-600 text-white shadow'
                    }`}
                  >
                    <CrispHudBadge id="war" size="sm" />
                    <span className="leading-tight truncate max-w-full">
                      Savaş İlanı
                    </span>
                  </button>
                )}

                {summary.nation.vassalOf === playerNationId ? (
                  <button
                    type="button"
                    data-testid="modal-annex-vassal-btn"
                    onClick={() =>
                      onDiplomaticAction(summary.nation.id, 'ANNEX_VASSAL')
                    }
                    title="Vasal devleti ilhak et (+20 İlişki gerekir)"
                    className="min-h-[60px] px-2 py-2 rounded-xl bg-[#211829] hover:bg-[#2c2038] border border-violet-400/50 text-violet-200 text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                  >
                    <CrispHudBadge id="vassal" size="sm" />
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
                    className="min-h-[60px] px-2 py-2 rounded-xl bg-[#1a1421] hover:bg-[#251c30] border border-violet-400/40 text-violet-200 text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                  >
                    <CrispHudBadge id="vassal" size="sm" />
                    <span className="leading-tight truncate max-w-full">
                      Vasallık
                    </span>
                  </button>
                ) : null}

                {!activePlayerWar &&
                  !playerRel?.hasMilitaryAccess &&
                  !playerRel?.isAllied &&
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
                      className="min-h-[60px] px-2 py-2 rounded-xl bg-[#221419] hover:bg-[#2f1b22] border border-orange-500/40 text-orange-100 text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                    >
                      <CrispHudBadge id="ae" size="sm" />
                      <span className="leading-tight truncate max-w-full">
                        Geçiş Ültim.
                      </span>
                    </button>
                  )}

                {(playerRel?.isAllied || playerRel?.allianceType) && (
                  <button
                    type="button"
                    data-testid="modal-kick-ally-btn"
                    onClick={() =>
                      onDiplomaticAction(summary.nation.id, 'KICK_ALLY')
                    }
                    title="0 DP · Müttefiki tek taraflı olarak ittifaktan kov (-25 İlişki, 180 gün zorunlu ateşkes)"
                    className="min-h-[60px] px-2 py-2 rounded-xl bg-[#261314] hover:bg-[#361b1c] border border-rose-400/50 text-rose-200 text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                  >
                    <CrispHudBadge id="kick" size="sm" />
                    <span className="leading-tight truncate max-w-full">
                      Müttefiki Kov
                    </span>
                    <span className="text-[9px] text-rose-300/90 font-mono-num leading-none">
                      0 DP · -25 İlişki
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Intelligence-Gathering Spy Network */}
          <NationSpyIntelSection
            playerNationId={playerNationId}
            targetNation={summary.nation}
            nations={nations}
            relations={relations}
            wars={wars}
            gameMode={gameMode}
            tick={tick}
            onDiplomaticAction={onDiplomaticAction}
          />
        </section>
      )}
    </div>
  );
};
