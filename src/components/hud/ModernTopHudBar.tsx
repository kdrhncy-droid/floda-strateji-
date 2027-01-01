import React from 'react';
import {
  BarChart3,
  Bell,
  Crosshair,
  Minus,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  Trophy,
  Undo2,
  Wand2,
} from 'lucide-react';
import { dispatchOpenImperialHub } from './ImperialCommandHubHost';
import { canUndoArmyOrder } from '../../engine/actions/undoArmyMove';
import { useGameStore } from '../../store/useGameStore';
import {
  BottomDrawerTab,
  GameModeId,
  Nation,
  RecruitFeedbackEvent,
  SpeedLevel,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { sound } from '../../utils/soundEngine';
import { computeNotificationBadgeState } from '../../utils/notificationFilter';
import { ModernTopHudMetricsDock } from './ModernTopHudMetricsDock';

export interface ModernTopHudBarProps {
  visualStyle?: 'original' | 'modern';
  playerNation: Nation;
  gameMode?: GameModeId;
  nationTitle: string;
  playerEconomy: NationEconomyBreakdown;
  playerManpowerCap?: number;
  intlLocale?: string;
  recentRecruitFeedback?: RecruitFeedbackEvent | null;
  activeTab: BottomDrawerTab;
  speed: SpeedLevel;
  dateLabel: string;
  hourLabel: string;
  seasonName: string;
  seasonTooltip: string;
  SeasonIcon: React.ComponentType<{ className?: string }>;
  seasonIconTone: string;
  rankDisplay: number;
  treasuryLabel: string;
  dailyGoldSigned: string;
  populationLabel: string;
  researchPct: number;
  researchMonthlyLabel: string;
  legacyMonthlyLabel: string;
  armyLabel: string;
  supplyStatus: string;
  manpowerLabel: string;
  manpowerGrowthLabel: string;
  isManpowerFull: boolean;
  missingAdvisorCount: number;
  parchmentAlertCount: number;
  parchmentHasUrgent: boolean;
  isParchmentOpen: boolean;
  newsCount: number;
  isSpectatorMode: boolean;
  sandboxEnabled: boolean;
  effectiveSandboxActive: boolean;
  showZoomControls: boolean;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onSetSpeed: (speed: SpeedLevel) => void;
  onTogglePause: () => void;
  onOpenSystemModal: () => void;
  onOpenNewsDrawer: () => void;
  onFocusCapital?: () => void;
  onInspectNation?: (nationId: string) => void;
  onOpenCouncil?: () => void;
  onOpenPlayerInvestments?: () => void;
  onOpenLegacyModal?: () => void;
  onOpenTechTree?: () => void;
  onOpenManpowerModal?: () => void;
  onOpenRankings: () => void;
  onToggleParchment?: () => void;
  onOpenSandbox: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
}

const SPEED_STEPS: readonly SpeedLevel[] = [1, 2, 3, 5];

/**
 * Unified 3-Island Floating Tactical Command Deck shared by both FLODA Original
 * (preserving its painted image icons & warm obsidian-bronze-gold surfaces) and
 * Modern Tactical Overhaul Mod (crisp Lucide vector icons & matte carbon-graphite).
 */
export const ModernTopHudBar: React.FC<ModernTopHudBarProps> = ({
  visualStyle = 'modern',
  playerNation,
  gameMode,
  nationTitle,
  playerEconomy,
  playerManpowerCap,
  intlLocale = 'tr-TR',
  recentRecruitFeedback = null,
  activeTab,
  speed,
  dateLabel,
  hourLabel,
  seasonName,
  seasonTooltip,
  SeasonIcon,
  seasonIconTone,
  rankDisplay,
  treasuryLabel,
  dailyGoldSigned,
  populationLabel,
  researchPct,
  researchMonthlyLabel,
  legacyMonthlyLabel,
  armyLabel,
  supplyStatus,
  manpowerLabel,
  manpowerGrowthLabel,
  isManpowerFull,
  missingAdvisorCount: _missingAdvisorCount,
  parchmentAlertCount,
  parchmentHasUrgent,
  isParchmentOpen,
  newsCount,
  isSpectatorMode,
  sandboxEnabled,
  effectiveSandboxActive,
  showZoomControls,
  onSetActiveTab,
  onSetSpeed,
  onTogglePause,
  onOpenSystemModal,
  onOpenNewsDrawer,
  onFocusCapital,
  onInspectNation,
  onOpenCouncil,
  onOpenPlayerInvestments,
  onOpenLegacyModal,
  onOpenTechTree,
  onOpenManpowerModal,
  onOpenRankings,
  onToggleParchment,
  onOpenSandbox,
  onZoomIn,
  onZoomOut,
}) => {
  const isModern = visualStyle === 'modern';
  const simpleHudEnabled = useGameStore((s) => Boolean(s.settings.simpleHudEnabled));
  const compactSingleTopBarEnabled = useGameStore((s) => Boolean(s.settings.compactSingleTopBarEnabled));
  const lastUndoableArmyOrder = useGameStore((s) => s.lastUndoableArmyOrder);
  const undoLastArmyOrder = useGameStore((s) => s.undoLastArmyOrder);
  const canUndoOrder = useGameStore((s) =>
    canUndoArmyOrder(s.lastUndoableArmyOrder, s.movements, s.playerNationId)
  );
  const notificationBadge = computeNotificationBadgeState({
    unreadNewsCount: newsCount,
    parchmentAlertCount,
  });
  const isSupplyCritical = supplyStatus === 'CRITICAL' || supplyStatus === 'COLLAPSE';
  const isSupplyStrained = supplyStatus === 'STRAINED' || supplyStatus === 'WARNING';
  const activeSpeedDisplay: SpeedLevel = speed === 0 ? 1 : speed;

  // Theme tokens cleanly split between Modern Carbon-Graphite and FLODA Original Obsidian-Bronze
  const islandCls = isModern
    ? 'border-white/14 bg-[#121317]/96 shadow-[0_12px_28px_rgba(0,0,0,0.58)]'
    : 'border-[#caa15a]/45 bg-[#16120d]/96 shadow-[0_12px_28px_rgba(0,0,0,0.62)]';
  const islandDivideCls = isModern ? 'divide-white/8' : 'divide-[#caa15a]/20';
  const subBorderCls = isModern ? 'border-white/10' : 'border-[#caa15a]/25';
  const topBorderCellCls = isModern ? 'border-white/8 sm:border-t-0' : 'border-[#caa15a]/20 sm:border-t-0';
  const iconBtnCls = isModern
    ? 'bg-[#1a1c21] hover:bg-[#252830] border-white/10 hover:border-[#d8b97a]/50 text-[#c9cdd6] hover:text-[#f0eadc]'
    : 'bg-[#211a11] hover:bg-[#2c2216] border-[#caa15a]/35 hover:border-[#e0b86e] text-[#d6c5a5] hover:text-[#faf2e0]';
  const accentIconBtnCls = isModern
    ? 'bg-[#1a1c21] hover:bg-[#252830] border-white/10 hover:border-[#d8b97a]/50 text-[#d8b97a] hover:text-[#f5ebd2]'
    : 'bg-[#211a11] hover:bg-[#2c2216] border-[#caa15a]/40 hover:border-[#e0b86e] text-[#e0b86e] hover:text-[#faf2e0]';
  const metricLabelCls = isModern ? 'text-[#8e94a0]' : 'text-[#b5a48a]';
  const metricValueCls = isModern ? 'text-[#f5f6f8]' : 'text-[#faf2e0]';
  const metricSubMutedCls = isModern ? 'text-[#989da8]' : 'text-[#c2b299]';
  const metricActiveCls = isModern
    ? 'bg-[#f0eadc]/12 shadow-[inset_0_-2px_0_#d8b97a]'
    : 'bg-[#caa15a]/16 shadow-[inset_0_-2px_0_#e0b86e]';
  const metricHoverCls = isModern ? 'hover:bg-white/[0.05]' : 'hover:bg-[#caa15a]/[0.08]';
  const activePlateCls = isModern
    ? 'bg-[#f0eadc] border-[#faf5e8] text-[#0c0d0f]'
    : 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f0cf80] text-[#14100c]';

  const cycleMobileSpeed = () => {
    sound.playClick();
    if (speed === 0) {
      onSetSpeed(1);
      return;
    }
    const idx = SPEED_STEPS.indexOf(speed);
    const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
    onSetSpeed(next);
  };

  const handleFlagClick = () => {
    sound.playClick();
    if (onOpenCouncil) {
      onOpenCouncil();
      return;
    }
    if (isSpectatorMode && onInspectNation) {
      onInspectNation(playerNation.id);
      return;
    }
    onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
  };

  return (
    <header
      data-modern-top-hud="true"
      data-hud-visual-style={visualStyle}
      data-compact-single-topbar={compactSingleTopBarEnabled ? 'true' : 'false'}
      className="hud-header aoh3-topbar modern-floating-topbar relative lg:fixed lg:top-2 lg:inset-x-2.5 z-[50] pointer-events-none flex flex-col lg:flex-row lg:items-start lg:justify-between gap-1 sm:gap-1.5 lg:gap-2 px-1.5 py-1 lg:p-0 shrink-0 touch-manipulation"
    >
      {/* MOBILE PORTRAIT COMPACT TOP ROW (< lg): combines Island 1 + Island 3 */}
      <div className="modern-hud-mobile-toprow flex items-center justify-between gap-1.5 w-full lg:contents">
        {/* ISLAND 1 (LEFT): NATION IDENTITY & QUICK COMMAND STRIP */}
        <div className={`modern-hud-island-left pointer-events-auto order-1 flex items-center justify-between lg:justify-start gap-1 sm:gap-2 min-w-0 rounded-lg border px-1.5 py-1 sm:px-2 lg:px-2.5 lg:py-1.5 ${islandCls}`}>
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              type="button"
              data-testid="hud-player-flag-btn"
              onClick={handleFlagClick}
              title={`${nationTitle} — Yönetim & Devlet Özeti`}
              className="shrink-0 min-w-[38px] min-h-[30px] px-0.5 flex items-center justify-center rounded-[5px] overflow-hidden border border-[#d8b97a]/60 hover:border-[#f0eadc] shadow cursor-pointer transition-colors"
            >
              <NationFlagCanvasBadge
                nationId={playerNation.id}
                flagCode={playerNation.flagCode}
                color={playerNation.color}
                width={32}
                height={21}
              />
            </button>

            <div className="modern-hud-nation-meta min-w-0 leading-tight">
              <div className="flex items-center gap-1">
                <span className={`modern-hud-nation-name hidden sm:inline text-xs font-extrabold truncate max-w-[138px] ${metricValueCls}`}>
                  {nationTitle}
                </span>
                {!simpleHudEnabled && (
                  <button
                    type="button"
                    data-testid="hud-world-rank-btn"
                    onClick={onOpenRankings}
                    title="Dünya Güç Sıralaması"
                    className={`shrink-0 min-h-[30px] inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 border font-mono-num text-[10px] font-extrabold cursor-pointer transition-colors ${
                      isModern
                        ? 'bg-[#202228] hover:bg-[#2a2d35] border-[#d8b97a]/35 text-[#e8cb88]'
                        : 'bg-[#231b11] hover:bg-[#302416] border-[#caa15a]/45 text-[#e8c67a]'
                    }`}
                  >
                    <Trophy className="w-2.5 h-2.5" />#{rankDisplay}
                  </button>
                )}
              </div>
              <div className={`modern-hud-nation-sub hidden sm:flex items-center gap-2 text-[10px] mt-0.5 ${metricSubMutedCls}`}>
                <span className="font-mono-num">{playerEconomy.territoryCount} eyalet</span>
                <span className={isModern ? 'text-white/20' : 'text-[#caa15a]/35'}>·</span>
                <span className={playerEconomy.netDailyGold >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                  {dailyGoldSigned}/ay
                </span>
              </div>
            </div>
          </div>

          {/* Quick-Command Shortcuts inside Island 1: Capital focus + Unified Notifications Hub */}
          <div className={`modern-hud-quick-btns flex items-center gap-1 pl-1 sm:pl-1.5 border-l shrink-0 ${subBorderCls}`}>
            {!simpleHudEnabled && onFocusCapital && (
              <button
                type="button"
                data-testid="modern-hud-capital-btn"
                onClick={() => {
                  sound.playClick();
                  onFocusCapital();
                }}
                title="Başkente Odakla"
                aria-label="Başkente Odakla"
                className={`hidden min-[760px]:flex w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border items-center justify-center cursor-pointer transition-colors ${iconBtnCls}`}
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              data-testid="hud-parchment-btn"
              aria-expanded={isParchmentOpen}
              onClick={() => {
                sound.playClick();
                if (onToggleParchment) onToggleParchment();
                else onOpenNewsDrawer();
              }}
              title="Tüm Bildirimler & Devlet Gündemi"
              aria-label={
                notificationBadge.hasNotifications
                  ? `Bildirimler (${notificationBadge.totalCount})`
                  : 'Bildirimler'
              }
              className={`relative w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                isParchmentOpen
                  ? activePlateCls
                  : parchmentHasUrgent
                  ? 'bg-rose-950/70 border-rose-400/55 text-rose-200 hover:bg-rose-900/75'
                  : accentIconBtnCls
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              {notificationBadge.hasNotifications && (
                <span
                  data-testid="hud-notification-badge"
                  className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#e0b86e] text-[#14100b] font-mono-num text-[9px] font-extrabold flex items-center justify-center shadow"
                >
                  {notificationBadge.badgeText}
                </span>
              )}
            </button>
            <button
              type="button"
              data-testid="hud-quick-search-btn"
              onClick={() => {
                sound.playClick();
                dispatchOpenImperialHub('SEARCH');
              }}
              title="Hızlı Ülke & Eyalet Arama (Ctrl+F / F)"
              aria-label="Hızlı Ülke ve Eyalet Arama"
              className={`w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border flex items-center justify-center cursor-pointer transition-colors ${iconBtnCls}`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            {!simpleHudEnabled && (
              <button
                type="button"
                data-testid="hud-stats-achievements-btn"
                onClick={() => {
                  sound.playClick();
                  dispatchOpenImperialHub('STATS');
                }}
                title="İstatistik Grafikleri & Başarımlar (G)"
                aria-label="İstatistik Grafikleri ve Başarımlar"
                className={`hidden min-[760px]:flex w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border items-center justify-center cursor-pointer transition-colors ${iconBtnCls}`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
              </button>
            )}
            {canUndoOrder && (
              <button
                type="button"
                data-testid="hud-undo-order-btn"
                onClick={() => {
                  undoLastArmyOrder();
                }}
                title={`Son Ordu Emrini Geri Al: ${lastUndoableArmyOrder?.label ?? ''} (Ctrl+Z)`}
                aria-label="Son Ordu Emrini Geri Al"
                className="w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border bg-[#2c2112] hover:bg-[#3a2b17] border-[#e0b86e]/65 text-[#f6d992] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* ISLAND 3 (RIGHT): INLINE SPEED, DATE, ALERTS & SYSTEM DECK */}
        <div className={`modern-hud-island-right pointer-events-auto order-3 flex items-center justify-end gap-1 sm:gap-1.5 shrink-0 rounded-lg border px-1.5 py-1 lg:px-2.5 lg:py-1.5 ${islandCls}`}>
          {/* Play/Pause + Speed Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="modern-hud-playpause-btn"
              onClick={() => {
                sound.playClick();
                onTogglePause();
              }}
              title={`${speed === 0 ? 'Devam Et' : 'Duraklat'} · ${hourLabel}`}
              aria-label={speed === 0 ? 'Devam Et' : 'Duraklat'}
              className={`w-8 h-8 min-w-[32px] min-h-[32px] rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
                speed === 0
                  ? activePlateCls
                  : 'bg-[#1a241f] border-emerald-400/40 text-emerald-300 hover:bg-[#223029]'
              }`}
            >
              {speed === 0 ? <Play className="w-3.5 h-3.5 fill-current ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>

            {/* Mobile & Tablet (< xl) 1-tap Speed Cycle Pill */}
            <button
              type="button"
              data-testid="modern-hud-speed-cycle-btn"
              onClick={cycleMobileSpeed}
              title={`Oyun Hızı: ${activeSpeedDisplay}x (Değiştirmek için dokun)`}
              aria-label={`Oyun hızı ${activeSpeedDisplay}x`}
              className={`xl:hidden h-8 min-w-[32px] px-2 rounded-md border font-mono-num text-[10.5px] font-extrabold cursor-pointer transition-colors ${
                isModern
                  ? 'border-[#d8b97a]/35 bg-[#1b1d23] hover:bg-[#252831] text-[#f0eadc]'
                  : 'border-[#caa15a]/45 bg-[#211a11] hover:bg-[#2d2317] text-[#f3ead7]'
              }`}
            >
              {activeSpeedDisplay}x
            </button>

            {/* Wide Desktop (>= xl) Inline 1x–5x Speed Strip */}
            <div className={`hidden xl:flex items-center gap-0.5 p-0.5 rounded-md border ${
              isModern ? 'bg-[#0c0d10] border-white/10' : 'bg-[#100c08] border-[#caa15a]/30'
            }`}>
              {SPEED_STEPS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onSetSpeed(lvl);
                  }}
                  className={`px-1.5 h-6 rounded text-[10px] font-mono-num font-bold transition-colors cursor-pointer ${
                    speed === lvl
                      ? isModern
                        ? 'bg-[#f0eadc] text-[#0c0d0f]'
                        : 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c]'
                      : isModern
                      ? 'text-[#989da8] hover:text-white hover:bg-white/8'
                      : 'text-[#b5a48a] hover:text-[#faf2e0] hover:bg-[#caa15a]/15'
                  }`}
                >
                  {lvl}x
                </button>
              ))}
            </div>
          </div>

          {/* Season + Crisp Date */}
          <div className={`modern-hud-date-box flex items-center gap-1 px-1.5 sm:px-2 border-x ${subBorderCls}`}>
            <span
              data-testid="hud-season-weather"
              title={seasonTooltip}
              className={`hidden min-[760px]:inline-flex items-center gap-1 text-[10px] font-semibold ${metricSubMutedCls}`}
            >
              <SeasonIcon className={`w-3.5 h-3.5 shrink-0 ${seasonIconTone}`} />
              <span className="hidden 2xl:inline">{seasonName}</span>
            </span>
            <span
              className={`aoh3-datenow !pl-0 !text-[10.5px] sm:!text-xs font-extrabold tracking-tight whitespace-nowrap ${metricValueCls}`}
              title={`${dateLabel} · ${hourLabel}`}
            >
              {dateLabel}
            </span>
          </div>

          {/* Utility Cluster: Sandbox, Zoom (desktop), System */}
          <div className="flex items-center gap-1 shrink-0">
            {(sandboxEnabled || isSpectatorMode) && (
              <button
                type="button"
                data-testid="hud-sandbox-btn"
                onClick={() => {
                  sound.playClick();
                  onOpenSandbox();
                }}
                title="Sandbox & Tanrı Modu"
                aria-label="Sandbox"
                className={`w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                  effectiveSandboxActive
                    ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                    : iconBtnCls
                }`}
              >
                <Wand2 className="w-3.5 h-3.5" />
              </button>
            )}

            {showZoomControls && (
              <div className="modern-hud-zoom-cluster hidden lg:flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onZoomOut?.();
                  }}
                  title="Uzaklaştır"
                  aria-label="Uzaklaştır"
                  className={`w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border flex items-center justify-center cursor-pointer transition-colors ${iconBtnCls}`}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onZoomIn?.();
                  }}
                  title="Yakınlaştır"
                  aria-label="Yakınlaştır"
                  className={`w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border flex items-center justify-center cursor-pointer transition-colors ${iconBtnCls}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              data-testid="modern-hud-system-btn"
              onClick={() => {
                sound.playClick();
                onOpenSystemModal();
              }}
              title="Sistem, Kayıt & Ayarlar"
              aria-label="Sistem Menüsü"
              className={`w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border flex items-center justify-center cursor-pointer transition-colors ${accentIconBtnCls}`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ISLAND 2 (CENTER): EXPLICITLY LABELED 6-METRIC TELEMETRY DOCK */}
      <ModernTopHudMetricsDock
        isModern={isModern}
        playerNation={playerNation}
        gameMode={gameMode}
        playerEconomy={playerEconomy}
        playerManpowerCap={playerManpowerCap}
        intlLocale={intlLocale}
        recentRecruitFeedback={recentRecruitFeedback}
        activeTab={activeTab}
        treasuryLabel={treasuryLabel}
        dailyGoldSigned={dailyGoldSigned}
        populationLabel={populationLabel}
        researchPct={researchPct}
        researchMonthlyLabel={researchMonthlyLabel}
        legacyMonthlyLabel={legacyMonthlyLabel}
        armyLabel={armyLabel}
        isSupplyCritical={isSupplyCritical}
        isSupplyStrained={isSupplyStrained}
        manpowerLabel={manpowerLabel}
        manpowerGrowthLabel={manpowerGrowthLabel}
        isManpowerFull={isManpowerFull}
        isSpectatorMode={isSpectatorMode}
        islandCls={islandCls}
        islandDivideCls={islandDivideCls}
        topBorderCellCls={topBorderCellCls}
        metricLabelCls={metricLabelCls}
        metricValueCls={metricValueCls}
        metricSubMutedCls={metricSubMutedCls}
        metricActiveCls={metricActiveCls}
        metricHoverCls={metricHoverCls}
        onSetActiveTab={onSetActiveTab}
        onInspectNation={onInspectNation}
        onOpenPlayerInvestments={onOpenPlayerInvestments}
        onOpenTechTree={onOpenTechTree}
        onOpenLegacyModal={onOpenLegacyModal}
        onOpenManpowerModal={onOpenManpowerModal}
      />
    </header>
  );
};
