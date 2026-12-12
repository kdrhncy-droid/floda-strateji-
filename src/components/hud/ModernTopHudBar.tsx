import React from 'react';
import {
  Award,
  Bell,
  Coins,
  Crosshair,
  FlaskConical,
  Minus,
  Pause,
  Play,
  Plus,
  Scale,
  Search,
  Settings,
  Swords,
  Trophy,
  UserPlus,
  Users,
  Wand2,
} from 'lucide-react';
import { OPEN_MODERN_SEARCH_EVENT } from './ModernHudFeaturesLayer';
import {
  BottomDrawerTab,
  Nation,
  SpeedLevel,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { sound } from '../../utils/soundEngine';

export interface ModernTopHudBarProps {
  playerNation: Nation;
  nationTitle: string;
  playerEconomy: NationEconomyBreakdown;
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
 * Modern 3-Island Floating Tactical Command Deck.
 * Strictly active ONLY when the Modern Tactical Overhaul Mod is enabled:
 * - Desktop (>= 1024px): 3 floating matte carbon-graphite islands over the live map
 * - iPhone Portrait (< 640px): Compact 2-tier mobile deck (Nation+Speed+Date+Utils on Row 1,
 *   labeled 3x2 telemetry dock on Row 2) with full safe-area support & 1-tap speed cycling
 * - iPhone Landscape (max-height: 540px): Single crisp 44px horizontal ribbon with zero truncation
 */
export const ModernTopHudBar: React.FC<ModernTopHudBarProps> = ({
  playerNation,
  nationTitle,
  playerEconomy,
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
  missingAdvisorCount,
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
  const totalAlerts = parchmentAlertCount + newsCount;
  const isSupplyCritical = supplyStatus === 'CRITICAL' || supplyStatus === 'COLLAPSE';
  const isSupplyStrained = supplyStatus === 'STRAINED';
  const activeSpeedDisplay: SpeedLevel = speed === 0 ? 1 : speed;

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
    if (isSpectatorMode && onInspectNation) {
      onInspectNation(playerNation.id);
      return;
    }
    onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
  };

  return (
    <header
      data-modern-top-hud="true"
      className="hud-header aoh3-topbar modern-floating-topbar relative lg:fixed lg:top-2 lg:inset-x-2.5 z-[50] pointer-events-none flex flex-col lg:flex-row lg:items-start lg:justify-between gap-1 sm:gap-1.5 lg:gap-2 px-1.5 py-1 lg:p-0 shrink-0 touch-manipulation"
    >
      {/* =================================================================
          MOBILE PORTRAIT COMPACT TOP ROW (< lg): combines Island 1 + Island 3
          into a single sleek 40px row so iPhone keeps 75%+ screen for map!
          On desktop (>= lg), `lg:contents` dissolves this wrapper so Island 1
          and Island 3 float independently on the far left and far right.
         ================================================================= */}
      <div className="modern-hud-mobile-toprow flex items-center justify-between gap-1.5 w-full lg:contents">
        {/* ISLAND 1 (LEFT): NATION IDENTITY & QUICK COMMAND STRIP */}
        <div className="modern-hud-island-left pointer-events-auto order-1 flex items-center justify-between lg:justify-start gap-1 sm:gap-2 min-w-0 rounded-lg border border-white/14 bg-[#121317]/96 px-1.5 py-1 sm:px-2 lg:px-2.5 lg:py-1.5 shadow-[0_12px_28px_rgba(0,0,0,0.58)]">
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              type="button"
              data-testid="hud-player-flag-btn"
              onClick={handleFlagClick}
              title={`${nationTitle} — Yönetim & Devlet Özeti`}
              className="shrink-0 rounded-[4px] overflow-hidden border border-[#d8b97a]/55 hover:border-[#f0eadc] shadow cursor-pointer transition-colors"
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
                <span className="modern-hud-nation-name hidden sm:inline text-xs font-extrabold text-[#f5f6f8] truncate max-w-[138px]">
                  {nationTitle}
                </span>
                <button
                  type="button"
                  data-testid="hud-world-rank-btn"
                  onClick={onOpenRankings}
                  title="Dünya Güç Sıralaması"
                  className="shrink-0 inline-flex items-center gap-0.5 rounded px-1 sm:px-1.5 py-0.5 bg-[#202228] hover:bg-[#2a2d35] border border-[#d8b97a]/35 font-mono-num text-[9.5px] sm:text-[10px] font-extrabold text-[#e8cb88] cursor-pointer transition-colors"
                >
                  <Trophy className="w-2.5 h-2.5" />#{rankDisplay}
                </button>
              </div>
              <div className="modern-hud-nation-sub hidden sm:flex items-center gap-2 text-[10px] text-[#989da8] mt-0.5">
                <span className="font-mono-num">{playerEconomy.territoryCount} eyalet</span>
                <span className="text-white/20">·</span>
                <span className={playerEconomy.netDailyGold >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                  {dailyGoldSigned}/g
                </span>
              </div>
            </div>
          </div>

          {/* Extra Modern Quick-Command Shortcuts inside Island 1 */}
          <div className="modern-hud-quick-btns flex items-center gap-1 pl-1 sm:pl-1.5 border-l border-white/10 shrink-0">
            {onFocusCapital && (
              <button
                type="button"
                data-testid="modern-hud-capital-btn"
                onClick={() => {
                  sound.playClick();
                  onFocusCapital();
                }}
                title="Başkente Odakla"
                aria-label="Başkente Odakla"
                className="hidden sm:flex w-7 h-7 rounded-md bg-[#1a1c21] hover:bg-[#252830] border border-white/10 hover:border-[#d8b97a]/50 text-[#c9cdd6] hover:text-[#f0eadc] items-center justify-center cursor-pointer transition-colors"
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
            )}
            {onOpenCouncil && (
              <button
                type="button"
                data-testid="modern-hud-council-btn"
                onClick={() => {
                  sound.playClick();
                  onOpenCouncil();
                }}
                title={
                  missingAdvisorCount > 0
                    ? `Devlet Divanı (${missingAdvisorCount} boş danışman koltuğu)`
                    : 'Devlet Divanı & Danışmanlar'
                }
                aria-label="Devlet Divanı"
                className="relative w-7 h-7 rounded-md bg-[#1a1c21] hover:bg-[#252830] border border-white/10 hover:border-[#d8b97a]/50 text-[#d8b97a] hover:text-[#f5ebd2] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Scale className="w-3.5 h-3.5" />
                {missingAdvisorCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400 border border-[#121317]" />
                )}
              </button>
            )}
            <button
              type="button"
              data-testid="modern-hud-search-btn"
              onClick={() => {
                sound.playClick();
                window.dispatchEvent(new Event(OPEN_MODERN_SEARCH_EVENT));
              }}
              title="Hızlı Arama & Sefer Karnesi (F)"
              aria-label="Hızlı Arama ve Sefer Karnesi"
              className="w-7 h-7 rounded-md bg-[#1a1c21] hover:bg-[#252830] border border-white/10 hover:border-[var(--floda-mod-accent,#d8b97a)]/60 text-[#d8dce6] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* ISLAND 3 (RIGHT): INLINE SPEED, DATE, ALERTS & SYSTEM DECK */}
        <div className="modern-hud-island-right pointer-events-auto order-3 flex items-center justify-end gap-1 sm:gap-1.5 shrink-0 rounded-lg border border-white/14 bg-[#121317]/96 px-1.5 py-1 lg:px-2.5 lg:py-1.5 shadow-[0_12px_28px_rgba(0,0,0,0.58)]">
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
              className={`w-7 h-7 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
                speed === 0
                  ? 'bg-[#f0eadc] border-[#faf5e8] text-[#0c0d0f]'
                  : 'bg-[#1a241f] border-emerald-400/40 text-emerald-300 hover:bg-[#223029]'
              }`}
            >
              {speed === 0 ? <Play className="w-3.5 h-3.5 fill-current ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>

            {/* Mobile & Tablet (< xl) 1-tap Speed Cycle Pill so iPhone always has full speed control! */}
            <button
              type="button"
              data-testid="modern-hud-speed-cycle-btn"
              onClick={cycleMobileSpeed}
              title={`Oyun Hızı: ${activeSpeedDisplay}x (Değiştirmek için dokun)`}
              aria-label={`Oyun hızı ${activeSpeedDisplay}x`}
              className="xl:hidden h-7 px-1.5 rounded-md border border-[#d8b97a]/35 bg-[#1b1d23] hover:bg-[#252831] font-mono-num text-[10.5px] font-extrabold text-[#f0eadc] cursor-pointer transition-colors"
            >
              {activeSpeedDisplay}x
            </button>

            {/* Wide Desktop (>= xl) Inline 1x–5x Speed Strip */}
            <div className="hidden xl:flex items-center gap-0.5 bg-[#0c0d10] p-0.5 rounded-md border border-white/10">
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
                      ? 'bg-[#f0eadc] text-[#0c0d0f]'
                      : 'text-[#989da8] hover:text-white hover:bg-white/8'
                  }`}
                >
                  {lvl}x
                </button>
              ))}
            </div>
          </div>

          {/* Season + Crisp Date */}
          <div className="modern-hud-date-box flex items-center gap-1 px-1.5 sm:px-2 border-x border-white/10">
            <span
              data-testid="hud-season-weather"
              title={seasonTooltip}
              className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-[#b4b9c4]"
            >
              <SeasonIcon className={`w-3.5 h-3.5 shrink-0 ${seasonIconTone}`} />
              <span className="hidden 2xl:inline">{seasonName}</span>
            </span>
            <span
              className="aoh3-datenow !pl-0 !text-[10.5px] sm:!text-xs font-extrabold tracking-tight text-[#f5f6f8] whitespace-nowrap"
              title={`${dateLabel} · ${hourLabel}`}
            >
              {dateLabel}
            </span>
          </div>

          {/* Utility Cluster: Alerts, Sandbox, Zoom (desktop), System */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="modern-hud-alerts-btn"
              onClick={() => {
                sound.playClick();
                if (onToggleParchment) onToggleParchment();
                else onOpenNewsDrawer();
              }}
              title="Bildirimler & Gündem"
              aria-label="Bildirimler"
              className={`relative w-7 h-7 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                isParchmentOpen
                  ? 'bg-[#f0eadc] border-[#faf5e8] text-[#0c0d0f]'
                  : parchmentHasUrgent
                  ? 'bg-rose-950/70 border-rose-400/55 text-rose-200 hover:bg-rose-900/75'
                  : 'bg-[#1a1c21] border-white/10 text-[#c9cdd6] hover:text-white hover:border-[#d8b97a]/50'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              {totalAlerts > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#d8b97a] text-[#0c0d0f] font-mono-num text-[9px] font-extrabold flex items-center justify-center">
                  {totalAlerts > 9 ? '9+' : totalAlerts}
                </span>
              )}
            </button>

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
                className={`w-7 h-7 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                  effectiveSandboxActive
                    ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                    : 'bg-[#1a1c21] border-white/10 text-[#c9cdd6] hover:text-white'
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
                  className="w-7 h-7 rounded-md bg-[#1a1c21] hover:bg-[#252830] border border-white/10 text-[#c9cdd6] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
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
                  className="w-7 h-7 rounded-md bg-[#1a1c21] hover:bg-[#252830] border border-white/10 text-[#c9cdd6] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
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
              className="w-7 h-7 rounded-md bg-[#1a1c21] hover:bg-[#252830] border border-white/10 hover:border-[#d8b97a]/50 text-[#d8b97a] hover:text-[#f0eadc] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================
          ISLAND 2 (CENTER): EXPLICITLY LABELED 6-METRIC TELEMETRY DOCK
         ================================================================= */}
      <div className="modern-hud-island-center pointer-events-auto order-2 grid grid-cols-3 sm:grid-cols-6 items-stretch rounded-lg border border-white/14 bg-[#121317]/96 shadow-[0_12px_28px_rgba(0,0,0,0.58)] overflow-hidden divide-x divide-white/8">
        {/* 1. HAZİNE */}
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) { onInspectNation(playerNation.id); return; }
            onSetActiveTab(activeTab === 'ECONOMY' ? 'NONE' : 'ECONOMY');
          }}
          title={`Hazine: ${playerNation.treasury.toLocaleString()} Altın (${dailyGoldSigned}/gün)`}
          className={`modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left transition-colors cursor-pointer ${
            activeTab === 'ECONOMY' ? 'bg-[#f0eadc]/12 shadow-[inset_0_-2px_0_#d8b97a]' : 'hover:bg-white/[0.05]'
          }`}
        >
          <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f0cf80] shrink-0" strokeWidth={2.2} />
          <span className="min-w-0 flex flex-col leading-none">
            <span className="modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] text-[#8e94a0]">Hazine</span>
            <span className="modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold text-[#f5f6f8] mt-0.5 truncate">{treasuryLabel}</span>
            <span className={`modern-hud-metric-sub font-mono-num text-[9px] sm:text-[9.5px] font-bold mt-0.5 truncate ${playerEconomy.netDailyGold >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {dailyGoldSigned}
            </span>
          </span>
        </button>

        {/* 2. NÜFUS */}
        <button
          type="button"
          data-testid="hud-population-btn"
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) { onInspectNation(playerNation.id); return; }
            if (onOpenPlayerInvestments) onOpenPlayerInvestments();
            else onSetActiveTab(activeTab === 'TERRITORY' ? 'NONE' : 'TERRITORY');
          }}
          title="Nüfus & Yatırımlar"
          className="modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#e2e5ec] shrink-0" strokeWidth={2.2} />
          <span className="min-w-0 flex flex-col leading-none">
            <span className="modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] text-[#8e94a0]">Nüfus</span>
            <span className="modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold text-[#f5f6f8] mt-0.5 truncate">{populationLabel}</span>
            <span className="modern-hud-metric-sub font-mono-num text-[9px] sm:text-[9.5px] font-semibold text-[#989da8] mt-0.5 truncate">
              {playerEconomy.territoryCount} şehir
            </span>
          </span>
        </button>

        {/* 3. BİLİM / ARAŞTIRMA */}
        <button
          type="button"
          data-testid="hud-research-btn"
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) { onInspectNation(playerNation.id); return; }
            if (onOpenTechTree) onOpenTechTree();
            else onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
          }}
          title="Bilim & Teknoloji Ağacı"
          className="modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <FlaskConical className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7dd3fc] shrink-0" strokeWidth={2.2} />
          <span className="min-w-0 flex-1 flex flex-col leading-none">
            <span className="modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] text-[#8e94a0]">Bilim</span>
            <span className="modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold text-[#f5f6f8] mt-0.5 truncate">
              {playerNation.activeResearch ? `%${researchPct}` : `${playerNation.unlockedTechs.length} Tek`}
            </span>
            <span className="modern-hud-metric-sub font-mono-num text-[9px] sm:text-[9.5px] font-semibold text-[#7dd3fc] mt-0.5 truncate">
              {researchMonthlyLabel}
            </span>
          </span>
        </button>

        {/* 4. MİRAS */}
        <button
          type="button"
          data-testid="hud-legacy-btn"
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) { onInspectNation(playerNation.id); return; }
            if (onOpenLegacyModal) onOpenLegacyModal();
            else onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
          }}
          title="Ulusal Miras & Avantajlar"
          className="modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left border-t border-white/8 sm:border-t-0 hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f0cf80] shrink-0" strokeWidth={2.2} />
          <span className="min-w-0 flex flex-col leading-none">
            <span className="modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] text-[#8e94a0]">Miras</span>
            <span className="modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold text-[#f5f6f8] mt-0.5 truncate">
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
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) { onInspectNation(playerNation.id); return; }
            onSetActiveTab(activeTab === 'MILITARY' ? 'NONE' : 'MILITARY');
          }}
          title="Ordu Mevcudu & İkmal Kapasitesi"
          className={`modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left border-t border-white/8 sm:border-t-0 transition-colors cursor-pointer ${
            activeTab === 'MILITARY' ? 'bg-[#f0eadc]/12 shadow-[inset_0_-2px_0_#d8b97a]' : 'hover:bg-white/[0.05]'
          }`}
        >
          <Swords className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#fca5a5] shrink-0" strokeWidth={2.2} />
          <span className="min-w-0 flex flex-col leading-none">
            <span className="modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] text-[#8e94a0]">Ordu</span>
            <span className={`modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold mt-0.5 whitespace-nowrap ${
              isSupplyCritical ? 'text-rose-400' : isSupplyStrained ? 'text-amber-300' : 'text-[#f5f6f8]'
            }`}>
              {armyLabel}
            </span>
            <span className="modern-hud-metric-sub text-[9px] sm:text-[9.5px] font-semibold text-[#989da8] mt-0.5 truncate">
              {isSupplyCritical ? 'İkmal kritik' : isSupplyStrained ? 'İkmal sıkışık' : 'İkmal hazır'}
            </span>
          </span>
        </button>

        {/* 6. İNSAN GÜCÜ */}
        <button
          type="button"
          data-testid="hud-manpower-btn"
          onClick={() => {
            sound.playClick();
            if (isSpectatorMode && onInspectNation) { onInspectNation(playerNation.id); return; }
            if (onOpenManpowerModal) onOpenManpowerModal();
            else onSetActiveTab(activeTab === 'MILITARY' ? 'NONE' : 'MILITARY');
          }}
          title="İnsan Gücü & Seferberlik Havuzu"
          className="modern-hud-metric group px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-left border-t border-white/8 sm:border-t-0 hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6ee7b7] shrink-0" strokeWidth={2.2} />
          <span className="min-w-0 flex flex-col leading-none">
            <span className="modern-hud-metric-lbl text-[8px] sm:text-[8.5px] font-bold uppercase tracking-[0.07em] text-[#8e94a0]">İnsan Gücü</span>
            <span className="modern-hud-metric-val font-mono-num text-[11px] sm:text-xs font-extrabold text-[#f5f6f8] mt-0.5 truncate">{manpowerLabel}</span>
            <span className="modern-hud-metric-sub font-mono-num text-[9px] sm:text-[9.5px] font-semibold text-emerald-400 mt-0.5 truncate">
              {isManpowerFull ? 'Dolu' : `+${manpowerGrowthLabel}/g`}
            </span>
          </span>
        </button>
      </div>
    </header>
  );
};
