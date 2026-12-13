import React, { useState } from 'react';
import {
  Award,
  Coins,
  FlaskConical,
  Swords,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  BottomDrawerTab,
  Nation,
  RecruitFeedbackEvent,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import {
  AoH3PaintedEmblem,
  type AoH3PaintedEmblemId,
} from '../common/AoH3PaintedEmblem';
import {
  TopHudHoldPopover,
  type HoldStatPopoverId,
} from './TopHudHoldPopover';

const HudMetricIcon: React.FC<{
  isModern: boolean;
  emblemId: AoH3PaintedEmblemId;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  modernClass: string;
}> = ({ isModern, emblemId, Icon, modernClass }) => {
  if (isModern) {
    return (
      <Icon
        className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${modernClass}`}
        strokeWidth={2.2}
      />
    );
  }
  return (
    <AoH3PaintedEmblem
      id={emblemId}
      size="sm"
      className="w-5 h-5 sm:w-6 sm:h-6 rounded-[4px] border-[#caa15a]/55 shrink-0"
      fallback={
        <Icon
          className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${modernClass}`}
          strokeWidth={2.2}
        />
      }
    />
  );
};

export interface ModernTopHudMetricsDockProps {
  isModern: boolean;
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  playerManpowerCap?: number;
  intlLocale?: string;
  recentRecruitFeedback: RecruitFeedbackEvent | null;
  activeTab: BottomDrawerTab;
  treasuryLabel: string;
  dailyGoldSigned: string;
  populationLabel: string;
  researchPct: number;
  researchMonthlyLabel: string;
  legacyMonthlyLabel: string;
  armyLabel: string;
  isSupplyCritical: boolean;
  isSupplyStrained: boolean;
  manpowerLabel: string;
  manpowerGrowthLabel: string;
  isManpowerFull: boolean;
  isSpectatorMode: boolean;
  islandCls: string;
  islandDivideCls: string;
  topBorderCellCls: string;
  metricLabelCls: string;
  metricValueCls: string;
  metricSubMutedCls: string;
  metricActiveCls: string;
  metricHoverCls: string;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onInspectNation?: (nationId: string) => void;
  onOpenPlayerInvestments?: () => void;
  onOpenTechTree?: () => void;
  onOpenLegacyModal?: () => void;
  onOpenManpowerModal?: () => void;
}

