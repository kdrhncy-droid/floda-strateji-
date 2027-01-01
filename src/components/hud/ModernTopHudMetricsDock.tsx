import React, { useState } from 'react';
import type {
  BottomDrawerTab,
  GameModeId,
  Nation,
  RecruitFeedbackEvent,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { CrispHudBadge, type CrispHudBadgeId } from '../common/CrispHudBadge';
import {
  TopHudHoldPopover,
  type HoldStatPopoverId,
} from './TopHudHoldPopover';
import { OilHudSlot } from './OilHudSlot';
import { useGameStore } from '../../store/useGameStore';

const PRE_OIL_GAME_MODES: ReadonlySet<GameModeId> = new Set([
  'EMPIRES_1440',
  'EMPIRES_1512',
  'EMPIRES_1683',
  'VICTORIA_1836',
  'SICK_MAN_1876',
]);

const HudMetricIcon: React.FC<{
  badgeId: CrispHudBadgeId;
  active?: boolean;
}> = ({ badgeId, active = false }) => (
  <CrispHudBadge
    id={badgeId}
    size="hud"
    active={active}
    className="crisp-hud-badge"
  />
);

export interface ModernTopHudMetricsDockProps {
  isModern: boolean;
  playerNation: Nation;
  gameMode?: GameModeId;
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
  isModern: _isModern,
  playerNation,
  gameMode,
  playerEconomy,
  playerManpowerCap,
  intlLocale = 'tr-TR',
  recentRecruitFeedback,
  activeTab,
  treasuryLabel,
  dailyGoldSigned,
  populationLabel: _populationLabel,
  researchPct,
  researchMonthlyLabel,
  legacyMonthlyLabel,
  armyLabel,
  isSupplyCritical,
  isSupplyStrained,
  manpowerLabel,
  manpowerGrowthLabel,
  isManpowerFull: _isManpowerFull,
  isSpectatorMode,
  islandCls,
  islandDivideCls,
  topBorderCellCls,
  metricLabelCls,
  metricValueCls,
  metricSubMutedCls: _metricSubMutedCls,
  metricActiveCls,
  metricHoverCls,
  onSetActiveTab,
  onInspectNation,
  onOpenPlayerInvestments: _onOpenPlayerInvestments,
  onOpenTechTree,
  onOpenLegacyModal,
  onOpenManpowerModal: _onOpenManpowerModal,
}) => {
  const [activeHoldStat, setActiveHoldStat] = useState<HoldStatPopoverId | null>(null);
  const storeTerritories = useGameStore((s) => s.territories);
  const storeRelations = useGameStore((s) => s.relations);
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
  const legacyTitle = `Miras: ${Math.floor(playerNation.legacyPoints ?? 0).toLocaleString(intlLocale)} · ${legacyMonthlyLabel}; takvim ilerledikçe günlük birikir`;
  const treasuryTitle = `Hazine: ${playerNation.treasury.toLocaleString(intlLocale)} Altın · Net ${dailyGoldSigned}/ay · yaklaşık ${Math.round(playerEconomy.netDailyGold).toLocaleString(intlLocale)}/gün`;
  const armyTitle = `Ordu Mevcudu: ${armyLabel} · İnsan Gücü: ${Math.round(playerNation.manpower).toLocaleString(intlLocale)}${typeof playerManpowerCap === 'number' ? ` / ${playerManpowerCap.toLocaleString(intlLocale)}` : ''} (+${monthlyManpowerTotal.toLocaleString(intlLocale)}/ay)${isSupplyCritical ? ' · İkmal kritik!' : isSupplyStrained ? ' · İkmal sıkışık' : ''}`;

  const showOilSlot = !gameMode || !PRE_OIL_GAME_MODES.has(gameMode);

  return (
    <>
      <div
        data-testid="hud-metrics-dock"
        className={`modern-hud-island-center pointer-events-auto order-2 grid grid-cols-2 ${
          showOilSlot ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
        } items-stretch rounded-xl border overflow-visible divide-x ${islandCls} ${islandDivideCls}`}
      >
        {/* 1. HAZİNE */}
        <button
          type="button"
          data-testid="hud-treasury-btn"
          aria-label={`Hazine ${treasuryLabel}, aylık net ${dailyGoldSigned}`}
          aria-expanded={activeTab === 'ECONOMY'}
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) {
              onInspectNation(playerNation.id);
              return;
            }
            onSetActiveTab(activeTab === 'ECONOMY' ? 'NONE' : 'ECONOMY');
          }}
          title={treasuryTitle}
          className={`modern-hud-metric group px-1.5 py-1 sm:px-2 sm:py-1.5 flex items-center gap-1.5 text-left transition-colors cursor-pointer ${
            activeTab === 'ECONOMY' ? metricActiveCls : metricHoverCls
          }`}
        >
          <HudMetricIcon badgeId="gold" active={activeTab === 'ECONOMY'} />
          <span className="min-w-0 flex flex-col leading-[1.15]">
            <span
              className={`modern-hud-metric-lbl text-[8.5px] font-semibold tracking-[0.04em] ${metricLabelCls}`}
            >
              Hazine
            </span>
            <span
              className={`modern-hud-metric-val font-mono-num tabular-nums text-xs sm:text-[13px] font-extrabold mt-0.5 truncate ${metricValueCls}`}
            >
              {treasuryLabel}
            </span>
            <span
              className={`modern-hud-metric-sub font-mono-num tabular-nums text-[9.5px] leading-[1.2] pb-[1px] font-bold mt-0.5 truncate ${
                !dailyGoldSigned.startsWith('-') ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {dailyGoldSigned}/ay
            </span>
          </span>
        </button>

        {/* 2. BİLİM / ARAŞTIRMA */}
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
          onTouchStart={() => setActiveHoldStat('RESEARCH')}
          onTouchEnd={() => setActiveHoldStat((prev) => (prev === 'RESEARCH' ? null : prev))}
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
          className={`modern-hud-metric relative group px-1.5 py-1 sm:px-2 sm:py-1.5 flex items-center gap-1.5 text-left transition-colors cursor-pointer ${
            unspentTechPoints > 0
              ? 'bg-amber-950/45 ring-1 ring-inset ring-amber-400/70 hover:bg-amber-900/50'
              : metricHoverCls
          }`}
        >
          <HudMetricIcon badgeId="tech" active={unspentTechPoints > 0} />
          <span className="min-w-0 flex-1 flex flex-col leading-[1.15]">
            <span
              className={`modern-hud-metric-lbl text-[8.5px] font-semibold tracking-[0.04em] ${
                unspentTechPoints > 0 ? 'text-amber-200' : metricLabelCls
              }`}
            >
              Bilim
            </span>
            <span
              className={`modern-hud-metric-val font-mono-num tabular-nums text-xs sm:text-[13px] font-extrabold mt-0.5 truncate ${metricValueCls}`}
            >
              {playerNation.activeResearch
                ? `%${researchPct}`
                : `${playerNation.unlockedTechs.length} Tek`}
            </span>
            <span
              data-testid="hud-research-monthly-rate"
              className="modern-hud-metric-sub font-mono-num tabular-nums text-[9.5px] leading-[1.2] pb-[1px] font-semibold text-[#c9bca3] mt-0.5 truncate"
            >
              {researchMonthlyLabel}
            </span>
          </span>
          {unspentTechPoints > 0 && (
            <span
              data-testid="hud-tech-points-badge"
              aria-hidden="true"
              className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-[#14100c] font-mono-num text-[9px] font-extrabold flex items-center justify-center shadow-[0_0_8px_rgba(251,191,36,0.85)]"
            >
              +{unspentTechPoints > 9 ? '9' : unspentTechPoints}
            </span>
          )}
        </button>

        {/* 3. MİRAS */}
        <button
          type="button"
          data-testid="hud-legacy-btn"
          aria-label={legacyTitle}
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) {
              onInspectNation(playerNation.id);
              return;
            }
            if (onOpenLegacyModal) onOpenLegacyModal();
            else onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
          }}
          title={legacyTitle}
          className={`modern-hud-metric group px-1.5 py-1 sm:px-2 sm:py-1.5 flex items-center gap-1.5 text-left border-t transition-colors cursor-pointer ${topBorderCellCls} ${metricHoverCls}`}
        >
          <HudMetricIcon badgeId="legacy" />
          <span className="min-w-0 flex flex-col leading-[1.15]">
            <span
              className={`modern-hud-metric-lbl text-[8.5px] font-semibold tracking-[0.04em] ${metricLabelCls}`}
            >
              Miras
            </span>
            <span
              className={`modern-hud-metric-val font-mono-num tabular-nums text-xs sm:text-[13px] font-extrabold mt-0.5 truncate ${metricValueCls}`}
            >
              {Math.floor(playerNation.legacyPoints ?? 0)}
            </span>
            <span className="modern-hud-metric-sub font-mono-num tabular-nums text-[9.5px] leading-[1.2] pb-[1px] font-semibold text-[#d7be85] mt-0.5 truncate">
              {legacyMonthlyLabel}
            </span>
          </span>
        </button>

        {/* 4. PETROL (gizli: 1440–1876 petrol öncesi çağlar) */}
        {showOilSlot && (
          <OilHudSlot
            playerNation={playerNation}
            territories={storeTerritories}
            relations={storeRelations}
            gameMode={gameMode}
            topBorderCellCls={topBorderCellCls}
            metricLabelCls={metricLabelCls}
            metricValueCls={metricValueCls}
            metricActiveCls={metricActiveCls}
            metricHoverCls={metricHoverCls}
            intlLocale={intlLocale}
          />
        )}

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
          title={armyTitle}
          className={`modern-hud-metric relative group col-span-2 sm:col-span-1 px-1.5 py-1 sm:px-2 sm:py-1.5 flex items-center gap-1.5 text-left border-t transition-colors cursor-pointer ${topBorderCellCls} ${
            activeTab === 'MILITARY' ? metricActiveCls : metricHoverCls
          }`}
        >
          <HudMetricIcon badgeId="army" active={activeTab === 'MILITARY'} />
          <span className="min-w-0 flex-1 flex flex-col leading-[1.15]">
            <span
              className={`modern-hud-metric-lbl text-[8.5px] font-semibold tracking-[0.04em] ${metricLabelCls}`}
            >
              Ordu
            </span>
            <span
              className={`modern-hud-metric-val font-mono-num tabular-nums text-xs sm:text-[13px] font-extrabold mt-0.5 whitespace-nowrap ${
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
              data-testid="hud-manpower-growth"
              className={`modern-hud-metric-sub font-mono-num tabular-nums text-[9.5px] leading-[1.2] pb-[1px] font-semibold mt-0.5 truncate ${
                isSupplyCritical
                  ? 'text-rose-300'
                  : isSupplyStrained
                  ? 'text-amber-300'
                  : 'text-[#d8c4a0]'
              }`}
            >
              {isSupplyCritical
                ? `İkmal! · İG ${manpowerLabel}`
                : isSupplyStrained
                ? `İkmal · İG ${manpowerLabel}`
                : <>İG {manpowerLabel}<span className="hidden lg:inline"> · +{manpowerGrowthLabel}</span></>}
            </span>
          </span>
          {recentRecruitFeedback && (
            <span
              data-testid="recruit-feedback-badge"
              className="fixed top-[4.8rem] left-1/2 -translate-x-1/2 sm:absolute sm:top-full sm:mt-1 sm:left-1/2 sm:-translate-x-1/2 [@media(max-height:540px)_and_(orientation:landscape)]:fixed [@media(max-height:540px)_and_(orientation:landscape)]:top-[3.1rem] [@media(max-height:540px)_and_(orientation:landscape)]:left-[64%] z-[70] px-2 py-0.5 rounded-md bg-emerald-950/95 border border-emerald-400 text-emerald-200 text-[9.5px] font-mono-num font-extrabold shadow-lg whitespace-nowrap pointer-events-none"
            >
              +{formatTroopsShort(recentRecruitFeedback.troopsAdded, 1)} Asker
            </span>
          )}
        </button>
      </div>

      {activeHoldStat && (
        <TopHudHoldPopover
          activeHoldStat={activeHoldStat}
          playerNation={playerNation}
          gameMode={gameMode}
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