export const ModernTopHudMetricsDock: React.FC<ModernTopHudMetricsDockProps> = ({
  isModern,
  playerNation,
  playerEconomy,
  playerManpowerCap,
  intlLocale = 'tr-TR',
  recentRecruitFeedback,
  activeTab,
  treasuryLabel,
  dailyGoldSigned,
  populationLabel,
  researchPct,
  researchMonthlyLabel,
  legacyMonthlyLabel,
  armyLabel,
  isSupplyCritical,
  isSupplyStrained,
  manpowerLabel,
  manpowerGrowthLabel,
  isManpowerFull,
  isSpectatorMode,
  islandCls,
  islandDivideCls,
  topBorderCellCls,
  metricLabelCls,
  metricValueCls,
  metricSubMutedCls,
  metricActiveCls,
  metricHoverCls,
  onSetActiveTab,
  onInspectNation,
  onOpenPlayerInvestments,
  onOpenTechTree,
  onOpenLegacyModal,
  onOpenManpowerModal,
}) => {
  const [activeHoldStat, setActiveHoldStat] = useState<HoldStatPopoverId | null>(null);
  const monthlyManpowerTotal = Math.round((playerEconomy.dailyManpower || 0) * 30);
  const popoverSupplyStatus: 'HEALTHY' | 'WARNING' | 'CRITICAL' = isSupplyCritical
    ? 'CRITICAL'
    : isSupplyStrained
    ? 'WARNING'
    : 'HEALTHY';

  const unspentTechPoints = Math.max(0, Math.floor(playerNation.techAdvantagePoints ?? 0));
  const researchTitle = `Aylık Araştırma: +${playerEconomy.effectiveMonthlyResearch.toFixed(1)} puan/ay · Maksimum Araştırma Dengesi: ${playerEconomy.maxMonthlyResearchCap.toFixed(1)} puan/ay${
    unspentTechPoints > 0 ? ` · +${unspentTechPoints} Teknoloji Avantaj Puanı Hazır!` : ''
  }`;
  const populationTitle = `Toplam Halk: ${Math.round(playerEconomy.totalPopulation).toLocaleString(intlLocale)} Bin (${playerEconomy.territoryCount} şehir)`;
  const manpowerTitle = `İnsan Gücü: ${Math.round(playerNation.manpower).toLocaleString(intlLocale)}${typeof playerManpowerCap === 'number' ? ` / ${playerManpowerCap.toLocaleString(intlLocale)}` : ''} (+${monthlyManpowerTotal.toLocaleString(intlLocale)}/ay)`;

  return (
    <>
      <div
        data-testid="hud-metrics-dock"
        className={`modern-hud-island-center pointer-events-auto order-2 grid grid-cols-3 sm:grid-cols-6 items-stretch rounded-lg border overflow-hidden divide-x ${islandCls} ${islandDivideCls}`}
      >
        {/* 1. HAZİNE */}
        <button
          type="button"
          data-testid="hud-treasury-btn"
          aria-label={`Hazine ${treasuryLabel}, günlük ${dailyGoldSigned}`}
          aria-expanded={activeTab === 'ECONOMY'}
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) {
              onInspectNation(playerNation.id);
              return;
            }
            onSetActiveTab(activeTab === 'ECONOMY' ? 'NONE' : 'ECONOMY');
          }}
          title={`Hazine: ${playerNation.treasury.toLocaleString()} Altın (${dailyGoldSigned}/gün)`}
          className={`modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left transition-colors cursor-pointer ${
            activeTab === 'ECONOMY' ? metricActiveCls : metricHoverCls
          }`}
        >
          <HudMetricIcon
            isModern={isModern}
            emblemId="gold"
            Icon={Coins}
            modernClass="text-[#f0cf80]"
          />
          <span className="min-w-0 flex flex-col leading-none">
            <span
              className={`modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] ${metricLabelCls}`}
            >
              Hazine
            </span>
            <span
              className={`modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold mt-0.5 truncate ${metricValueCls}`}
            >
              {treasuryLabel}
            </span>
            <span
              className={`modern-hud-metric-sub font-mono-num text-[9px] sm:text-[9.5px] font-bold mt-0.5 truncate ${
                playerEconomy.netDailyGold >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {dailyGoldSigned}
            </span>
          </span>
        </button>

        {/* 2. NÜFUS */}
        <button
          type="button"
          data-testid="hud-population-btn"
          aria-label={`Nüfus ${populationLabel}, ${playerEconomy.territoryCount} şehir`}
          onMouseEnter={() => setActiveHoldStat('POPULATION')}
          onMouseLeave={() => setActiveHoldStat((prev) => (prev === 'POPULATION' ? null : prev))}
          onBlur={() => setActiveHoldStat((prev) => (prev === 'POPULATION' ? null : prev))}
          onClick={() => {
            sound.playClick();
            setActiveHoldStat(null);
            if (isSpectatorMode && onInspectNation) {
              onInspectNation(playerNation.id);
              return;
            }
            if (onOpenPlayerInvestments) onOpenPlayerInvestments();
            else onSetActiveTab(activeTab === 'TERRITORY' ? 'NONE' : 'TERRITORY');
          }}
          title={populationTitle}
          className={`modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left transition-colors cursor-pointer ${metricHoverCls}`}
        >
          <HudMetricIcon
            isModern={isModern}
            emblemId="population"
            Icon={Users}
            modernClass="text-[#e2e5ec]"
          />
          <span className="min-w-0 flex flex-col leading-none">
            <span
              className={`modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] ${metricLabelCls}`}
            >
              Nüfus
            </span>
            <span
              className={`modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold mt-0.5 truncate ${metricValueCls}`}
            >
              {populationLabel}
            </span>
            <span
              className={`modern-hud-metric-sub font-mono-num text-[9px] sm:text-[9.5px] font-semibold mt-0.5 truncate ${metricSubMutedCls}`}
            >
              {playerEconomy.territoryCount} şehir
            </span>
          </span>
        </button>

        {/* 3. BİLİM / ARAŞTIRMA */}
        <button
          type="button"
          data-testid="hud-research-btn"
          data-fulltext-ignore="1"
          data-tech-points-ready={unspentTechPoints > 0 ? 'true' : undefined}
          aria-label={
            unspentTechPoints > 0
              ? `Bilim ve Araştırma, ${researchMonthlyLabel}, ${unspentTechPoints} Teknoloji Puanı Hazır`
              : `Bilim ve Araştırma, ${researchMonthlyLabel}`
          }
          onMouseEnter={() => setActiveHoldStat('RESEARCH')}
          onMouseLeave={() => setActiveHoldStat((prev) => (prev === 'RESEARCH' ? null : prev))}
          onBlur={() => setActiveHoldStat((prev) => (prev === 'RESEARCH' ? null : prev))}
          onClick={() => {
            sound.playClick();
            setActiveHoldStat(null);
            if (isSpectatorMode && onInspectNation) {
              onInspectNation(playerNation.id);
              return;
            }
            if (onOpenTechTree) onOpenTechTree();
            else onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
          }}
          title={researchTitle}
          className={`modern-hud-metric relative group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left transition-colors cursor-pointer ${
            unspentTechPoints > 0
              ? 'bg-amber-950/55 ring-1 ring-inset ring-amber-400/75 hover:bg-amber-900/60'
              : metricHoverCls
          }`}
        >
          <HudMetricIcon
            isModern={isModern}
            emblemId="tech"
            Icon={FlaskConical}
            modernClass={unspentTechPoints > 0 ? 'text-amber-300' : 'text-[#7dd3fc]'}
          />
          <span className="min-w-0 flex-1 flex flex-col leading-none">
            <span
              className={`modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] ${
                unspentTechPoints > 0 ? 'text-amber-200' : metricLabelCls
              }`}
            >
              Bilim
            </span>
            <span
              className={`modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold mt-0.5 truncate ${metricValueCls}`}
            >
              {playerNation.activeResearch
                ? `%${researchPct}`
                : `${playerNation.unlockedTechs.length} Tek`}
            </span>
            <span
              data-testid="hud-research-monthly-rate"
              className="modern-hud-metric-sub font-mono-num text-[9px] sm:text-[9.5px] font-semibold text-[#7dd3fc] mt-0.5 truncate"
            >
              {researchMonthlyLabel}
            </span>
          </span>
          {unspentTechPoints > 0 && (
            <span
              data-testid="hud-tech-points-badge"
              aria-hidden="true"
              className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-[#14100c] font-mono-num text-[9px] font-extrabold flex items-center justify-center shadow-[0_0_8px_rgba(251,191,36,0.9)]"
            >
              +{unspentTechPoints > 9 ? '9' : unspentTechPoints}
            </span>
          )}
        </button>

        {/* 4. MİRAS */}
        <button
          type="button"
          data-testid="hud-legacy-btn"
          aria-label={`Miras ${Math.floor(playerNation.legacyPoints ?? 0)}, ${legacyMonthlyLabel}`}
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) {
              onInspectNation(playerNation.id);
              return;
            }
            if (onOpenLegacyModal) onOpenLegacyModal();
            else onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
          }}
          title="Ulusal Miras & Avantajlar"
          className={`modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left border-t transition-colors cursor-pointer ${topBorderCellCls} ${metricHoverCls}`}
        >
          <HudMetricIcon
            isModern={isModern}
            emblemId="legacy"
            Icon={Award}
            modernClass="text-[#f0cf80]"
          />
          <span className="min-w-0 flex flex-col leading-none">
            <span
              className={`modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] ${metricLabelCls}`}
            >
              Miras
            </span>
            <span
              className={`modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold mt-0.5 truncate ${metricValueCls}`}
            >
              {Math.floor(playerNation.legacyPoints ?? 0)}
            </span>
            <span className="modern-hud-metric-sub font-mono-num text-[9px] sm:text-[9.5px] font-semibold text-[#d8b97a] mt-0.5 truncate">
              {legacyMonthlyLabel}
            </span>
          </span>
        </button>

        {/* 5. ORDU */}
        <button
          type="button"
          data-testid="hud-army-btn"
          aria-label={`Ordu mevcudu ${armyLabel}`}
          aria-expanded={activeTab === 'MILITARY'}
          onMouseEnter={() => setActiveHoldStat('ARMY')}
          onMouseLeave={() => setActiveHoldStat((prev) => (prev === 'ARMY' ? null : prev))}
          onBlur={() => setActiveHoldStat((prev) => (prev === 'ARMY' ? null : prev))}
          onClick={() => {
            sound.playClick();
            setActiveHoldStat(null);
            if (isSpectatorMode && onInspectNation) {
              onInspectNation(playerNation.id);
              return;
            }
            onSetActiveTab(activeTab === 'MILITARY' ? 'NONE' : 'MILITARY');
          }}
          title="Ordu Mevcudu & İkmal Kapasitesi"
          className={`modern-hud-metric relative group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left border-t transition-colors cursor-pointer ${topBorderCellCls} ${
            activeTab === 'MILITARY' ? metricActiveCls : metricHoverCls
          }`}
        >
          <HudMetricIcon
            isModern={isModern}
            emblemId="army"
            Icon={Swords}
            modernClass="text-[#fca5a5]"
          />
          <span className="min-w-0 flex flex-col leading-none">
            <span
              className={`modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] ${metricLabelCls}`}
            >
              Ordu
            </span>
            <span
              className={`modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold mt-0.5 whitespace-nowrap ${
                isSupplyCritical
                  ? 'text-rose-400'
                  : isSupplyStrained
                  ? 'text-amber-300'
                  : metricValueCls
              }`}
            >
              {armyLabel}
            </span>
            <span
              className={`modern-hud-metric-sub text-[9px] sm:text-[9.5px] font-semibold mt-0.5 truncate ${metricSubMutedCls}`}
            >
              {isSupplyCritical
                ? 'İkmal kritik'
                : isSupplyStrained
                ? 'İkmal sıkışık'
                : 'İkmal hazır'}
            </span>
          </span>
          {recentRecruitFeedback && (
            <span
              data-testid="recruit-feedback-badge"
              className="absolute -bottom-3 left-1/2 -translate-x-1/2 z-50 px-1.5 py-0.5 rounded-md bg-emerald-950/95 border border-emerald-400 text-emerald-200 text-[9.5px] font-mono-num font-extrabold shadow-lg whitespace-nowrap pointer-events-none"
            >
              +{formatTroopsShort(recentRecruitFeedback.troopsAdded, 1)} Asker
            </span>
          )}
        </button>

        {/* 6. İNSAN GÜCÜ */}
        <button
          type="button"
          data-testid="hud-manpower-btn"
          aria-label={`İnsan Gücü ${manpowerLabel}, ${isManpowerFull ? 'Dolu' : `+${manpowerGrowthLabel}/g`}`}
          onMouseEnter={() => setActiveHoldStat('MANPOWER')}
          onMouseLeave={() => setActiveHoldStat((prev) => (prev === 'MANPOWER' ? null : prev))}
          onBlur={() => setActiveHoldStat((prev) => (prev === 'MANPOWER' ? null : prev))}
          onClick={() => {
            sound.playClick();
            setActiveHoldStat(null);
            if (isSpectatorMode && onInspectNation) {
              onInspectNation(playerNation.id);
              return;
            }
            if (onOpenManpowerModal) onOpenManpowerModal();
            else onSetActiveTab(activeTab === 'MILITARY' ? 'NONE' : 'MILITARY');
          }}
          title={manpowerTitle}
          className={`modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left border-t transition-colors cursor-pointer ${topBorderCellCls} ${metricHoverCls}`}
        >
          <HudMetricIcon
            isModern={isModern}
            emblemId="manpower"
            Icon={UserPlus}
            modernClass="text-[#6ee7b7]"
          />
          <span className="min-w-0 flex flex-col leading-none">
            <span
              className={`modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] ${metricLabelCls}`}
            >
              İnsan Gücü
            </span>
            <span
              data-testid="hud-manpower-value"
              className={`modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold mt-0.5 truncate ${metricValueCls}`}
            >
              {manpowerLabel}
            </span>
            <span
              data-testid="hud-manpower-growth"
              className="modern-hud-metric-sub font-mono-num text-[9px] sm:text-[9.5px] font-semibold text-emerald-400 mt-0.5 truncate"
            >
              {isManpowerFull ? 'Dolu' : `+${manpowerGrowthLabel}/g`}
            </span>
          </span>
        </button>
      </div>

      {activeHoldStat && (
        <TopHudHoldPopover
          activeHoldStat={activeHoldStat}
          playerNation={playerNation}
          playerEconomy={playerEconomy}
          playerManpowerCap={playerManpowerCap}
          monthlyManpowerTotal={monthlyManpowerTotal}
          nationalSupply={playerEconomy.nationalSupply}
          supplyStatus={popoverSupplyStatus}
          intlLocale={intlLocale}
        />
      )}
    </>
  );
};
